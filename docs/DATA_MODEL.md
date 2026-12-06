# 🗄️ Modelo de Dados — CasaPlan (`gestao_familiar`)

Schema consolidado mantido em [supabase/schema.sql](../supabase/schema.sql).

## Tabelas Principais

| Tabela | Finalidade |
| :--- | :--- |
| `users` | Membros da família, credenciais, papel (`admin`/`member`), parentesco, renda base (`monthly_income`), cor e tokens opcionais do Google Calendar. |
| `categories` | Categorias financeiras de despesas (`expense`) e receitas (`income`), com seeds padrão. |
| `credit_cards` | Cartões de crédito com bandeira, final, limite, dia de fechamento/vencimento e titular. |
| `projects` | Projetos familiares (reformas, viagens, metas) com orçamento previsto, prazo e status. |
| `project_milestones` | Etapas/checklist vinculadas a um projeto. |
| `transactions` | Contas a pagar, salários/recebimentos e compras no cartão, com suporte a parcelas, recorrência, projeto vinculado e visibilidade. |
| `transaction_splits` | Rateio por membro de uma despesa (`share_percentage`, `share_amount`, `is_settled`). |
| `tasks` | Tarefas domésticas/familiares com responsável, prioridade, prazo, recorrência e vínculo opcional a projeto. |
| `calendar_events` | Compromissos familiares com suporte a `google_event_id` e `google_html_link`. |
| `family_settings` | Configurações globais da família (`family_name`, `default_split_mode`, `ics_feed_token`). |

## Tabelas Fase 2 — Family OS

| Tabela | Finalidade |
| :--- | :--- |
| `shopping_items` | Lista de compras compartilhada com checkout integrado ao módulo Financeiro. |
| `meal_plans` | Cardápio semanal (almoço e jantar) com envio de ingredientes para a lista de compras. |
| `family_notes` | Mural de recados (post-its) sincronizado com o Painel do Tablet. |
| `useful_contacts` | Agenda de contatos úteis e de emergência da casa. |
| `savings_goals` / `goal_contributions` | Cofrinhos e metas familiares com histórico de aportes por membro. |
| `category_budgets` | Teto de gastos mensal por categoria de despesa. |
| `vault_documents` | Cofre de documentos, notas fiscais, garantias (com alerta de vencimento) e dados da casa. |
| `maintenance_items` | Controle preventivo de veículos (km/data), casa e eletrodomésticos. |
| `health_records` | Carteirinha de vacinação, medicações contínuas, exames e consultas da família e pets. |
| `family_rewards` / `reward_redemptions` / `member_points_log` | Gamificação de tarefas, pontuação automática por membro e resgate de recompensas/mesada. |

## Tabelas Fase 3 — Gestão Escolar

| Tabela | Finalidade |
| :--- | :--- |
| `students` | Perfis escolares das crianças (escola, série/turma, turno, professora, telefone e link do portal). |
| `school_schedule` | Grade horária semanal e atividades extracurriculares, incluindo itens a levar na mochila (`bring_items`). |
| `school_assignments` | Provas, deveres de casa, trabalhos e eventos escolares (integrados ao Calendário e ao Painel do Tablet). |
| `school_grades` | Boletim de notas por matéria e bimestre com cálculo automático de médias. |
| `school_supplies` | Checklist de materiais, livros e uniformes com envio dos itens faltantes para a Lista de Compras. |

## Tabelas Fase 4 — Premium Ouro

| Tabela | Finalidade |
| :--- | :--- |
| `emergency_profiles` | Cartão de emergência com tipo sanguíneo, alergias, plano de saúde, medicações e contato de emergência. |
| `special_dates` | Aniversários e datas especiais da família e amigos com contagem regressiva. |
| `wishlist_items` | Lista de desejos por membro com preço estimado e link. |
| `trips` / `trip_packing_items` | Modo Viagem com modelos prontos de mala (Praia, Frio, Fim de Semana) e checklist por pessoa. |

## Tabelas Fase 5 — Nível Diamante

| Tabela | Finalidade |
| :--- | :--- |
| `bank_accounts` | Contas bancárias, poupança, investimentos e bens para acompanhamento do Patrimônio Líquido familiar. |
| `recipes` | Livro de receitas da família integrado ao Cardápio Semanal e à Lista de Compras. |
| `family_polls` | Enquetes e votações rápidas da família (decisões em grupo). |

## Tabelas Fase 6 — Bot de WhatsApp Inteligente

| Tabela | Finalidade |
| :--- | :--- |
| `whatsapp_contacts` | Whitelist de números autorizados da família vinculados aos membros (`member_id`). |
| `whatsapp_logs` | Histórico das mensagens recebidas, respostas enviadas e ações executadas pelo Bot. |

## Tabelas Fase 7 — Diário de Febre & Remédios

| Tabela | Finalidade |
| :--- | :--- |
| `fever_logs` | Registro cronológico de temperatura (°C), medicação, dose, intervalo (`4h/6h/8h/12h`), cálculo automático da próxima dose (`next_dose_at`) e sintomas por membro/criança. |

## Tabelas Fase 8 — Rotina Guiada & Paz em Casa

| Tabela / Chave | Finalidade |
| :--- | :--- |
| `laundry_cycles` | Controle ativo dos ciclos da máquina de lavar (`washing` → `waiting_hang` → `done`), disparo proativo de alerta no WhatsApp quando termina (`whatsapp_notified`) e recompensa ao estender no varal. |
| `family_settings.weekly_spending_limit` | Teto semanal de gastos variáveis (padrão `600`) exibido no Semáforo da Semana (`🟢 / 🟡 / 🔴`) do Painel. |

## Tabelas Fase 9 — Gestor de Carteira de Vacinação (PNI)

| Tabela | Finalidade |
| :--- | :--- |
| `vaccine_profiles` | Perfis das crianças/membros para a Carteira Digital de Vacinação (`name`, `birth_date`, `sex`, `cns_sus`, `blood_type`, `pediatrician_name`, `allergies`, `avatar_color`, `notes`). |
| `vaccine_doses` | Registro completo das doses aplicadas (do Calendário Nacional PNI via `schedule_code` ou vacinas extras/rede privada), com data da aplicação, próxima dose opcional, lote, fabricante, rede (`sus`/`private`), UBS/clínica, profissional, local de aplicação, reações pós-vacinais e foto da etiqueta/carimbo (`attachment_url`). |
