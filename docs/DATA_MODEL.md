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
| `calendar_events` | Compromissos familiares com suporte a `google_event_id`, `google_html_link`, `external_calendar_id` e `external_uid` (eventos sincronizados de agendas `.ics` externas). |
| `external_calendars` | Agendas compartilhadas importadas via link secreto `.ics` (Google Calendar, Apple iCloud, Outlook), com `name`, `ics_url`, `color`, `visibility`, `is_enabled`, `last_sync_at` e `last_error`. |
| `maintenance_quotes` | Orçamentos comparativos agrupados por `service_group` com prestador, valor, prazo, condições, anexo e aprovação integrada ao Financeiro. |
| `home_repairs` | Fila de pequenos reparos da casa por local, prioridade, status (`open`/`waiting_parts`/`done`) e prestador. |
| `home_assets` | Inventário de bens e eletrodomésticos com marca/modelo, voltagem, número de série, cômodo e validade da garantia. |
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
| `vault_documents` | Arquivo de documentos pessoais, notas fiscais, contratos, garantias (com alerta de vencimento), dados da casa e proteção individual por PIN (`is_protected`). |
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

## Tabelas Fase 10 — Ecossistema Proativo & Completo

| Tabela / Coluna | Finalidade |
| :--- | :--- |
| `child_growth_logs` | Curva de crescimento infantil (peso kg, altura cm, perímetro cefálico cm e cálculo de IMC) vinculada opcionalmente a `vaccine_profiles`. |
| `medicine_cabinet` | Farmacinha de Casa com nome, apresentação (`form_type`), concentração estruturada (`concentration_value`, `concentration_unit` em `mg`/`g`/`mcg`/`UI`, `concentration_volume` mL), quantidade, validade (`expiry_date`), localização, estoque baixo (`is_low_stock`) e envio em 1 clique para a Lista de Compras. |
| `health_reimbursements` | Controle de reembolsos médicos junto ao plano de saúde/convênio (`submitted` → `in_review` → `approved` → `paid`/`denied`) com lançamento automático de receita em `transactions` ao receber. |
| `annual_provisions` | Provisão de contas anuais previsíveis (IPVA, IPTU, seguro, material escolar) com cálculo automático da cota mensal (`estimated_amount / 12`) e acompanhamento do valor reservado. |
| `pantry_staples` | Itens fixos da casa para reposição em 1 toque direto na Lista de Compras (`shopping_items`). |
| `transactions.is_irpf_deductible` / `irpf_category` | Marcação de despesas dedutíveis no IRPF (Saúde, Educação, Previdência) para relatório anual e exportação CSV. |
| `fever_logs.whatsapp_notified` | Controle de disparo proativo no WhatsApp quando chega o horário da próxima dose do remédio. |
| `family_settings` (proativo/backup) | Chaves `proactive_morning_enabled`, `proactive_morning_time`, `proactive_alerts_enabled`, `auto_backup_enabled` e controle de execução diária/semanal. |

## Tabelas Fase 11 — Hub Pessoal de Saúde por Membro

