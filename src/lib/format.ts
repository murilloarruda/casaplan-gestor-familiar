export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

export function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBR(dateTimeStr: string | null | undefined): string {
  if (!dateTimeStr) return '—';
  const [datePart, timePart] = String(dateTimeStr).replace('T', ' ').split(' ');
  const dateFormatted = formatDateBR(datePart);
  if (!timePart) return dateFormatted;
  return `${dateFormatted} às ${timePart.slice(0, 5)}`;
}

export function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Retorna a data local (AAAA-MM-DD) sem sofrer deslocamento UTC após 21:00 (BRT).
 */
export function getLocalTodayISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formata telefone brasileiro com DDD: (11) 99999-9999 ou (11) 3333-4444.
 */
export function formatPhoneBRMask(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Formata Cartão Nacional de Saúde (CNS / SUS) em 15 dígitos: 000 0000 0000 0000.
 */
export function formatCnsMask(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 15);
  return digits.replace(/(\d{3})(\d{0,4})(\d{0,4})(\d{0,4})/, (_, a, b, c, d) =>
    [a, b, c, d].filter(Boolean).join(' ')
  );
}

/**
 * Converte string monetária pt-BR ("1.234,56" ou "1234.56") em número finito.
 */
export function parseCurrencyInput(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const s = String(raw || '').trim();
  if (!s) return 0;
  const cleaned = s.replace(/[R$\s]/g, '');
  // Se contém vírgula, assume formato pt-BR (ponto = milhar, vírgula = decimal)
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Formata número para exibição em input monetário pt-BR ("1.234,56").
 */
export function formatCurrencyInputBRL(value: number | string | null | undefined): string {
  if (value === '' || value === null || value === undefined) return '';
  const num = typeof value === 'number' ? value : parseCurrencyInput(value);
  if (!Number.isFinite(num) || num === 0) return '';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

export function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  start: string;
  end: string;
  allDay?: boolean;
  description?: string | null;
  location?: string | null;
}): string {
  const toGCalDate = (s: string, allDay?: boolean) => {
    if (allDay) return s.slice(0, 10).replace(/-/g, '');
    const d = new Date(s.replace(' ', 'T'));
    return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };
  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: `${toGCalDate(params.start, params.allDay)}/${toGCalDate(params.end, params.allDay)}`,
  });
  if (params.description) qs.set('details', params.description);
  if (params.location) qs.set('location', params.location);
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}
