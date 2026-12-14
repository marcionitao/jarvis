# Google Calendar Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar eventos/feriados/aniversários do Google Calendar na Agenda do Jarvis (read-only) e empurrar tarefas com data do Jarvis como eventos no Google.

**Architecture:** Cache local (`calendar_events`) alimentado por sync incremental; eventos externos renderizados como overlay na Agenda, nunca na tabela `tasks`. Push por reconciliação (`tasks` ↔ `task_event_links`) com fila (`calendar_push_queue`) para deletes offline. Auth via Google Sign-In nativo + backend mínimo (Cloudflare Worker) que troca/renova tokens; segredo só no backend.

**Tech Stack:** Expo SDK 55, React Native, TypeScript strict, Drizzle ORM + expo-sqlite, `@react-native-google-signin/google-signin`, `expo-secure-store`, Google Calendar API v3, Cloudflare Workers, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-google-calendar-sync-design.md`

## Global Constraints

- TypeScript strict; interfaces para objectos; componentes funcionais; `async/await`; sem `console.log` em commit.
- Android-only; **development build** obrigatório (`eas build`) — `expo-auth`/Sign-In nativo não corre em Expo Go.
- **Sem segredos no app**: `client_secret` só em env vars do backend.
- Offline-first: a Agenda lê **sempre** de SQLite; rede só no sync.
- `dueDate` = inteiro YYYYMMDD; `dueTime` = minutos 0..1439.
- Timezone ativo: `Europe/Lisbon` | `Europe/Berlin` (guardado em `users.timezone`).
- Eventos externos em `calendar_events`; **nunca** na tabela `tasks` (não poluir Hoje/Pesquisa/Etiquetas/Shopping).
- Tarefas de projetos `type='shopping'` **nunca** geram eventos.
- Dedupe: evento com link em `task_event_links` → `ownedByJarvis=1` e excluído do overlay.
- Jarvis autoritativo: `patch` 404 → limpar link e recriar.
- Migrações: `drizzle-kit generate` + registar em `src/db/migrations/migrations.ts`.
- Repos devolvem DTOs; UI não toca na DB; usar `useQuery`/`useMutation` + `eventBus`.
- i18n obrigatório pt-PT + en-US para todas as strings novas.
- `npm run lint` (0 erros) e `npm test` verdes antes de cada commit.

## Review Focus

1. **All-day end exclusivo:** evento all-day de 1 dia no dia 3 deve ocupar **só** o dia 3 (Google `end.date` = 4) — sem off-by-one. Testado na Task 7.
2. **DST Lisboa↔Berlim:** evento timed nas transições de hora (ex. 02:30) deve cair no dia correto no fuso ativo. Testado na Task 7.
3. **Duplicação de eventos do Jarvis:** tarefa empurrada e depois puxada não pode aparecer duas vezes (tarefa + evento). Testado na Task 9.
4. **Delete offline:** apagar tarefa sem rede deve apagar o evento no Google ao reconectar (tombstone sobrevive à tarefa). Testado na Task 14.
5. **Refresh token inválido (`invalid_grant`):** app não rebenta; limpa tokens e mostra "Reconectar". Testado na Task 15.

---

### Task 1: Backend mínimo (exchange + refresh)

**Files:**
- Create: `backend/google-calendar-worker/package.json`
- Create: `backend/google-calendar-worker/wrangler.toml`
- Create: `backend/google-calendar-worker/src/index.ts`
- Test: `backend/google-calendar-worker/src/index.test.ts`

**Interfaces:**
- Produces:
  - `POST /auth/google/exchange` body `{ serverAuthCode: string }` → `{ accessToken: string; refreshToken: string; expiresAt: number; email: string }`
  - `POST /auth/google/refresh` body `{ refreshToken: string }` → `{ accessToken: string; expiresAt: number }`
  - `handleExchange(body, deps)` e `handleRefresh(body, deps)` exportados para teste; `deps.fetchImpl` injectável.

- [x] **Step 1: Write failing test**
```ts
// index.test.ts
it('exchange troca serverAuthCode por tokens', async () => {
  const fakeFetch = async () => new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }), { status: 200 });
  const res = await handleExchange({ serverAuthCode: 'code' }, { fetchImpl: fakeFetch, clientId: 'id', clientSecret: 's' });
  expect(res.refreshToken).toBe('r');
});
it('refresh devolve novo access token', async () => { /* análogo */ });
```
- [x] **Step 2: Run test, confirm fail** — `npx vitest run backend/google-calendar-worker/src/index.test.ts` → FAIL (módulo não existe).
- [x] **Step 3: Implement** `handleExchange`/`handleRefresh` que chamam `https://oauth2.googleapis.com/token` com `grant_type=authorization_code`/`refresh_token`, `client_id`/`client_secret` de env; router `fetch` mapeia `POST` para os handlers. `wrangler.toml` com `compatibility_date` e vars placeholder.
- [x] **Step 4: Run tests, confirm pass**; depois `npm run lint` no pacote.
- [x] **Step 5: Commit**
```bash
git add backend/google-calendar-worker
git commit -m "feat(backend): add google token exchange and refresh worker"
```

