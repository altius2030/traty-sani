import type { Period, PeriodPreset } from '../types';

/**
 * Валюта приложения.
 *
 * Выбирается в «Файл» → «Валюта» и запоминается между запусками. Тенге —
 * по умолчанию (исторически все суммы в базе в тенге), рубли — для тех, кто
 * ведёт учёт в ₽.
 *
 * Значение живёт в модуле, а не в состоянии React: formatMoney вызывается
 * из десятков мест, и прокидывать валюту через пропсы в каждый пришлось бы
 * везде. Подписка (subscribeCurrency) нужна только тем, кто рисует подпись
 * валюты, — по ней компонент перерисуется.
 */
export type CurrencyCode = 'KZT' | 'RUB';

const CURRENCY_KEY = 'traty-sani:currency';

function readStoredCurrency(): CurrencyCode {
  try {
    return localStorage.getItem(CURRENCY_KEY) === 'RUB' ? 'RUB' : 'KZT';
  } catch {
    return 'KZT';
  }
}

let currency: CurrencyCode = readStoredCurrency();
const listeners = new Set<() => void>();

export function getCurrency(): CurrencyCode {
  return currency;
}

export function setCurrency(next: CurrencyCode): void {
  if (next === currency) return;
  currency = next;
  try {
    localStorage.setItem(CURRENCY_KEY, next);
  } catch {
    /* приватный режим — просто не запомним */
  }
  listeners.forEach((l) => l());
}

/** Подписка на смену валюты: возвращает функцию отписки */
export function subscribeCurrency(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Символ валюты — для подписей полей вроде «Сумма (₸)» */
export function currencySymbol(): string {
  return currency === 'RUB' ? '₽' : '₸';
}

function intlLocale(): { locale: string; code: string } {
  return currency === 'RUB'
    ? { locale: 'ru-RU', code: 'RUB' }
    : { locale: 'kk-KZ', code: 'KZT' };
}

export function formatMoney(value: number): string {
  const { locale, code } = intlLocale();
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

export function formatNumber(value: number): string {
  const { locale } = intlLocale();
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function getPresetPeriod(preset: PeriodPreset): Period {
  const now = new Date();
  let startDate: Date;
  let endDate: Date = endOfDay(now);

  switch (preset) {
    case 'today':
      startDate = startOfDay(now);
      break;
    case 'week': {
      startDate = startOfDay(now);
      const day = startDate.getDay();
      const diff = day === 0 ? 6 : day - 1;
      startDate.setDate(startDate.getDate() - diff);
      break;
    }
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      startDate = startOfDay(startDate);
      break;
    case 'quarter': {
      const quarterMonth = Math.floor(now.getMonth() / 3) * 3;
      startDate = new Date(now.getFullYear(), quarterMonth, 1);
      startDate = startOfDay(startDate);
      break;
    }
    case 'year':
      startDate = new Date(now.getFullYear(), 0, 1);
      startDate = startOfDay(startDate);
      break;
    case 'custom':
    default:
      startDate = startOfDay(now);
      break;
  }

  return { preset, startDate: toISODate(startDate), endDate: toISODate(endDate) };
}

/**
 * Предыдущий период той же длины, идущий непосредственно перед указанным.
 *
 * Нужен для сравнения в отчёте: «этот месяц против прошлого». Границы
 * считаются по календарным датам, длина — ровно столько же дней, сколько
 * в исходном периоде (включая обе границы).
 */
export function previousPeriod(startDate: string, endDate: string): Period {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  const prevEnd = new Date(start.getTime() - 86400000);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86400000);
  return {
    preset: 'custom',
    startDate: toISODate(prevStart),
    endDate: toISODate(prevEnd),
  };
}

/**
 * Разница в процентах между текущим и прошлым значением.
 *
 * Прошлое = 0 — особый случай: рост из нуля бесконечен, а падение до нуля
 * невыразимо в процентах. Поэтому возвращаем null, и вызывающий код показывает
 * «новый» или «−100%», а не бессмысленные ∞%.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Границы календарного месяца, в котором лежит дата */
export function monthBounds(dateISO: string): { start: string; end: string } {
  const d = new Date(`${dateISO}T00:00:00`);
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start: toISODate(start), end: toISODate(end) };
}

/** Подпись для процентной разницы: «+12%», «−8%» или null, если нечинать */
export function formatChange(pct: number | null): string {
  if (pct === null) return 'новый';
  const rounded = Math.round(pct);
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `−${Math.abs(rounded)}%`;
  return '0%';
}

export function getPeriodLabel(period: Period): string {
  if (period.preset !== 'custom') {
    const labels: Record<string, string> = {
      today: 'Сегодня',
      week: 'Неделя',
      month: 'Месяц',
      quarter: 'Квартал',
      year: 'Год',
    };
    return labels[period.preset] || 'Период';
  }
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  const start = new Date(period.startDate).toLocaleDateString('ru-RU', opts);
  const end = new Date(period.endDate).toLocaleDateString('ru-RU', opts);
  return `${start} — ${end}`;
}

export function parseCategoriesSubcategories(raw: unknown): any[] {
  let list: any[] = [];
  if (!raw) return list;
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  // Гарантируем нужный порядок вывода в UI
  return list.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}