import crypto from 'crypto';

function uuid() {
  return crypto.randomUUID();
}

function formatBRL(v) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));
}

function formatDateBR(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : dateStr;
}

function todayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function normalize(str = '') {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function extractAmount(text) {
  const match = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})|\d+(?:[.,]\d{1,2})?)/i);
  if (!match) return null;
  let raw = match[1];
  if (raw.includes(',') && raw.includes('.')) {
    raw = raw.replace(/\./g, '').replace(',', '.');
  } else if (raw.includes(',')) {
    raw = raw.replace(',', '.');
  }
  const num = Number(raw);
  return isNaN(num) || num <= 0 ? null : { value: num, rawMatch: match[0] };
}

async function getSetting(pool, familyId, key, fallback = '') {
  const [[row]] = await pool.query(
    `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = ?`,
    [familyId, key]
  ).catch(() => [[]]);
  return row?.setting_value ?? fallback;
}

async function resolveDefaultUserId(pool, familyId, memberId) {
  if (memberId) return memberId;
  const [[admin]] = await pool.query(
    `SELECT id FROM users WHERE family_id = ? AND role = 'admin' AND is_active = 1 ORDER BY created_at ASC LIMIT 1`,
    [familyId]
  );
  if (admin) return admin.id;
  const [[anyUser]] = await pool.query(
    `SELECT id FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet' LIMIT 1`,
    [familyId]
  );
  return anyUser?.id || null;
}

