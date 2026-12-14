// src/app/(tabs)/agenda.tsx
// Tela de calendário mensal para visualizar tarefas por data.

import { Icon } from '@/components/ui/icon';
import { Text as RNText } from '@/components/ui/text';
import { TaskRow } from '@/components/tasks/TaskRow';
import type { TaskProjectInfo } from '@/components/tasks/TaskRow';
import { EventRow } from '@/components/calendar/EventRow';
import { useCalendarEventsForDate, useCalendarEventsForMonth, useGoogleCalendars } from '@/hooks';
import { useDB } from '@/state/db.context';
import { ensureMonthCovered } from '@/services/google-calendar/sync.service';
import { useCalendarSync } from '@/state/calendar-sync.context';
import { formatDate } from '@/lib/format/date';
import { toDateKey } from '@/repositories/tasks.repo';
import { useTasksForDate } from '@/hooks/use-tasks-for-date';
import { useTasksForMonth } from '@/hooks/use-tasks-for-month';
import { useI18n } from '@/state/i18n.context';
import { useTheme } from '@/state/theme.store';
import { buildCalendarTheme } from '@/lib/calendar-theme';
import { useEffect, useState, useMemo } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { Calendar } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AgendaScreen() {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { status: syncStatus, lastSyncedAt, syncNow } = useCalendarSync();
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [visibleMonth, setVisibleMonth] = useState<Date>(new Date());
  const [isLoading, setIsLoading] = useState(false);

  const { data: tasksForDate, isLoading: isLoadingTasks, error } = useTasksForDate(
    selectedDate ?? new Date()
  );

  // Fetch tasks for the visible month to mark days with dots
  const monthYear = visibleMonth.getFullYear();
  const monthMonth = visibleMonth.getMonth() + 1; // 1-indexed
  const { data: tasksForMonth } = useTasksForMonth(monthYear, monthMonth);

  // Overlay Google Calendar (read-only): mês visível + dia selecionado.
  const { db } = useDB();
  const { data: monthEvents } = useCalendarEventsForMonth(monthYear, monthMonth);
  const { data: calendars } = useGoogleCalendars();
  const selectedDateKey = selectedDate ? toDateKey(selectedDate) : null;
  const { data: dayEvents } = useCalendarEventsForDate(selectedDateKey);

  // On-demand fora da janela do full sync (não toca no syncToken).
  useEffect(() => {
    if (!db) return;
    void ensureMonthCovered(db, monthYear, monthMonth).catch(() => undefined);
  }, [db, monthYear, monthMonth]);

  const calendarColors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const calendar of calendars ?? []) {
      if (calendar.color) map[calendar.calendarId] = calendar.color;
    }
    return map;
  }, [calendars]);

  // Build markedDates from tasks (dot primário) + eventos Google (dot do calendário)
  const markedDates = useMemo(() => {
    const marks: Record<string, { dots: Array<{ color: string }> }> = {};
    const ensureMark = (key: string) => {
      marks[key] ??= { dots: [] };
      return marks[key];
    };

    if (tasksForMonth) {
      for (const task of tasksForMonth) {
        if (task.dueDate) {
          const d = String(task.dueDate);
          // Convert YYYYMMDD to YYYY-MM-DD for react-native-calendars
          ensureMark(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`).dots.unshift({
            color: colors.primary,
          });
        }
      }
    }

    // `endDateKey` é exclusivo → expandir [start, end).
    for (const event of monthEvents ?? []) {
      const color = calendarColors[event.calendarId] ?? colors.mutedForeground;
      for (let key = event.startDateKey; key < event.endDateKey; key += 1) {
        const year = Math.floor(key / 10000);
        const month = Math.floor((key % 10000) / 100);
        const day = key % 100;
        const dateKey = toDateKey(new Date(year, month - 1, day));
        if (dateKey === key) {
          const d = String(key);
          ensureMark(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`).dots.push({ color });
        }
      }
    }

    return marks;
  }, [tasksForMonth, monthEvents, calendarColors, colors.primary, colors.mutedForeground]);

  const calendarTheme = useMemo(() => buildCalendarTheme(colors), [colors]);

  const handleDayPress = (day: { day: number; month: number; year: number }) => {
    const date = new Date(day.year, day.month - 1, day.day);
    setSelectedDate(date);
  };

  const onMonthChange = (month: number) => {
    // month is 0-indexed (Jan=0, Dec=11)
    setVisibleMonth(new Date(visibleMonth.getFullYear(), month, 1));
  };

  if (isLoading || isLoadingTasks) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View className="flex-1 items-center justify-center p-5">
          <RNText variant="caption" className="text-destructive">
            {t('common.error')}
          </RNText>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View className="flex-1 p-4">
        {/* Calendar Header with navigation */}
        <View className="flex-row items-center justify-between pb-4">
          <Pressable
            onPress={() => {
              const prevMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
              setVisibleMonth(prevMonth);
            }}
            className="p-2"
          >
            <Icon name="chevron-back" size={24} color={colors.foreground} />
          </Pressable>

          <RNText variant="h2" className="flex-1 text-center">
            {t(`date.${visibleMonth.toLocaleString('default', { month: 'long' }) as keyof typeof t}`)} {visibleMonth.getFullYear()}
          </RNText>

          <Pressable
            onPress={() => {
              const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
              setVisibleMonth(nextMonth);
            }}
            className="p-2"
          >
            <Icon name="chevron-forward" size={24} color={colors.foreground} />
          </Pressable>
        </View>

        {/* Estado do sync Google Calendar (banners) */}
        {syncStatus !== 'idle' && (
          <View className="mb-3 flex-row items-center gap-2 rounded-md bg-card px-3 py-2">
            {syncStatus === 'syncing' ? (
              <ActivityIndicator size="small" color={colors.mutedForeground} />
            ) : (
              <Icon name="cloud-offline-outline" size={16} color={colors.mutedForeground} />
            )}
            <RNText variant="caption" className="flex-1 text-muted-foreground">
              {syncStatus === 'syncing'
                ? t('calendar.syncing')
                : syncStatus === 'offline'
                  ? t('calendar.offline')
                  : t('calendar.syncError')}
            </RNText>
            {syncStatus !== 'syncing' && (
              <Pressable onPress={() => void syncNow()}>
                <RNText variant="caption" style={{ color: colors.primary }}>
                  {t('calendar.retry')}
                </RNText>
              </Pressable>
            )}
          </View>
        )}
        {syncStatus === 'idle' && lastSyncedAt !== null && (
          <RNText variant="caption" className="mb-2 text-muted-foreground">
            {t('calendar.lastSynced', { time: formatDate(lastSyncedAt, locale, 'HH:mm') })}
          </RNText>
        )}

        {/* Calendar */}
        <Calendar
          key={colors.name}
          theme={calendarTheme}
          markedDates={markedDates}
          markingType="multi-dot"
          onDayPress={handleDayPress}
          onMonthChange={(dateData) => {
            // dateData is { year: number, month: number } (month is 1-indexed)
            setVisibleMonth(new Date(dateData.year, dateData.month - 1, 1));
          }}
          hideArrows={false}
          hideExtraDays={false}
          enableSwipeMonths={true}
        />

        {/* Tasks list for the month */}
        {tasksForMonth && tasksForMonth.length > 0 && (
          <View className="mt-6">
            <RNText variant="h3" className="mb-3">
              {t('agenda.monthTasks')}
            </RNText>
            <View className="space-y-3">
              {(() => {
                // Group tasks by date
                const grouped: Record<string, typeof tasksForMonth> = {};
                for (const task of tasksForMonth) {
                  const key = task.dueDate?.toString() ?? 'sem-data';
                  if (!grouped[key]) grouped[key] = [];
                  grouped[key].push(task);
                }
                return Object.entries(grouped).map(([dateKey, tasks]) => (
                  <View key={dateKey} className="space-y-2">
                    <RNText variant="caption" className="text-muted-foreground mb-1">
                      {(() => {
                        if (dateKey === 'sem-data') return t('agenda.noDate');
                        const d = dateKey.slice(6, 8);
                        const m = dateKey.slice(4, 6);
                        return `${d}/${m}`;
                      })()}
                    </RNText>
{tasks.map((task) => {
                        const project: TaskProjectInfo | null = task.projectName
                          ? { name: task.projectName, color: task.projectColor ?? '#888', icon: task.projectIcon ?? 'folder' }
                          : null;
                        return <TaskRow key={task.id} task={task} project={project} />;
                      })}
                  </View>
                ));
              })()}
            </View>
          </View>
        )}

        {/* Google Calendar events for the month (read-only overlay) */}
        {monthEvents && monthEvents.length > 0 && (
          <View className="mt-6">
            <RNText variant="h3" className="mb-3">
              {t('calendar.monthEvents')}
            </RNText>
            <View className="space-y-2">
              {monthEvents.map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  color={calendarColors[event.calendarId]}
                />
              ))}
            </View>
          </View>
        )}

        {/* Selected Date Tasks Modal/Panel */}
        {selectedDate && (
          <Modal
            visible={true}
            animationType="fade"
            presentationStyle="formSheet"
          >
            <View className="flex-1 items-center justify-center p-4 bg-background">
              <View className="w-full max-w-md bg-card rounded-lg shadow-lg p-6">
                <View className="flex-row items-center justify-between mb-4">
                  <RNText variant="h2">
                    {selectedDate.getDate()} de {t(`date.${selectedDate.toLocaleString('default', { month: 'long' }) as keyof typeof t}`)} {selectedDate.getFullYear()}
                  </RNText>
                  <Pressable onPress={() => setSelectedDate(null)}>
                    <Icon name="close" size={24} color={colors.mutedForeground} />
                  </Pressable>
                </View>

                {tasksForDate === null ? (
                  <RNText variant="body" className="text-muted-foreground">
                    {t('common.loading')}
                  </RNText>
                ) : tasksForDate.length === 0 ? (
                  <RNText variant="body" className="text-muted-foreground">
                    {t('agenda.noTasksForDate')}
                  </RNText>
                ) : (
                  <View className="space-y-2">
                    {tasksForDate.map((task) => {
                      const project: TaskProjectInfo | null = task.projectName
                        ? { name: task.projectName, color: task.projectColor ?? '#888', icon: task.projectIcon ?? 'folder' }
                        : null;
                      return <TaskRow key={task.id} task={task} project={project} />;
                    })}
                  </View>
                )}

                {dayEvents && dayEvents.length > 0 && (
                  <View className="mt-4 space-y-2">
                    <RNText variant="h3">{t('calendar.events')}</RNText>
                    {dayEvents.map((event) => (
                      <EventRow
                        key={event.id}
                        event={event}
                        color={calendarColors[event.calendarId]}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </Modal>
        )}
      </View>
    </SafeAreaView>
  );
}
