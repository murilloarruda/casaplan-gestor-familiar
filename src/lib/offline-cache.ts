import type { QueryClient } from '@tanstack/react-query';

const STORAGE_KEY = 'casaplan_offline_cache_v1';
const LAST_SYNC_KEY = 'casaplan_last_sync_at';
const MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48 horas

const CACHED_PREFIXES = new Set([
  'weather',
  'tasks-dashboard',
  'calendar-dashboard',
  'calendar-unified',
  'backpack-today',
  'peace-hub',
  'health-dashboard-pulse',
  'meals',
  'shopping',
  'notes',
  'digest-today',
  'special-dates',
  'wallboard',
  'pantry-staples',
]);

interface CachedEntry {
  queryKey: readonly unknown[];
  data: unknown;
  updatedAt: number;
}

interface OfflineSnapshot {
  savedAt: number;
  entries: Record<string, CachedEntry>;
}

function shouldCacheKey(queryKey: readonly unknown[]): boolean {
  const first = queryKey[0];
  return typeof first === 'string' && CACHED_PREFIXES.has(first);
}

function serializeKey(queryKey: readonly unknown[]): string {
  try {
    return JSON.stringify(queryKey);
  } catch {
    return String(queryKey[0] || '');
  }
}

export function getLastSyncTimestamp(): number | null {
  try {
    const raw = localStorage.getItem(LAST_SYNC_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}

export function formatSyncTimeLabel(ts: number | null): string | null {
  if (!ts) return null;
  try {
    return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return null;
  }
}

export function attachOfflineCache(queryClient: QueryClient): void {
  let snapshot: OfflineSnapshot = { savedAt: Date.now(), entries: {} };

  // 1. Hidrata cache salvo anteriormente (útil se o Tablet recarregar sem internet)
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OfflineSnapshot;
      if (parsed && typeof parsed === 'object' && parsed.entries) {
        const now = Date.now();
        for (const [k, entry] of Object.entries(parsed.entries)) {
          if (entry && Array.isArray(entry.queryKey) && now - (entry.updatedAt || 0) <= MAX_AGE_MS) {
            snapshot.entries[k] = entry;
            queryClient.setQueryData(entry.queryKey, entry.data, {
              updatedAt: entry.updatedAt || now,
            });
          }
        }
      }
    }
  } catch {
    // Ignora cache corrompido ou storage indisponível
  }

  // 2. Salva novas respostas de consultas operacionais com debounce leve
  let saveTimer: number | null = null;
  const persist = () => {
    try {
      snapshot.savedAt = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      localStorage.setItem(LAST_SYNC_KEY, String(snapshot.savedAt));
      window.dispatchEvent(new Event('casaplan-sync-updated'));
    } catch {
      // Quota excedida ou modo privado
    }
  };

  queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action?.type !== 'success') return;
    const { queryKey, state } = event.query;
    if (!shouldCacheKey(queryKey) || state.data === undefined) return;

    const k = serializeKey(queryKey);
    snapshot.entries[k] = {
      queryKey,
      data: state.data,
      updatedAt: state.dataUpdatedAt || Date.now(),
    };

    if (saveTimer !== null) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 450);
  });
}
