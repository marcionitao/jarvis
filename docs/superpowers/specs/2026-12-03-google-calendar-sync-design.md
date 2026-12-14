# Design — Sincronização Google Calendar (Opção A)

> Data: 2026-12-03 (rev. 2 — após builder check)
> Estado: Rascunho para aprovação
> Âmbito: ler eventos/feriados/aniversários do Google Calendar no Jarvis e enviar
> tarefas com data do Jarvis como eventos no Google. Eventos externos são read-only.
> Auth via Google Sign-In nativo + backend mínimo para troca de tokens (B1).

---

## 1. Intent e porquê

O utilizador quer uma única vista de agenda no Jarvis que junte tarefas locais,
eventos do Google Calendar, feriados nacionais (Portugal) e aniversários; e quer
que uma tarefa com data criada no Jarvis apareça como evento no Google Calendar.
Não quer (v1) editar eventos externos no Jarvis.

Sucesso = abrir a Agenda e ver tudo o que o Google mostra (eventos, feriados,
aniversários) a par das tarefas; e criar uma tarefa com data e vê-la no Google.

## 2. Goals / Non-goals / Anti-goals

**Goals**
- Ligar/desligar conta Google a partir de Definições, com tokens persistentes.
- Ler calendários escolhidos + feriados PT + aniversários, com sync incremental.
- Mostrar esses eventos na Agenda como camada read-only (distinta das tarefas).
- Empurrar tarefas Jarvis com data para o Google (criar/atualizar/eliminar).
- Funcionar offline: app 100% utilizável sem Google ligado.

**Non-goals (v1)**
- Google Tasks API (API separada).
- Editar eventos externos no Jarvis (seria Opção B).
- Push notifications em tempo real do Google (webhooks).
- Multi-conta Google, iOS, sync cloud de tarefas.
- Sincronizar histórico infinito (janela fixa + on-demand por mês visível).
- Push de recorrência (`recurrenceRule`): tarefa recorrente gera **um** evento.

**Anti-goals**
- Eventos externos na tabela `tasks` (poluir Hoje/Pesquisa/Etiquetas/Shopping).
- App dependente de rede para arrancar/usar.
- Bloquear a UI à espera do Google.
- Duplicar eventos ou perder tarefas por falhas de mapeamento.
- Segredos (client_secret) dentro do APK.

## 3. Constraints (do projeto atual)

- Offline-first: SQLite + Drizzle é a fonte de verdade local; nova cache de eventos.
- Sem segredos no app (regra do `AGENTS.md`) → **backend mínimo** para OAuth (B1).
- Padrões: `useQuery`/`useMutation` + `eventBus`; repos devolvem DTOs; migrações
  Drizzle registadas em `migrations.ts`; `dueDate` YYYYMMDD; `dueTime` 0..1439.
- Android-only; **development build** obrigatório (Google Sign-In nativo + secure-store).
- `react-native-calendars` na Agenda; dev build já usado (notificações).

## 4. Abordagens consideradas

| Opção | Descrição | Trade-off | Decisão |
|-------|-----------|-----------|---------|
| A | Leitura total + escrita só das tarefas Jarvis; eventos externos read-only | Simples, seguro | **Escolhida** |
| B | Bidirecional completo | Conflitos, deletions, ACL; muito trabalho | Rejeitada (v1) |
| C | Só Google Tasks | Não mostra eventos/feriados/aniversários | Rejeitada |

Sub-decisões confirmadas com o utilizador:
- **B1** — backend mínimo para troca de tokens (secret fora do app).
- **C2** — backfill apenas de tarefas futuras, por fazer, de projetos default/Inbox.
- **Timezone** — dois fusos suportados: `Europe/Lisbon` e `Europe/Berlin` (ver §5.9).

## 5. Arquitetura da solução

```
Google Calendar API v3 ──(pull incremental)──► calendar_events (SQLite)
        ▲                                              │
        │ (push: reconciliação)                        ▼
   task_event_links ◄── tasks (repo)          Agenda overlay (read-only)
        ▲
   calendar_push_queue (fila de ops)
        │
 Google Sign-In nativo ──serverAuthCode──► Backend mínimo (troca/refresh) ──► tokens (secure-store)
```