| Tabela / Coluna | Finalidade |
| :--- | :--- |
| `vaccine_profiles` (extensão) | Unificada como perfil de saúde familiar com novas colunas `profile_type` (`child`/`adult`/`pet`), `species`, `breed`, `is_neutered`, `microchip` (Pet), `chronic_conditions`, `surgeries_history`, `family_history` (Adulto/Criança), `health_plan`, `health_plan_card` e `emergency_contact`. |
| `health_timeline_events` | Linha do Tempo da Saúde por membro: episódios de doença/infecção, consultas, pronto-socorro, internações, cirurgias, reações alérgicas/alimentares e marcos (`event_date`, `end_date`, `event_type`, `title`, `severity`, `doctor_name`, `location_name`, `diagnosis`, `treatment`, `notes`, `attachment_url`). |
| `health_exams` | Central de Exames & Laudos (PDFs e fotos em `attachment_url`) com `exam_type`, `category`, `doctor_name`, `lab_name`, `result_summary`, `status` (`normal`/`attention`/`pending`) e extração opcional de marcador numérico (`marker_name`, `marker_value`, `marker_unit`, `reference_range`) para gráficos de evolução ao longo dos anos. |
| `health_medications` | Tabela de Medicações por perfil em três modos (`usage_mode`): `pediatric_prn` (doses prescritas por peso com `prescribed_weight_kg` e alerta automático quando o peso muda ≥15%), `continuous` (uso contínuo com contagem de comprimidos/dias restantes e link para a Farmacinha) e `course` (tratamento temporário tipo antibiótico com progresso `completed_doses`/`total_doses` e horários). |
| `health_vitals` | Prontuário Clínico de Sinais Vitais & Sintomas (`symptom_category`, `systolic`, `diastolic`, `heart_rate`, `spo2`, `glucose_mgdl`, `weight_kg`, `pain_or_symptom`, `clinical_details` JSON) para geração de gráfico de PA e prontuário categorizado. |
| `health_checkups` | Check-ups preventivos e rotina periódica (Puericultura, Dentista, Pediatra, Cardiologista, Ginecologia/Urologia, Oftalmologia, Exames de Sangue, Vacinas Vet) com intervalo em meses, cálculo automático de `next_due_date` e botão "Fiz hoje ✓". |
| `health_body_goals` | Metas corporais e de treinos por perfil adulto (`height_cm`, `goal_type`: `lose`/`gain`/`maintain`, `start_weight_kg`, `target_weight_kg`, `target_date`, `weekly_workout_goal`, `weekly_minutes_goal`, `notes`). |
| `health_workouts` | Diário de Atividade Física por perfil (`workout_date`, `activity_type`, `duration_minutes`, `intensity`, `distance_km`, `calories_kcal`, `notes`) com totalizadores semanais e mensais. |
| `child_growth_logs` (extensão) | Novas colunas opcionais `waist_cm` (cintura) e `body_fat_pct` (% gordura) compartilhadas com pesagens de adultos para cálculo de IMC e atualização automática do último peso no cartão clínico. |

## Configurações Fase 12 — Centro de Equilíbrio Financeiro Familiar

| Chave / Estrutura | Finalidade |
| :--- | :--- |
| `family_settings.finance_default_split` | Regra padrão da casa para despesas compartilhadas (`proportional` ou `equal`), aplicada automaticamente ao criar novas contas compartilhadas ou compras no cartão. |

## Tabelas Fase 17 — Open Finance Brasil (Meu Pluggy Gratuito por Membro)

| Tabela / Coluna | Finalidade |
| :--- | :--- |
| `openfinance_credentials` | Credenciais do **Meu Pluggy** (`client_id`, `client_secret`) individuais por adulto da família (`member_id`), permitindo que cada adulto use sua cota gratuita de uso pessoal. |
| `openfinance_connections` | Bancos vinculados via `item_id` (UUID da conexão no Meu Pluggy), com nome e logo da instituição financeira, status e horário do último sync (`last_sync_at`). |
| `openfinance_accounts` | Cache sincronizado das contas correntes, poupanças e cartões (`account_type`: `BANK`/`CREDIT`, `balance`, `credit_limit`, `available_credit_limit`) para exibir o saldo consolidado da família e por membro. |
| `transactions.external_id` | Chave externa única (`pluggy:<id>`) com índice para garantir **zero duplicidade** ao revisar e importar lançamentos do Open Finance. |

## Tabelas Fase 18 — Usuário Dedicado Tablet da Casa & Pareamento por Código

| Tabela / Coluna | Finalidade |
| :--- | :--- |
| `users.role` (extensão) | Passa a aceitar `ENUM('admin', 'member', 'tablet')`. Usuários `tablet` têm sessão longa (365 dias), não entram no rateio financeiro nem no Open Finance e ativam Modo Tablet + Modo Visitas automaticamente. |
| `tablet_pairing_codes` | Códigos numéricos temporários de 6 dígitos (validade de 10 minutos, uso único) gerados pelo Administrador para parear um tablet na parede sem precisar digitar e-mail ou senha. |

## Tabelas Fase 19 — Rotinas & Hábitos por Membro

| Tabela | Finalidade |
| :--- | :--- |
| `member_routines` | Rotinas e hábitos individuais por membro da família (adultos e crianças) com horário (`scheduled_time` HH:MM), categoria, dias da semana (`days_of_week` `0..6`), cor e visibilidade (`visibility`: `'family'` ou `'private'` — oculta do Tablet, outros membros e WhatsApp). |
| `member_routine_logs` | Check-in diário (`routine_id`, `log_date` único por dia) usado para calcular sequência ativa (`current_streak`), consistência de 7 dias e 30 dias e histórico visual semanal. |
| `categories` (hierarquia `parent_id`) | Suporte a **Categorias Principais** (`parent_id IS NULL` — 10 grupos padrão de despesa + 5 de proventos) e **Subcategorias** (`parent_id` apontando para o grupo). Limites definidos em um Grupo Principal somam automaticamente todas as suas subcategorias. |

