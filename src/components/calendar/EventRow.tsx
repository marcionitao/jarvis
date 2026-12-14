// src/components/calendar/EventRow.tsx
// Task 11 (Google Calendar Sync §28): linha read-only de um evento Google.
// Não é editável em v1 — só mostra cor do calendário, título e hora/dia inteiro.

import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/state/theme.store';
import { useI18n } from '@/state/i18n.context';
import { formatDate } from '@/lib/format/date';
import type { CalendarEventDTO } from '@/repositories/calendar-events.repo';

export interface EventRowProps {
  event: CalendarEventDTO;
  /** Cor do calendário (calendar_meta.color); cai para a cor primária. */
  color?: string;
}

export function EventRow({ event, color }: EventRowProps) {
  const { colors } = useTheme();
  const { locale, t } = useI18n();

  const timeLabel =
    event.allDay || event.startAt === null
      ? t('calendar.allDay')
      : formatDate(event.startAt, locale, 'HH:mm');

  return (
    <View className="flex-row items-center gap-2 rounded-md px-2 py-1.5">
      <View
        style={{
          width: 3,
          alignSelf: 'stretch',
          borderRadius: 2,
          backgroundColor: color ?? colors.primary,
        }}
      />
      <Text variant="body" className="flex-1" numberOfLines={1}>
        {event.summary?.trim() || t('calendar.noTitle')}
      </Text>
      <Text variant="caption" className="text-muted-foreground">
        {timeLabel}
      </Text>
    </View>
  );
}