### 5.1 Autenticação (B1)

- **Sign-in:** `@react-native-google-signin/google-signin` (ou `react-native-nitro-google-signin`),
  via config plugin + **development build**. Pede scopes
  `https://www.googleapis.com/auth/calendar.readonly` +
  `https://www.googleapis.com/auth/calendar.events` e `serverAuthCode`
  (configurar `webClientId`). Detalhes finos de flags ficam para o builder (§11).
- **Backend mínimo (novo componente):** uma função serverless (recomendo
  **Cloudflare Worker**, tier gratuito) com 2 endpoints stateless:
  - `POST /auth/google/exchange` `{ serverAuthCode }` → `{ accessToken, refreshToken, expiresAt, email }`
  - `POST /auth/google/refresh` `{ refreshToken }` → `{ accessToken, expiresAt }`
  O `client_id`/`client_secret` ficam em variáveis de ambiente do Worker, nunca no app.
  Sem base de dados, sem contas de utilizador.
- **Tokens:** guardados em `expo-secure-store` (JSON). Nunca logados. Renovação
  chamando `/refresh` quando `expiresAt` expira. `invalid_grant` → limpar + banner reconectar.
- **Desligar conta:** apagar tokens do secure-store; opcionalmente limpar cache
  (com confirmação).
- Segurança: refresh token viaja só por HTTPS para o próprio backend; backend não persiste nada.

### 5.2 Modelo de dados (novas tabelas — migração `0003_*`)

**calendar_events** (cache read-only)
| Coluna | Tipo | Nota |
|--------|------|------|
| id | text PK (ULID) | local |
| googleId | text not null | id Google |
| calendarId | text not null | origem |
| summary | text | título |
| description | text | |
| location | text | |
| startAt | integer | epoch ms (timed) |
| endAt | integer | epoch ms (timed) |
| allDay | integer(bool) | |
| startDateKey | integer | YYYYMMDD no fuso ativo |
| endDateKey | integer | YYYYMMDD (exclusivo p/ all-day) |
| timeZone | text | fuso original do evento |
| recurringEventId | text | instância de recorrência |
| status | text | confirmed/tentative/cancelled |
| ownedByJarvis | integer(bool) | 1 se tem link em task_event_links → **não** mostrar no overlay |
| etag | text | |
| updatedAt | integer | |
| unique(googleId, calendarId) | | upsert idempotente |

**calendar_meta** (lista de calendários p/ Definições, offline)
| Coluna | Tipo |
|--------|------|
| calendarId | text PK |
| summary | text |
| color | text |
| primary | integer(bool) |
| timeZone | text |
| accessRole | text |
| enabled | integer(bool) |
| special | text ('holidays'/'birthdays'/null) → auto-ativo |

**calendar_sync_state** (por calendário)
| Coluna | Tipo |
|--------|------|
| calendarId | text PK |
| syncToken | text |
| lastSyncedAt | integer |
| windowStart | integer |
| windowEnd | integer |

**task_event_links**
| Coluna | Tipo |
|--------|------|
| taskId | text PK (sem FK cascade — ver §5.10) |
| googleEventId | text not null |
| calendarId | text not null |
| etag | text |
| syncState | text ('synced'/'error') |
| lastPushedAt | integer |
| lastError | text |

**calendar_push_queue** (fila de operações; sobrevive à eliminação da tarefa)
| Coluna | Tipo |
|--------|------|
| id | text PK (ULID) |
| taskId | text |
| op | text ('create'/'update'/'delete') |
| payload | text (json do task relevante) |
| createdAt | integer |
| attempts | integer |
| lastError | text |

> `users.timezone` (já existe) passa a guardar o **fuso ativo** ('Europe/Lisbon' |
> 'Europe/Berlin'), editável em Definições.

### 5.3 Pull (Google → Jarvis)

