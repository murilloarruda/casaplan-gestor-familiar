import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Target,
  Shirt,
  UtensilsCrossed,
  Camera,
  CheckCircle2,
  BellRing,
  Snowflake,
  Moon,
  Backpack,
  ShoppingCart,
  Pencil,
  Loader2,
  ArrowRight,
  Check,
  X,
  Plus,
  StickyNote,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { toast } from 'sonner';
import { FocusRoomModal, playGentleChime } from '@/components/FocusRoomModal';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface PeaceHubResponse {
  laundry: {
    id: string;
    label: string;
    started_at: string;
    ready_at: string;
    status: 'washing' | 'waiting_hang' | 'done';
    started_by_name?: string;
  }[];
  tomorrow: {
    date: string;
    schedule: {
      id: string;
      student_name: string;
      student_color: string;
      subject: string;
      start_time: string;
      bring_items?: string | null;
    }[];
    assignments: {
      id: string;
      student_name: string;
      title: string;
      subject?: string | null;
      type: string;
      due_date: string;
    }[];
  };
  weeklySemaphore: {
    weeklyLimit: number;
    spentThisWeek: number;
    remainingWeek: number;
    percentage: number;
    trafficLight: 'green' | 'yellow' | 'red';
    mondayStr: string;
    sundayStr: string;
  };
}

const QUICK_DINNERS = [
  {
    emoji: '🍳',
    title: 'Omelete Cremoso de Frigideira + Arroz/Torrada',
    time: '10 min',
    steps: 'Bata 3–4 ovos com pitada de sal, recheie com queijo/presunto/tomate/orégano e dobre em fogo baixo.',
    shoppingItems: ['Ovos', 'Queijo mussarela', 'Tomate'],
  },
  {
    emoji: '🍝',
    title: 'Macarrão de 1 Panela (Molho + Atum ou Frango)',
    time: '14 min',
    steps: 'Cozinhe o macarrão, escorra e misture direto na panela 1 sachê de molho, 1 lata de atum (ou frango desfiado) e requeijão.',
    shoppingItems: ['Macarrão', 'Molho de tomate', 'Atum em lata', 'Requeijão'],
  },
  {
    emoji: '🥪',
    title: 'Lanche Quente / Wrap na Frigideira + Fruta',
    time: '10 min',
    steps: 'Monte pão de forma ou rap10 com queijo, peito de peru/frango e tomate. Doure dos dois lados na frigideira e sirva com fruta picada.',
    shoppingItems: ['Pão de forma ou Rap10', 'Queijo mussarela', 'Frutas da semana'],
  },
  {
    emoji: '🫓',
    title: 'Crepioca / Tapioca Recheada Salgada',
    time: '10 min',
    steps: 'Misture 1 ovo + 2 colheres de goma de tapioca na frigideira. Vire, coloque queijo/frango/tomate e feche.',
    shoppingItems: ['Goma de tapioca', 'Ovos', 'Queijo'],
  },
  {
    emoji: '🍲',
    title: 'Sopinha Express de Legumes & Macarrão',
    time: '15 min',
    steps: 'Ferva água com alho/cebola, batata/cenoura ralada fina (cozinha em 6 min!) ou seleta congelada + macarrão cabelo de anjo/aveia e ovos batidos no final.',
    shoppingItems: ['Macarrão para sopa', 'Cenoura', 'Batata'],
  },
  {
    emoji: '🍚',
    title: 'Mexidão Caseiro Salva-Noite',
    time: '10 min',
    steps: 'Aproveite arroz pronto na frigideira com alho, ovos mexidos na hora, milho/ervilha e cheiro-verde.',
    shoppingItems: ['Arroz', 'Ovos', 'Milho verde'],
  },
];

function parseMysqlLocal(dtStr: string): Date {
  if (!dtStr) return new Date();
  const clean = dtStr.replace(' ', 'T').slice(0, 19);
  const parsed = new Date(clean);
  return isNaN(parsed.getTime()) ? new Date(dtStr) : parsed;
}

