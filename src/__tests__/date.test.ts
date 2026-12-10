import { describe, it, expect } from '@jest/globals';
import { getLocalDateString } from '../utils/date';

describe('getLocalDateString', () => {
  it('formata data local como YYYY-MM-DD sem deslocamento UTC', () => {
    const d = new Date(2026, 11, 10, 23, 30, 0); // 10 Dez 2026 23:30 local
    expect(getLocalDateString(d)).toBe('2026-12-10');
  });

  it('preenche zero à esquerda em mês e dia', () => {
    const d = new Date(2026, 0, 5, 10, 0, 0); // 05 Jan 2026
    expect(getLocalDateString(d)).toBe('2026-01-05');
  });
});