- Disparo: foreground (AppState), abertura da Agenda, botão "Sincronizar".
- Por calendário `enabled`:
  1. Access token válido (refresh via backend se preciso).
  2. Sem `syncToken` → full sync (`timeMin=now−1 mês`, `timeMax=now+12 meses`,
     `singleEvents=true`, `orderBy=startTime`), paginar.
  3. Com `syncToken` → incremental, paginar até `nextSyncToken`.
  4. Upsert por `(googleId, calendarId)`; `status='cancelled'` → delete.
  5. Se `googleEventId` existe em `task_event_links` → `ownedByJarvis=1`
     (**dedupe**: não aparece no overlay, só como tarefa).
  6. `410 Gone` → apagar eventos do calendário + full sync.
  7. Guardar `nextSyncToken` + `lastSyncedAt`; atualizar `calendar_meta`.
- Feriados PT (`pt.portuguese#holiday@group.v.calendar.google.com`) e aniversários
  (`addressbook#contacts@group.v.calendar.google.com`): detetados em `calendarList`,
  `special` marcado, **ativos por defeito**.
- **Fora da janela:** ao abrir um mês do calendário fora de [windowStart, windowEnd],
  fazer um `events.list` desse mês (timeMin/timeMax, sem `syncToken`) e cachear.
- Emitir `calendar:changed`.

### 5.4 Push (Jarvis → Google) — reconciliação + fila

- **Não** é hook-level: `useQuickAdd` cria via repo (não passa em `useCreateTask`).
  Usa-se **reconciliação** disparada por `tasks:changed` + foreground:
  comparar tarefas elegíveis com `task_event_links` e gerar operações.
- Elegível (C2): `dueDate != null` **e** `status='todo'` **e** projeto `default`/Inbox
  (exclui `shopping`). No primeiro connect, **backfill** só destas.
- Regras:
  - create/update: `events.insert` ou `events.patch` no calendário primário.
    All-day se `dueTime === null`; timed se tem `dueTime` (end = +1h por defeito).
  - delete (tarefa eliminada, ou ficou sem data, ou passou a shopping): enfileirar
    `op='delete'` em `calendar_push_queue` (não depende da task existir) → `events.delete`.
  - concluir (`status='done'`): **não** elimina o evento (preserva histórico).
- Idempotência: link por `taskId`; nunca inserir duas vezes.
- Falha de rede: op fica na fila com `attempts`/`lastError`; flush no próximo foreground.
- **Jarvis autoritativo:** se `patch` devolver 404 (evento apagado no Google), limpar
  link e recriar; edições feitas no Google a eventos do Jarvis são sobrescritas no
  próximo update da tarefa.
- Recorrência: gera evento único (v1).

### 5.5 UI

**Agenda (`src/app/(tabs)/agenda.tsx`)**
- `markedDates`: ponto de tarefas (`colors.primary`) + ponto de eventos externos
  (cor distinta). Dias com ambos mostram 2 pontos (usar `markedDates[date].dots`).
- Secção **"Eventos do Google"** abaixo da lista de tarefas, agrupada por dia,
  read-only (ícone `calendar-outline` + cor do calendário, título, hora/todo-o-dia).
- Modal do dia: sub-secção de eventos read-only separada das tarefas (`TaskRow`).
- Multi-dia: ponto em cada dia; lista do mês mostra no dia de início; modal mostra
  os que sobrepõem o dia.
- Estado de sync: "Sincronizado há X" / erro com "Tentar novamente"; offline → cache.

**Definições (`src/app/settings.tsx`)**
- Secção "Calendário Google": ligar/desligar, email, "Sincronizar agora",
  lista de calendários com toggles (`calendar_meta.enabled`).
- Secção "Fuso horário": seleção `Europe/Lisbon` / `Europe/Berlin` (grava `users.timezone`).

**Hooks novos**
- `useCalendarEventsForMonth(year, month)` / `useCalendarEventsForDate(date)` →
  `useQuery(..., ['calendar:changed'])`.
- `useCalendarConnection()` → ligado/email/ligar/desligar.
- `useGoogleCalendars()` → `calendar_meta` + enabled.
- `useActiveTimezone()` / `useSetTimezone()`.

**Repos novos**
- `calendar-events.repo.ts`, `calendar-meta.repo.ts`, `calendar-sync-state.repo.ts`,
  `task-event-links.repo.ts`, `calendar-push-queue.repo.ts`.

