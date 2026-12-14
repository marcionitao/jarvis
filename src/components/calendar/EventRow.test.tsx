// @vitest-environment happy-dom
// src/components/calendar/EventRow.test.tsx
// Task 11 (Google Calendar Sync §28): linha read-only do overlay da Agenda.

import { describe, it, expect, afterEach, vi } from 'vitest';

// @ts-expect-error — react-native-web não publica declarações de tipos
vi.mock('react-native', async () => await import('react-native-web'));

vi.mock('@/state/theme.store', () => ({
  useTheme: () => ({
    colors: {
      primary: '#0079bf',
      foreground: '#111111',
      mutedForeground: '#666666',
      card: '#ffffff',
      border: '#eeeeee',
    },
  }),
}));

const dict: Record<string, string> = {
  'calendar.allDay': 'Todo o dia',
};

vi.mock('@/state/i18n.context', () => ({
  useI18n: () => ({
    locale: 'pt',
    setLocale: () => {},
    t: (key: string) => dict[key] ?? key,
  }),
}));

import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EventRow } from './EventRow';
import type { CalendarEventDTO } from '@/repositories/calendar-events.repo';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

function event(overrides: Partial<CalendarEventDTO> = {}): CalendarEventDTO {
  return {
    id: 'id-1',
    googleId: 'evt-1',
    calendarId: 'primary',
    summary: 'Reunião de equipa',
    description: null,
    location: null,
    startAt: null,
    endAt: null,
    allDay: true,
    startDateKey: 20260603,
    endDateKey: 20260604,
    timeZone: 'Europe/Lisbon',
    recurringEventId: null,
    status: 'confirmed',
    ownedByJarvis: false,
    etag: null,
    updatedAt: 1000,
    ...overrides,
  };
}

function render(ui: React.ReactElement): string {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root?.render(ui));
  return container.textContent ?? '';
}

describe('EventRow', () => {
  it('mostra o título do evento', () => {
    expect(render(<EventRow event={event()} />)).toContain('Reunião de equipa');
  });

  it('mostra "Todo o dia" quando allDay', () => {
    expect(render(<EventRow event={event()} />)).toContain('Todo o dia');
  });

  it('mostra HH:mm quando timed', () => {
    const startAt = new Date(2026, 5, 3, 10, 0).getTime();
    const text = render(
      <EventRow event={event({ allDay: false, startAt, endAt: startAt + 3_600_000 })} />,
    );
    expect(text).toContain('10:00');
    expect(text).not.toContain('Todo o dia');
  });
});
