// Cliente HTTP centralizado da API CasaPlan
const TOKEN_KEY = 'casaplan_token';
const PIN_TOKEN_KEY = 'casaplan_pin_token';
const OFFLINE_CACHE_PREFIXES = [
  '/api/shopping',
  '/api/pantry/staples',
  '/api/vaccines/',
  '/api/emergency/',
  '/api/health/',
  '/api/fever-logs',
  '/api/meals',
  '/api/tasks',
  '/api/school/backpack-today',
];

function isCacheableGet(path: string, method?: string): boolean {
  if ((method || 'GET').toUpperCase() !== 'GET') return false;
  return OFFLINE_CACHE_PREFIXES.some((p) => path.startsWith(p));
}

function saveOfflineCache(path: string, data: unknown) {
  try {
    localStorage.setItem(`casaplan_offline_${path}`, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // quota exceeded — ignore
  }
}

function readOfflineCache<T>(path: string): T | null {
  try {
    const raw = localStorage.getItem(`casaplan_offline_${path}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return (parsed?.data as T) ?? null;
  } catch {
    return null;
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getPinToken(): string | null {
  try {
    return sessionStorage.getItem(PIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setPinToken(token: string) {
  try {
    sessionStorage.setItem(PIN_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function clearPinToken() {
  try {
    sessionStorage.removeItem(PIN_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
  clearPinToken();
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const pinToken = getPinToken();
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (pinToken) {
    headers['X-Pin-Token'] = pinToken;
  }

  let res: Response;
  try {
    res = await fetch(path, { cache: 'no-store', ...options, headers });
  } catch (networkErr) {
    if (isCacheableGet(path, options.method)) {
      const cached = readOfflineCache<T>(path);
      if (cached !== null) return cached;
    }
    throw networkErr;
  }
  const contentType = res.headers.get('content-type') || '';

  if (
    res.status === 401 &&
    !path.includes('/api/auth/login') &&
    !path.includes('/api/auth/tablet/pair') &&
    !path.includes('/api/auth/verify-pin')
  ) {
    clearAuthToken();
    window.dispatchEvent(new Event('casaplan-unauthorized'));
  }

  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 403 && data?.code === 'PIN_REQUIRED') {
        clearPinToken();
        window.dispatchEvent(new Event('casaplan-pin-required'));
      }
      throw new Error(data.error || `Erro ${res.status} na requisição.`);
    }
    if (isCacheableGet(path, options.method)) {
      saveOfflineCache(path, data);
    }
    return data as T;
  }

  const text = await res.text();
  if (!res.ok) {
    throw new Error(text || `Erro ${res.status} ao comunicar com o servidor CasaPlan (porta 8086).`);
  }
  return text as unknown as T;
}

export const api = {
  get: <T = any>(path: string) => apiRequest<T>(path, { method: 'GET' }),
  post: <T = any>(path: string, body?: any) =>
    apiRequest<T>(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  put: <T = any>(path: string, body?: any) =>
    apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  patch: <T = any>(path: string, body?: any) =>
    apiRequest<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: <T = any>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
};

// Tipos compartilhados
export interface Member {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member' | 'tablet';
  relationship: string;
  monthly_income: number;
  color: string;
  avatar_url: string | null;
  is_active: boolean;
  is_super_admin?: boolean;
  google_connected?: boolean;
  created_at?: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  parent_id?: string | null;
  color: string;
  icon: string;
  is_default: number;
}

export interface TransactionSplit {
  id: string;
  transaction_id: string;
  member_id: string;
  member_name: string;
  member_color: string;
  share_percentage: number;
  share_amount: number;
  is_settled: boolean;
}

export interface Transaction {
  id: string;
  title: string;
  description: string | null;
  type: 'expense' | 'income';
  amount: number;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  due_date: string;
  paid_date: string | null;
  status: 'pending' | 'paid' | 'overdue' | 'cancelled';
  computed_status: 'pending' | 'paid' | 'overdue' | 'cancelled';
  payment_method: string;
  credit_card_id: string | null;
  card_name: string | null;
  invoice_month: string | null;
  is_recurring: boolean;
  recurrence_interval: string | null;
  installment_number: number | null;
  installment_total: number | null;
  project_id: string | null;
  project_title: string | null;
  owner_id: string;
  owner_name: string;
  owner_color: string;
  paid_by_id: string | null;
  paid_by_name: string | null;
  visibility: 'family' | 'selected' | 'private';
  shared_with: string[];
  split_type: 'none' | 'equal' | 'proportional' | 'custom';
  attachment_url: string | null;
  is_irpf_deductible?: boolean | number;
  irpf_category?: string | null;
  splits: TransactionSplit[];
}

export interface CreditCard {
  id: string;
  name: string;
  brand: string;
  last_four: string | null;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  owner_id: string;
  owner_name: string;
  visibility: 'family' | 'private';
  color: string;
  invoice_month: string;
  invoice_total: number;
  invoice_paid: boolean;
  used_limit: number;
  available_limit: number;
  items: Transaction[];
}

export interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: string;
  due_date: string | null;
  due_time: string | null;
  is_recurring: boolean;
  recurrence_interval: 'daily' | 'weekly' | 'monthly' | null;
  assigned_to: string | null;
  assignee_name: string | null;
  assignee_color: string | null;
  created_by: string;
  creator_name: string | null;
  project_id: string | null;
  project_title: string | null;
  visibility: 'family' | 'selected' | 'private';
  shared_with: string[];
}

export interface ProjectMilestone {
  id: string;
  project_id: string;
  title: string;
  is_completed: boolean;
  due_date: string | null;
  assigned_to: string | null;
  assignee_name: string | null;
  estimated_cost: number;
}

export interface Project {
  id: string;
  title: string;
  description: string | null;
  status: 'planning' | 'active' | 'paused' | 'completed' | 'cancelled';
  budget: number;
  total_spent: number;
  paid_spent: number;
  tx_count: number;
  total_tasks: number;
  done_tasks: number;
  progress: number;
  start_date: string | null;
  target_date: string | null;
  owner_id: string;
  owner_name: string;
  visibility: 'family' | 'selected' | 'private';
  shared_with: string[];
  color: string;
  milestones: ProjectMilestone[];
}

export interface CalendarEvent {
  id: string;
  ref_id?: string;
  title: string;
  description: string | null;
  location?: string | null;
  start_at: string;
  end_at: string;
  all_day: boolean;
  category: string;
  color: string;
  owner_id?: string;
  owner_name?: string;
  visibility?: 'family' | 'selected' | 'private';
  participants?: string[];
  google_event_id?: string | null;
  google_html_link?: string | null;
  external_calendar_id?: string | null;
  external_calendar_name?: string | null;
  source: 'event' | 'transaction' | 'task' | 'external' | 'school' | 'health';
  status?: string;
  amount?: number;
}