**Serviços novos**
- `src/services/google-calendar/oauth.ts` — sign-in nativo + chamadas ao backend + secure-store.
- `src/services/google-calendar/api.ts` — `events.list/insert/patch/delete`, `calendarList`.
- `src/services/google-calendar/sync.service.ts` — pull + reconciliação/flush.
- `src/services/google-calendar/mapper.ts` — Event↔cache, Task↔Event, timezone.

### 5.6 EventBus / invalidação
- Novo `calendar:changed` (estender `EventName`). Pull e push emitem-no.
- Push de tarefa continua a emitir `tasks:changed`.

### 5.7 i18n
`calendar.connect`, `calendar.disconnect`, `calendar.syncNow`, `calendar.syncedAt`,
`calendar.events`, `calendar.allDay`, `calendar.offline`, `calendar.reconnect`,
`calendar.error.*`, `settings.timezone`, `timezone.lisbon`, `timezone.berlin`.

### 5.8 Mapeamento de datas (regras)
- Tarefa → evento: all-day `{start:{date}, end:{date+1}}` (end exclusivo); timed
  `{start:{dateTime, timeZone}, end:{dateTime+1h, timeZone}}` com fuso ativo.
- Evento → cache: `startDateKey/endDateKey` calculados no **fuso ativo** para timed;
  all-day usa a data pura do Google (sem conversão). Guardar `timeZone` original.
- Fim de all-day do Google é **exclusivo** (evento de 1 dia em 3 → end 4): `endDateKey`
  guardado como exclusivo; UI trata corretamente.

### 5.9 Timezone (Lisboa / Alemanha)
- Fonte de verdade: `users.timezone`, selecionável entre `Europe/Lisbon` e
  `Europe/Berlin` (um ativo de cada vez).
- Usado para: push de timed tasks, cálculo de `startDateKey/endDateKey`, formatação
  de horas na Agenda.
- Cada evento preserva o `timeZone` original; a hora mostrada é convertida para o
  fuso ativo (evita surpresas de 1h entre Lisboa e Berlim, incl. DST).

### 5.10 Integridade / deletions offline
- `task_event_links.taskId` **sem** FK cascade (evita perder a única pista do evento
  ao apagar a tarefa). As deletions vão para `calendar_push_queue` (tombstone),
  que sobrevive à tarefa; o flush faz `events.delete` e limpa o link.
- Se a task for apagada e re-criada com novo id, é um novo evento (idempotência por taskId).

## 6. Fases de implementação

| Fase | Entregável | Aceitação |
|------|-----------|-----------|
| 0 | Backend mínimo (`exchange`+`refresh`) deployado; dev build com Google Sign-In | Troca devolve tokens; refresh devolve access token |
| 1 | Sign-in nativo + secure-store + secção Definições (ligar/desligar/sync) + fuso | Email visível; tokens persistem; desligar limpa |
| 2 | Pull full+incremental → `calendar_events`/`calendar_meta` + repos + hooks + migração | 2.ª sync não duplica; `410` recupera; feriados/aniversários ativos |
| 3 | Overlay na Agenda (dots duplos + secções + modal) + i18n | Feriados/aniversários/eventos visíveis; offline mostra cache |
| 4 | Push por reconciliação + `task_event_links` + `calendar_push_queue` + backfill C2 | Criar/editar/eliminar reflete no Google; sem duplicados; offline→flush |
| 5 | Polish: seleção calendários, banners, testes | Suite verde; lint 0 erros |

## 7. Dependências

- App: `@react-native-google-signin/google-signin` (config plugin), `expo-secure-store`.
- Backend: Cloudflare Worker (ou equivalente) com `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`.
- **Development build** obrigatório (`eas build`); não basta `eas update` nesta feature.

## 8. Testes

- Unit (sem rede): `mapper.ts` (all-day/timed, YYYYMMDD, DST Lisboa↔Berlim, end exclusivo);
  reconciliação (diff tasks↔links); fila (create/update/delete, retry); dedupe (ownedByJarvis).
- Repo: `calendar_events` (list mês/dia, upsert único, delete por cancelled),
  `calendar_meta`, `task_event_links`, `calendar_push_queue` (SQLite em memória).
