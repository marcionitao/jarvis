// src/components/tasks/QuadrantPicker.tsx
// Seletor da matriz de Eisenhower em grelha 2x2. Valor 0 = sem classificação.

import { View, Pressable } from 'react-native';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/state/theme.store';
import { useI18n } from '@/state/i18n.context';
import { getPriorityColor, getPriorityLabel, type Priority } from '@/lib/format/priority';

export interface QuadrantPickerProps {
  value: Priority;
  onChange: (value: Priority) => void;
}

const QUADRANTS: Priority[] = [1, 2, 3, 4];

export function QuadrantPicker({ value, onChange }: QuadrantPickerProps) {
  const { colors } = useTheme();
  const { locale } = useI18n();

  return (
    <View className="gap-2">
      <Pressable
        onPress={() => onChange(0)}
        className="px-3 py-2 rounded-lg border items-center"
        style={{
          borderColor: value === 0 ? colors.foreground : colors.border,
          backgroundColor: value === 0 ? colors.muted : 'transparent',
        }}
        accessibilityRole="button"
      >
        <Text
          variant="caption"
          className="font-medium"
          style={{ color: value === 0 ? colors.foreground : colors.mutedForeground }}
        >
          {getPriorityLabel(0, locale)}
        </Text>
      </Pressable>

      <View className="flex-row flex-wrap gap-2">
        {QUADRANTS.map((q) => {
          const selected = value === q;
          const color = getPriorityColor(q);
          return (
            <Pressable
              key={q}
              onPress={() => onChange(q)}
              className="px-3 py-2 rounded-lg border"
              style={{
                width: '48%',
                borderColor: selected ? color : colors.border,
                backgroundColor: selected ? color + '22' : 'transparent',
              }}
              accessibilityRole="button"
            >
              <Text
                variant="caption"
                className="font-semibold"
                style={{ color: selected ? color : colors.foreground }}
              >
                {getPriorityLabel(q, locale)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
