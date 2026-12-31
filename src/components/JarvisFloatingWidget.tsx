import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, ChevronRight, Loader2, Send, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function JarvisFloatingWidget() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answerObj, setAnswerObj] = useState<{
    answer: string;
    actionLabel: string | null;
    actionTo: string | null;
  } | null>(null);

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

  return (
    <div className="fixed bottom-20 lg:bottom-5 right-4 z-40 print:hidden flex flex-col items-end gap-2.5">
      {open && (
        <div className="w-[calc(100vw-2rem)] sm:w-[370px] rounded-2xl border border-teal-500/35 bg-card/98 backdrop-blur-md shadow-2xl p-4 space-y-3 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-sky-600 text-white flex items-center justify-center shadow-sm">
                <Bot className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold leading-tight flex items-center gap-1.5">
                  JARVIS da Casa
                  <Badge className="bg-teal-600/15 text-teal-700 dark:text-teal-300 border-teal-500/30 text-[9px] px-1.5 py-0">
                    Assistente
                  </Badge>
                </p>
                <p className="text-[10px] text-muted-foreground">Pergunte ou execute comandos rápidos</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              aria-label="Fechar JARVIS"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAsk} className="flex items-center gap-1.5">
            <Input
              autoFocus
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder='Ex: "Quanto gastei este mês?", "Próxima conta"...'
              className="h-9 text-xs"
            />
            <Button type="submit" size="sm" disabled={asking} className="h-9 px-3 bg-teal-600 hover:bg-teal-700 text-white shrink-0">
              {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </Button>
          </form>

          {answerObj && (
            <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-2.5 space-y-2 text-xs">
              <p className="font-semibold text-foreground leading-snug">{answerObj.answer}</p>
              {answerObj.actionTo && answerObj.actionLabel && (
                <Link
                  to={answerObj.actionTo}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white font-bold hover:bg-teal-700 text-[11px]"
                >
                  {answerObj.actionLabel} <ChevronRight className="w-3 h-3" />
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="JARVIS da Casa — Assistente Pessoal"
        aria-label="Abrir JARVIS da Casa"
        className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-sky-600 hover:from-teal-400 hover:to-sky-500 text-white shadow-[0_8px_24px_rgba(13,148,136,0.45)] border border-white/25 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
      >
        {open ? <X className="w-5 h-5" /> : <Bot className="w-6 h-6" />}
      </button>
    </div>
  );
}