- API: mock de `fetch` para list/insert/patch/delete e para o backend (exchange/refresh).
- Manual: feriados PT visíveis; criar/editar/eliminar tarefa reflete no Google; modo avião→cache+flush.

## 9. Riscos e mitigação

| Risco | Mitigação |
|-------|-----------|
| Novo backend = operação extra | Worker stateless, 2 endpoints, tier gratuito; documentar deploy |
| Google Sign-In nativo + Credential Manager | Seguir guia Expo; dev build; validar na Fase 0 |
| Sem push em tempo real | Polling foreground + "Sincronizar agora" + "há X" |
| Duplicar eventos | `ownedByJarvis` + upsert único + link idempotente |
| Deletion offline | `calendar_push_queue` (tombstone), sem FK cascade no link |
| Timezone Lisboa↔Berlim / DST | `users.timezone` ativo + testes de DST; guardar fuso original |
| Fora da janela | On-demand por mês visível (sem tocar no syncToken) |
| Refresh token Testing = 7 dias | Tratar `invalid_grant` → banner reconectar; produção = verificação |
| Poluir tarefas | Eventos em tabela própria; overlay na Agenda |

## 10. Decisões tomadas (corrigíveis)

1. **B1** backend mínimo (secret fora do app).
2. **C2** backfill: futuras, por fazer, default/Inbox.
3. Timezone: um ativo (`Europe/Lisbon` | `Europe/Berlin`), usado p/ push e bucketing.
4. Dedupe via `ownedByJarvis` (eventos do Jarvis não aparecem no overlay).
5. Jarvis autoritativo; `patch` 404 → limpar link e recriar.
6. Push por reconciliação + `calendar_push_queue`; não hook-level.
7. `task_event_links` sem FK cascade; deletions por tombstone.
8. Multi-dia: ponto em cada dia; lista no dia de início; modal por sobreposição.
9. Janela −1/+12 + on-demand do mês visível.
10. `calendar_meta` para nome/cor/primary/special; feriados/aniversários ativos por defeito;
    desativar = esconder (mantém cache); desligar = limpar.
11. Recorrência (push) fora de v1 → evento único.
12. `invalid_grant` → limpar tokens + banner reconectar.

## 11. O que fica para o builder

- Flags exatas do Google Sign-In (`webClientId`, `offlineAccess`, `serverAuthCode`).
- Estrutura/nomes dos módulos e funções `src/services/google-calendar/*`.
- Componentes visuais do overlay (reutilizar `Text`/`Icon`).
- Estratégia de retry/backoff da fila e do refresh.
- Trigger exato do polling (AppState vs abertura da Agenda).
- Formato do `payload` da fila e limpeza de eventos antigos fora da janela.
- Escolha concreta do provider serverless (Worker vs outro) e do deploy.

## 12. Resoluções da revisão (builder check) — rastreabilidade

| # | Questão | Resolução |
|---|---------|-----------|
| 1 | Dedupe de eventos criados pelo Jarvis | `ownedByJarvis` no pull; excluídos do overlay (§5.3/5.10) |
| 1b | Evento do Jarvis editado/apagado no Google | Jarvis autoritativo; 404→limpar link e recriar (§5.4) |
| 2 | Backfill no 1.º connect | C2: futuras, todo, default/Inbox (§5.4) |
| 3 | Push vs Quick Add (bypass do hook) | Reconciliação ao `tasks:changed`, não nos hooks (§5.4) |
| 4 | Delete offline após cascade | Link sem FK cascade + `calendar_push_queue` (§5.10) |
| 5 | Timezone autoritativo | `users.timezone` ativo (Lisboa/Berlin) (§5.9) |
| 6 | Eventos multi-dia | Ponto em cada dia; lista no início; modal por sobreposição (§5.5) |
| 7 | Client OAuth compatível | Google Sign-In nativo + backend B1 (§5.1) |
| 8 | Fora da janela | On-demand por mês visível (§5.3) |
| 9 | Fonte/defaults de calendários | `calendar_meta`; holidays/birthdays ativos; disable=hide (§5.2/5.5) |
| 10 | Push de recorrência | Fora de v1; evento único (§5.4) |
| 11 | Vida do refresh token / invalid_grant | Banner reconectar + limpar; Testing=7 dias (§5.1/9) |