---

### Task 2: Dependências app + config plugin + token store

**Files:**
- Modify: `package.json` (add `@react-native-google-signin/google-signin`, `expo-secure-store`)
- Modify: `app.json` (plugin `@react-native-google-signin/google-signin`, `iosUrlScheme` opcional; manter scheme `jarvis`)
- Create: `src/services/google-calendar/token-store.ts`
- Test: `src/services/google-calendar/token-store.test.ts`

**Interfaces:**
- Produces:
  - `interface GoogleTokens { accessToken: string; refreshToken: string; expiresAt: number; email: string }`
  - `saveTokens(t: GoogleTokens): Promise<void>`, `loadTokens(): Promise<GoogleTokens | null>`, `clearTokens(): Promise<void>` (via `expo-secure-store`).
  - `isExpired(t: GoogleTokens, now?: number): boolean`

- [x] **Step 1: Write failing test**
```ts
it('guarda e lê tokens', async () => {
  await saveTokens({ accessToken: 'a', refreshToken: 'r', expiresAt: 1000, email: 'e' });
  expect(await loadTokens()).toEqual({ accessToken: 'a', refreshToken: 'r', expiresAt: 1000, email: 'e' });
});
it('isExpired true quando now >= expiresAt', () => {
  expect(isExpired({ accessToken:'a', refreshToken:'r', expiresAt: 500, email:'e' }, 500)).toBe(true);
});
```
- [x] **Step 2: Run fail** — `npm test -- token-store` → FAIL.
- [x] **Step 3: Implement** `token-store.ts` (mock `expo-secure-store` no teste com `vi.mock`); registar plugin no `app.json`. `npm install` requer confirmação do utilizador.
- [x] **Step 4: Run pass** + `npm run lint`.
- [x] **Step 5: Commit** — `git commit -m "feat(auth): add google token store and native sign-in plugin"`

---

### Task 3: Cliente do backend + wrapper de sign-in

**Files:**
- Create: `src/services/google-calendar/backend-client.ts`
- Create: `src/services/google-calendar/auth.ts`
- Test: `src/services/google-calendar/backend-client.test.ts`

**Interfaces:**
- Consumes: `GoogleTokens` (Task 2).
- Produces:
  - `exchangeCode(serverAuthCode: string): Promise<GoogleTokens>` (POST `${BACKEND_URL}/auth/google/exchange`)
  - `refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }>`
  - `signInWithGoogle(): Promise<string /* serverAuthCode */>` (wraps `GoogleSignin.signIn`, scopes calendar.readonly + calendar.events)
  - `ensureValidAccessToken(): Promise<string>` (lê/expira/renova/guarda)

