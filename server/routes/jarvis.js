function normalizeQ(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function formatBRL(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function registerJarvisRoutes(app, { pool, authenticate }) {
  app.get('/api/jarvis/ask', authenticate, async (req, res) => {
    try {
      const q = normalizeQ(req.query?.q);
      if (!q) {
        return res.json({
          answer: 'Digite uma pergunta como "Quanto gastei este mês?", "Qual a próxima conta?" ou "Quais tarefas faltam?".',
          actionLabel: null,
          actionTo: null,
        });
      }

      const month = new Date().toISOString().slice(0, 7);
      const today = new Date().toISOString().slice(0, 10);

      // 1. Finanças: gastos do mês ou por categoria / próximas contas
      if (q.includes('gast') || q.includes('despesa') || q.includes('quanto') || q.includes('dinheiro')) {
        const [rows] = await pool.query(
          `SELECT t.amount, c.name AS category_name, t.title
           FROM transactions t
           LEFT JOIN categories c ON c.id = t.category_id
           WHERE t.family_id = ? AND t.type = 'expense' AND DATE_FORMAT(t.due_date, '%Y-%m') = ?`,
          [req.familyId, month]
        );

        const words = q
          .replace(/quanto|gastei|gastamos|em|no|na|de|este|mes|esse|com|qual|o|a/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3);

        if (words.length > 0) {
          const matched = rows.filter((r) => {
            const cat = normalizeQ(r.category_name || '');
            const title = normalizeQ(r.title || '');
            return words.some((w) => cat.includes(w) || title.includes(w));
          });
          if (matched.length > 0) {
            const sum = matched.reduce((s, r) => s + Number(r.amount || 0), 0);
            return res.json({
              answer: `Encontrei ${matched.length} lançamento(s) relacionados neste mês, somando ${formatBRL(sum)}.`,
              actionLabel: 'Ver em Finanças',
              actionTo: '/financas',
            });
          }
        }

        const total = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
        return res.json({
          answer: `Neste mês você já registrou ${formatBRL(total)} em despesas (${rows.length} lançamento(s)).`,
          actionLabel: 'Abrir Finanças',
          actionTo: '/financas',
        });
      }

      if (q.includes('conta') || q.includes('boleto') || q.includes('vence') || q.includes('pagar')) {
        const [bills] = await pool.query(
          `SELECT title, amount, due_date FROM transactions
           WHERE family_id = ? AND type = 'expense' AND status = 'pending' AND due_date >= ?
           ORDER BY due_date ASC LIMIT 3`,
          [req.familyId, today]
        );
        if (bills.length === 0) {
          return res.json({
            answer: 'Nenhuma conta pendente encontrada a partir de hoje.',
            actionLabel: 'Ver Finanças',
            actionTo: '/financas',
          });
        }
        const first = bills[0];
        const dt = String(first.due_date).slice(0, 10).split('-').reverse().join('/');
        return res.json({
          answer: `Próxima conta: ${first.title} (${formatBRL(first.amount)}) vence em ${dt}. Há ${bills.length} conta(s) próxima(s).`,
          actionLabel: 'Pagar / Ver Contas',
          actionTo: '/financas',
        });
      }

      // 2. Saúde / Vacinas
      if (q.includes('vacina') || q.includes('saude') || q.includes('medico') || q.includes('checkup')) {
        const [profiles] = await pool.query(
          `SELECT id, name FROM vaccine_profiles WHERE family_id = ? ORDER BY name ASC`,
          [req.familyId]
        );
        const [checkups] = await pool.query(
          `SELECT c.title, c.next_due_date, p.name AS profile_name
           FROM health_checkups c JOIN vaccine_profiles p ON p.id = c.profile_id
           WHERE p.family_id = ? AND c.next_due_date IS NOT NULL AND c.next_due_date >= ?
           ORDER BY c.next_due_date ASC LIMIT 1`,
          [req.familyId, today]
        ).catch(() => [[]]);

        if (checkups.length > 0) {
          const ck = checkups[0];
          const dt = String(ck.next_due_date).slice(0, 10).split('-').reverse().join('/');
          return res.json({
            answer: `Próximo check-up: ${ck.title} de ${ck.profile_name} previsto para ${dt}.`,
            actionLabel: 'Abrir Saúde',
            actionTo: '/saude',
          });
        }
        return res.json({
          answer: `Você tem ${profiles.length} perfil(is) de saúde cadastrado(s). Confira o status de vacinas e check-ups nos cards da família.`,
          actionLabel: 'Abrir Saúde',
          actionTo: '/saude',
        });
      }

      // 3. Agenda / Compromissos
      if (q.includes('agenda') || q.includes('compromisso') || q.includes('evento') || q.includes('hoje') || q.includes('amanha')) {
        const [evs] = await pool.query(
          `SELECT title, start_at FROM calendar_events
           WHERE family_id = ? AND DATE(start_at) >= ?
           ORDER BY start_at ASC LIMIT 3`,
          [req.familyId, today]
        ).catch(() => [[]]);
        if (evs.length === 0) {
          return res.json({
            answer: 'Agenda livre! Nenhum compromisso próximo encontrado.',
            actionLabel: 'Abrir Agenda',
            actionTo: '/calendario',
          });
        }
        const first = evs[0];
        const dt = String(first.start_at).slice(0, 10).split('-').reverse().join('/');
        return res.json({
          answer: `Próximo compromisso: "${first.title}" em ${dt}.`,
          actionLabel: 'Ver Agenda',
          actionTo: '/calendario',
        });
      }

      // 4. Tarefas
      if (q.includes('tarefa') || q.includes('fazer') || q.includes('pendencia')) {
        const [tasks] = await pool.query(
          `SELECT title, priority FROM tasks WHERE family_id = ? AND status != 'done' ORDER BY due_date ASC LIMIT 5`,
          [req.familyId]
        );
        if (tasks.length === 0) {
          return res.json({
            answer: 'Todas as tarefas da casa estão concluídas!',
            actionLabel: 'Ver Tarefas',
            actionTo: '/tarefas',
          });
        }
        return res.json({
          answer: `Há ${tasks.length}+ tarefa(s) aberta(s), começando por: "${tasks[0].title}".`,
          actionLabel: 'Abrir Tarefas',
          actionTo: '/tarefas',
        });
      }

      // 5. Clima / Chuva
      if (q.includes('chuva') || q.includes('chover') || q.includes('clima') || q.includes('tempo')) {
        return res.json({
          answer: 'Confira a previsão hora a hora e exatamente a partir de que horas chove na página de Previsão do Tempo.',
          actionLabel: 'Ver Previsão do Tempo',
          actionTo: '/clima',
        });
      }

      return res.json({
        answer: 'Posso responder sobre gastos do mês, próximas contas, tarefas, agenda, saúde ou previsão do tempo. Tente perguntar: "Quanto gastei este mês?"',
        actionLabel: 'Abrir Busca Global',
        actionTo: null,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
