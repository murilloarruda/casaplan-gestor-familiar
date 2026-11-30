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
