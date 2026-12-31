import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckSquare,
  CalendarPlus,
  Loader2,
  X,
  Mic,
  MicOff,
  ShoppingCart,
  Thermometer,
  Shirt,
  Camera,
  StickyNote,
  Sparkles,
  Send,
} from 'lucide-react';
import { api, Category, Member } from '@/lib/api';
import { parseNaturalCommand } from '@/lib/jarvis-parser';
import { getLocalTodayISO } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { isPinCurrentlyUnlocked } from '@/components/PinGuard';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type QuickMode = 'menu' | 'expense' | 'income' | 'task' | 'event' | 'shopping' | 'fever' | 'note' | 'photo';

const QUICK_SHOP_CATS = ['Mercado', 'Hortifruti', 'Açougue', 'Padaria', 'Farmácia', 'Limpeza', 'Outros'];
const QUICK_NOTE_COLORS = ['#fef08a', '#bfdbfe', '#bbf7d0', '#fbcfe8', '#fed7aa'];

interface QuickActionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: QuickMode;
}

export const QuickActionSheet = ({ open, onOpenChange, initialMode }: QuickActionSheetProps) => {
  const { user } = useAuth();
  const { isKioskMode, isTabletDevice } = useAppSidebar();
  const queryClient = useQueryClient();
  const today = getLocalTodayISO();

  const [pinUnlocked, setPinUnlocked] = useState(() => isPinCurrentlyUnlocked());
  useEffect(() => {
    const sync = () => setPinUnlocked(isPinCurrentlyUnlocked());
    window.addEventListener('casaplan-pin-change', sync);
    return () => window.removeEventListener('casaplan-pin-change', sync);
  }, [open]);

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
    staleTime: 60_000,
    enabled: open,
  });

  const hasConfiguredPin =
    settingsData?.settings?.has_parental_pin === '1' ||
    Boolean((settingsData?.settings?.parental_pin || '').trim());
  const hideFinanceOnLockedTablet =
    (isKioskMode || isTabletDevice || user?.role === 'tablet') &&
    (hasConfiguredPin || user?.role === 'tablet') &&
    !pinUnlocked;

  const [mode, setMode] = useState<QuickMode>('menu');
  const [naturalText, setNaturalText] = useState('');
  const [listening, setListening] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoSubject, setPhotoSubject] = useState('');
  const [photoProfileId, setPhotoProfileId] = useState<string | null>(null);
  const medicalPhotoRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && initialMode) {
      if ((initialMode === 'expense' || initialMode === 'income') && hideFinanceOnLockedTablet) {
        setMode('menu');
      } else {
        setMode(initialMode);
      }
    }
  }, [open, initialMode, hideFinanceOnLockedTablet]);

  const handleQuickLaundry = async () => {
    try {
      await api.post('/api/laundry/start', { minutes: 50, label: 'Máquina (50 min)' });
      queryClient.invalidateQueries({ queryKey: ['peace-hub'] });
      toast.success('🧺 Máquina iniciada (50 min)! Avisaremos no Painel e WhatsApp.');
      resetAndClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao iniciar máquina.');
    }
  };

  const { data: healthProfilesData } = useQuery({
    queryKey: ['vaccine-profiles'],
    queryFn: () => api.get<{ profiles: Array<{ id: string; name: string; profile_type?: string }> }>('/api/vaccines/profiles'),
    enabled: open && mode === 'photo',
    staleTime: 60_000,
  });
  const healthProfiles = healthProfilesData?.profiles || [];

  const handleQuickMedicalPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const defaultProfile = healthProfiles[0] || null;
    const selectedProfile = photoProfileId
      ? healthProfiles.find((p) => p.id === photoProfileId) || null
      : (!photoSubject ? defaultProfile : healthProfiles.find((p) => p.name === photoSubject) || null);
    const chosenSubject = (photoSubject || selectedProfile?.name || members[0]?.name || user?.name || 'Família').trim();
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await api.post<{ url: string }>('/api/uploads', fd);
      await api.post('/api/health-records/quick-photo', {
        file_url: uploaded.url,
        profile_id: selectedProfile?.id || null,
        subject_name: chosenSubject,
      });
      queryClient.invalidateQueries({ queryKey: ['vault'] });
      queryClient.invalidateQueries({ queryKey: ['health-records'] });
      queryClient.invalidateQueries({ queryKey: ['health-exams'] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success(`📸 Papel médico guardado em Saúde & Exames de ${chosenSubject}!`);
      resetAndClose();
    } catch (err: any) {
      toast.error(err.message || 'Falha ao salvar foto.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const applyNaturalCommand = async (rawText: string, sourceLabel: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    const parsed = parseNaturalCommand(trimmed, { allowFinance: !hideFinanceOnLockedTablet });

    if (parsed.mode === 'shopping' && parsed.directShoppingItem) {
      await api.post('/api/shopping', { name: parsed.directShoppingItem, quantity: '1 un', category: 'Mercado' });
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success(`${sourceLabel} "${parsed.directShoppingItem}" adicionado à Lista de Compras!`);
      resetAndClose();
      return;
    }

    if (parsed.mode === 'note') {
      setMode('note');
      setNoteText(parsed.title);
      toast.info(`${sourceLabel} Recado preenchido!`);
      return;
    }

    if (parsed.mode === 'task') {
      setMode('task');
      setTitle(parsed.title);
      toast.info(`${sourceLabel} Tarefa preenchida!`);
      return;
    }

    if (parsed.mode === 'income') {
      setMode('income');
      setTitle(parsed.title);
      if (parsed.amount) setAmount(parsed.amount);
      toast.info(`${sourceLabel} Entrada preenchida!`);
      return;
    }

    if (parsed.mode === 'expense') {
      setMode('expense');
      setTitle(parsed.title);
      if (parsed.amount) setAmount(parsed.amount);
      setAlreadyPaid(Boolean(parsed.alreadyPaid));
      toast.info(`${sourceLabel} Despesa preenchida!`);
      return;
    }

    setMode('event');
    setTitle(parsed.title);
    toast.info(`${sourceLabel} Compromisso preenchido!`);
  };

  const startVoiceCommand = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error('Reconhecimento de voz não suportado neste navegador. Use Chrome ou Edge.');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    setListening(true);

    recognition.onresult = async (event: any) => {
      const transcript: string = event.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (!transcript) return;
      await applyNaturalCommand(transcript, '🎙️');
    };

    recognition.onerror = () => {
      setListening(false);
      toast.error('Não foi possível ouvir. Tente novamente.');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  // Estados rápidos
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [categoryId, setCategoryId] = useState('');
  const [splitType, setSplitType] = useState<'none' | 'equal' | 'proportional'>('proportional');
  const [alreadyPaid, setAlreadyPaid] = useState(false);

  const [assigneeId, setAssigneeId] = useState(user?.id || '');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');

  // Compras, Recado & Febre rápidos
  const [shopQty, setShopQty] = useState('1 un');
  const [shopCategory, setShopCategory] = useState('Mercado');
  const [noteText, setNoteText] = useState('');
  const [noteColor, setNoteColor] = useState('#fef08a');
  const [feverPatient, setFeverPatient] = useState('');
  const [feverTemp, setFeverTemp] = useState('');
  const [feverMed, setFeverMed] = useState('');
  const [feverInterval, setFeverInterval] = useState('6');

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
    enabled: open,
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
    enabled: open,
  });

  const members = (membersData?.members || []).filter((m) => m.role !== 'tablet');
  const rawCategories = (catData?.categories || []).filter((c) =>
    mode === 'income' ? c.type === 'income' : c.type === 'expense'
  );
  const categories = (() => {
    const parents = rawCategories.filter((c) => !c.parent_id);
    const out: Array<Category & { displayLabel: string }> = [];
    for (const p of parents) {
      out.push({ ...p, displayLabel: p.name });
      for (const sub of rawCategories.filter((c) => c.parent_id === p.id)) {
        out.push({ ...sub, displayLabel: `${p.name} › ${sub.name}` });
      }
    }
    const addedIds = new Set(out.map((x) => x.id));
    for (const rest of rawCategories) {
      if (!addedIds.has(rest.id)) out.push({ ...rest, displayLabel: rest.name });
    }
    return out;
  })();

  const resetAndClose = () => {
    setMode('menu');
    setNaturalText('');
    setTitle('');
    setAmount('');
    setDate(today);
    setCategoryId('');
    setAlreadyPaid(false);
    setLocation('');
    setNoteText('');
    setShopCategory('Mercado');
    onOpenChange(false);
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'expense' || mode === 'income') {
        return api.post('/api/transactions', {
          title,
          type: mode,
          amount: Number(amount.replace(',', '.')),
          due_date: date,
          category_id: categoryId || null,
          status: alreadyPaid ? 'paid' : 'pending',
          paid_by_id: alreadyPaid ? user?.id : null,
          owner_id: user?.id,
          visibility: 'family',
          split_type: mode === 'expense' ? splitType : 'none',
          split_member_ids: members.map((m) => m.id),
        });
      }
      if (mode === 'task') {
        return api.post('/api/tasks', {
          title,
          due_date: date || null,
          priority,
          assigned_to: assigneeId || null,
          visibility: 'family',
        });
      }
      if (mode === 'event') {
        return api.post('/api/calendar/events', {
          title,
          location: location || null,
          start_at: `${date} ${startTime}:00`,
          end_at: `${date} ${endTime}:00`,
          all_day: false,
          visibility: 'family',
          sync_google: true,
        });
      }
      if (mode === 'shopping') {
        return api.post('/api/shopping', { name: title, quantity: shopQty || '1 un', category: shopCategory || 'Mercado' });
      }
      if (mode === 'note') {
        return api.post('/api/notes', { content: noteText.trim(), color: noteColor });
      }
      if (mode === 'fever') {
        return api.post('/api/fever-logs', {
          patient_name: feverPatient,
          temperature: feverTemp || null,
          medication_name: feverMed || null,
          interval_hours: feverMed ? Number(feverInterval) : null,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      toast.success('Registrado com sucesso!');
      resetAndClose();
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar.'),
  });

  return (
    <Drawer
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) setMode('menu');
        onOpenChange(isOpen);
      }}
    >
      <DrawerContent className="max-w-lg mx-auto pb-safe">
        <DrawerHeader className="flex flex-row items-center justify-between pb-2">
          <DrawerTitle className="text-base">
            {mode === 'menu' && 'Lançamento Rápido'}
            {mode === 'expense' && 'Nova Conta / Despesa'}
            {mode === 'income' && 'Novo Salário / Entrada'}
            {mode === 'task' && 'Nova Tarefa da Casa'}
            {mode === 'event' && 'Novo Compromisso'}
            {mode === 'shopping' && 'Adicionar à Lista de Compras'}
            {mode === 'note' && 'Recado pro Mural / Tablet'}
            {mode === 'photo' && 'Foto de Papel Médico / Exame'}
            {mode === 'fever' && 'Registrar Febre / Remédio'}
          </DrawerTitle>
          {mode !== 'menu' && (
            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => setMode('menu')}>
              <X className="w-4 h-4 mr-1" /> Voltar
            </Button>
          )}
        </DrawerHeader>

        <div className="px-4 pb-6">
          {mode === 'menu' ? (
            <div className="space-y-3 pt-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!naturalText.trim()) return;
                  await applyNaturalCommand(naturalText, '✨');
                  setNaturalText('');
                }}
                className="flex items-center gap-2 p-2 rounded-2xl border border-teal-500/35 bg-gradient-to-r from-teal-500/8 to-sky-500/8"
              >
                <Sparkles className="w-4 h-4 text-teal-600 shrink-0 ml-1" />
                <Input
                  value={naturalText}
                  onChange={(e) => setNaturalText(e.target.value)}
                  placeholder={
                    hideFinanceOnLockedTablet
                      ? 'Ex: "Comprar leite", "Tarefa tirar lixo", "Recado: sair às 15h"...'
                      : 'JARVIS: "Mercado 145", "Comprar pão", "Tarefa pagar luz"...'
                  }
                  className="h-9 border-0 bg-transparent shadow-none focus-visible:ring-0 text-xs sm:text-sm px-1"
                />
                <Button type="submit" size="sm" className="h-8 px-3 bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1 shrink-0">
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>

              <button
                type="button"
                onClick={startVoiceCommand}
                className={`w-full flex items-center justify-center gap-2.5 p-3.5 rounded-2xl border font-semibold text-sm transition-all ${
                  listening
                    ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                    : 'bg-teal-600/10 text-teal-700 dark:text-teal-300 border-teal-600/30 hover:bg-teal-600/20'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                <span>
                  {listening
                    ? 'Ouvindo... Fale agora!'
                    : hideFinanceOnLockedTablet
                      ? 'Falar para Lançar (Ex: "Comprar leite", "Tarefa tirar lixo")'
                      : 'Falar para Lançar (Ex: "Gastei 85 na farmácia")'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-3">
              {!hideFinanceOnLockedTablet && (
                <>
                  <button
                    type="button"
                    onClick={() => setMode('expense')}
                    className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border bg-rose-500/5 hover:bg-rose-500/10 border-rose-500/20 active:scale-[0.98] transition-all"
                  >
                    <ArrowDownCircle className="w-8 h-8 text-rose-600" />
                    <span className="text-sm font-semibold">Nova Conta</span>
                    <span className="text-[11px] text-muted-foreground">Despesa ou compra</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('income')}
                    className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border bg-emerald-500/5 hover:bg-emerald-500/10 border-emerald-500/20 active:scale-[0.98] transition-all"
                  >
                    <ArrowUpCircle className="w-8 h-8 text-emerald-600" />
                    <span className="text-sm font-semibold">Salário / Entrada</span>
                    <span className="text-[11px] text-muted-foreground">Recebimento</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setMode('task')}
                className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border bg-teal-500/5 hover:bg-teal-500/10 border-teal-500/20 active:scale-[0.98] transition-all"
              >
                <CheckSquare className="w-8 h-8 text-teal-600" />
                <span className="text-sm font-semibold">Nova Tarefa</span>
                <span className="text-[11px] text-muted-foreground">Afazer da casa</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('event')}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border bg-blue-500/5 hover:bg-blue-500/10 border-blue-500/20 active:scale-[0.98] transition-all"
              >
                <CalendarPlus className="w-7 h-7 text-blue-600" />
                <span className="text-sm font-semibold">Compromisso</span>
                <span className="text-[11px] text-muted-foreground">Agenda & Google</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('shopping')}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border bg-orange-500/5 hover:bg-orange-500/10 border-orange-500/20 active:scale-[0.98] transition-all"
              >
                <ShoppingCart className="w-7 h-7 text-orange-600" />
                <span className="text-sm font-semibold">Compras</span>
                <span className="text-[11px] text-muted-foreground">Lista do mercado</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('fever')}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border bg-pink-500/5 hover:bg-pink-500/10 border-pink-500/20 active:scale-[0.98] transition-all"
              >
                <Thermometer className="w-7 h-7 text-pink-600" />
                <span className="text-sm font-semibold">Febre / Remédio</span>
                <span className="text-[11px] text-muted-foreground">Diário de saúde</span>
              </button>

              <button
                type="button"
                onClick={handleQuickLaundry}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border bg-sky-500/5 hover:bg-sky-500/10 border-sky-500/20 active:scale-[0.98] transition-all"
              >
                <Shirt className="w-7 h-7 text-sky-600" />
                <span className="text-sm font-semibold">Liguei Máquina</span>
                <span className="text-[11px] text-muted-foreground">Aviso em 50 min</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('note')}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border bg-amber-500/5 hover:bg-amber-500/10 border-amber-500/25 active:scale-[0.98] transition-all"
              >
                <StickyNote className="w-7 h-7 text-amber-600" />
                <span className="text-sm font-semibold">Recado p/ Casa</span>
                <span className="text-[11px] text-muted-foreground">Aparece no Tablet</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!photoSubject && members.length > 0) setPhotoSubject(members[0].name);
                  setMode('photo');
                }}
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border bg-violet-500/5 hover:bg-violet-500/10 border-violet-500/20 active:scale-[0.98] transition-all"
              >
                <Camera className="w-7 h-7 text-violet-600" />
                <span className="text-sm font-semibold">Papel Médico</span>
                <span className="text-[11px] text-muted-foreground">Escolher membro & foto</span>
              </button>
              </div>
              <input
                ref={medicalPhotoRef}
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                onChange={handleQuickMedicalPhoto}
                className="hidden"
              />
            </div>
          ) : mode === 'photo' ? (
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>De quem é este exame / receita?</Label>
                {healthProfiles.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {healthProfiles.map((p) => {
                      const active = (photoProfileId || healthProfiles[0]?.id) === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setPhotoProfileId(p.id);
                            setPhotoSubject(p.name);
                          }}
                          className={`px-3.5 py-2 rounded-xl border text-sm font-semibold transition-all ${
                            active
                              ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                              : 'bg-background hover:bg-muted border-border'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                ) : members.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {members.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPhotoProfileId(null);
                          setPhotoSubject(m.name);
                        }}
                        className={`px-3.5 py-2 rounded-xl border text-sm font-semibold transition-all ${
                          (photoSubject || members[0]?.name) === m.name
                            ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                            : 'bg-background hover:bg-muted border-border'
                        }`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Input
                    className="h-11"
                    value={photoSubject}
                    onChange={(e) => setPhotoSubject(e.target.value)}
                    placeholder="Nome do membro da família"
                  />
                )}
              </div>

              <Button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => medicalPhotoRef.current?.click()}
                className="w-full h-12 text-base bg-violet-600 hover:bg-violet-700 text-white gap-2"
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Camera className="w-5 h-5" />
                )}
                {uploadingPhoto ? 'Enviando documento...' : 'Tirar Foto ou Escolher PDF'}
              </Button>
              <input
                ref={medicalPhotoRef}
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                onChange={handleQuickMedicalPhoto}
                className="hidden"
              />
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitMutation.mutate();
              }}
              className="space-y-4 pt-2"
            >
              {mode !== 'fever' && mode !== 'note' && (
                <div className="space-y-1.5">
                  <Label>{mode === 'shopping' ? 'Item para Comprar' : 'Título'}</Label>
                  <Input
                    className="h-11 text-base"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      mode === 'expense' ? 'Ex: Supermercado, Farmácia, Luz'
                        : mode === 'income' ? 'Ex: Salário, Freela'
                          : mode === 'task' ? 'Ex: Comprar gás, Levar cachorro'
                            : mode === 'shopping' ? 'Ex: Leite, Café, Pão, Detergente'
                              : 'Ex: Consulta médica, Reunião'
                    }
                    required
                    autoFocus
                  />
                </div>
              )}

              {mode === 'shopping' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Quantidade</Label>
                    <Input className="h-11" value={shopQty} onChange={(e) => setShopQty(e.target.value)} placeholder="Ex: 2 un, 1 kg" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Corredor / Setor</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_SHOP_CATS.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setShopCategory(cat)}
                          className={`touch-compact px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                            shopCategory === cat
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'bg-background hover:bg-muted border-border text-muted-foreground'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {mode === 'note' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Mensagem para o Mural da Casa</Label>
                    <Textarea
                      rows={3}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Ex: Chego às 19h • Já comprei pão • Deixei almoço pronto na geladeira"
                      className="text-base"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Cor do post-it:</span>
                    {QUICK_NOTE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNoteColor(c)}
                        className={`touch-compact w-7 h-7 rounded-full border-2 transition-transform ${
                          noteColor === c ? 'border-foreground scale-110' : 'border-black/15'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Cor ${c}`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {mode === 'fever' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Criança / Membro</Label>
                      <Input className="h-11" value={feverPatient} onChange={(e) => setFeverPatient(e.target.value)} placeholder="Ex: Pedro" required />
                    </div>
                    <div className="space-y-1">
                      <Label>Temperatura (°C)</Label>
                      <Input className="h-11" type="number" inputMode="decimal" step="0.1" value={feverTemp} onChange={(e) => setFeverTemp(e.target.value)} placeholder="38.2" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Remédio (opcional)</Label>
                      <Input className="h-11" value={feverMed} onChange={(e) => setFeverMed(e.target.value)} placeholder="Dipirona / Paracetamol" />
                    </div>
                    <div className="space-y-1">
                      <Label>Intervalo (h)</Label>
                      <Select value={feverInterval} onValueChange={setFeverInterval}>
                        <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="4">4 em 4h</SelectItem>
                          <SelectItem value="6">6 em 6h</SelectItem>
                          <SelectItem value="8">8 em 8h</SelectItem>
                          <SelectItem value="12">12 em 12h</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {(mode === 'expense' || mode === 'income') && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="quick-amount">Valor (R$)</Label>
                      <CurrencyInput
                        id="quick-amount"
                        className="h-11 text-base font-semibold"
                        placeholder="0,00"
                        value={amount}
                        onValueChange={setAmount}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Data</Label>
                      <Input className="h-11" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Categoria</Label>
                      <Select value={categoryId} onValueChange={setCategoryId}>
                        <SelectTrigger className="h-11"><SelectValue placeholder="Escolha..." /></SelectTrigger>
                        <SelectContent>
                          {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.displayLabel}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>

                    {mode === 'expense' && (
                      <div className="space-y-1.5">
                        <Label>Rateio</Label>
                        <Select value={splitType} onValueChange={(v: any) => setSplitType(v)}>
                          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="proportional">Proporcional</SelectItem>
                            <SelectItem value="equal">Igualitário</SelectItem>
                            <SelectItem value="none">Sem rateio</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>

                  <label className="flex items-center gap-2.5 py-1 text-sm cursor-pointer">
                    <Checkbox checked={alreadyPaid} onCheckedChange={(v) => setAlreadyPaid(Boolean(v))} />
                    <span>{mode === 'income' ? 'Já recebido' : 'Já paguei agora'}</span>
                  </label>
                </>
              )}

              {mode === 'task' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Responsável</Label>
                    <Select value={assigneeId || 'none'} onValueChange={(v) => setAssigneeId(v === 'none' ? '' : v)}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Qualquer um</SelectItem>
                        {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Prazo</Label>
                    <Input className="h-11" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <Label>Prioridade</Label>
                    <Select value={priority} onValueChange={(v: any) => setPriority(v)}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Baixa</SelectItem>
                        <SelectItem value="medium">Média</SelectItem>
                        <SelectItem value="high">Alta</SelectItem>
                        <SelectItem value="urgent">Urgente</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {mode === 'event' && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1.5">
                      <Label>Data</Label>
                      <Input className="h-11" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Início</Label>
                      <Input className="h-11" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Fim</Label>
                      <Input className="h-11" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Local (opcional)</Label>
                    <Input className="h-11" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Endereço ou clínica" />
                  </div>
                </>
              )}

              <Button type="submit" className="w-full h-12 text-base bg-teal-600 hover:bg-teal-700 text-white" disabled={submitMutation.isPending}>
                {submitMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Salvar Agora
              </Button>
            </form>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
};