- [x] **Step 1: Write failing test** — mock `fetchImpl`; `exchangeCode('code')` devolve tokens; `refreshAccessToken('r')` devolve accessToken.
- [x] **Step 2: Run fail.**
- [x] **Step 3: Implement** `backend-client.ts` (fetch + `BACKEND_URL` de env/`expo-constants.extra`) e `auth.ts` (GoogleSignin + token-store + refresh). Tratar `invalid_grant` → `clearTokens()` + erro `AuthReconnectRequired`.
- [x] **Step 4: Run pass** + lint.
- [x] **Step 5: Commit** — `git commit -m "feat(auth): add backend client and google sign-in wrapper"`

---

### Task 4: Schema + migração (5 tabelas) + exports de repos

**Files:**
- Modify: `src/db/schema.ts` (add `calendarEvents`, `calendarMeta`, `calendarSyncState`, `taskEventLinks`, `calendarPushQueue` + tipos inferidos)
- Create: `src/db/migrations/0003_*.sql` (gerado por `drizzle-kit generate`)
- Modify: `src/db/migrations/migrations.ts` (registar `m0003`)
- Modify: `src/repositories/index.ts` (exports)
- Test: `src/db/schema.test.ts` (add testes de colunas/unique)

**Interfaces:**
- Produces: tabelas e tipos `CalendarEvent`, `CalendarMeta`, `CalendarSyncState`, `TaskEventLink`, `CalendarPushQueueEntry` (ver spec §5.2).

- [x] **Step 1: Write failing test** — `schema.test.ts`: tabela `calendar_events` tem `ownedByJarvis`, unique `(googleId, calendarId)`; `task_event_links` **sem** FK cascade em `taskId`.
- [x] **Step 2: Run fail.**
- [x] **Step 3: Implement** schema + `npm run db:generate` (ou `npx drizzle-kit generate`); registar migração; exports.
- [x] **Step 4: Run pass** (`npm test -- schema`) + lint.
- [x] **Step 5: Commit** — `git commit -m "feat(db): add calendar sync tables and migration"`

---

### Task 5: users.repo + hook de timezone ativo

**Files:**
- Create: `src/repositories/users.repo.ts`
- Create: `src/hooks/use-active-timezone.ts`
- Modify: `src/hooks/index.ts`
- Test: `src/repositories/users.repo.test.ts`

**Interfaces:**
- Produces:
  - `getLocalUser(db): Promise<UserDTO | null>`
  - `setTimezone(db, tz: 'Europe/Lisbon' | 'Europe/Berlin'): Promise<void>`
  - `useActiveTimezone(): { timezone: 'Europe/Lisbon' | 'Europe/Berlin'; setTimezone: (tz) => Promise<void> }`

- [x] **Step 1: Write failing test** — `setTimezone` atualiza a linha; `getLocalUser` devolve `timezone`.
- [x] **Step 2: Run fail.**
- [x] **Step 3: Implement** repo (SQLite em memória no teste) + hook via `useQuery`/mutação do bus (`users:changed` ou reutilizar `calendar:changed`).
- [x] **Step 4: Run pass** + lint.
- [x] **Step 5: Commit** — `git commit -m "feat(users): add timezone repository and hook"`

---

### Task 6: Repo de eventos de calendário

**Files:**
- Create: `src/repositories/calendar-events.repo.ts`
- Test: `src/repositories/calendar-events.repo.test.ts`

**Interfaces:**
- Produces:
  - `upsertMany(db, events: CalendarEventInput[]): Promise<void>` (unique `(googleId, calendarId)`)
  - `deleteCancelled(db, calendarId: string, googleIds: string[]): Promise<void>`
  - `listByMonth(db, year: number, month: number, timezone: string): Promise<CalendarEventDTO[]>`
  - `listByDate(db, dateKey: number, timezone: string): Promise<CalendarEventDTO[]>`
  - `markOwnedByJarvis(db, googleEventIds: string[]): Promise<void>`
- Regra: `listByMonth/Date` **excluem** `ownedByJarvis=1` e incluem multi-dia por interseção `startDateKey <= key AND endDateKey >= key`.

