import { ReactNode } from 'react';
import { Pin, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export const POSTIT_COLORS = [
  { hex: '#fde047', name: 'Amarelo' },
  { hex: '#f9a8d4', name: 'Rosa' },
  { hex: '#7dd3fc', name: 'Azul' },
  { hex: '#bef264', name: 'Verde' },
  { hex: '#fdba74', name: 'Laranja' },
];

const ROTATIONS = [
  '-rotate-[1deg]',
  'rotate-[0.8deg]',
  '-rotate-[0.6deg]',
  'rotate-[1.1deg]',
  '-rotate-[0.8deg]',
  'rotate-[0.5deg]',
];

interface PostItNoteProps {
  content: string;
  authorName?: string;
  dateLabel?: string;
  color?: string;
  isPinned?: boolean;
  index?: number;
  compact?: boolean;
  actions?: ReactNode;
}

export function PostItNote({
  content,
  authorName,
  dateLabel,
  color = '#fde047',
  isPinned = false,
  index = 0,
  compact = false,
  actions,
}: PostItNoteProps) {
  const rot = ROTATIONS[index % ROTATIONS.length];

  return (
    <div
      className={cn(
        'group relative text-slate-900 transition-all duration-200 hover:rotate-0 hover:-translate-y-1 flex flex-col justify-between select-text',
        rot,
        compact ? 'p-3.5 min-h-[112px] rounded-sm' : 'p-5 min-h-[168px] rounded-sm',
        isPinned && 'ring-2 ring-slate-900/25'
      )}
      style={{
        backgroundColor: color || '#fde047',
        boxShadow:
          '0 10px 20px -6px rgba(15, 23, 42, 0.28), 0 3px 6px -2px rgba(15, 23, 42, 0.14), inset 0 -18px 28px -18px rgba(0, 0, 0, 0.14)',
      }}
    >
      {/* Fita adesiva translúcida / Alfinete no topo */}
      <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 flex items-center justify-center">
        {isPinned ? (
          <span className="w-6 h-6 rounded-full bg-rose-600 text-white shadow-md flex items-center justify-center border border-white/60">
            <Pin className="w-3 h-3 fill-white" />
          </span>
        ) : (
          <span className="w-12 h-3.5 bg-white/45 backdrop-blur-[1px] border border-black/10 shadow-2xs -rotate-1" />
        )}
      </div>

      {/* Dobra realista no canto inferior direito */}
      <div
        className="pointer-events-none absolute bottom-0 right-0 w-5 h-5"
        style={{
          background: 'linear-gradient(135deg, rgba(0,0,0,0.08) 45%, rgba(255,255,255,0.45) 50%, rgba(0,0,0,0.14) 100%)',
          clipPath: 'polygon(100% 0, 0 100%, 100% 100%)',
        }}
      />

      <p
        className={cn(
          'whitespace-pre-wrap break-words font-semibold text-slate-900 leading-snug pt-1',
          compact ? 'text-xs sm:text-[13px]' : 'text-sm sm:text-[15px]'
        )}
      >
        {content}
      </p>

      <div
        className={cn(
          'flex items-center justify-between gap-2 pt-2.5 mt-3 border-t border-black/10 text-slate-800/85',
          compact ? 'text-[10px]' : 'text-xs'
        )}
      >
        <span className="font-bold truncate">
          {authorName ? `— ${authorName}` : ''}
          {dateLabel ? ` • ${dateLabel}` : ''}
        </span>
        {actions && <div className="flex items-center gap-1.5 shrink-0 pr-3">{actions}</div>}
      </div>
    </div>
  );
}

interface PostItComposerProps {
  value: string;
  onChange: (v: string) => void;
  color: string;
  onColorChange: (c: string) => void;
  onSubmit: () => void;
  isPending?: boolean;
}

export function PostItComposer({
  value,
  onChange,
  color,
  onColorChange,
  onSubmit,
  isPending = false,
}: PostItComposerProps) {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-5 p-4 sm:p-5 rounded-2xl border bg-muted/25">
      {/* Post-it vivo onde o usuário escreve direto */}
      <div
        className="relative flex-1 min-h-[165px] p-5 rounded-sm text-slate-900 flex flex-col justify-between transition-colors duration-200 -rotate-[0.5deg] focus-within:rotate-0"
        style={{
          backgroundColor: color || '#fde047',
          boxShadow:
            '0 12px 24px -6px rgba(15, 23, 42, 0.28), 0 4px 8px -2px rgba(15, 23, 42, 0.14), inset 0 -20px 30px -18px rgba(0, 0, 0, 0.14)',
        }}
      >
        <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-14 h-4 bg-white/50 border border-black/10 shadow-2xs" />
        <div
          className="pointer-events-none absolute bottom-0 right-0 w-5 h-5"
          style={{
            background: 'linear-gradient(135deg, rgba(0,0,0,0.08) 45%, rgba(255,255,255,0.45) 50%, rgba(0,0,0,0.14) 100%)',
            clipPath: 'polygon(100% 0, 0 100%, 100% 100%)',
          }}
        />

        <textarea
          rows={4}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Escreva seu recado direto no post-it...&#10;Ex: Chego às 20h hoje! / Não esquecer a mochila."
          className="w-full flex-1 resize-none bg-transparent border-0 outline-none text-sm sm:text-base font-semibold text-slate-900 placeholder:text-slate-700/65 leading-snug"
        />

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/10 text-[11px] font-bold text-slate-800/75 pr-4">
          <span>Novo Post-it da Casa</span>
          <span>{value.length} caracteres</span>
        </div>
      </div>

      {/* Controles laterais: Paleta de Cores + Botão Fixar */}
      <div className="flex sm:flex-col items-center sm:items-stretch justify-between gap-4 sm:w-52 shrink-0">
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
            Cor do Post-it
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {POSTIT_COLORS.map((c) => {
              const active = color.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => onColorChange(c.hex)}
                  title={c.name}
                  className={cn(
                    'w-8 h-8 rounded-lg border-2 shadow-sm transition-transform cursor-pointer',
                    active ? 'border-foreground scale-110 ring-2 ring-teal-500/40' : 'border-black/15 hover:scale-105'
                  )}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
        </div>

        <Button
          type="button"
          disabled={!value.trim() || isPending}
          onClick={onSubmit}
          className="h-11 bg-teal-600 hover:bg-teal-700 text-white gap-2 font-extrabold shadow-md"
        >
          <Send className="w-4 h-4" />
          <span>Fixar no Mural</span>
        </Button>
      </div>
    </div>
  );
}
