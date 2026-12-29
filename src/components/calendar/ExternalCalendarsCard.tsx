import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  RefreshCw,
  Trash2,
  Pencil,
  CalendarCheck2,
  Copy,
  Unlink,
  Check,
  AlertCircle,
  Globe,
  Lock,
} from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface ExternalCalendar {
  id: string;
  name: string;
  ics_url: string;
  color: string;
  visibility: 'family' | 'private';
  is_enabled: boolean;
  last_sync_at: string | null;
  last_error: string | null;
  events_count: number;
}

const COLOR_PRESETS = [
  '#2563eb',
  '#0f766e',
  '#7c3aed',
  '#db2777',
  '#ea580c',
  '#0891b2',
  '#16a34a',
  '#475569',
];

function formatSyncTime(dt: string | null): string {
  if (!dt) return 'Nunca sincronizada';
  const d = new Date(dt.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return 'Sincronizada';
  return `Atualizada em ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function ExternalCalendarsCard({
  gcalStatus,
  syncGooglePending,
  onSyncGoogle,
  onConnectGoogle,
  onDisconnectGoogle,
}: {
  gcalStatus?: { oauthConfigured: boolean; connected: boolean; icsFeedUrl: string };
  syncGooglePending: boolean;
  onSyncGoogle: () => void;
  onConnectGoogle: () => void;
  onDisconnectGoogle: () => void;
}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExternalCalendar | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    ics_url: '',
    color: '#2563eb',
    visibility: 'family' as 'family' | 'private',
  });

  const { data } = useQuery({
    queryKey: ['external-calendars'],
    queryFn: () => api.get<{ calendars: ExternalCalendar[] }>('/api/calendar/external'),
  });

  const calendars = data?.calendars || [];

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['external-calendars'] });
    queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
    queryClient.invalidateQueries({ queryKey: ['calendar-dashboard'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return api.put(`/api/calendar/external/${editing.id}`, form);
      }
      return api.post<{
        calendar: ExternalCalendar;
        sync: { imported: number; updated: number } | null;
        syncError: string | null;
      }>('/api/calendar/external', form);
    },
    onSuccess: (res: any) => {
      invalidateAll();
      if (editing) {
        toast.success('Agenda atualizada!');
      } else if (res?.syncError) {
        toast.warning(`Agenda salva, mas falhou ao sincronizar agora: ${res.syncError}`);
      } else {
        toast.success(
          `Agenda adicionada! ${res?.sync?.imported || 0} evento(s) importado(s).`
        );
      }
      setModalOpen(false);
      setEditing(null);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar agenda.'),
  });

  const toggleEnabledMutation = useMutation({
    mutationFn: (cal: ExternalCalendar) =>
      api.put(`/api/calendar/external/${cal.id}`, { is_enabled: !cal.is_enabled }),
    onSuccess: () => invalidateAll(),
    onError: (err: any) => toast.error(err.message),
  });

  const syncOneMutation = useMutation({
    mutationFn: async (id: string) => {
      setSyncingId(id);
      return api.post<{ imported: number; updated: number; removed: number }>(`/api/calendar/external/${id}/sync`);
    },
    onSuccess: (res) => {
      invalidateAll();
      toast.success(`Sincronizada! ${res.imported} novo(s), ${res.updated} atualizado(s).`);
    },
    onError: (err: any) => {
      invalidateAll();
      toast.error(err.message || 'Falha ao sincronizar agenda.');
    },
    onSettled: () => setSyncingId(null),
  });

  const syncAllMutation = useMutation({
    mutationFn: () =>
      api.post<{ synced: number; failed: number; imported: number; updated: number }>('/api/calendar/external/sync-all'),
    onSuccess: (res) => {
      invalidateAll();
      if (res.failed > 0) {
        toast.warning(`${res.synced} agenda(s) sincronizada(s), ${res.failed} com erro.`);
      } else {
        toast.success(`Tudo sincronizado! ${res.imported} novo(s), ${res.updated} atualizado(s).`);
      }
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/calendar/external/${id}`),
    onSuccess: () => {
      invalidateAll();
      toast.success('Agenda removida e eventos sincronizados excluídos.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', ics_url: '', color: '#2563eb', visibility: 'family' });
    setModalOpen(true);
  };

  const openEdit = (cal: ExternalCalendar) => {
    setEditing(cal);
    setForm({
      name: cal.name,
      ics_url: cal.ics_url,
      color: cal.color || '#2563eb',
      visibility: cal.visibility === 'private' ? 'private' : 'family',
    });
    setModalOpen(true);
  };

  return (
    <>
      <Card className="border-blue-500/25 overflow-hidden">
        {/* Topo: Exportar Feed .ics / OAuth do Google Calendar */}
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3 bg-blue-500/[0.06] border-b border-blue-500/15">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">
              <CalendarCheck2 className="w-4 h-4 shrink-0" />
              <span>Google Calendar &amp; Agendas Compartilhadas</span>
            </div>
            <p className="text-xs text-muted-foreground hidden md:inline">
              Exporte a agenda da casa ou importe agendas compartilhadas via link secreto .ics
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {gcalStatus?.connected ? (
              <>
                <Badge className="bg-emerald-600 text-white">OAuth Conectado</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5 bg-card"
                  onClick={onSyncGoogle}
                  disabled={syncGooglePending}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncGooglePending ? 'animate-spin' : ''}`} />
                  Sincronizar OAuth
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs gap-1 text-muted-foreground"
                  onClick={onDisconnectGoogle}
                >
                  <Unlink className="w-3.5 h-3.5" /> Desconectar
                </Button>
              </>
            ) : (
              <>
                {gcalStatus?.oauthConfigured && (
                  <Button
                    size="sm"
                    variant="default"
                    className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={onConnectGoogle}
                  >
                    Conectar Conta Google
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5 bg-card"
                  onClick={() => {
                    navigator.clipboard.writeText(gcalStatus?.icsFeedUrl || '');
                    toast.success('Link .ics copiado! No Google Calendar, vá em Outras Agendas (+) → Do URL.');
                  }}
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar Feed .ics da Casa
                </Button>
              </>
            )}
          </div>
        </CardContent>

        {/* Seção Inferior: Agendas Externas Compartilhadas (.ics) Importadas */}
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                Agendas Compartilhadas Importadas ({calendars.length})
              </p>
              <p className="text-[11px] text-muted-foreground">
                Adicione agendas do Google Calendar (cônjuge, escola, trabalho) pelo endereço secreto iCal (.ics)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {calendars.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5 font-bold"
                  onClick={() => syncAllMutation.mutate()}
                  disabled={syncAllMutation.isPending}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
                  Sincronizar todas
                </Button>
              )}
              <Button
                size="sm"
                className="h-8 text-xs gap-1.5 font-bold bg-teal-600 hover:bg-teal-700 text-white"
                onClick={openNew}
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Agenda (.ics)
              </Button>
            </div>
          </div>

          {calendars.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300/90 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/40 p-4 text-center text-xs text-muted-foreground">
              Nenhuma agenda compartilhada importada ainda. Clique em{' '}
              <strong className="text-foreground">+ Adicionar Agenda (.ics)</strong> para trazer compromissos do Google Calendar para cá.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {calendars.map((cal) => (
                <div
                  key={cal.id}
                  className={cn(
                    'rounded-xl border p-3 flex items-center justify-between gap-2.5 transition-all',
                    cal.is_enabled
                      ? 'bg-slate-100/75 dark:bg-slate-800/50 border-slate-300/80 dark:border-slate-700/80'
                      : 'bg-muted/30 border-border/60 opacity-65'
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full mt-1 shrink-0 ring-2 ring-black/5"
                      style={{ backgroundColor: cal.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs sm:text-sm font-bold truncate">{cal.name}</p>
                        <Badge variant="outline" className="text-[10px] h-4 px-1.5 font-semibold">
                          {cal.events_count} ev.
                        </Badge>
                        {cal.visibility === 'private' ? (
                          <Lock className="w-3 h-3 text-muted-foreground shrink-0" />
                        ) : (
                          <Globe className="w-3 h-3 text-muted-foreground shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                        {formatSyncTime(cal.last_sync_at)}
                      </p>
                      {cal.last_error && (
                        <p className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1 mt-0.5 line-clamp-1" title={cal.last_error}>
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span className="truncate">{cal.last_error}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Switch
                      checked={cal.is_enabled}
                      onCheckedChange={() => toggleEnabledMutation.mutate(cal)}
                      aria-label={`Exibir agenda ${cal.name}`}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 touch-compact"
                      title="Sincronizar agora"
                      aria-label={`Sincronizar ${cal.name}`}
                      disabled={syncingId === cal.id}
                      onClick={() => syncOneMutation.mutate(cal.id)}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingId === cal.id ? 'animate-spin' : ''}`} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 touch-compact"
                      title="Editar agenda"
                      aria-label={`Editar ${cal.name}`}
                      onClick={() => openEdit(cal)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive touch-compact"
                      title="Remover agenda"
                      aria-label={`Remover ${cal.name}`}
                      onClick={async () => {
                        if (
                          await confirmDialog({
                            title: `Remover a agenda "${cal.name}"?`,
                            description: 'Todos os eventos importados desta agenda serão apagados do CasaPlan (sua agenda no Google não é afetada).',
                            confirmText: 'Remover',
                            variant: 'destructive',
                          })
                        ) {
                          deleteMutation.mutate(cal.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Adicionar / Editar Agenda Compartilhada (.ics) */}
      <Dialog
        open={modalOpen}
        onOpenChange={(v) => {
          setModalOpen(v);
          if (!v) setEditing(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar Agenda Compartilhada' : 'Adicionar Agenda Compartilhada (.ics)'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              No Google Calendar: abra as <strong>Configurações</strong> da agenda → <strong>Integrar agenda</strong> → copie o <strong>Endereço secreto em formato iCal</strong>.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="ext-cal-name">Nome da agenda</Label>
              <Input
                id="ext-cal-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Agenda da Escola, Trabalho Maria, Futebol"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ext-cal-url">Link secreto iCal (.ics)</Label>
              <Input
                id="ext-cal-url"
                value={form.ics_url}
                onChange={(e) => setForm({ ...form, ics_url: e.target.value })}
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Aceita links <code>https://</code> ou <code>webcal://</code> (Google, Apple iCloud e Outlook).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cor no calendário</Label>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {COLOR_PRESETS.map((c) => {
                    const active = form.color === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setForm({ ...form, color: c })}
                        aria-label={`Cor ${c}`}
                        className={cn(
                          'w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer touch-compact',
                          active ? 'ring-2 ring-offset-2 ring-foreground scale-110' : 'hover:scale-105'
                        )}
                        style={{ backgroundColor: c }}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Visibilidade</Label>
                <Select
                  value={form.visibility}
                  onValueChange={(v) => setForm({ ...form, visibility: v as 'family' | 'private' })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="family">Toda a família</SelectItem>
                    <SelectItem value="private">Privada (só eu)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                {saveMutation.isPending
                  ? 'Sincronizando...'
                  : editing
                  ? 'Salvar Alterações'
                  : 'Adicionar & Sincronizar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