- [x] **Step 1: Write failing tests** — upsert não duplica; listByDate inclui multi-dia; exclui `ownedByJarvis=1`.
- [x] **Step 2: Run fail.**
- [x] **Step 3: Implement** repo.
- [x] **Step 4: Run pass** + lint.
- [x] **Step 5: Commit** — `git commit -m "feat(calendar): add calendar events repository"`

---

### Task 7: Mapper (evento Google ↔ cache)

**Files:**
- Create: `src/services/google-calendar/mapper.ts`
- Test: `src/services/google-calendar/mapper.test.ts`

**Interfaces:**
- Produces:
  - `mapGoogleEvent(evt: GoogleEvent, calendarId: string, tz: string): CalendarEventInput`
  - `toDateKey(dateIso: string, tz: string): number`

- [x] **Step 1: Write failing tests**
```ts
it('all-day usa end exclusivo', () => {
  const r = mapGoogleEvent({ start:{date:'2026-06-03'}, end:{date:'2026-06-04'}, ... }, 'c', 'Europe/Lisbon');
  expect([r.startDateKey, r.endDateKey]).toEqual([20260603, 20260604]);
});
it('timed faz bucketing no fuso ativo', () => {
  const r = mapGoogleEvent({ start:{dateTime:'2026-03-29T02:30:00+01:00', timeZone:'Europe/Berlin'}, ... }, 'c', 'Europe/Lisbon');
  expect(r.startDateKey).toBe(20260329);
});
```
- [x] **Step 2: Run fail.**
- [x] **Step 3: Implement** mapper com `Intl.DateTimeFormat`/`date-fns-tz` (ou `Temporal` se disponível); all-day data pura, timed convertido para `tz`.
- [x] **Step 4: Run pass** + lint.
- [x] **Step 5: Commit** — `git commit -m "feat(calendar): add google event mapper with timezone handling"`

---

### Task 8: API client (list + calendarList)

**Files:**
- Create: `src/services/google-calendar/api.ts`
- Test: `src/services/google-calendar/api.test.ts`

**Interfaces:**
- Consumes: `ensureValidAccessToken()` (Task 3).
- Produces:
  - `listCalendarList(): Promise<GoogleCalendarListEntry[]>`
  - `listEventsFull(calendarId: string, timeMin: string, timeMax: string): Promise<{ items: GoogleEvent[]; nextSyncToken: string }>`
  - `listEventsIncremental(calendarId: string, syncToken: string): Promise<{ items: GoogleEvent[]; nextSyncToken: string }>`
  - `listEventsRange(calendarId: string, timeMin: string, timeMax: string): Promise<GoogleEvent[]>`

- [ ] **Step 1: Write failing tests** — mock fetch; incremental trata `410` (lança `SyncTokenExpired`); paginação (`nextPageToken`) acumula.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** `api.ts` com headers `Authorization: Bearer`, `singleEvents=true`, `orderBy=startTime` no full.
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): add google calendar api client"`

---

### Task 9: Serviço de pull (full + incremental + dedupe)

**Files:**
- Modify: `src/hooks/event-bus.ts` (add `'calendar:changed'` a `EventName`)
- Create: `src/services/google-calendar/sync.service.ts`
- Test: `src/services/google-calendar/sync.service.test.ts`

**Interfaces:**
- Consumes: `api.ts`, `calendar-events.repo`, `calendar-meta.repo`, `calendar-sync-state.repo`, `task-event-links.repo`.
- Produces:
  - `pullCalendars(db, deps): Promise<void>` — full/incremental por calendário, upsert, cancelled→delete, `410`→resync, `markOwnedByJarvis` para ids em links, emite `calendar:changed`.
  - `ensureMonthCovered(db, year, month, deps): Promise<void>` — on-demand fora da janela.

