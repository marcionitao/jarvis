// src/lib/calendar-theme.ts
// Tema partilhado do react-native-calendars.
// O calendário usa `card` — no dark mode é um tom acima do `background` da app.

import type { CalendarProps } from 'react-native-calendars';
import type { Theme as AppTheme } from '@/styles/theme';

export function buildCalendarTheme(colors: AppTheme): CalendarProps['theme'] {
  return {
    backgroundColor: colors.card,
    calendarBackground: colors.card,
    textSectionTitleColor: colors.mutedForeground,
    textSectionTitleDisabledColor: colors.border,
    dayTextColor: colors.foreground,
    textDisabledColor: colors.mutedForeground,
    textInactiveColor: colors.mutedForeground,
    todayTextColor: colors.primary,
    todayBackgroundColor: colors.muted,
    selectedDayBackgroundColor: colors.primary,
    selectedDayTextColor: '#ffffff',
    dotColor: colors.primary,
    selectedDotColor: '#ffffff',
    arrowColor: colors.primary,
    disabledArrowColor: colors.border,
    monthTextColor: colors.foreground,
    textDayFontWeight: '400',
    textMonthFontWeight: '600',
    textDayHeaderFontWeight: '500',
  };
}