async function askGeminiFallback(pool, familyId, text, senderName) {
  const apiKey = (await getSetting(pool, familyId, 'gemini_api_key', '')) || process.env.GEMINI_API_KEY || '';
  if (!apiKey) return null;

  try {
    const familyName = await getSetting(pool, familyId, 'family_name', 'Nossa Família');
    const today = todayStr();
    const month = today.slice(0, 7);

    const [tasks] = await pool.query(`SELECT title, due_date FROM tasks WHERE family_id = ? AND status != 'done' LIMIT 8`, [familyId]).catch(() => [[]]);
    const [shop] = await pool.query(`SELECT name FROM shopping_items WHERE family_id = ? AND is_checked = 0 LIMIT 10`, [familyId]).catch(() => [[]]);
    const [bills] = await pool.query(
      `SELECT title, amount, due_date FROM transactions WHERE family_id = ? AND type='expense' AND status='pending' AND DATE_FORMAT(due_date,'%Y-%m')=? LIMIT 8`,
      [familyId, month]
    ).catch(() => [[]]);

    const systemPrompt = `Você é o Assistente Familiar CasaPlan da "${familyName}", respondendo no WhatsApp para ${senderName || 'um membro da família'}.
Hoje é ${formatDateBR(today)}.
Contexto atual da casa:
- Tarefas pendentes: ${tasks.map((t) => t.title).join(', ') || 'nenhuma'}
- Lista de compras: ${shop.map((s) => s.name).join(', ') || 'vazia'}
- Contas pendentes no mês: ${bills.map((b) => `${b.title} (${formatBRL(b.amount)}, venc ${formatDateBR(b.due_date)})`).join('; ') || 'nenhuma'}

Responda de forma simpática, curta (estilo WhatsApp, use emojis com moderação) em português do Brasil. Se o usuário quiser registrar algo que você não gravou automaticamente, lembre-o dos comandos rápidos (ex: "Gastei 50 mercado", "Comprar leite", "Tarefa lavar carro", "Recado chego às 20h").`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nMensagem do membro: ${text}` }] }],
        }),
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return reply ? reply.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Processa uma mensagem recebida do WhatsApp (ou do Simulador),
 * executa ações reais no banco MySQL e retorna a resposta formatada.
 */
export async function processWhatsAppMessage({ pool, familyId = 'fam-default', text, memberId = null, senderName = 'Família', phone = 'simulador', computeSplits }) {
  const cleanText = String(text || '').trim();
  const norm = normalize(cleanText);
  const effectiveUserId = await resolveDefaultUserId(pool, familyId, memberId);
  const today = todayStr();
  const month = today.slice(0, 7);

  let reply = '';
  let action = 'info';

  // 1. AJUDA / MENU / SAUDAÇÃO
  if (/^(oi|ola|bom dia|boa tarde|boa noite|menu|ajuda|comandos|help|\?)$/.test(norm)) {
    const familyName = await getSetting(pool, familyId, 'family_name', 'Nossa Família');
    reply = [
      `🏠 *Olá, ${senderName}! Sou o Assistente CasaPlan (${familyName}).*`,
      '',
      'Você pode falar comigo assim:',
      '💸 *"Gastei 85 no mercado"* — lança despesa paga',
      '🧾 *"Conta 210 energia"* — lança conta a pagar',
      '💰 *"Recebi 3500 salário"* — lança recebimento',
      '🛒 *"Comprar leite, café e pão"* — adiciona na lista de compras',
      '✅ *"Tarefa lavar o carro"* — cria tarefa da casa',
      '📌 *"Recado chego às 20h"* — fixa post-it no Tablet',
      '🌡️ *"Febre Laura 38.2 dipirona 10 gotas 6h"* — registra febre + alerta próx. dose',
      '',
      'Ou me pergunte:',
      '📊 *"Resumo"* • *"Saldo"* • *"Semana"* • *"Contas"* • *"Lista de compras"* • *"Tarefas"* • *"Escola"* • *"Vacinas"* • *"Farmacinha"* • *"Cardápio"*',
    ].join('\n');
    action = 'help';
  }

  // 2. RESUMO DO DIA
  else if (norm === 'resumo' || norm === 'hoje' || norm.includes('resumo do dia')) {
    const [bills] = await pool.query(
      `SELECT title, amount, due_date FROM transactions WHERE family_id = ? AND status='pending' AND due_date <= DATE_ADD(CURDATE(), INTERVAL 3 DAY) ORDER BY due_date ASC LIMIT 6`,
      [familyId]
    );
    const [tasks] = await pool.query(`SELECT title FROM tasks WHERE family_id = ? AND status != 'done' ORDER BY due_date ASC LIMIT 6`, [familyId]);
    const [events] = await pool.query(`SELECT title, start_at FROM calendar_events WHERE family_id = ? AND DATE(start_at) = ? ORDER BY start_at ASC`, [familyId, today]);
    const [backpack] = await pool.query(
      `SELECT sc.subject, sc.bring_items, s.name AS student_name FROM school_schedule sc JOIN students s ON s.id = sc.student_id WHERE s.family_id = ? AND sc.day_of_week = ? AND sc.bring_items IS NOT NULL AND sc.bring_items != ''`,
      [familyId, new Date().getDay()]
    ).catch(() => [[]]);

    const lines = [`🏠 *Resumo de Hoje (${formatDateBR(today)})*`, ''];
    lines.push(bills.length ? `🧾 *Contas Próximas:*\n${bills.map((b) => `• ${b.title}: ${formatBRL(b.amount)} (${formatDateBR(b.due_date)})`).join('\n')}` : '🧾 Nenhuma conta vencendo nos próximos 3 dias.');
    lines.push('');
    lines.push(events.length ? `📅 *Agenda Hoje:*\n${events.map((e) => `• ${String(e.start_at).slice(11, 16)} ${e.title}`).join('\n')}` : '📅 Sem compromissos hoje.');
    lines.push('');
    lines.push(tasks.length ? `✅ *Tarefas Pendentes:*\n${tasks.map((t) => `• ${t.title}`).join('\n')}` : '✅ Nenhuma tarefa pendente!');
    if (backpack?.length) {
      lines.push('');
      lines.push(`🎒 *Mochila de Hoje:*\n${backpack.map((b) => `• ${b.student_name} (${b.subject}): ${b.bring_items}`).join('\n')}`);
    }
    reply = lines.join('\n');
    action = 'query_summary';
  }

  // 3. SALDO / FINANÇAS DO MÊS
  else if (norm === 'saldo' || norm === 'financas' || norm.includes('quanto gastamos') || norm.includes('resumo financeiro')) {
    const [rows] = await pool.query(
      `SELECT type, status, SUM(amount) AS total FROM transactions WHERE family_id = ? AND status != 'cancelled' AND (DATE_FORMAT(due_date,'%Y-%m')=? OR invoice_month=?) GROUP BY type, status`,
      [familyId, month, month]
    );
    const inc = rows.filter((r) => r.type === 'income').reduce((s, r) => s + Number(r.total), 0);
    const exp = rows.filter((r) => r.type === 'expense').reduce((s, r) => s + Number(r.total), 0);
    const paid = rows.filter((r) => r.type === 'expense' && r.status === 'paid').reduce((s, r) => s + Number(r.total), 0);
    reply = [
      `💰 *Finanças do Mês (${month})*`,
      `• Receitas/Salários: *${formatBRL(inc)}*`,
      `• Despesas Totais: *${formatBRL(exp)}* (Pago: ${formatBRL(paid)})`,
      `• Falta pagar: *${formatBRL(exp - paid)}*`,
      `• Saldo Projetado: *${formatBRL(inc - exp)}*`,
    ].join('\n');
    action = 'query_balance';
  }

  // 4. CONTAS A PAGAR
  else if (norm === 'contas' || norm === 'vencimentos' || norm.includes('contas a pagar') || norm.includes('o que vence')) {
    const [bills] = await pool.query(
      `SELECT title, amount, due_date FROM transactions WHERE family_id = ? AND type='expense' AND status='pending' AND (DATE_FORMAT(due_date,'%Y-%m')=? OR due_date < CURDATE()) ORDER BY due_date ASC LIMIT 12`,
      [familyId, month]
    );
    reply = bills.length
      ? `🧾 *Contas Pendentes (${bills.length}):*\n` + bills.map((b) => `• ${formatDateBR(b.due_date)} — ${b.title}: *${formatBRL(b.amount)}*`).join('\n')
      : '🎉 Nenhuma conta pendente neste mês!';
    action = 'query_bills';
  }

  // 5. CONSULTAR LISTA DE COMPRAS
  else if (norm === 'compras' || norm === 'lista' || norm === 'lista de compras' || norm.includes('o que falta comprar')) {
    const [items] = await pool.query(`SELECT name, quantity FROM shopping_items WHERE family_id = ? AND is_checked = 0 ORDER BY category ASC, created_at DESC`, [familyId]);
    reply = items.length
      ? `🛒 *Lista de Compras (${items.length} itens):*\n` + items.map((i) => `• ${i.name} (${i.quantity})`).join('\n')
      : '🛒 A lista de compras está vazia!';
    action = 'query_shopping';
  }

  // 6. ADICIONAR NA LISTA DE COMPRAS ("comprar leite, café e pão")
  else if (/^(comprar|adiciona|adicionar|coloca|colocar|falta)\s+/i.test(norm) && !extractAmount(cleanText)) {
    const rawItems = cleanText
      .replace(/^(comprar|adiciona|adicionar|coloca|colocar|falta)\s+/i, '')
      .replace(/\s+(na|para a|a)\s+lista(\s+de\s+compras)?$/i, '')
      .trim();
    const list = rawItems.split(/,|;|\se\s/i).map((s) => s.trim()).filter(Boolean);
    for (const item of list) {
      await pool.query(
        `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by) VALUES (?, ?, ?, '1 un', 'Mercado', ?)`,
        [uuid(), familyId, item, effectiveUserId]
      );
    }
    reply = `🛒 Adicionado à Lista de Compras:\n${list.map((i) => `• ${i}`).join('\n')}`;
    action = 'add_shopping';
  }

  // 7. LANÇAR RECEITA / SALÁRIO ("recebi 3500 salario")
  else if (/^(recebi|entrou|salario|receita)\s+/i.test(norm) && extractAmount(cleanText)) {
    const amt = extractAmount(cleanText);
    const title = cleanText
      .replace(/^(recebi|entrou|receita)\s+/i, '')
      .replace(amt.rawMatch, '')
      .replace(/\b(reais|de|do|da|r\$)\b/gi, '')
      .trim() || 'Recebimento via WhatsApp';

    await pool.query(
      `INSERT INTO transactions (id, family_id, title, type, amount, category_id, due_date, paid_date, status, payment_method, owner_id, paid_by_id, visibility, split_type)
       VALUES (?, ?, ?, 'income', ?, 'cat-inc-salario', ?, ?, 'paid', 'pix', ?, ?, 'family', 'none')`,
      [uuid(), familyId, title, amt.value, today, today, effectiveUserId, effectiveUserId]
    );
    reply = `💰 Recebimento registrado!\n• *${title}*: ${formatBRL(amt.value)} (${formatDateBR(today)})`;
    action = 'add_income';
  }

  // 8. LANÇAR DESPESA / CONTA ("gastei 85 no mercado", "paguei 200 luz", "conta 150 internet")
  else if (/^(gastei|paguei|compra|comprei|despesa|conta|boleto)\s+/i.test(norm) && extractAmount(cleanText)) {
    const amt = extractAmount(cleanText);
    const isPaid = /^(gastei|paguei|compra|comprei)/i.test(norm);
    const title = cleanText
      .replace(/^(gastei|paguei|compra|comprei|despesa|conta|boleto)\s+/i, '')
      .replace(amt.rawMatch, '')
      .replace(/\b(reais|no|na|de|do|da|em|r\$)\b/gi, '')
      .trim() || 'Despesa via WhatsApp';

    const defaultSplit = await getSetting(pool, familyId, 'default_split_mode', 'proportional');
    const txId = uuid();
    await pool.query(
      `INSERT INTO transactions (id, family_id, title, type, amount, due_date, paid_date, status, payment_method, owner_id, paid_by_id, visibility, split_type)
       VALUES (?, ?, ?, 'expense', ?, ?, ?, ?, 'pix', ?, ?, 'family', ?)`,
      [txId, familyId, title, amt.value, today, isPaid ? today : null, isPaid ? 'paid' : 'pending', effectiveUserId, isPaid ? effectiveUserId : null, defaultSplit]
    );

    if (computeSplits && defaultSplit && defaultSplit !== 'none') {
      const splits = await computeSplits(amt.value, defaultSplit, [], [], familyId);
      for (const s of splits) {
        await pool.query(
          `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount, is_settled)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [uuid(), txId, s.member_id, s.share_percentage, s.share_amount, isPaid && s.member_id === effectiveUserId ? 1 : 0]
        );
      }
    }

    reply = `💸 ${isPaid ? 'Despesa paga registrada' : 'Conta a pagar registrada'}!\n• *${title}*: ${formatBRL(amt.value)}\n• Rateio: ${defaultSplit === 'proportional' ? 'Proporcional' : defaultSplit === 'equal' ? 'Igualitário' : 'Sem rateio'}`;
    action = 'add_expense';
  }

  // 9. CRIAR TAREFA ("tarefa lavar o carro", "lembrar de comprar gás")
  else if (/^(tarefa|lembrar|afazer)\s+/i.test(norm)) {
    const title = cleanText.replace(/^(tarefa|lembrar de|lembrar|afazer)\s+/i, '').trim();
    await pool.query(
      `INSERT INTO tasks (id, family_id, title, status, priority, category, assigned_to, created_by, visibility)
       VALUES (?, ?, ?, 'todo', 'medium', 'Casa', ?, ?, 'family')`,
      [uuid(), familyId, title, effectiveUserId, effectiveUserId]
    );
    reply = `✅ Tarefa adicionada à casa:\n• *${title}*`;
    action = 'add_task';
  }

  // 10. CONSULTAR TAREFAS
  else if (norm === 'tarefas' || norm.includes('quais tarefas') || norm.includes('tarefas pendentes')) {
    const [tasks] = await pool.query(`SELECT title, due_date FROM tasks WHERE family_id = ? AND status != 'done' ORDER BY due_date ASC LIMIT 10`, [familyId]);
    reply = tasks.length
      ? `✅ *Tarefas Pendentes (${tasks.length}):*\n` + tasks.map((t) => `• ${t.title}${t.due_date ? ` (${formatDateBR(t.due_date)})` : ''}`).join('\n')
      : '🎉 Nenhuma tarefa pendente!';
    action = 'query_tasks';
  }

  // 11. FIXAR RECADO NO MURAL DO TABLET ("recado chego às 20h")
  else if (/^(recado|mural|aviso)\s+/i.test(norm)) {
    const content = cleanText.replace(/^(recado|mural|aviso)\s+/i, '').trim();
    await pool.query(
      `INSERT INTO family_notes (id, family_id, content, color, author_id) VALUES (?, ?, ?, '#fef08a', ?)`,
      [uuid(), familyId, content, effectiveUserId]
    );
    reply = `📌 Recado fixado no Mural e no Painel do Tablet!\n"${content}"`;
    action = 'add_note';
  }

  // 12. ESCOLA / PROVAS / MOCHILA
  else if (norm.includes('escola') || norm.includes('prova') || norm.includes('mochila')) {
    const [assigns] = await pool.query(
      `SELECT a.title, a.subject, a.due_date, s.name AS student_name FROM school_assignments a JOIN students s ON s.id = a.student_id WHERE s.family_id = ? AND a.status != 'done' ORDER BY a.due_date ASC LIMIT 6`,
      [familyId]
    ).catch(() => [[]]);
    const [backpack] = await pool.query(
      `SELECT sc.subject, sc.bring_items, s.name AS student_name FROM school_schedule sc JOIN students s ON s.id = sc.student_id WHERE s.family_id = ? AND sc.day_of_week = ?`,
      [familyId, new Date().getDay()]
    ).catch(() => [[]]);

    const lines = ['🎓 *Gestão Escolar:*'];
    if (backpack?.length) {
      lines.push('\n🎒 *Hoje na Mochila:*');
      backpack.forEach((b) => lines.push(`• ${b.student_name} — ${b.subject}${b.bring_items ? `: Levar ${b.bring_items}` : ''}`));
    }
    if (assigns?.length) {
      lines.push('\n📝 *Provas & Deveres Pendentes:*');
      assigns.forEach((a) => lines.push(`• ${formatDateBR(a.due_date)} — [${a.student_name}] ${a.title} (${a.subject})`));
    }
    reply = lines.length > 1 ? lines.join('\n') : '🎓 Nenhuma prova pendente ou item na mochila para hoje!';
    action = 'query_school';
  }

  // 13. CARDÁPIO DE HOJE
  else if (norm.includes('cardapio') || norm.includes('almoco') || norm.includes('jantar') || norm.includes('comida')) {
    const [meals] = await pool.query(`SELECT meal_type, title FROM meal_plans WHERE family_id = ? AND day_of_week = ?`, [familyId, new Date().getDay()]);
    const lunch = meals.find((m) => m.meal_type === 'lunch');
    const dinner = meals.find((m) => m.meal_type === 'dinner');
    reply = lunch || dinner
      ? `🍽️ *Cardápio de Hoje:*\n☀️ Almoço: ${lunch?.title || 'Não definido'}\n🌙 Jantar: ${dinner?.title || 'Não definido'}`
      : '🍽️ O cardápio de hoje ainda não foi definido no CasaPlan.';
    action = 'query_meals';
  }

  // 14. AGENDAR COMPROMISSO ("agendar dentista amanha" / "compromisso reuniao escola")
  else if (/^(agendar|compromisso|evento)\s+/i.test(norm)) {
    const title = cleanText.replace(/^(agendar|compromisso|evento)\s+/i, '').trim();
    await pool.query(
      `INSERT INTO calendar_events (id, family_id, title, start_at, end_at, all_day, category, color, owner_id, visibility)
       VALUES (?, ?, ?, ?, ?, 1, 'Família', '#0f766e', ?, 'family')`,
      [uuid(), familyId, title, `${today} 09:00:00`, `${today} 10:00:00`, effectiveUserId]
    );
    reply = `📅 Compromisso agendado para hoje (${formatDateBR(today)}):\n• *${title}*`;
    action = 'add_event';
  }

  // 15. CICLO DA ROUPA ("liguei a maquina", "lavar roupa 50", "estendi")
  else if (norm.includes('liguei a maquina') || norm.startsWith('lavar roupa') || norm.startsWith('maquina ')) {
    const amt = extractAmount(cleanText);
    const mins = amt && amt.value >= 10 && amt.value <= 240 ? Math.round(amt.value) : 50;
    const nowDt = new Date();
    const readyDt = new Date(nowDt.getTime() + mins * 60000);
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
    await pool.query(
      `INSERT INTO laundry_cycles (id, family_id, label, started_at, ready_at, status, started_by) VALUES (?, ?, 'Roupas na Máquina', ?, ?, 'washing', ?)`,
      [uuid(), familyId, fmt(nowDt), fmt(readyDt), effectiveUserId]
    );
    reply = `🧺 Combinado! Timer da máquina iniciado para *${mins} minutos*.\nVou avisar aqui às *${String(readyDt.getHours()).padStart(2, '0')}:${String(readyDt.getMinutes()).padStart(2, '0')}* para estender a roupa! ✨`;
    action = 'start_laundry';
  }

  else if (norm === 'estendi' || norm.includes('estendi a roupa') || norm.includes('roupa estendida')) {
    await pool.query(`UPDATE laundry_cycles SET status = 'done' WHERE family_id = ? AND status != 'done'`, [familyId]);
    reply = `✨ Boa! Ciclo da roupa finalizado — menos uma coisa na cabeça!`;
    action = 'finish_laundry';
  }

  // 16. SALVA-JANTA ANTI-DELIVERY ("janta", "sem ideia")
  else if (norm === 'janta' || norm.includes('sem ideia') || norm.includes('o que fazer pra jantar')) {
    reply = [
      '🍳 *Salva-Janta Rápido (Pronto em 15 min — Sem Delivery!):*',
      '',
      '1️⃣ *Omelete Completo de Frigideira*: 3 ovos + queijo/presunto ou tomate + orégano + arroz pronto aquecido.',
      '2️⃣ *Macarrão Alho, Azeite e Ovo/Atum*: 8 min na água + alho dourado no azeite + queijo ralado.',
      '3️⃣ *Tapioca / Rap10 Recheado na Frigideira*: frango desfiado ou queijo + tomate + requeijão (5 min!).',
      '4️⃣ *Arroz Mexido Tudo-Junto*: sobra de arroz + cenoura ralada + ovos mexidos + cheiro-verde.',
    ].join('\n');
    action = 'quick_dinner';
  }

  // 17. PREPARO DE AMANHÃ DA ESCOLA ("amanha", "escola amanha")
  else if (norm === 'amanha' || norm.includes('mochila amanha') || norm.includes('escola amanha')) {
    const tom = new Date(Date.now() + 86400000);
    const tomDow = tom.getDay();
    const tomDate = `${tom.getFullYear()}-${String(tom.getMonth() + 1).padStart(2, '0')}-${String(tom.getDate()).padStart(2, '0')}`;
    const [sched] = await pool.query(
      `SELECT sc.subject, sc.bring_items, s.name AS student_name FROM school_schedule sc JOIN students s ON s.id = sc.student_id WHERE s.family_id = ? AND sc.day_of_week = ?`,
      [familyId, tomDow]
    ).catch(() => [[]]);
    const [assigns] = await pool.query(
      `SELECT a.title, a.subject, s.name AS student_name FROM school_assignments a JOIN students s ON s.id = a.student_id WHERE s.family_id = ? AND a.due_date = ? AND a.status != 'done'`,
      [familyId, tomDate]
    ).catch(() => [[]]);

    const lines = [`🌙 *Preparar para AMANHÃ (${formatDateBR(tomDate)}):*`];
    if (sched?.length) {
      sched.forEach((s) => lines.push(`• ${s.student_name}: ${s.subject}${s.bring_items ? ` (🎒 Levar: *${s.bring_items}*)` : ''}`));
    }
    if (assigns?.length) {
      assigns.forEach((a) => lines.push(`• 📝 Entrega/Prova: [${a.student_name}] ${a.title} (${a.subject})`));
    }
    if (lines.length === 1) lines.push('• Tudo tranquilo! Nenhuma prova ou item especial na mochila para amanhã.');
    reply = lines.join('\n');
    action = 'tomorrow_prep';
  }

  // 18. REGISTRAR FEBRE & REMÉDIO ("febre Laura 38.2 dipirona 10 gotas 6h")
  else if (/^(febre|temperatura|remedio)\s+/i.test(norm)) {
    const body = cleanText.replace(/^(febre|temperatura|remedio)\s+/i, '').trim();
    const tempMatch = body.match(/(\d{2}[.,]\d)/);
    const temperature = tempMatch ? Number(tempMatch[1].replace(',', '.')) : null;
    const hrsMatch = body.match(/(\d{1,2})\s*h\b/i);
    const intervalHours = hrsMatch ? parseInt(hrsMatch[1], 10) : 6;

    const knownMeds = ['dipirona', 'paracetamol', 'ibuprofeno', 'antialergico', 'antialérgico', 'antibiotico', 'antibiótico', 'novalgina', 'tylenol', 'alivium'];
    const foundMed = knownMeds.find((m) => normalize(body).includes(normalize(m)));
    const medName = foundMed ? foundMed.charAt(0).toUpperCase() + foundMed.slice(1) : null;

    const doseMatch = body.match(/(\d+(?:[.,]\d+)?\s*(?:gotas|gts|ml|mg|comp(?:rimidos?)?))/i);
    const medDose = doseMatch ? doseMatch[1] : null;

    // Descobrir nome do paciente (primeira palavra se não for número nem remédio, senão primeiro perfil infantil ou "Filha")
    const firstWord = body.split(/\s+/)[0] || '';
    let patientName = '';
    if (firstWord && !/^\d/.test(firstWord) && !knownMeds.includes(normalize(firstWord))) {
      patientName = firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
    } else {
      const [[vp]] = await pool.query(`SELECT name FROM vaccine_profiles WHERE family_id = ? ORDER BY birth_date DESC LIMIT 1`, [familyId]).catch(() => [[]]);
      patientName = vp?.name || 'Filha';
    }

    const nowDt = new Date();
    const fmt = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
    let nextDoseAt = null;
    let nextTimeLabel = '';
    if (medName && intervalHours > 0) {
      const nextDt = new Date(nowDt.getTime() + intervalHours * 3600_000);
      nextDoseAt = fmt(nextDt);
      nextTimeLabel = `${String(nextDt.getHours()).padStart(2, '0')}:${String(nextDt.getMinutes()).padStart(2, '0')}`;
    }

    await pool.query(
      `INSERT INTO fever_logs (id, family_id, patient_name, measured_at, temperature, medication_name, medication_dose, interval_hours, next_dose_at, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid(), familyId, patientName, fmt(nowDt), temperature, medName, medDose, medName ? intervalHours : null, nextDoseAt, `Via WhatsApp: ${cleanText}`, effectiveUserId]
    );

    const parts = [`🌡️ *Diário de Febre atualizado (${patientName}):*`];
    if (temperature !== null) parts.push(`• Temperatura: *${temperature.toFixed(1)}°C*`);
    if (medName) parts.push(`• Remédio: *${medName}*${medDose ? ` (${medDose})` : ''}`);
    if (nextTimeLabel) parts.push(`⏰ Próxima dose prevista às *${nextTimeLabel}* (vou avisar aqui na hora!).`);
    reply = parts.join('\n');
    action = 'add_fever_log';
  }

  // 19. CONSULTAR VACINAS ("vacinas", "carteira de vacina")
  else if (norm.includes('vacina') || norm.includes('carteira')) {
    const [profiles] = await pool.query(`SELECT id, name, birth_date FROM vaccine_profiles WHERE family_id = ? ORDER BY birth_date DESC`, [familyId]).catch(() => [[]]);
    if (!profiles.length) {
      reply = '💉 Nenhuma criança cadastrada na Carteira de Vacinação ainda. Cadastre em *Saúde → Vacinas* no CasaPlan.';
    } else {
      const [doses] = await pool.query(
        `SELECT d.profile_id, d.vaccine_name, d.dose_label, d.applied_date, d.next_due_date
         FROM vaccine_doses d JOIN vaccine_profiles p ON p.id = d.profile_id
         WHERE p.family_id = ? ORDER BY d.applied_date DESC`,
        [familyId]
      ).catch(() => [[]]);
      const lines = ['💉 *Carteira de Vacinação da Família:*', ''];
      for (const p of profiles) {
        const pDoses = doses.filter((d) => d.profile_id === p.id);
        const upcoming = pDoses.filter((d) => d.next_due_date && String(d.next_due_date).slice(0, 10) >= today).slice(0, 3);
        lines.push(`👶 *${p.name}* — ${pDoses.length} dose(s) registrada(s)`);
        if (pDoses[0]) {
          lines.push(`  • Última: ${pDoses[0].vaccine_name} (${pDoses[0].dose_label}) em ${formatDateBR(pDoses[0].applied_date)}`);
        }
        if (upcoming.length > 0) {
          upcoming.forEach((u) => lines.push(`  • Próx.: ${u.vaccine_name} em *${formatDateBR(u.next_due_date)}*`));
        }
      }
      lines.push('', '_Veja a caderneta completa em Saúde → Vacinas._');
      reply = lines.join('\n');
    }
    action = 'query_vaccines';
  }

  // 20. CONSULTAR FARMACINHA ("farmacinha", "remedios")
  else if (norm.includes('farmacinha') || norm === 'remedios' || norm.includes('validade remedio')) {
    const [meds] = await pool.query(`SELECT name, form_type, expiry_date, is_low_stock FROM medicine_cabinet WHERE family_id = ? ORDER BY expiry_date ASC LIMIT 12`, [familyId]).catch(() => [[]]);
    if (!meds.length) {
      reply = '💊 A Farmacinha de Casa ainda não tem medicamentos cadastrados (acesse *Saúde → Crescimento & Farmacinha*).';
    } else {
      const lines = ['💊 *Farmacinha de Casa:*', ''];
      meds.forEach((m) => {
        const exp = m.expiry_date ? String(m.expiry_date).slice(0, 10) : null;
        const flag = exp && exp < today ? '🚨 VENCIDO' : m.is_low_stock ? '⚠️ Acabando' : '✅';
        lines.push(`${flag} *${m.name}*${exp ? ` (val. ${formatDateBR(exp)})` : ''}`);
      });
      reply = lines.join('\n');
    }
    action = 'query_cabinet';
  }

  // 21. SEMÁFORO DA SEMANA ("semana", "semaforo", "quanto gastei na semana")
  else if (norm === 'semana' || norm.includes('semaforo') || norm.includes('gastei na semana')) {
    const nowDt = new Date();
    const dow = nowDt.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const monDt = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() + diffToMon);
    const sunDt = new Date(monDt.getFullYear(), monDt.getMonth(), monDt.getDate() + 6);
    const fmtD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const limit = Number((await getSetting(pool, familyId, 'weekly_spending_limit', '600')) || 600);
    const [[row]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS spent FROM transactions WHERE family_id = ? AND type = 'expense' AND is_recurring = 0 AND status != 'cancelled' AND due_date BETWEEN ? AND ?`,
      [familyId, fmtD(monDt), fmtD(sunDt)]
    );
    const spent = Number(row?.spent || 0);
    const rem = limit - spent;
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const icon = pct >= 100 ? '🔴' : pct >= 75 ? '🟡' : '🟢';
    reply = `${icon} *Semáforo da Semana (${pct}%):*\n• Gasto variável: *${formatBRL(spent)}*\n• Teto semanal: *${formatBRL(limit)}*\n• ${rem >= 0 ? `Disponível: *${formatBRL(rem)}*` : `Excedido em *${formatBRL(Math.abs(rem))}*`}`;
    action = 'query_weekly_semaphore';
  }

  // 22. FALLBACK COM GEMINI AI (SE CONFIGURADA) OU ORIENTAÇÃO AMIGÁVEL
  else {
    const aiReply = await askGeminiFallback(pool, familyId, cleanText, senderName);
    if (aiReply) {
      reply = aiReply;
      action = 'gemini_ai';
    } else {
      reply = `🤖 Não entendi o comando *"${cleanText}"*.\nDigite *ajuda* para ver o que posso fazer (lançar gastos, lista de compras, tarefas, recados, consultar saldo ou escola).`;
      action = 'unknown';
    }
  }

  // Registra log no banco
  await pool.query(
    `INSERT INTO whatsapp_logs (id, family_id, phone, sender_name, incoming_text, reply_text, action_taken) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [uuid(), familyId, phone, senderName, cleanText, reply, action]
  ).catch(() => {});

  return { reply, action };
}