- [ ] **Step 1: Write failing tests** — 2.ª sync incremental não duplica; evento com link fica `ownedByJarvis=1`; `410` limpa e refaz; `ensureMonthCovered` faz range fetch.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** `sync.service.ts` + event-bus.
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): add pull sync service with dedupe"`

---

### Task 10: Repos de meta/sync-state/links/fila + hooks de leitura

**Files:**
- Create: `src/repositories/calendar-meta.repo.ts`
- Create: `src/repositories/calendar-sync-state.repo.ts`
- Create: `src/repositories/task-event-links.repo.ts`
- Create: `src/repositories/calendar-push-queue.repo.ts`
- Create: `src/hooks/use-calendar-events.ts`
- Create: `src/hooks/use-google-calendars.ts`
- Modify: `src/hooks/index.ts`, `src/repositories/index.ts`
- Test: `src/repositories/calendar-meta.repo.test.ts` (+ links/fila no mesmo ficheiro de teste)

**Interfaces:**
- Produces:
  - `upsertMeta(db, entries)`, `listMeta(db)`, `setEnabled(db, calendarId, enabled)`
  - `getSyncState(db, calendarId)`, `saveSyncState(db, calendarId, token, window)`
  - `getLink(db, taskId)`, `upsertLink(db, link)`, `deleteLink(db, taskId)`
  - `enqueuePush(db, entry)`, `nextPendingPushes(db)`, `markPushDone/Error`
  - `useCalendarEventsForMonth(y, m)`, `useCalendarEventsForDate(key)`, `useGoogleCalendars()`

- [ ] **Step 1: Write failing tests** — meta upsert/list; fila FIFO; link único por taskId.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** repos + hooks (`useQuery(..., ['calendar:changed'])`).
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): add metadata, links, queue repos and read hooks"`

---

### Task 11: Overlay na Agenda + i18n

**Files:**
- Create: `src/components/calendar/EventRow.tsx`
- Modify: `src/app/(tabs)/agenda.tsx` (dots duplos, secção "Eventos do Google", sub-secção no modal, on-demand `ensureMonthCovered`)
- Modify: `src/i18n/pt.json`, `src/i18n/en.json`
- Test: `src/components/calendar/EventRow.test.tsx`

**Interfaces:**
- Consumes: `useCalendarEventsForMonth/Date`, `CalendarEventDTO`.
- Produces: `<EventRow event={CalendarEventDTO} />` read-only (cor do calendário, título, hora/todo-o-dia).

- [ ] **Step 1: Write failing test** — `EventRow` mostra "Todo o dia" quando `allDay`; mostra `HH:mm` quando timed.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** component + integração na Agenda (não alterar `TaskRow`; usar `markedDates[date].dots`); keys i18n.
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(agenda): overlay google calendar events"`

---

### Task 12: Settings — ligação, calendários e timezone

**Files:**
- Create: `src/hooks/use-calendar-connection.ts`
- Modify: `src/app/settings.tsx` (secções "Calendário Google" e "Fuso horário")
- Modify: `src/i18n/pt.json`, `src/i18n/en.json`
- Test: `src/hooks/use-calendar-connection.test.ts`

**Interfaces:**
- Produces: `useCalendarConnection(): { connected: boolean; email: string | null; connect: () => Promise<void>; disconnect: () => Promise<void>; syncNow: () => Promise<void> }`

- [ ] **Step 1: Write failing test** — `connect` chama sign-in+exchange e liga; `disconnect` limpa tokens.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** hook + UI (toggles por calendário via `useGoogleCalendars`, seletor Lisboa/Berlin via `useActiveTimezone`).
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(settings): add google calendar connection and timezone"`

---

### Task 13: query de tarefas elegíveis + push (mapper Task→Event + api)

**Files:**
- Modify: `src/repositories/tasks.repo.ts` (add `listEligibleForCalendar(db, todayKey)`)
- Modify: `src/services/google-calendar/api.ts` (add `insertEvent`, `patchEvent`, `deleteEvent`)
- Modify: `src/services/google-calendar/mapper.ts` (add `mapTaskToGoogleEvent(task, tz)`)
- Test: `src/repositories/tasks.repo.test.ts`, `src/services/google-calendar/mapper.test.ts`

