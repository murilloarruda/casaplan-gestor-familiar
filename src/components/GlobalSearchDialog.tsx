import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Car,
  CheckSquare,
  CreditCard,
  HeartPulse,
  Home,
  Search,
  ShoppingCart,
  StickyNote,
  Sun,
  Wallet,
  ArrowRight,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { getLocalTodayISO } from '@/lib/format';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface GlobalSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STATIC_ROUTES = [
  { title: 'Painel da Casa', sub: 'Visão geral e atalhos', path: '/', icon: Home, keywords: 'inicio home painel cockpit' },
  { title: 'Finanças & Contas', sub: 'Contas a pagar, receitas e extrato', path: '/financas', icon: Wallet, keywords: 'financas contas boletos receitas irpf csv' },
  { title: 'Cartões & Faturas', sub: 'Faturas mensais e limites', path: '/financas?tab=cartoes', icon: CreditCard, keywords: 'cartao credito fatura limite' },
  { title: 'Família & Saúde', sub: 'Prontuários, vacinas, sintomas e farmacinha', path: '/saude', icon: HeartPulse, keywords: 'saude medico vacina febre sintoma farmacinha' },
  { title: 'Alimentação & Mercado', sub: 'Lista de compras, cardápio e receitas', path: '/alimentacao', icon: ShoppingCart, keywords: 'mercado compras dispensa cardapio receita' },
  { title: 'Agenda & Calendário', sub: 'Compromissos e Google Calendar', path: '/calendario', icon: CalendarDays, keywords: 'agenda calendario evento aniversario' },
  { title: 'Previsão do Tempo', sub: 'Gráfico hora a hora e 7 dias', path: '/clima', icon: Sun, keywords: 'clima tempo chuva sol temperatura' },
  { title: 'Tarefas da Casa', sub: 'Afazeres e checklist', path: '/tarefas', icon: CheckSquare, keywords: 'tarefas limpeza casa' },
  { title: 'Manutenção — Veículos', sub: 'Carros, preventivas e orçamentos', path: '/manutencao/veiculos', icon: Car, keywords: 'carro veiculo revisao oleo ipva seguro' },
  { title: 'Manutenção — Casa', sub: 'Reparos, projetos e obras', path: '/manutencao/casa', icon: Home, keywords: 'reparo obra projeto reforma casa' },
  { title: 'Mural de Recados', sub: 'Post-its e avisos da família', path: '/recados', icon: StickyNote, keywords: 'recado aviso mural' },
];

export function GlobalSearchDialog({ open, onOpenChange }: GlobalSearchDialogProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const todayStr = getLocalTodayISO();

  const { data: tasksData } = useQuery({
    queryKey: ['tasks-dashboard'],
    queryFn: () => api.get<{ tasks: Array<{ id: string; title: string; status: string }> }>('/api/tasks'),
    enabled: open,
    staleTime: 60_000,
  });

  const { data: shopData } = useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: Array<{ id: string; name: string; is_checked: boolean }> }>('/api/shopping'),
    enabled: open,
    staleTime: 60_000,
  });

  const { data: profilesData } = useQuery({
    queryKey: ['vaccine-profiles'],
    queryFn: () => api.get<{ profiles: Array<{ id: string; name: string; profile_type?: string }> }>('/api/vaccines/profiles'),
    enabled: open,
    staleTime: 60_000,
  });

  const { data: notesData } = useQuery({
    queryKey: ['notes'],
    queryFn: () => api.get<{ notes: Array<{ id: string; content: string; author_name: string }> }>('/api/notes'),
    enabled: open,
    staleTime: 60_000,
  });

  const { data: calData } = useQuery({
    queryKey: ['calendar-dashboard', todayStr],
    queryFn: () => api.get<{ events: Array<{ id: string; title: string; start_at: string }> }>(`/api/calendar/unified?start=${todayStr}&end=${todayStr}`),
    enabled: open,
    staleTime: 60_000,
  });

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{ id: string; title: string; sub: string; path: string; badge?: string; icon: any }> = [];

    const routeMatches = STATIC_ROUTES.filter(
      (r) =>
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.sub.toLowerCase().includes(q) ||
        r.keywords.toLowerCase().includes(q)
    ).slice(0, q ? 5 : 6);

    routeMatches.forEach((r) => {
      out.push({ id: `route-${r.path}`, title: r.title, sub: r.sub, path: r.path, badge: 'Tela', icon: r.icon });
    });

    if (q.length >= 2) {
      (tasksData?.tasks || [])
        .filter((t) => t.title.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((t) => {
          out.push({
            id: `task-${t.id}`,
            title: t.title,
            sub: t.status === 'done' ? 'Tarefa concluída' : 'Tarefa pendente',
            path: '/tarefas',
            badge: 'Tarefa',
            icon: CheckSquare,
          });
        });

      (shopData?.items || [])
        .filter((i) => i.name.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((i) => {
          out.push({
            id: `shop-${i.id}`,
            title: i.name,
            sub: i.is_checked ? 'Comprado' : 'Na lista de compras',
            path: '/alimentacao',
            badge: 'Mercado',
            icon: ShoppingCart,
          });
        });

      (profilesData?.profiles || [])
        .filter((p) => p.name.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((p) => {
          out.push({
            id: `prof-${p.id}`,
            title: p.name,
            sub: 'Prontuário de Saúde',
            path: '/saude',
            badge: 'Saúde',
            icon: Users,
          });
        });

      (notesData?.notes || [])
        .filter((n) => n.content.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((n) => {
          out.push({
            id: `note-${n.id}`,
            title: n.content,
            sub: `Recado de ${n.author_name}`,
            path: '/recados',
            badge: 'Recado',
            icon: StickyNote,
          });
        });

      (calData?.events || [])
        .filter((e) => e.title.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((e) => {
          out.push({
            id: `ev-${e.id}`,
            title: e.title,
            sub: 'Evento na Agenda',
            path: '/calendario',
            badge: 'Agenda',
            icon: CalendarDays,
          });
        });
    }

    return out;
  }, [query, tasksData, shopData, profilesData, notesData, calData]);

  const handleSelect = (path: string) => {
    onOpenChange(false);
    setQuery('');
    navigate(path);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden gap-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Busca Global no CasaPlan</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2.5 px-4 py-3 border-b bg-muted/30">
          <Search className="w-4 h-4 text-teal-600 shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar telas, tarefas, mercado, membros, recados..."
            className="border-0 bg-transparent shadow-none focus-visible:ring-0 h-8 text-sm px-0"
          />
          <Badge variant="outline" className="text-[10px] font-mono shrink-0">ESC</Badge>
        </div>

        <div className="max-h-[360px] overflow-y-auto divide-y p-1.5">
          {results.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              Nenhum resultado encontrado para &ldquo;{query}&rdquo;.
            </p>
          ) : (
            results.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelect(r.path)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-muted/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold truncate">{r.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{r.sub}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.badge && (
                      <Badge variant="secondary" className="text-[10px] font-bold">
                        {r.badge}
                      </Badge>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
