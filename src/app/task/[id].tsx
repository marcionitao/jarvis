// src/app/task/[id].tsx
// Edição mínima de tarefa: título, quadrante (Eisenhower), data e hora.

import { useEffect, useState } from 'react';
import {
  View,
  TextInput,
  Pressable,
  ScrollView,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { addDays, format } from 'date-fns';
import { Calendar } from 'react-native-calendars';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { QuadrantPicker } from '@/components/tasks/QuadrantPicker';
import { useTheme } from '@/state/theme.store';
import { useI18n } from '@/state/i18n.context';
import { useTask, useUpdateTask } from '@/hooks';
import type { Priority } from '@/lib/format/priority';
import { toDateKey, fromDateKey } from '@/repositories/tasks.repo';
import { cn } from '@/lib/cn';

type DatePick = 'none' | 'today' | 'tomorrow' | 'custom';

function minutesToLabel(minutes: number): string {
  const h = Math.floor(minutes / 60).toString().padStart(2, '0');
  const m = (minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function parseTime(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(\d{1,2}):?(\d{2})?$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2] ?? '0');
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export default function EditTaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { data: task, loading } = useTask(id ?? null);
  const updateTask = useUpdateTask();

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>(0);
  const [datePick, setDatePick] = useState<DatePick>('none');
  const [customDate, setCustomDate] = useState<Date | null>(null);
  const [showDateModal, setShowDateModal] = useState(false);
  const [timeText, setTimeText] = useState('');

  useEffect(() => {
    if (!task || initialized) return;
    setTitle(task.title);
    setPriority(task.priority as Priority);

    if (task.dueTime !== null) {
      setTimeText(minutesToLabel(task.dueTime));
    }

    if (task.dueDate) {
      const todayKey = toDateKey(new Date());
      const tomorrowKey = toDateKey(addDays(new Date(), 1));
      if (task.dueDate === todayKey) {
        setDatePick('today');
      } else if (task.dueDate === tomorrowKey) {
        setDatePick('tomorrow');
      } else {
        setDatePick('custom');
        setCustomDate(fromDateKey(task.dueDate));
      }
    }

    setInitialized(true);
  }, [task, initialized]);

  const resolveDueDate = (): number | null => {
    if (datePick === 'today') return toDateKey(new Date());
    if (datePick === 'tomorrow') return toDateKey(addDays(new Date(), 1));
    if (datePick === 'custom' && customDate) return toDateKey(customDate);
    return null;
  };

  const handleSave = async () => {
    if (!id || !title.trim()) return;
    const result = await updateTask.mutate(id, {
      title: title.trim(),
      priority,
      dueDate: resolveDueDate(),
      dueTime: parseTime(timeText),
    });
    if (result) router.back();
  };

  const dateOptions: { value: DatePick; label: string }[] = [
    { value: 'none', label: t('task.date.none') },
    { value: 'today', label: t('task.date.today') },
    { value: 'tomorrow', label: t('task.date.tomorrow') },
    { value: 'custom', label: t('task.date.pick') },
  ];

  if (loading && !task) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!task) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
        <View className="flex-1 items-center justify-center p-5">
          <Text variant="body" className="text-muted-foreground">{t('common.empty')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
        <Pressable
          onPress={() => router.back()}
          className="p-2 -ml-2"
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        >
          <Icon name="close-outline" size={26} color={colors.foreground} />
        </Pressable>
        <Text variant="h2">{t('task.edit.title')}</Text>
        <Pressable
          onPress={handleSave}
          disabled={!title.trim()}
          className={cn('p-2', !title.trim() && 'opacity-40')}
          accessibilityRole="button"
          accessibilityLabel={t('common.save')}
        >
          <Text variant="body" className="font-semibold text-primary">{t('common.save')}</Text>
        </Pressable>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="gap-5 p-5">
        {/* Título */}
        <View className="gap-2">
          <Text variant="caption" className="text-muted-foreground">{t('task.title')}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t('task.quickAdd.placeholder')}
            placeholderTextColor={colors.mutedForeground}
            multiline
            className="min-h-[64px] p-3 rounded-lg border bg-input text-foreground text-base border-inputBorder"
            style={{ textAlignVertical: 'top' }}
          />
        </View>

        {/* Quadrante */}
        <View className="gap-2">
          <Text variant="caption" className="text-muted-foreground">{t('task.priority.label')}</Text>
          <QuadrantPicker value={priority} onChange={setPriority} />
        </View>

        {/* Data */}
        <View className="gap-2">
          <Text variant="caption" className="text-muted-foreground">{t('task.date.label')}</Text>
          <View className="flex-row gap-2">
            {dateOptions.map((opt) => {
              const selected = datePick === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={
                    opt.value === 'custom'
                      ? () => setShowDateModal(true)
                      : () => setDatePick(opt.value)
                  }
                  className={cn(
                    'flex-1 px-2 py-2 rounded-lg border items-center',
                    selected ? 'border-primary bg-primary/10' : 'border-border bg-transparent'
                  )}
                >
                  <Text
                    variant="caption"
                    className={cn('font-medium', selected ? 'text-primary' : 'text-foreground')}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                  {opt.value === 'custom' && customDate && (
                    <Text variant="caption" className="text-muted-foreground" style={{ fontSize: 10 }}>
                      {format(customDate, 'dd/MM')}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Hora */}
        <View className="gap-2">
          <Text variant="caption" className="text-muted-foreground">{t('task.time.label')}</Text>
          <TextInput
            value={timeText}
            onChangeText={setTimeText}
            placeholder="HH:MM"
            placeholderTextColor={colors.mutedForeground}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            className="p-3 rounded-lg border bg-input text-foreground text-base border-inputBorder"
          />
        </View>
      </ScrollView>

      {/* Calendar modal */}
      <Modal
        visible={showDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDateModal(false)}
      >
        <Pressable
          className="flex-1 bg-black/50 justify-center items-center px-4"
          onPress={() => setShowDateModal(false)}
        >
          <View
            className="w-full rounded-xl bg-card p-3"
            onStartShouldSetResponder={() => true}
          >
            <Calendar
              onDayPress={(day) => {
                setCustomDate(new Date(day.year, day.month - 1, day.day));
                setDatePick('custom');
                setShowDateModal(false);
              }}
              theme={{
                backgroundColor: colors.card,
                calendarBackground: colors.card,
                dayTextColor: colors.foreground,
                monthTextColor: colors.foreground,
                textDisabledColor: colors.mutedForeground,
                todayTextColor: colors.primary,
                arrowColor: colors.primary,
                selectedDayBackgroundColor: colors.primary,
                selectedDayTextColor: '#ffffff',
              }}
            />
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