**Interfaces:**
- Produces:
  - `listEligibleForCalendar(db, todayKey): Promise<TaskDTO[]>` — `dueDate>=today`, `status='todo'`, projeto default/Inbox (exclui shopping).
  - `insertEvent(calendarId, body)`, `patchEvent(calendarId, eventId, body)`, `deleteEvent(calendarId, eventId)`
  - `mapTaskToGoogleEvent(task, tz): GoogleEventBody` — all-day se `dueTime==null`, senão timed (+1h), `timeZone=tz`.

- [ ] **Step 1: Write failing tests** — elegíveis exclui shopping/concluídas/sem data; mapper all-day vs timed (end +1h).
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): add eligible tasks query and event push mapping"`

---

### Task 14: Reconciliação + fila + backfill C2

**Files:**
- Modify: `src/services/google-calendar/sync.service.ts` (add `reconcileTasks`, `flushPushQueue`, `backfillC2`)
- Test: `src/services/google-calendar/sync.service.test.ts`

**Interfaces:**
- Consumes: `listEligibleForCalendar`, `task-event-links.repo`, `calendar-push-queue.repo`, api push.
- Produces:
  - `reconcileTasks(db, deps): Promise<void>` — cria/atualiza links; tarefas eliminadas/sem data → enqueue `delete`; idempotente.
  - `flushPushQueue(db, deps): Promise<void>` — processa FIFO; 404 em patch → limpar link e recriar.
  - `backfillC2(db, deps): Promise<void>` — empurra elegíveis sem link (uma vez no connect).

- [ ] **Step 1: Write failing tests** — create→insert+link; update→patch; delete offline→fila→delete na reconnect; 404 patch→limpar+recriar; execução repetida não duplica.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** reconciliação/fila/backfill; emitir `calendar:changed`.
- [ ] **Step 4: Run pass** + lint.
- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): add task reconciliation, push queue and backfill"`

---

### Task 15: Disparo de sync + banners + validação final

**Files:**
- Create: `src/state/calendar-sync.context.tsx` (AppState foreground + `tasks:changed` → `reconcileTasks`/`flushPushQueue`/`pullCalendars`)
- Modify: `src/app/_layout.tsx` (montar provider)
- Modify: `src/app/(tabs)/agenda.tsx` (banner sync/erro/offline)
- Modify: `src/i18n/pt.json`, `src/i18n/en.json`
- Test: `src/state/calendar-sync.context.test.tsx`

**Interfaces:**
- Produces: `<CalendarSyncProvider>` que corre sync no arranque/foreground e quando `tasks:changed`; expõe `lastSyncedAt`, `status: 'idle'|'syncing'|'error'|'offline'`.

- [ ] **Step 1: Write failing test** — `invalid_grant` → `status='error'` + tokens limpos; foreground dispara pull.
- [ ] **Step 2: Run fail.**
- [ ] **Step 3: Implement** provider + banners + keys i18n.
- [ ] **Step 4: Run pass**; `npm run lint` (0 erros); `npm test` (suite verde).
- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): wire background sync and status banners"`

---

## Self-Review (checklist executado)

- **Spec coverage:** auth (1-3), schema (4-6,10), pull (8-9), overlay (11), settings (12), push (13-14), sync/banners (15). Todos os goals/non-goals do spec têm task. ✔
- **Step scan:** cada step tem um resultado verificável; sem "TBD"/"handle edge cases". ✔
- **Type consistency:** `CalendarEventInput`/`CalendarEventDTO`/`GoogleTokens`/`GoogleEvent` usados de forma consistente entre tasks. ✔
- **Review Focus:** os 5 riscos têm teste na task dona (7, 7, 9, 14, 15). ✔
- **Proportion:** plano ≈ spec; sem transcrição de corpos de código. ✔
