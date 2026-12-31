export interface ParsedQuickCommand {
  mode: 'shopping' | 'income' | 'expense' | 'note' | 'task' | 'event';
  title: string;
  amount?: string;
  alreadyPaid?: boolean;
  directShoppingItem?: string;
}

/**
 * Interpreta comandos em linguagem natural (voz ou texto) para o Assistente JARVIS do CasaPlan.
 * Exemplos:
 * - "Comprar leite e pão" -> shopping ("leite e pão")
 * - "Gastei 85 na farmácia" / "Mercado 145,90" -> expense (title + amount)
 * - "Recebi 3500 salário" -> income
 * - "Tarefa: tirar o lixo" -> task
 * - "Recado: levar guarda-chuva" -> note
 */
export function parseNaturalCommand(
  rawText: string,
  options: { allowFinance?: boolean } = { allowFinance: true }
): ParsedQuickCommand {
  const allowFinance = options.allowFinance !== false;
  const transcript = rawText.trim();
  const lower = transcript.toLowerCase();

  if (
    lower.startsWith('comprar ') ||
    lower.startsWith('colocar ') ||
    lower.startsWith('adicionar ') ||
    lower.includes('lista de compras')
  ) {
    const cleaned = transcript
      .replace(/^(adicionar|colocar|coloca|comprar)\s+/i, '')
      .replace(/\s+(na|para a|à)\s+lista de compras$/i, '')
      .trim();
    if (cleaned) {
      return {
        mode: 'shopping',
        title: cleaned,
        directShoppingItem: cleaned,
      };
    }
  }

  if (lower.startsWith('recado') || lower.startsWith('avisar ') || lower.startsWith('aviso')) {
    return {
      mode: 'note',
      title: transcript.replace(/^(recado[:\s]*|avisar\s+|aviso[:\s]*)/i, '').trim() || transcript,
    };
  }

  if (lower.startsWith('tarefa') || lower.startsWith('lembrar')) {
    return {
      mode: 'task',
      title: transcript.replace(/^(tarefa[:\s]*|lembrar de\s+|lembrar[:\s]*)/i, '').trim() || transcript,
    };
  }

  const numMatch = transcript.match(/(\d+(?:[.,]\d{1,2})?)/);
  const val = numMatch ? numMatch[1].replace(',', '.') : '';

  if (allowFinance && (lower.includes('recebi') || lower.includes('salário') || lower.includes('salario') || lower.includes('entrada'))) {
    const cleanTitle = transcript
      .replace(/recebi|reais|r\$/gi, '')
      .replace(numMatch ? numMatch[0] : '', '')
      .trim() || transcript;
    return {
      mode: 'income',
      title: cleanTitle,
      amount: val || undefined,
    };
  }

  if (val && allowFinance) {
    const cleanTitle = transcript
      .replace(/gastei|paguei|reais|r\$/gi, '')
      .replace(numMatch![0], '')
      .trim() || transcript;
    return {
      mode: 'expense',
      title: cleanTitle,
      amount: val,
      alreadyPaid: lower.includes('gastei') || lower.includes('paguei'),
    };
  }

  return {
    mode: 'event',
    title: transcript,
  };
}
