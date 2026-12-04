// src/lib/format/priority.ts
import { priorityColors } from '@/styles/theme';

export type Priority = 0 | 1 | 2 | 3 | 4;

export function getPriorityLabel(p: Priority, locale: 'pt' | 'en' = 'en'): string {
  const labels: Record<Priority, Record<'pt' | 'en', string>> = {
    0: { pt: 'Sem classificação', en: 'No quadrant' },
    1: { pt: 'Fazer agora', en: 'Do now' },
    2: { pt: 'Agendar', en: 'Schedule' },
    3: { pt: 'Delegar', en: 'Delegate' },
    4: { pt: 'Eliminar', en: 'Eliminate' },
  };
  return labels[p][locale];
}

export function getPriorityColor(p: Priority): string {
  switch (p) {
    case 1: return priorityColors.p1;
    case 2: return priorityColors.p2;
    case 3: return priorityColors.p3;
    case 4: return priorityColors.p4;
    default: return priorityColors.p4;
  }
}