## Tabelas Fase 21 — Fundação Multi-Família (`families` + `family_id`)

| Tabela / Coluna | Finalidade |
| :--- | :--- |
| `families` | Registro das famílias independentes hospedadas no mesmo servidor (`id`, `name`, `created_at`), com backfill automático em `'fam-default'` para instalações existentes. |
| `family_id` (coluna + índice) | Adicionada com default `'fam-default'` em `users`, `tablet_pairing_codes`, `transactions`, `credit_cards`, `tasks`, `calendar_events`, `shopping_items`, `member_routines`, `vaccine_profiles` e tabelas `openfinance_*`, carregada no JWT (`req.familyId`) para isolar múltiplas famílias no mesmo servidor. |
| `transactions` + `transaction_splits` | Motor de equilíbrio familiar em `/api/finance/summary` e `/api/splits/settle-month`: separa despesas coletivas vs. individuais, calcula sobra livre por membro e compensação líquida Pix somente sobre despesas rateadas já pagas e não quitadas (`is_settled = 0`). |

---

## Isolamento Multi-Família Completo & Segurança SaaS (Migração `20261216053500`)

Todas as tabelas de dados do domínio familiar agora possuem isolamento estrito por `family_id` (além de `JOIN` pelo registro-pai nas tabelas filhas):

* **`family_settings`**: chave primária composta `(family_id, setting_key)` garantindo isolamento completo de nome da família, cidade/coordenadas de clima, limite semanal, PIN parental, tokens `.ics` e `whatsapp_webhook_token`.
* **`categories` & `category_budgets`**: `categories.family_id` é `NULL` para categorias padrão globais do sistema e preenchido com `family_id` para categorias customizadas; `category_budgets` usa `UNIQUE (family_id, category_id)`.
* **Tabelas operacionais com `family_id`**: `projects`, `meal_plans` (`UNIQUE (family_id, day_of_week, meal_type)`), `family_notes`, `useful_contacts`, `savings_goals`, `vault_documents`, `maintenance_items`, `health_records`, `family_rewards`, `students`, `emergency_profiles` (agora com `doctor_name VARCHAR(120)`), `special_dates`, `wishlist_items`, `trips`, `bank_accounts`, `recipes`, `family_polls`, `whatsapp_contacts` (`UNIQUE (family_id, phone)`), `whatsapp_logs`, `fever_logs`, `laundry_cycles`, `child_growth_logs`, `medicine_cabinet`, `health_reimbursements`, `annual_provisions` e `pantry_staples` (`UNIQUE (family_id, name)`).
* **`openfinance_credentials.client_secret`**: ampliada para `TEXT NOT NULL` para armazenar segredos criptografados em repouso com **AES-256-GCM** (`enc:v1:...`).
* **Proteção Server-Side no Tablet (`X-Pin-Token`)**: `POST /api/auth/verify-pin` emite um JWT de curta duração (10 min) validado pelo middleware `requireSensitiveAccess` em todas as rotas financeiras, patrimoniais, Open Finance e Cofre quando a sessão é `role = 'tablet'`.
* **Backup & Restore Isolados**: `/api/admin/backup`, `/api/admin/auto-backups` (`backups/<family_id>/`) e `/api/admin/restore` operam estritamente dentro do `req.familyId` do administrador autenticado, com whitelist real via `SHOW COLUMNS` contra SQL Injection.

---

## Fase A — Blindagem SaaS Multi-Tenant & Segurança (Migração `20261229151500`)

* **`password_reset_tokens`**: armazena tokens de redefinição de senha com hash SHA-256 (`token_hash`), expiração de 30 minutos (`expires_at`) e controle de uso único (`used_at`), integrados às rotas `/api/auth/forgot-password` e `/api/auth/reset-password` (com `nodemailer` via `SMTP_*` configurável no `.env`).
* **Isolamento de Uploads (`/uploads/:familyId/:filename`)**: arquivos enviados via `POST /api/uploads` passam a ser gravados em `public/uploads/<family_id>/` e servidos exclusivamente por rota autenticada que valida o JWT (via `Authorization` ou cookie `HttpOnly` `casaplan_session`) e garante que `familyId` da URL pertença à família do usuário.
* **Hardening de Rede & Ambiente**: cabeçalhos HTTP de segurança com `helmet`, rate limit global nas rotas `/api`, `CORS_ORIGINS` estrito em produção e fail-fast na inicialização se `JWT_SECRET` ou `ENCRYPTION_SECRET` estiverem ausentes em `NODE_ENV=production`.
* **Bot de WhatsApp**: rotas e aba do bot removidas temporariamente até futura arquitetura multi-tenant dedicada.

