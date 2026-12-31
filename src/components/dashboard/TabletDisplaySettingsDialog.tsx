import { ArrowDown, ArrowUp, Columns2, LayoutGrid, PanelLeft, RotateCcw, SlidersHorizontal, Square } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

export type TabletDisplayMode = 'cockpit-split' | 'classic' | 'wallboard';

export type TabletWidgetId =
  | 'routines'
  | 'weather'
  | 'agenda'
  | 'tasks'
  | 'school'
  | 'meals'
  | 'notes'
  | 'peace';

export interface TabletWidgetConfig {
  id: TabletWidgetId;
  enabled: boolean;
  wide?: boolean;
}

export interface TabletLayoutPreferences {
  mode: TabletDisplayMode;
  widgets: TabletWidgetConfig[];
}

export const TABLET_WIDGET_META: Record<
  TabletWidgetId,
  { label: string; description: string; emoji: string }
> = {
  routines: {
    label: 'Rotinas & Hábitos de Hoje',
    description: 'Checklist diário por membro com 1 toque',
    emoji: '⏰',
  },
  weather: {
    label: 'Previsão Hora a Hora',
    description: 'Gráfico de temperatura e chance de chuva (24h)',
    emoji: '🌦️',
  },
  agenda: {
    label: 'Agenda & Aniversários (7 dias)',
    description: 'Compromissos da semana e datas especiais',
    emoji: '📅',
  },
  tasks: {
    label: 'Tarefas da Casa',
    description: 'Lista interativa de afazeres pendentes',
    emoji: '✅',
  },
  school: {
    label: 'Escola & Mochila de Hoje',
    description: 'Aulas do dia e o que colocar na mochila',
    emoji: '🎒',
  },
  meals: {
    label: 'Cardápio de Hoje',
    description: 'Almoço e jantar planejados para o dia',
    emoji: '🍽️',
  },
  notes: {
    label: 'Mural de Recados',
    description: 'Post-its coloridos fixados pela família',
    emoji: '📌',
  },
  peace: {
    label: 'Rotina Guiada & Semáforo',
    description: 'Máquina de lavar, foco 15m e semáforo semanal',
    emoji: '🧺',
  },
};

export const DEFAULT_TABLET_LAYOUT: TabletLayoutPreferences = {
  mode: 'cockpit-split',
  widgets: [
    { id: 'routines', enabled: true, wide: true },
    { id: 'weather', enabled: true, wide: true },
    { id: 'agenda', enabled: true, wide: false },
    { id: 'tasks', enabled: true, wide: false },
    { id: 'school', enabled: true, wide: false },
    { id: 'meals', enabled: true, wide: false },
    { id: 'notes', enabled: true, wide: true },
    { id: 'peace', enabled: false, wide: true },
  ],
};

const STORAGE_KEY = 'casaplan_tablet_layout_v1';

export function loadTabletLayoutPreferences(): TabletLayoutPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TABLET_LAYOUT;
    const parsed = JSON.parse(raw);
    const validMode: TabletDisplayMode =
      parsed?.mode === 'classic' || parsed?.mode === 'wallboard' || parsed?.mode === 'cockpit-split'
        ? parsed.mode
        : DEFAULT_TABLET_LAYOUT.mode;

    const savedWidgets: TabletWidgetConfig[] = Array.isArray(parsed?.widgets) ? parsed.widgets : [];
    const seen = new Set<TabletWidgetId>();
    const merged: TabletWidgetConfig[] = [];

    for (const w of savedWidgets) {
      if (w?.id && w.id in TABLET_WIDGET_META && !seen.has(w.id)) {
        seen.add(w.id);
        merged.push({ id: w.id, enabled: Boolean(w.enabled), wide: Boolean(w.wide) });
      }
    }
    for (const def of DEFAULT_TABLET_LAYOUT.widgets) {
      if (!seen.has(def.id)) {
        merged.push({ ...def });
      }
    }
    return { mode: validMode, widgets: merged };
  } catch {
    return DEFAULT_TABLET_LAYOUT;
  }
}

export function saveTabletLayoutPreferences(prefs: TabletLayoutPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota
  }
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefs: TabletLayoutPreferences;
  onChange: (next: TabletLayoutPreferences) => void;
}

