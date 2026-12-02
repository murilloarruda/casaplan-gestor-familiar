import { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Target,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  ArrowRight,
  ChevronLeft,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

interface RoomPreset {
  id: string;
  emoji: string;
  name: string;
  subtitle: string;
  colorClass: string;
  steps: { title: string; tip: string }[];
}

const ROOM_PRESETS: RoomPreset[] = [
  {
    id: 'cozinha',
    emoji: '🍳',
    name: 'Cozinha',
    subtitle: 'Pia, bancada e mesa livres em 15 min',
    colorClass: 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/15',
    steps: [
      {
        title: 'Guardar apenas o que já está limpo e seco',
        tip: 'Libere o escorredor ou a lava-louças primeiro para ter espaço.',
      },
      {
        title: 'Juntar toda a louça suja dentro da pia (ou lava-louças)',
        tip: 'Recolha copos e pratos da mesa e bancada. Lave o essencial ou deixe organizado na pia.',
      },
      {
        title: 'Passar um pano úmido na mesa e no balcão',
        tip: 'Bancada limpa dá sensação imediata de cozinha em ordem!',
      },
      {
        title: 'Verificar o lixo da pia',
        tip: 'Se estiver cheio, amarre o saco e deixe perto da porta.',
      },
    ],
  },
  {
    id: 'sala',
    emoji: '🛋️',
    name: 'Sala de Estar',
    subtitle: 'Sofá arrumado e chão livre sem distrações',
    colorClass: 'border-teal-500/30 bg-teal-500/5 hover:bg-teal-500/15',
    steps: [
      {
        title: 'Colocar numa cesta/sacola tudo que não é da sala',
        tip: 'REGRA DE OURO: Não vá guardar nos outros quartos agora! Só junte na cesta.',
      },
      {
        title: 'Ajeitar as almofadas e dobrar a manta do sofá',
        tip: 'O sofá é o centro visual da sala — arrumá-lo muda todo o ambiente.',
      },
      {
        title: 'Liberar a mesa de centro, rack e tapete',
        tip: 'Jogue papéis/embalagens no lixo e alinhe os controles remotos.',
      },
    ],
  },
  {
    id: 'quarto-casal',
    emoji: '🛏️',
    name: 'Quarto do Casal',
    subtitle: 'Um refúgio calmo para descansar',
    colorClass: 'border-indigo-500/30 bg-indigo-500/5 hover:bg-indigo-500/15',
    steps: [
      {
        title: 'Esticar o lençol e cobrir a cama',
        tip: 'Não precisa ser perfeito de hotel — só esticar já traz paz visual.',
      },
      {
        title: 'Colocar todas as roupas espalhadas no cesto de lavar',
        tip: 'Se alguma roupa estiver limpa, dobre rápido ou pendure num cabide só.',
      },
      {
        title: 'Liberar as mesinhas de cabeceira',
        tip: 'Retire copos usados, embalagens e papéis soltos.',
      },
    ],
  },
  {
    id: 'quarto-filha',
    emoji: '🧸',
    name: 'Quarto da Filha',
    subtitle: 'Brinquedos na caixa e amanhã preparado',
    colorClass: 'border-pink-500/30 bg-pink-500/5 hover:bg-pink-500/15',
    steps: [
      {
        title: 'Colocar os brinquedos do chão na caixa ou cesto',
        tip: 'Sem separar por pecinhas agora — o objetivo é liberar o chão rapidamente.',
      },
      {
        title: 'Levar roupas usadas e toalhas para o cesto de roupa suja',
        tip: 'Cheque embaixo ou em cima da cama e poltrona.',
      },
      {
        title: 'Arrumar a cama e os travesseiros/bichinhos',
        tip: 'Deixa o quarto aconchegante na hora.',
      },
      {
        title: 'Deixar a roupa ou uniforme de amanhã separado',
        tip: 'Isso evita correria e estresse pela manhã!',
      },
    ],
  },
  {
    id: 'banheiro',
    emoji: '🚿',
    name: 'Banheiro Express',
    subtitle: 'Pia, espelho e toalhas em ordem em 10 min',
    colorClass: 'border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/15',
    steps: [
      {
        title: 'Estender as toalhas e tirar roupas do chão/box',
        tip: 'Roupas sujas direto para o cesto.',
      },
      {
        title: 'Guardar produtos da bancada e passar pano/papel na pia',
        tip: 'Aproveite para tirar respingos do espelho.',
      },
      {
        title: 'Fechar a tampa do vaso, checar papel higiênico e lixo',
        tip: 'Pronto! Banheiro fresco e funcional.',
      },
    ],
  },
];

export function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.5);
    });
  } catch {
    // Ignorar se áudio bloqueado pelo navegador
  }
}

interface FocusRoomModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FocusRoomModal({ open, onOpenChange }: FocusRoomModalProps) {
  const queryClient = useQueryClient();
  const [selectedRoom, setSelectedRoom] = useState<RoomPreset | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const rewardedRef = useRef(false);

