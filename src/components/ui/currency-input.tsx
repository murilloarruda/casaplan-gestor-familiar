import * as React from 'react';
import { Input } from '@/components/ui/input';
import { formatCurrencyInputBRL, parseCurrencyInput } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** Valor numérico em string decimal ("1250.50") ou vazio ("") */
  value: string;
  /** Callback devolvendo string decimal limpa ("1250.50") ou "" */
  onValueChange: (decimalString: string) => void;
  showPrefix?: boolean;
}

/**
 * Input monetário pt-BR com formatação automática ao sair do foco e teclado numérico decimal.
 * Aceita tanto digitação livre ("1250,50" / "1250.50") quanto colagem de valores com "R$".
 */
export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ value, onValueChange, showPrefix = true, className, placeholder = '0,00', onFocus, onBlur, ...props }, ref) => {
    const [focused, setFocused] = React.useState(false);
    const [draft, setDraft] = React.useState('');

    React.useEffect(() => {
      if (!focused) {
        setDraft(value ? formatCurrencyInputBRL(value) : '');
      }
    }, [value, focused]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      // Permite apenas dígitos, ponto e vírgula durante digitação
      const cleaned = raw.replace(/[^\d.,]/g, '');
      setDraft(cleaned);
      if (!cleaned.trim()) {
        onValueChange('');
        return;
      }
      const parsed = parseCurrencyInput(cleaned);
      if (Number.isFinite(parsed)) {
        onValueChange(String(parsed));
      }
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      if (value) {
        const num = parseCurrencyInput(value);
        setDraft(num > 0 ? String(num).replace('.', ',') : '');
      }
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      const parsed = parseCurrencyInput(draft);
      if (parsed > 0) {
        onValueChange(String(parsed));
        setDraft(formatCurrencyInputBRL(parsed));
      } else {
        onValueChange('');
        setDraft('');
      }
      onBlur?.(e);
    };

    return (
      <div className="relative flex items-center">
        {showPrefix && (
          <span className="pointer-events-none absolute left-3 text-xs font-bold text-muted-foreground select-none">
            R$
          </span>
        )}
        <Input
          ref={ref}
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          className={cn(showPrefix && 'pl-9', 'tabular-nums', className)}
          {...props}
        />
      </div>
    );
  }
);

CurrencyInput.displayName = 'CurrencyInput';