export function TabletDisplaySettingsDialog({ open, onOpenChange, prefs, onChange }: Props) {
  const setMode = (mode: TabletDisplayMode) => {
    onChange({ ...prefs, mode });
  };

  const toggleWidget = (id: TabletWidgetId, enabled: boolean) => {
    onChange({
      ...prefs,
      widgets: prefs.widgets.map((w) => (w.id === id ? { ...w, enabled } : w)),
    });
  };

  const toggleWide = (id: TabletWidgetId) => {
    onChange({
      ...prefs,
      widgets: prefs.widgets.map((w) => (w.id === id ? { ...w, wide: !w.wide } : w)),
    });
  };

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= prefs.widgets.length) return;
    const next = [...prefs.widgets];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange({ ...prefs, widgets: next });
  };

  const resetDefaults = () => {
    onChange({
      mode: DEFAULT_TABLET_LAYOUT.mode,
      widgets: DEFAULT_TABLET_LAYOUT.widgets.map((w) => ({ ...w })),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-teal-600" />
            Modos de Exibição &amp; Cards do Tablet
          </DialogTitle>
          <DialogDescription>
            Escolha o layout ideal para a tela do Tablet da Casa e personalize quais cards de informações aparecem e em qual ordem.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          {/* 1. Escolha do Modo de Exibição */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              1. Modo de Exibição
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('cockpit-split')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                  prefs.mode === 'cockpit-split'
                    ? 'border-teal-600 bg-teal-600/10 ring-1 ring-teal-600'
                    : 'bg-card hover:bg-muted/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <PanelLeft className="w-5 h-5 text-teal-600" />
                  {prefs.mode === 'cockpit-split' && (
                    <Badge className="bg-teal-600 text-white text-[10px]">Ativo</Badge>
                  )}
                </div>
                <p className="text-sm font-extrabold">Cockpit Lateral</p>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Cockpit vertical fixo à esquerda + cards personalizáveis ocupando toda a direita.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('wallboard')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                  prefs.mode === 'wallboard'
                    ? 'border-teal-600 bg-teal-600/10 ring-1 ring-teal-600'
                    : 'bg-card hover:bg-muted/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <LayoutGrid className="w-5 h-5 text-indigo-600" />
                  {prefs.mode === 'wallboard' && (
                    <Badge className="bg-teal-600 text-white text-[10px]">Ativo</Badge>
                  )}
                </div>
                <p className="text-sm font-extrabold">Mural Foco</p>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Tela cheia limpa focada nos seus cards escolhidos em mosaico amplo de parede.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('classic')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                  prefs.mode === 'classic'
                    ? 'border-teal-600 bg-teal-600/10 ring-1 ring-teal-600'
                    : 'bg-card hover:bg-muted/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Columns2 className="w-5 h-5 text-amber-600" />
                  {prefs.mode === 'classic' && (
                    <Badge className="bg-teal-600 text-white text-[10px]">Ativo</Badge>
                  )}
                </div>
                <p className="text-sm font-extrabold">Clássico</p>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Cockpit horizontal completo no topo + todos os módulos empilhados abaixo.
                </p>
              </button>
            </div>
          </div>

          {/* 2. Personalização dos Cards (ordem, visibilidade e largura) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                2. Cards do Painel ({prefs.widgets.filter((w) => w.enabled).length} ativos)
              </p>
              <span className="text-[11px] text-muted-foreground">
                Usado nos modos <strong>Cockpit Lateral</strong> e <strong>Mural Foco</strong>
              </span>
            </div>

            <div className="divide-y rounded-xl border overflow-hidden bg-card">
              {prefs.widgets.map((widget, idx) => {
                const meta = TABLET_WIDGET_META[widget.id];
                return (
                  <div
                    key={widget.id}
                    className={`p-3 flex items-center justify-between gap-3 transition-colors ${
                      widget.enabled ? 'bg-card' : 'bg-muted/30 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Switch
                        checked={widget.enabled}
                        onCheckedChange={(v) => toggleWidget(widget.id, v)}
                        aria-label={`Exibir ${meta.label}`}
                      />
                      <span className="text-lg leading-none select-none">{meta.emoji}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{meta.label}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{meta.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant={widget.wide ? 'secondary' : 'ghost'}
                        size="sm"
                        className="h-8 px-2 text-[11px] gap-1"
                        disabled={!widget.enabled}
                        onClick={() => toggleWide(widget.id)}
                        title={widget.wide ? 'Largura total (2 colunas)' : 'Largura normal (1 coluna)'}
                      >
                        {widget.wide ? <Columns2 className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{widget.wide ? 'Largo' : 'Normal'}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        disabled={idx === 0}
                        aria-label={`Subir ${meta.label}`}
                        onClick={() => moveWidget(idx, -1)}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        disabled={idx === prefs.widgets.length - 1}
                        aria-label={`Descer ${meta.label}`}
                        onClick={() => moveWidget(idx, 1)}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-2">
          <Button type="button" variant="ghost" size="sm" onClick={resetDefaults} className="gap-1.5 text-xs">
            <RotateCcw className="w-3.5 h-3.5" /> Restaurar Padrão
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==================== PERSONALIZAÇÃO DE CARDS NO DESKTOP ====================
export type DesktopWidgetId =
  | 'peace'
  | 'routines'
  | 'weather'
  | 'agenda'
  | 'tasks'
  | 'school'
  | 'meals'
  | 'market'
  | 'notes';

export interface DesktopWidgetConfig {
  id: DesktopWidgetId;
  enabled: boolean;
}

export const DESKTOP_WIDGET_META: Record<
  DesktopWidgetId,
  { label: string; description: string; emoji: string }
> = {
  peace: {
    label: 'Rotina Guiada & Semáforo',
    description: 'Foco 15m, máquina de lavar e semáforo semanal',
    emoji: '🧺',
  },
  routines: {
    label: 'Rotinas & Hábitos de Hoje',
    description: 'Checklist diário por membro com 1 toque',
    emoji: '⏰',
  },
  weather: {
    label: 'Previsão Hora a Hora',
    description: 'Gráfico de temperatura e chance de chuva (24h)',
    emoji: '🌦️',
  },
  agenda: {
    label: 'Agenda & Aniversários (7d)',
    description: 'Compromissos da semana e datas especiais',
    emoji: '📅',
  },
  tasks: {
    label: 'Tarefas da Casa',
    description: 'Lista rápida de afazeres pendentes',
    emoji: '✅',
  },
  school: {
    label: 'Escola & Mochila',
    description: 'Aulas de hoje/amanhã e itens da mochila',
    emoji: '🎒',
  },
  meals: {
    label: 'Cardápio de Hoje',
    description: 'Almoço e jantar planejados para o dia',
    emoji: '🍽️',
  },
  market: {
    label: 'Mercado Rápido',
    description: 'Itens pendentes na lista de compras',
    emoji: '🛒',
  },
  notes: {
    label: 'Mural de Recados',
    description: 'Post-its fixados pela família',
    emoji: '📌',
  },
};

export const DEFAULT_DESKTOP_WIDGETS: DesktopWidgetConfig[] = [
  { id: 'peace', enabled: true },
  { id: 'routines', enabled: true },
  { id: 'weather', enabled: true },
  { id: 'agenda', enabled: true },
  { id: 'tasks', enabled: true },
  { id: 'school', enabled: true },
  { id: 'meals', enabled: true },
  { id: 'market', enabled: true },
  { id: 'notes', enabled: true },
];

const DESKTOP_STORAGE_KEY = 'casaplan_desktop_layout_v1';

export function loadDesktopWidgets(): DesktopWidgetConfig[] {
  try {
    const raw = localStorage.getItem(DESKTOP_STORAGE_KEY);
    if (!raw) return DEFAULT_DESKTOP_WIDGETS.map((w) => ({ ...w }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_DESKTOP_WIDGETS.map((w) => ({ ...w }));
    const seen = new Set<DesktopWidgetId>();
    const merged: DesktopWidgetConfig[] = [];
    for (const w of parsed) {
      if (w?.id && w.id in DESKTOP_WIDGET_META && !seen.has(w.id)) {
        seen.add(w.id);
        merged.push({ id: w.id, enabled: Boolean(w.enabled) });
      }
    }
    for (const def of DEFAULT_DESKTOP_WIDGETS) {
      if (!seen.has(def.id)) merged.push({ ...def });
    }
    return merged;
  } catch {
    return DEFAULT_DESKTOP_WIDGETS.map((w) => ({ ...w }));
  }
}

export function saveDesktopWidgets(widgets: DesktopWidgetConfig[]) {
  try {
    localStorage.setItem(DESKTOP_STORAGE_KEY, JSON.stringify(widgets));
  } catch {
    // ignore storage quota
  }
}

export function DesktopDisplaySettingsDialog({
  open,
  onOpenChange,
  widgets,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  widgets: DesktopWidgetConfig[];
  onChange: (next: DesktopWidgetConfig[]) => void;
}) {
  const toggle = (id: DesktopWidgetId, enabled: boolean) => {
    onChange(widgets.map((w) => (w.id === id ? { ...w, enabled } : w)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-teal-600" />
            Personalizar Painel da Casa
          </DialogTitle>
          <DialogDescription>
            Escolha quais cards aparecem na sua tela inicial para manter o painel enxuto e focado no que você usa.
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y rounded-xl border overflow-hidden bg-card">
          {widgets.map((widget) => {
            const meta = DESKTOP_WIDGET_META[widget.id];
            return (
              <div
                key={widget.id}
                className={`p-3 flex items-center justify-between gap-3 transition-colors ${
                  widget.enabled ? 'bg-card' : 'bg-muted/30 opacity-70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Switch
                    checked={widget.enabled}
                    onCheckedChange={(v) => toggle(widget.id, v)}
                    aria-label={`Exibir ${meta.label}`}
                  />
                  <span className="text-lg leading-none select-none">{meta.emoji}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{meta.label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{meta.description}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(DEFAULT_DESKTOP_WIDGETS.map((w) => ({ ...w })))}
            className="gap-1.5 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restaurar Padrão
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