  const rewardMutation = useMutation({
    mutationFn: (roomName: string) => api.post('/api/routine/focus-complete', { room: roomName }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gamification'] });
    },
  });

  const finishSession = (room: RoomPreset) => {
    setRunning(false);
    setCompleted(true);
    playGentleChime();
    if (!rewardedRef.current) {
      rewardedRef.current = true;
      rewardMutation.mutate(room.name);
      toast.success(`🎉 ${room.name} concluído! +15 pontos para você!`);
    }
  };

  useEffect(() => {
    if (!running || !selectedRoom || completed) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          finishSession(selectedRoom);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, selectedRoom, completed]);

  const startRoom = (room: RoomPreset) => {
    setSelectedRoom(room);
    setStepIdx(0);
    setSecondsLeft(15 * 60);
    setCompleted(false);
    rewardedRef.current = false;
    setRunning(true);
  };

  const resetToMenu = () => {
    setRunning(false);
    setSelectedRoom(null);
    setStepIdx(0);
    setSecondsLeft(15 * 60);
    setCompleted(false);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const currentStep = selectedRoom ? selectedRoom.steps[stepIdx] : null;
  const stepProgress = selectedRoom
    ? Math.round(((completed ? selectedRoom.steps.length : stepIdx) / selectedRoom.steps.length) * 100)
    : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resetToMenu();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-lg sm:rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Target className="w-5 h-5 text-teal-600" />
            {selectedRoom ? `${selectedRoom.emoji} Foco: ${selectedRoom.name}` : 'Modo 1 Cômodo por Vez (15 min)'}
          </DialogTitle>
        </DialogHeader>

        {!selectedRoom ? (
          <div className="space-y-3 pt-1">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Escolha <strong>apenas um cômodo</strong> agora. Vamos mostrar <strong>um passo simples por vez</strong> para você terminar rápido, sem cansaço e sem espalhar coisas pela casa.
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {ROOM_PRESETS.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => startRoom(room)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all active:scale-[0.99] flex items-center justify-between gap-3 ${room.colorClass}`}
                >
                  <div className="flex items-center gap-3.5">
                    <span className="text-3xl">{room.emoji}</span>
                    <div>
                      <p className="font-bold text-base">{room.name}</p>
                      <p className="text-xs text-muted-foreground">{room.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ) : completed ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto">
              <Sparkles className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-bold">Parabéns! {selectedRoom.name} em ordem!</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Respire fundo e curta o ambiente arrumado. Você <strong>não precisa</strong> fazer a casa toda de uma vez — 15 minutos bem focados já mudam o dia!
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <Button variant="outline" onClick={resetToMenu}>
                Escolher outro cômodo
              </Button>
              <Button
                className="bg-teal-600 hover:bg-teal-700 text-white"
                onClick={() => {
                  resetToMenu();
                  onOpenChange(false);
                }}
              >
                Concluir e Descansar (+15 pts)
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            {/* Regra de Ouro anti-distração */}
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Regra de Ouro:</strong> Se achar objetos de outro quarto, apenas deixe perto da porta. <strong>Não saia deste cômodo</strong> até terminar!
              </span>
            </div>

            {/* Timer grande e tranquilo */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-muted/60 border">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                  Tempo restante no cômodo
                </p>
                <p className="text-3xl font-extrabold tabular-nums tracking-tight text-teal-700 dark:text-teal-300">
                  {mins}:{secs}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRunning((r) => !r)}
                  className="gap-1.5"
                >
                  {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {running ? 'Pausar' : 'Retomar'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSecondsLeft(15 * 60)}
                  title="Reiniciar 15 min"
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Progresso dos micro-passos */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>
                  Passo {stepIdx + 1} de {selectedRoom.steps.length}
                </span>
                <span>{stepProgress}% concluído</span>
              </div>
              <Progress value={stepProgress} className="h-2" />
            </div>

            {/* Único passo visível por vez */}
            {currentStep && (
              <div className="p-5 rounded-2xl border-2 border-teal-500/40 bg-teal-500/5 space-y-2">
                <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-600 text-white">
                  Faça só isto agora
                </span>
                <h4 className="text-lg sm:text-xl font-bold leading-snug pt-1">
                  {currentStep.title}
                </h4>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  💡 {currentStep.tip}
                </p>
              </div>
            )}

            {/* Botão principal grande */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => (stepIdx > 0 ? setStepIdx((i) => i - 1) : resetToMenu())}
                className="gap-1 text-muted-foreground"
              >
                <ChevronLeft className="w-4 h-4" />
                {stepIdx > 0 ? 'Passo anterior' : 'Trocar cômodo'}
              </Button>

              <Button
                type="button"
                size="lg"
                onClick={() => {
                  if (stepIdx + 1 < selectedRoom.steps.length) {
                    setStepIdx((i) => i + 1);
                  } else {
                    finishSession(selectedRoom);
                  }
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-2 px-6 rounded-xl shadow-sm"
              >
                <CheckCircle2 className="w-5 h-5" />
                {stepIdx + 1 < selectedRoom.steps.length ? 'Feito! Próximo Passo' : 'Finalizar Cômodo!'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
