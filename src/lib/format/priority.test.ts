// src/lib/format/priority.test.ts
// Testes da matriz de Eisenhower (labels + cores).

import { describe, it, expect } from 'vitest';
import { getPriorityColor, getPriorityLabel } from './priority';

describe('priority — matriz de Eisenhower', () => {
  it('devolve os nomes dos quadrantes em pt', () => {
    expect(getPriorityLabel(0, 'pt')).toBe('Sem classificação');
    expect(getPriorityLabel(1, 'pt')).toBe('Fazer agora');
    expect(getPriorityLabel(2, 'pt')).toBe('Agendar');
    expect(getPriorityLabel(3, 'pt')).toBe('Delegar');
    expect(getPriorityLabel(4, 'pt')).toBe('Eliminar');
  });

  it('devolve os nomes dos quadrantes em en', () => {
    expect(getPriorityLabel(1, 'en')).toBe('Do now');
    expect(getPriorityLabel(2, 'en')).toBe('Schedule');
    expect(getPriorityLabel(3, 'en')).toBe('Delegate');
    expect(getPriorityLabel(4, 'en')).toBe('Eliminate');
  });

  it('devolve as cores por quadrante', () => {
    expect(getPriorityColor(1)).toBe('#dc4c3e');
    expect(getPriorityColor(2)).toBe('#0079bf');
    expect(getPriorityColor(3)).toBe('#D88E2E');
    expect(getPriorityColor(4)).toBe('#838c91');
  });
});
