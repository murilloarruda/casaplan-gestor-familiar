import crypto from 'crypto';

function alexaReply(text, { endSession = true, reprompt = null, cardTitle = 'CasaPlan' } = {}) {
  const response = {
    outputSpeech: {
      type: 'PlainText',
      text,
    },
    card: {
      type: 'Simple',
      title: cardTitle,
      content: text,
    },
    shouldEndSession: endSession,
  };
  if (reprompt && !endSession) {
    response.reprompt = {
      outputSpeech: {
        type: 'PlainText',
        text: reprompt,
      },
    };
  }
  return {
    version: '1.0',
    response,
  };
}

function getSlotValue(intent, ...names) {
  const slots = intent?.slots || {};
  for (const name of names) {
    const val = slots[name]?.value;
    if (val && String(val).trim()) return String(val).trim();
  }
  return '';
}

function getTodayBrIso() {
  const now = new Date();
  const br = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return br.toISOString().slice(0, 10);
}

function formatBrlSpeech(amount) {
  const n = Number(amount || 0);
  const reais = Math.floor(n);
  const centavos = Math.round((n - reais) * 100);
  if (centavos === 0) return `${reais} reais`;
  return `${reais} reais e ${centavos} centavos`;
}

export function registerAlexaRoutes(app, { pool, jwtVerify }) {
  app.post('/api/alexa/webhook', async (req, res) => {
    try {
      const token =
        String(req.query.token || req.headers['x-alexa-token'] || '').trim();
      const oauthAccessToken = req.body?.context?.System?.user?.accessToken || null;

      let familyId = null;

      // 1. Modo SaaS futuro: Account Linking (OAuth2 accessToken da Alexa)
      if (oauthAccessToken && typeof jwtVerify === 'function') {
        try {
          const decoded = jwtVerify(oauthAccessToken);
          if (decoded?.familyId) familyId = decoded.familyId;
        } catch {
          // fallback para token da família
        }
      }

      // 2. Modo Privado / Casa: token exclusivo da família configurado em Configurações
      if (!familyId && token) {
        const [[row]] = await pool.query(
          `SELECT family_id FROM family_settings WHERE setting_key = 'alexa_skill_token' AND setting_value = ? LIMIT 1`,
          [token]
        );
        if (row?.family_id) familyId = row.family_id;
      }

      if (!familyId) {
        return res.status(401).json(
          alexaReply(
            'Não consegui autenticar sua casa no CasaPlan. Verifique o link da Skill nas Configurações do aplicativo.',
            { endSession: true }
          )
        );
      }

      const body = req.body || {};
      const request = body.request || {};
      const reqType = request.type;

      if (reqType === 'SessionEndedRequest') {
        return res.json({ version: '1.0', response: {} });
      }

      // Busca nome da família e um usuário responsável (para created_by / author_id)
      const [[famSetting]] = await pool.query(
        `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'family_name' LIMIT 1`,
        [familyId]
      );
      const familyName = famSetting?.setting_value || 'sua casa';

      const [[ownerUser]] = await pool.query(
        `SELECT id, name FROM users WHERE family_id = ? AND role IN ('admin', 'member') ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at ASC LIMIT 1`,
        [familyId]
      );
      const actorId = ownerUser?.id || null;

      if (reqType === 'LaunchRequest') {
        return res.json(
          alexaReply(
            `Olá! Bem-vindo ao CasaPlan de ${familyName}. Você pode pedir para adicionar um item na lista de compras, anotar um recado, criar uma tarefa ou ouvir o resumo de hoje. O que deseja fazer?`,
            {
              endSession: false,
              reprompt: 'Pode dizer, por exemplo: adicionar leite na lista de compras, ou qual o resumo de hoje.',
            }
          )
        );
      }

      if (reqType !== 'IntentRequest') {
        return res.json(alexaReply('Comando não reconhecido no CasaPlan.', { endSession: true }));
      }

      const intent = request.intent || {};
      const intentName = intent.name || '';
      const todayIso = getTodayBrIso();
      const currentMonth = todayIso.slice(0, 7);

      // Intents padrão da Amazon
      if (intentName === 'AMAZON.HelpIntent') {
        return res.json(
          alexaReply(
            'No CasaPlan você pode dizer: adicionar café na lista de compras, anotar recado comprar gás, criar tarefa lavar quintal, concluir tarefa lavar quintal, tem conta vencendo, ou qual o resumo de hoje.',
            { endSession: false, reprompt: 'O que você gostaria de fazer no CasaPlan?' }
          )
        );
      }

      if (intentName === 'AMAZON.StopIntent' || intentName === 'AMAZON.CancelIntent') {
        return res.json(alexaReply('Até logo!', { endSession: true }));
      }

      if (intentName === 'AMAZON.FallbackIntent') {
        return res.json(
          alexaReply(
            'Desculpe, não entendi esse pedido. Tente dizer, por exemplo: adicionar leite na lista de compras, ou qual o resumo de hoje.',
            { endSession: false }
          )
        );
      }

      // 1. Adicionar item na lista de compras
      if (intentName === 'AddShoppingItemIntent') {
        const item = getSlotValue(intent, 'item', 'product', 'query');
        if (!item) {
          return res.json(
            alexaReply('Qual item você quer adicionar na lista de compras?', {
              endSession: false,
              reprompt: 'Diga o nome do item para adicionar às compras.',
            })
          );
        }
        await pool.query(
          `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by)
           VALUES (?, ?, ?, '1 un', 'Mercado', ?)`,
          [crypto.randomUUID(), familyId, item.slice(0, 140), actorId]
        );
        return res.json(alexaReply(`Adicionei ${item} na lista de compras do CasaPlan.`));
      }

      // 2. Ler lista de compras pendente
      if (intentName === 'ListShoppingIntent') {
        const [items] = await pool.query(
          `SELECT name FROM shopping_items WHERE family_id = ? AND is_checked = 0 ORDER BY created_at DESC LIMIT 10`,
          [familyId]
        );
        if (!items.length) {
          return res.json(alexaReply('A lista de compras está vazia no momento.'));
        }
        const names = items.map((i) => i.name).join(', ');
        return res.json(
          alexaReply(`Você tem ${items.length} ${items.length === 1 ? 'item' : 'itens'} na lista de compras: ${names}.`)
        );
      }

      // 3. Anotar recado no mural
      if (intentName === 'AddNoteIntent') {
        const note = getSlotValue(intent, 'note', 'message', 'text');
        if (!note) {
          return res.json(
            alexaReply('Qual recado você quer deixar no mural da casa?', {
              endSession: false,
              reprompt: 'Diga o texto do recado.',
            })
          );
        }
        if (!actorId) {
          return res.json(alexaReply('Não encontrei um membro ativo na família para registrar o recado.'));
        }
        await pool.query(
          `INSERT INTO family_notes (id, family_id, content, color, author_id) VALUES (?, ?, ?, '#fde047', ?)`,
          [crypto.randomUUID(), familyId, note.slice(0, 500), actorId]
        );
        return res.json(alexaReply(`Recado anotado no mural: ${note}.`));
      }

      // 4. Criar tarefa
      if (intentName === 'AddTaskIntent') {
        const taskTitle = getSlotValue(intent, 'task', 'title');
        if (!taskTitle) {
          return res.json(
            alexaReply('Qual tarefa você gostaria de criar?', {
              endSession: false,
              reprompt: 'Diga o nome da tarefa.',
            })
          );
        }
        await pool.query(
          `INSERT INTO tasks (id, family_id, title, category, priority, status, due_date, visibility, created_by)
           VALUES (?, ?, ?, 'Casa', 'medium', 'todo', ?, 'family', ?)`,
          [crypto.randomUUID(), familyId, taskTitle.slice(0, 180), todayIso, actorId]
        );
        return res.json(alexaReply(`Tarefa criada para hoje: ${taskTitle}.`));
      }

      // 5. Concluir tarefa
      if (intentName === 'CompleteTaskIntent') {
        const taskQuery = getSlotValue(intent, 'task', 'title');
        if (!taskQuery) {
          return res.json(
            alexaReply('Qual tarefa você quer marcar como concluída?', {
              endSession: false,
              reprompt: 'Diga o nome da tarefa.',
            })
          );
        }
        const [matches] = await pool.query(
          `SELECT id, title FROM tasks
           WHERE family_id = ? AND status != 'done' AND visibility = 'family' AND LOWER(title) LIKE LOWER(?)
           ORDER BY created_at DESC LIMIT 1`,
          [familyId, `%${taskQuery}%`]
        );
        if (!matches.length) {
          return res.json(alexaReply(`Não encontrei nenhuma tarefa aberta parecida com ${taskQuery}.`));
        }
        await pool.query(
          `UPDATE tasks SET status = 'done', completed_at = NOW() WHERE id = ? AND family_id = ?`,
          [matches[0].id, familyId]
        );
        return res.json(alexaReply(`Marquei a tarefa ${matches[0].title} como concluída.`));
      }

      // 6. Contas pendentes do mês (sem expor itens privados)
      if (intentName === 'PendingBillsIntent') {
        const [[billAgg]] = await pool.query(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
           FROM transactions
           WHERE family_id = ? AND type = 'expense' AND status != 'paid' AND visibility = 'family' AND DATE_FORMAT(due_date, '%Y-%m') = ?`,
          [familyId, currentMonth]
        );
        const cnt = Number(billAgg?.cnt || 0);
        const total = Number(billAgg?.total || 0);
        if (cnt === 0) {
          return res.json(alexaReply('Todas as contas da família deste mês estão em dia!'));
        }
        return res.json(
          alexaReply(
            `Vocês têm ${cnt} ${cnt === 1 ? 'conta pendente' : 'contas pendentes'} neste mês, totalizando ${formatBrlSpeech(total)}.`
          )
        );
      }

      // 7. Previsão do tempo rápida
      if (intentName === 'WeatherIntent') {
        const [[cityRow]] = await pool.query(
          `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'weather_city' LIMIT 1`,
          [familyId]
        );
        const [[latRow]] = await pool.query(
          `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'weather_lat' LIMIT 1`,
          [familyId]
        );
        const [[lonRow]] = await pool.query(
          `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'weather_lon' LIMIT 1`,
          [familyId]
        );
        const city = cityRow?.setting_value;
        const lat = latRow?.setting_value;
        const lon = lonRow?.setting_value;
        if (!lat || !lon) {
          return res.json(alexaReply('A cidade da casa ainda não está configurada nas preferências do CasaPlan.'));
        }
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FSao_Paulo&forecast_days=1`;
          const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
          const data = await resp.json();
          const curTemp = Math.round(Number(data?.current?.temperature_2m ?? 0));
          const minT = Math.round(Number(data?.daily?.temperature_2m_min?.[0] ?? curTemp));
          const maxT = Math.round(Number(data?.daily?.temperature_2m_max?.[0] ?? curTemp));
          const rainProb = Math.round(Number(data?.daily?.precipitation_probability_max?.[0] ?? 0));
          const rainText = rainProb >= 40 ? `com chance de chuva de ${rainProb} por cento` : 'sem previsão de chuva forte';
          return res.json(
            alexaReply(
              `Em ${city || 'sua cidade'}, faz ${curTemp} graus agora, com mínima de ${minT} e máxima de ${maxT} graus hoje, ${rainText}.`
            )
          );
        } catch {
          return res.json(alexaReply('Não consegui consultar a previsão do tempo neste momento.'));
        }
      }

      // 8. Resumo do dia (Agenda + Tarefas + Compras)
      if (intentName === 'TodaySummaryIntent') {
        const [events] = await pool.query(
          `SELECT title FROM calendar_events
           WHERE family_id = ? AND visibility = 'family' AND DATE(start_at) = ?
           ORDER BY start_at ASC LIMIT 3`,
          [familyId, todayIso]
        );
        const [[taskAgg]] = await pool.query(
          `SELECT COUNT(*) AS cnt FROM tasks WHERE family_id = ? AND status != 'done' AND visibility = 'family'`,
          [familyId]
        );
        const [[shopAgg]] = await pool.query(
          `SELECT COUNT(*) AS cnt FROM shopping_items WHERE family_id = ? AND is_checked = 0`,
          [familyId]
        );
        const parts = [`Resumo de hoje no CasaPlan:`];
        if (events.length > 0) {
          parts.push(`Na agenda, vocês têm ${events.map((e) => e.title).join(', ')}.`);
        } else {
          parts.push('Nenhum compromisso agendado para hoje.');
        }
        const openTasks = Number(taskAgg?.cnt || 0);
        const openShop = Number(shopAgg?.cnt || 0);
        parts.push(
          openTasks > 0
            ? `${openTasks} ${openTasks === 1 ? 'tarefa pendente' : 'tarefas pendentes'}.`
            : 'Nenhuma tarefa pendente.'
        );
        if (openShop > 0) {
          parts.push(`E ${openShop} ${openShop === 1 ? 'item' : 'itens'} na lista de compras.`);
        }
        return res.json(alexaReply(parts.join(' ')));
      }

      return res.json(
        alexaReply(
          'Comando recebido, mas ainda não sei responder a essa solicitação no CasaPlan.',
          { endSession: true }
        )
      );
    } catch (err) {
      console.error('[ALEXA-ERROR]', err.message);
      return res.json(
        alexaReply('Ocorreu um erro ao processar seu pedido no CasaPlan. Tente novamente em instantes.', {
          endSession: true,
        })
      );
    }
  });
}
