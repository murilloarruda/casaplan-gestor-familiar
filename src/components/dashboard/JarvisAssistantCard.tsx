import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  HeartPulse,
  Loader2,
  Search,
  Send,
  Sparkles,
  Umbrella,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface JarvisAssistantCardProps {
  userFirstName: string;
  hourNow: number;
  weather?: any;
  pendingBillsCount: number;
  overdueTasksCount: number;
  pendingTasksCount: number;
  healthAlertsCount: number;
  maintAlertsCount: number;
  upcomingEventsCount: number;
  speaking: boolean;
  onToggleSpeak: () => void;
  onOpenCommand: () => void;
}

export function JarvisAssistantCard({
  userFirstName,
  hourNow,
  weather,
  pendingBillsCount,
  overdueTasksCount,
  pendingTasksCount,
  healthAlertsCount,
  maintAlertsCount,
  upcomingEventsCount,
  speaking,
  onToggleSpeak,
  onOpenCommand,
}: JarvisAssistantCardProps) {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answerObj, setAnswerObj] = useState<{
    answer: string;
    actionLabel: string | null;
    actionTo: string | null;
  } | null>(null);

  const isMorning = hourNow >= 5 && hourNow < 12;
  const isAfternoon = hourNow >= 12 && hourNow < 18;

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setAsking(true);
    try {
      const res = await api.get<{ answer: string; actionLabel: string | null; actionTo: string | null }>(
        `/api/jarvis/ask?q=${encodeURIComponent(q)}`
      );
      setAnswerObj(res);
    } catch {
      setAnswerObj({
        answer: 'Não consegui consultar agora. Tente novamente em instantes.',
        actionLabel: null,
        actionTo: null,
      });
    } finally {
      setAsking(false);
    }
  };

  const summaryLine = (() => {
    const parts: string[] = [];
    if (weather?.rainAlert) {
      parts.push(`chuva prevista (${weather?.rainProbability ?? 0}%)`);
    }
    if (pendingBillsCount > 0) {
      parts.push(`${pendingBillsCount} conta(s) pendente(s)`);
    }
    if (healthAlertsCount > 0) {
      parts.push(`${healthAlertsCount} alerta(s) de saúde`);
    }
    if (overdueTasksCount > 0) {
      parts.push(`${overdueTasksCount} tarefa(s) em atraso`);
    } else if (pendingTasksCount > 0) {
      parts.push(`${pendingTasksCount} tarefa(s) para hoje`);
    }
    if (maintAlertsCount > 0) {
      parts.push(`${maintAlertsCount} revisão(ões) de manutenção`);
    }
    if (parts.length === 0) {
      return isMorning
        ? 'Tudo sob controle para começar o dia tranquilo.'
        : isAfternoon
          ? 'Casa em ordem nesta tarde — nenhuma pendência crítica.'
          : 'Dia fechado com tranquilidade. Tudo em dia para amanhã.';
    }
    return `Atenção para: ${parts.join(' • ')}.`;
  })();

  const actionChips: Array<{ label: string; to: string; icon: any; tone: string }> = [];

  if (pendingBillsCount > 0) {
    actionChips.push({
      label: `${pendingBillsCount} conta(s) em Finanças`,
      to: '/financas',
      icon: Wallet,
      tone: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20',
    });
  }
  if (healthAlertsCount > 0) {
    actionChips.push({
      label: `${healthAlertsCount} pendência(s) em Saúde`,
      to: '/saude',
      icon: HeartPulse,
      tone: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20',
    });
  }
  if (overdueTasksCount > 0 || pendingTasksCount > 0) {
    actionChips.push({
      label: overdueTasksCount > 0 ? `${overdueTasksCount} tarefa(s) atrasada(s)` : `${pendingTasksCount} tarefa(s) aberta(s)`,
      to: '/tarefas',
      icon: CheckSquare,
      tone: overdueTasksCount > 0
        ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
        : 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30 hover:bg-sky-500/20',
    });
  }
  if (maintAlertsCount > 0) {
    actionChips.push({
      label: `${maintAlertsCount} manutenção(ões)`,
      to: '/manutencao/veiculos?tab=preventivas',
      icon: Wrench,
      tone: 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20',
    });
  }
  if (weather?.rainAlert) {
    actionChips.push({
      label: `Chuva hoje (${weather?.rainProbability ?? 0}%)`,
      to: '/clima',
      icon: Umbrella,
      tone: 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30 hover:bg-sky-500/20',
    });
  }
  if (upcomingEventsCount > 0) {
    actionChips.push({
      label: `${upcomingEventsCount} evento(s) na semana`,
      to: '/calendario',
      icon: CalendarDays,
      tone: 'bg-indigo-500/12 text-indigo-800 dark:text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/20',
    });
  }

  return (
    <Card className="border-teal-500/30 bg-gradient-to-r from-teal-500/[0.07] via-card to-sky-500/[0.05] overflow-hidden">
      <CardContent className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-teal-600/15 text-teal-800 dark:text-teal-200 border border-teal-500/30 text-[10px] font-extrabold uppercase tracking-wider">
                  JARVIS da Casa
                </Badge>
                <span className="text-xs font-bold text-foreground">
                  {isMorning ? `Foco da Manhã, ${userFirstName}` : isAfternoon ? `Resumo da Tarde, ${userFirstName}` : `Fechamento do Dia, ${userFirstName}`}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-snug">
                {summaryLine}
              </p>
              {actionChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {actionChips.map((chip) => {
                    const Icon = chip.icon;
                    return (
                      <Link
                        key={chip.label}
                        to={chip.to}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-colors ${chip.tone}`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{chip.label}</span>
                        <ChevronRight className="w-3 h-3 opacity-70" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => window.dispatchEvent(new Event('casaplan-open-search'))}
              className="h-8 text-xs font-bold gap-1.5"
              title="Busca Global (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-teal-600" />
              <span>Buscar (Ctrl+K)</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleSpeak}
              className="h-8 text-xs font-bold gap-1.5"
            >
              {speaking ? <VolumeX className="w-3.5 h-3.5 text-amber-600" /> : <Volume2 className="w-3.5 h-3.5 text-teal-600" />}
              <span>{speaking ? 'Parar' : 'Ouvir'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onOpenCommand}
              className="h-8 text-xs font-bold gap-1.5 bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Comando</span>
            </Button>
          </div>
        </div>

        {/* Pergunte ao JARVIS */}
        <form onSubmit={handleAsk} className="flex items-center gap-2 pt-2 border-t border-border/60">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder='Pergunte ao JARVIS: "Quanto gastei este mês?", "Qual a próxima conta?", "Quais tarefas faltam?"...'
            className="h-8 text-xs bg-background/80"
          />
          <Button type="submit" size="sm" variant="secondary" disabled={asking} className="h-8 px-3 text-xs font-bold gap-1 shrink-0">
            {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-teal-600" />}
            <span>Perguntar</span>
          </Button>
        </form>

        {answerObj && (
          <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">{answerObj.answer}</span>
            <div className="flex items-center gap-2 shrink-0">
              {answerObj.actionTo && answerObj.actionLabel && (
                <Link
                  to={answerObj.actionTo}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white font-bold hover:bg-teal-700"
                >
                  {answerObj.actionLabel} <ChevronRight className="w-3 h-3" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => setAnswerObj(null)}
                className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                aria-label="Fechar resposta"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