---

## Fase B — Identidade de Produto, Onboarding & Convite por Link (Migração `20261229153000`)

* **`family_invites`**: convites por link único com token SHA-256 (`token_hash`), validade de 7 dias (`expires_at`), uso único (`accepted_at`) e envio opcional via SMTP, permitindo que o familiar crie a própria senha em `/login?invite=...`.
* **`users.terms_accepted_at`**: registro da data/hora de aceite dos Termos de Uso (`/termos`) e Política de Privacidade LGPD (`/privacidade`) na criação da família ou aceite de convite.
* **Landing Page & Privacidade na Tela Inicial**: `/` exibe a Landing Page institucional ([LandingPage.tsx](file:///c:/Users/muril/_ARQUIVOS/_projetos/casaplan-gestor-familiar/src/pages/LandingPage.tsx)) para visitantes não autenticados; `/api/auth/status` não expõe mais o nome de famílias cadastradas antes do login.

---

## Fase C — Planos, Limites, MercadoPago & Super-Admin (Migração `20261229160000`)

* **`families` (extensão de assinatura)**: `plan_code` (`free`/`casa`/`casa_pro`), `subscription_status` (`trialing`/`active`/`past_due`/`canceled`/`lifetime`), `trial_ends_at`, `current_period_end`, `storage_limit_mb`, `mp_preapproval_id`, `mp_payer_email`. Famílias novas iniciam com **14 dias de teste grátis** no `casa_pro`; `fam-default` é marcada como `lifetime`.
* **`subscription_events`**: trilha de auditoria para webhooks do Mercado Pago e ajustes manuais do Super-Admin.
* **Feature Gating no Backend**: validação de `maxAdults`, `allowTablet`, `allowOpenFinance` e cota de armazenamento em `/api/uploads` por `family_id`.
* **Mercado Pago & Super-Admin**: `/api/billing/status`, `/api/billing/mercadopago/checkout`, `/api/billing/mercadopago/webhook` e `/api/super-admin/families` (protegido por `SUPER_ADMIN_EMAILS`).

---

## Fase D — Observabilidade, Resiliência & Testes SaaS

* **Health Check com Banco (`GET /api/health`)**: verifica conectividade real com o MySQL (`SELECT 1`), retorna `uptime_seconds` e responde `503` se o banco estiver indisponível.
* **Resiliência Global**: `ErrorBoundary` global no frontend ([ErrorBoundary.tsx](file:///c:/Users/muril/_ARQUIVOS/_projetos/casaplan-gestor-familiar/src/components/ErrorBoundary.tsx)) para recuperação limpa de erros de chunk/renderização e middleware global de erros `/api` + listeners de processo no [server.js](file:///c:/Users/muril/_ARQUIVOS/_projetos/casaplan-gestor-familiar/server.js).
* **Testes Automatizados**: suíte [saas-plans.test.ts](file:///c:/Users/muril/_ARQUIVOS/_projetos/casaplan-gestor-familiar/src/lib/saas-plans.test.ts) cobrindo sanitização de `family_id`, expiração de trial, planos vitalícios/ativos e downgrade automático.
* **Separação Rotina Diária × Hábitos (Migração `20261229163000`)**: `member_routines` passa a contar com `kind` (`'routine' | 'habit'`) e `weekly_goal` (`1..7`), separando cronogramas por horário de hábitos com meta semanal e streak. Além disso, `/api/health/dashboard-pulse` só sinaliza `activeFever` quando a medição mais recente das últimas 24h tem `temperature >= 37.8°C`.
* **Web Push Nativo PWA (`push_subscriptions`, Migração `20261229170000`)**: armazena assinaturas Web Push por aparelho/usuário (`endpoint`, `p256dh`, `auth`) com disparo automático de lembretes de medicação e suporte a `/push-sw.js` no PWA.
* **Auto-exclusão LGPD (`POST /api/auth/delete-account`)**: permite ao usuário excluir a própria conta ou ao Administrador encerrar toda a família (incluindo arquivos em `public/uploads/<family_id>/`) mediante confirmação de senha.
* **Manutenção: Veículos × Casa (Migração `20261231143000`)**: nova tabela `vehicles` para cadastro completo dos veículos da família (placa, Renavam, chassi, seguro, KM, licenciamento) e coluna `maintenance_quotes.scope` (`'home' | 'vehicle'`) separando orçamentos de Casa e Veículos.