export function GuidedPeaceBar() {
  const { isAdmin } = useAuth();
  const { isPrivacyMode } = useAppSidebar();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chimedCyclesRef = useRef<Set<string>>(new Set());

  const [focusOpen, setFocusOpen] = useState(false);
  const [laundryDialogOpen, setLaundryDialogOpen] = useState(false);
  const [dinnerDialogOpen, setDinnerDialogOpen] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [editingLimit, setEditingLimit] = useState(false);
  const [limitInput, setLimitInput] = useState('');
  const [quickBarMode, setQuickBarMode] = useState<'shop' | 'note'>('shop');
  const [quickBarText, setQuickBarText] = useState('');
  const [tick, setTick] = useState(0);

  const todayKey = `casaplan_defrost_${new Date().toISOString().slice(0, 10)}`;
  const [defrostDismissed, setDefrostDismissed] = useState(
    () => localStorage.getItem(todayKey) === '1'
  );

  // Atualiza contador de minutos da máquina localmente a cada 20s
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 20_000);
    const quickKitchenMutation = useMutation({
    mutationFn: async () => {
      const text = quickBarText.trim();
      if (!text) return;
      if (quickBarMode === 'shop') {
        await api.post('/api/shopping', { name: text, quantity: '1 un', category: 'Mercado' });
      } else {
        await api.post('/api/notes', { content: text, color: '#fef08a' });
      }
    },
    onSuccess: () => {
      if (quickBarMode === 'shop') {
        queryClient.invalidateQueries({ queryKey: ['shopping'] });
        toast.success(`🛒 "${quickBarText.trim()}" adicionado à Lista de Mercado!`);
      } else {
        queryClient.invalidateQueries({ queryKey: ['notes'] });
        toast.success('📌 Recado fixado no Mural da Família!');
      }
      setQuickBarText('');
    },
    onError: (err: any) => toast.error(err.message),
  });

  // 4. DOIS CARTÕES VISUAIS DE PAZ EM CASA: Semáforo Semanal (com Modo Visitas) + Anotação Direta de Bancada
  return () => clearInterval(t);
  }, []);

  const { data: hub } = useQuery({
    queryKey: ['peace-hub'],
    queryFn: () => api.get<PeaceHubResponse>('/api/routine/peace-hub'),
    refetchInterval: 30_000,
  });

  // Toca um alerta sonoro gentil 1x quando algum ciclo de roupa termina
  useEffect(() => {
    if (!hub?.laundry) return;
    const nowMs = Date.now();
    for (const c of hub.laundry) {
      const readyMs = parseMysqlLocal(c.ready_at).getTime();
      const isReady = c.status === 'waiting_hang' || readyMs <= nowMs;
      if (isReady && !chimedCyclesRef.current.has(c.id)) {
        chimedCyclesRef.current.add(c.id);
        playGentleChime();
      }
    }
  }, [hub, tick]);

  const startLaundryMutation = useMutation({
    mutationFn: (payload: { minutes: number; label: string }) =>
      api.post('/api/laundry/start', payload),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['peace-hub'] });
      setLaundryDialogOpen(false);
      toast.success(
        `🧺 Máquina iniciada (${vars.minutes} min)! Avisaremos no Painel e no WhatsApp para estender.`
      );
    },
    onError: (err: any) => toast.error(err.message),
  });

  const hangLaundryMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/api/laundry/${id}/hang`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['peace-hub'] });
      queryClient.invalidateQueries({ queryKey: ['gamification'] });
      toast.success('✨ Roupas estendidas! +15 pontos registrados!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateLimitMutation = useMutation({
    mutationFn: (val: string) => api.put('/api/settings', { weekly_spending_limit: val }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['peace-hub'] });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      setEditingLimit(false);
      toast.success('Limite semanal atualizado!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const addDinnerItemsToShopping = async (items: string[]) => {
    try {
      for (const name of items) {
        await api.post('/api/shopping', { name, quantity: '1 un', category: 'Mercado' });
      }
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success(`🛒 ${items.length} itens enviados para a Lista de Compras!`);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao enviar itens.');
    }
  };

  const handleQuickMedicalPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await api.post<{ url: string }>('/api/uploads', fd);
      await api.post('/api/health-records/quick-photo', {
        file_url: uploaded.url,
        subject_name: 'Filha',
      });
      queryClient.invalidateQueries({ queryKey: ['vault'] });
      queryClient.invalidateQueries({ queryKey: ['health-records'] });
      toast.success('📸 Papel médico guardado no Cofre e na Saúde da Filha!');
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível salvar a foto.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const dismissDefrost = () => {
    localStorage.setItem(todayKey, '1');
    setDefrostDismissed(true);
  };

  const now = new Date();
  const hour = now.getHours();
  const showDefrostBanner = !defrostDismissed && hour >= 7 && hour < 13;
  const isEvening = hour >= 17 || hour <= 6;

  const laundryList = hub?.laundry || [];
  const sem = hub?.weeklySemaphore;
  const tomSchedule = hub?.tomorrow?.schedule || [];
  const tomAssignments = hub?.tomorrow?.assignments || [];
  const tomBringItems = tomSchedule.filter((s) => s.bring_items && s.bring_items.trim().length > 0);
  const hasTomorrowAlerts = tomBringItems.length > 0 || tomAssignments.length > 0;

  const quickKitchenMutation = useMutation({
    mutationFn: async () => {
      const text = quickBarText.trim();
      if (!text) return;
      if (quickBarMode === 'shop') {
        await api.post('/api/shopping', { name: text, quantity: '1 un', category: 'Mercado' });
      } else {
        await api.post('/api/notes', { content: text, color: '#fef08a' });
      }
    },
    onSuccess: () => {
      if (quickBarMode === 'shop') {
        queryClient.invalidateQueries({ queryKey: ['shopping'] });
        toast.success(`🛒 "${quickBarText.trim()}" adicionado à Lista de Mercado!`);
      } else {
        queryClient.invalidateQueries({ queryKey: ['notes'] });
        toast.success('📌 Recado fixado no Mural da Família!');
      }
      setQuickBarText('');
    },
    onError: (err: any) => toast.error(err.message),
  });

  // 4. DOIS CARTÕES VISUAIS DE PAZ EM CASA: Semáforo Semanal (com Modo Visitas) + Anotação Direta de Bancada
  return (
    <div className="space-y-3.5">
      {/* Input invisível para câmera de Papel Médico em 1 toque */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        capture="environment"
        onChange={handleQuickMedicalPhoto}
        className="hidden"
      />

      {/* 1. ALERTA PERSISTENTE DE ROUPA NA MÁQUINA (Nunca mais esquecer roupa molhada!) */}
      {laundryList.map((cycle) => {
        const readyDate = parseMysqlLocal(cycle.ready_at);
        const diffMin = Math.ceil((readyDate.getTime() - Date.now()) / 60000);
        const isWaitingHang = cycle.status === 'waiting_hang' || diffMin <= 0;
        const readyTimeStr = readyDate.toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        });

        const quickKitchenMutation = useMutation({
    mutationFn: async () => {
      const text = quickBarText.trim();
      if (!text) return;
      if (quickBarMode === 'shop') {
        await api.post('/api/shopping', { name: text, quantity: '1 un', category: 'Mercado' });
      } else {
        await api.post('/api/notes', { content: text, color: '#fef08a' });
      }
    },
    onSuccess: () => {
      if (quickBarMode === 'shop') {
        queryClient.invalidateQueries({ queryKey: ['shopping'] });
        toast.success(`🛒 "${quickBarText.trim()}" adicionado à Lista de Mercado!`);
      } else {
        queryClient.invalidateQueries({ queryKey: ['notes'] });
        toast.success('📌 Recado fixado no Mural da Família!');
      }
      setQuickBarText('');
    },
    onError: (err: any) => toast.error(err.message),
  });

  // 4. DOIS CARTÕES VISUAIS DE PAZ EM CASA: Semáforo Semanal (com Modo Visitas) + Anotação Direta de Bancada
  return (
          <div
            key={cycle.id}
            className={`rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
              isWaitingHang
                ? 'border-amber-500 bg-amber-500/15 shadow-sm'
                : 'border-sky-500/40 bg-sky-500/10'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  isWaitingHang
                    ? 'bg-amber-500 text-white animate-bounce'
                    : 'bg-sky-600 text-white'
                }`}
              >
                {isWaitingHang ? <BellRing className="w-6 h-6" /> : <Shirt className="w-6 h-6" />}
              </div>
              <div>
                <p className="font-bold text-sm sm:text-base">
                  {isWaitingHang
                    ? `🧺 A máquina terminou! Estenda "${cycle.label}" agora`
                    : `🧺 Máquina batendo: ${cycle.label}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isWaitingHang
                    ? 'Evita mau cheiro e retrabalho — toque no botão verde assim que pendurar no varal!'
                    : `Termina às ${readyTimeStr} (faltam ~${Math.max(1, diffMin)} min) • Avisaremos aqui e no WhatsApp`}
                </p>
              </div>
            </div>

            <Button
              onClick={() => hangLaundryMutation.mutate(cycle.id)}
              disabled={hangLaundryMutation.isPending}
              className={`shrink-0 gap-2 font-bold rounded-xl ${
                isWaitingHang
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white h-11 px-5'
                  : 'bg-background hover:bg-muted text-foreground border h-9'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {isWaitingHang ? 'Já Estendi! (+15 pts)' : 'Já estendi'}
            </Button>
          </div>
        );
      })}

      {/* 2. LEMBRETE GENTIL DA MANHÃ (Tirar mistura do freezer para não cair no delivery à noite) */}
      {showDefrostBanner && (
        <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 via-card to-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <Snowflake className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold">
                Bom dia! Já tirou a carne/frango do congelador para hoje?
              </p>
              <p className="text-xs text-muted-foreground">
                1 minuto agora evita estresse e gasto com delivery mais tarde.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setDinnerDialogOpen(true)}
            >
              Ideias de 15 min
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs bg-teal-600 hover:bg-teal-700 text-white gap-1"
              onClick={dismissDefrost}
            >
              <Check className="w-3.5 h-3.5" /> Já resolvi!
            </Button>
          </div>
        </div>
      )}

      {/* 3. BARRA DE AÇÕES RÁPIDAS SEM SOBRECARGA (4 Botões Analógicos Táteis Estilo Enf+) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setFocusOpen(true)}
          className="group text-left p-3.5 sm:p-4 rounded-2xl border border-slate-200/95 dark:border-slate-800 border-b-[4px] border-b-teal-600/45 dark:border-b-teal-500/45 bg-gradient-to-b from-white via-white to-slate-50/90 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 hover:border-teal-500/60 shadow-[0_4px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-md hover:-translate-y-[1px] active:translate-y-[2px] active:border-b-[2px] transition-all flex items-center gap-3 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-500/15 to-teal-600/25 text-teal-700 dark:text-teal-300 ring-1 ring-inset ring-black/5 dark:ring-white/10 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Target className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-sm leading-tight truncate group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
              1 Cômodo (15m)
            </p>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              Passo a passo focado
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setLaundryDialogOpen(true)}
          className="group text-left p-3.5 sm:p-4 rounded-2xl border border-slate-200/95 dark:border-slate-800 border-b-[4px] border-b-sky-600/45 dark:border-b-sky-500/45 bg-gradient-to-b from-white via-white to-slate-50/90 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 hover:border-sky-500/60 shadow-[0_4px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-md hover:-translate-y-[1px] active:translate-y-[2px] active:border-b-[2px] transition-all flex items-center gap-3 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500/15 to-sky-600/25 text-sky-700 dark:text-sky-300 ring-1 ring-inset ring-black/5 dark:ring-white/10 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Shirt className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-sm leading-tight truncate group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors">
              Liguei a Máquina
            </p>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              Lembra de estender
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDinnerDialogOpen(true)}
          className="group text-left p-3.5 sm:p-4 rounded-2xl border border-slate-200/95 dark:border-slate-800 border-b-[4px] border-b-orange-600/45 dark:border-b-orange-500/45 bg-gradient-to-b from-white via-white to-slate-50/90 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 hover:border-orange-500/60 shadow-[0_4px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-md hover:-translate-y-[1px] active:translate-y-[2px] active:border-b-[2px] transition-all flex items-center gap-3 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500/15 to-orange-600/25 text-orange-700 dark:text-orange-300 ring-1 ring-inset ring-black/5 dark:ring-white/10 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <UtensilsCrossed className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-sm leading-tight truncate group-hover:text-orange-700 dark:group-hover:text-orange-300 transition-colors">
              Salva-Janta
            </p>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              Pratos de 10–15 min
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={uploadingDoc}
          onClick={() => fileInputRef.current?.click()}
          className="group text-left p-3.5 sm:p-4 rounded-2xl border border-slate-200/95 dark:border-slate-800 border-b-[4px] border-b-pink-600/45 dark:border-b-pink-500/45 bg-gradient-to-b from-white via-white to-slate-50/90 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 hover:border-pink-500/60 shadow-[0_4px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-md hover:-translate-y-[1px] active:translate-y-[2px] active:border-b-[2px] transition-all flex items-center gap-3 disabled:opacity-60 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-pink-500/15 to-pink-600/25 text-pink-700 dark:text-pink-300 ring-1 ring-inset ring-black/5 dark:ring-white/10 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            {uploadingDoc ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Camera className="w-5 h-5 stroke-[2.2]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-sm leading-tight truncate group-hover:text-pink-700 dark:group-hover:text-pink-300 transition-colors">
              {uploadingDoc ? 'Salvando foto...' : 'Papel Médico'}
            </p>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              1 foto guarda na Saúde
            </p>
          </div>
        </button>
      </div>

      {/* 4. DOIS CARTÕES VISUAIS DE PAZ EM CASA: Semáforo Semanal + Preparar Amanhã da Filha */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Semáforo da Semana (Gastos Variáveis sem Planilha) */}
        {sem && (
          <Card className="border shadow-xs">
            <CardContent className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 border ${
                    sem.trafficLight === 'green'
                      ? 'bg-emerald-500/15 border-emerald-500/30'
                      : sem.trafficLight === 'yellow'
                        ? 'bg-amber-500/15 border-amber-500/30'
                        : 'bg-rose-500/15 border-rose-500/30'
                  }`}
                >
                  {sem.trafficLight === 'green'
                    ? '🟢'
                    : sem.trafficLight === 'yellow'
                      ? '🟡'
                      : '🔴'}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Semáforo da Semana (Extras & Mercado)
                    </p>
                    {isAdmin && !editingLimit && !isPrivacyMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setLimitInput(String(sem.weeklyLimit));
                          setEditingLimit(true);
                        }}
                        className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                        title="Ajustar teto semanal"
                      >
                        <Pencil className="w-3 h-3" /> Teto {formatCurrency(sem.weeklyLimit)}
                      </button>
                    )}
                  </div>

                  {isPrivacyMode ? (
                    <div className="space-y-1">
                      <p className="text-base sm:text-lg font-extrabold leading-tight">
                        {sem.trafficLight === 'green'
                          ? 'Semana tranquila dentro do previsto'
                          : sem.trafficLight === 'yellow'
                            ? 'Ritmo moderado nos extras da semana'
                            : 'Segurar delivery e extras nesta semana'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Modo Visitas ativo • valores em R$ ocultos no Painel
                      </p>
                    </div>
                  ) : editingLimit ? (
                    <div className="flex items-center gap-2 pt-0.5">
                      <Input
                        type="number"
                        value={limitInput}
                        onChange={(e) => setLimitInput(e.target.value)}
                        className="h-8 w-28 text-xs"
                        placeholder="Ex: 600"
                      />
                      <Button
                        size="sm"
                        className="h-8 px-2.5 text-xs bg-teal-600 hover:bg-teal-700 text-white"
                        onClick={() => updateLimitMutation.mutate(limitInput)}
                      >
                        Salvar
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditingLimit(false)}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <p className="text-base sm:text-lg font-extrabold leading-tight">
                        {sem.remainingWeek >= 0 ? (
                          <>
                            Disponível na semana:{' '}
                            <span
                              className={
                                sem.trafficLight === 'green'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {formatCurrency(sem.remainingWeek)}
                            </span>
                          </>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400">
                            Passou {formatCurrency(Math.abs(sem.remainingWeek))} do teto — segurar delivery!
                          </span>
                        )}
                      </p>
                      <div className="space-y-1">
                        <Progress value={Math.min(100, sem.percentage)} className="h-1.5" />
                        <p className="text-[11px] text-muted-foreground">
                          Usado {formatCurrency(sem.spentThisWeek)} de {formatCurrency(sem.weeklyLimit)} (Seg a Dom, sem contas fixas)
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Balcão Rápido da Cozinha: Adicionar ao Mercado ou Fixar Recado sem sair do Painel */}
        <Card className="border shadow-xs">
          <CardContent className="p-4 flex flex-col justify-between h-full gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-xl border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setQuickBarMode('shop')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    quickBarMode === 'shop'
                      ? 'bg-card text-orange-700 dark:text-orange-300 shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ShoppingCart className="w-3.5 h-3.5" /> + Faltou em Casa
                </button>
                <button
                  type="button"
                  onClick={() => setQuickBarMode('note')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    quickBarMode === 'note'
                      ? 'bg-card text-amber-700 dark:text-amber-300 shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5" /> + Recado Rápido
                </button>
              </div>
              <Link
                to={quickBarMode === 'shop' ? '/casa' : '/tarefas?tab=recados'}
                className="text-xs text-teal-600 hover:underline inline-flex items-center gap-1 font-bold"
              >
                Abrir <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (quickBarText.trim()) quickKitchenMutation.mutate();
              }}
              className="flex items-center gap-2"
            >
              <Input
                value={quickBarText}
                onChange={(e) => setQuickBarText(e.target.value)}
                placeholder={
                  quickBarMode === 'shop'
                    ? 'Acabou o quê? Ex: Leite, Café, Pão, Sabão...'
                    : 'Deixar aviso no mural da família...'
                }
                className="h-11 text-sm flex-1"
              />
              <Button
                type="submit"
                disabled={!quickBarText.trim() || quickKitchenMutation.isPending}
                className="h-11 px-4 bg-teal-600 hover:bg-teal-700 text-white font-extrabold gap-1.5 shrink-0 rounded-xl"
              >
                <Plus className="w-4 h-4" /> Salvar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* MODAL 1: Modo 1 Cômodo por Vez (15 min) */}
      <FocusRoomModal open={focusOpen} onOpenChange={setFocusOpen} />

      {/* MODAL 2: Iniciar Máquina de Lavar em 1 Toque */}
      <Dialog open={laundryDialogOpen} onOpenChange={setLaundryDialogOpen}>
        <DialogContent className="max-w-md sm:rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shirt className="w-5 h-5 text-sky-600" />
              Coloquei Roupa na Máquina
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <p className="text-sm text-muted-foreground">
              Toque na duração aproximada do ciclo. Vamos avisar aqui no Painel e no WhatsApp da família quando terminar, até alguém marcar <strong>"Já estendi!"</strong>.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { min: 35, title: 'Rápido (35 min)', sub: 'Dia a dia leve' },
                { min: 50, title: 'Normal (50 min)', sub: 'Ciclo padrão' },
                { min: 70, title: 'Longo (1h10)', sub: 'Roupas pesadas' },
                { min: 95, title: 'Cama/Banho (1h35)', sub: 'Lençóis e toalhas' },
              ].map((opt) => (
                <button
                  key={opt.min}
                  type="button"
                  disabled={startLaundryMutation.isPending}
                  onClick={() =>
                    startLaundryMutation.mutate({
                      minutes: opt.min,
                      label: `Máquina (${opt.title.split(' ')[0]})`,
                    })
                  }
                  className="p-4 rounded-2xl border bg-sky-500/5 hover:bg-sky-500/15 border-sky-500/25 text-left transition-all active:scale-[0.98]"
                >
                  <p className="font-bold text-sm text-sky-900 dark:text-sky-200">{opt.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: Salva-Janta Anti-Delivery (10–15 min) */}
      <Dialog open={dinnerDialogOpen} onOpenChange={setDinnerDialogOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto sm:rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UtensilsCrossed className="w-5 h-5 text-orange-600" />
              Salva-Janta em 15 Minutos (Zero Estresse)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <p className="text-sm text-muted-foreground">
              Cansados hoje? Escolha qualquer uma destas opções simples de 1 panela/frigideira e economize o valor do delivery!
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {QUICK_DINNERS.map((meal) => (
                <div
                  key={meal.title}
                  className="p-3.5 rounded-2xl border bg-card hover:border-orange-500/40 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm flex items-center gap-2">
                      <span className="text-xl">{meal.emoji}</span>
                      {meal.title}
                    </p>
                    <Badge variant="secondary" className="text-xs shrink-0">
                      ⏱️ {meal.time}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{meal.steps}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-muted-foreground">
                      Base: {meal.shoppingItems.join(', ')}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1.5"
                      onClick={() => addDinnerItemsToShopping(meal.shoppingItems)}
                    >
                      <ShoppingCart className="w-3 h-3" /> Pôr na Lista
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
