import { describe, it, expect } from 'vitest';
import {
  getLocalTodayISO,
  parseCurrencyInput,
  formatCurrencyInputBRL,
  formatPhoneBRMask,
  formatCnsMask,
} from './format';

describe('format helpers', () => {
  it('getLocalTodayISO formata data local AAAA-MM-DD sem deslocamento UTC', () => {
    const lateNightLocal = new Date(2026, 11, 18, 23, 45, 0); // 18/12/2026 23:45 local
    expect(getLocalTodayISO(lateNightLocal)).toBe('2026-12-18');
  });

  it('parseCurrencyInput converte valores pt-BR e decimais', () => {
    expect(parseCurrencyInput('1.234,56')).toBe(1234.56);
    expect(parseCurrencyInput('R$ 89,90')).toBe(89.9);
    expect(parseCurrencyInput('450.25')).toBe(450.25);
    expect(parseCurrencyInput('')).toBe(0);
    expect(parseCurrencyInput('abc')).toBe(0);
  });

  it('formatCurrencyInputBRL formata números em pt-BR', () => {
    expect(formatCurrencyInputBRL(1234.5)).toBe('1.234,50');
    expect(formatCurrencyInputBRL('89.9')).toBe('89,90');
    expect(formatCurrencyInputBRL(0)).toBe('');
  });

  it('formatPhoneBRMask aplica máscara de celular e fixo', () => {
    expect(formatPhoneBRMask('11998765432')).toBe('(11) 99876-5432');
    expect(formatPhoneBRMask('1133334444')).toBe('(11) 3333-4444');
    expect(formatPhoneBRMask('11')).toBe('(11');
  });

  it('formatCnsMask aplica máscara de 15 dígitos do Cartão SUS', () => {
    expect(formatCnsMask('700001234567890')).toBe('700 0012 3456 7890');
  });
});
