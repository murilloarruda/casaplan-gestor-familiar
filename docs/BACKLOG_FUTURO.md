# 🧠 Backlog Futuro — Modo J.A.R.V.I.S. Residencial (CasaPlan)

Itens já entregues na Fase 10:
- ✅ **Briefing Matinal Falado no Tablet (`SpeechSynthesis`)**
- ✅ **Bot WhatsApp Proativo (Bom Dia + Alertas de Febre/Vacinas/Farmacinha)**
- ✅ **Radar de Insights Financeiros Automáticos + Provisão de Contas Anuais + IRPF/Reembolsos**
- ✅ **Curva de Crescimento, Farmacinha, Itens Fixos da Casa, Backup Semanal Automático e Modo Offline**

Próximas ideias mapeadas para evolução futura:

1. **💡 Cenas de Casa Inteligente no Tablet (Webhooks)**
   - Botões rápidos (*Bom Dia*, *Modo Cinema*, *Boa Noite*, *Saindo de Casa*) disparando Webhooks HTTP para Home Assistant, Alexa (Voice Monkey), IFTTT, SmartLife ou n8n.

2. **📸 Cápsula do Tempo & Memórias da Família**
   - Mural afetivo com fotos e momentos marcantes exibindo lembranças automáticas ("Neste dia há 1 ano...") no Painel do Tablet.


3. **🤖 Central de Inteligência Artificial & Motor de Fluxos (`/central-ia`)**
   - **Página exclusiva do Administrador da Família** para gerenciar regras, fluxos automáticos e permissões da IA.
   - **Cérebro LLM com *Tool Use / Function Calling* no Backend (`server/routes/ai-hub.js`):** integração segura via API (Gemini ou Claude) com funções autorizadas pelo servidor e isoladas por `family_id` (consultar/lançar em Finanças, criar Tarefas, agendar na Agenda, adicionar no Mercado, consultar Saúde, criar fluxos).
   - **Motor de Fluxos & Processos (`ai_workflows`, `ai_execution_logs`, `ai_settings`):** regras estilo *"Quando X acontecer → Faça Y"* avaliadas por worker agendado (`cron`), disparando ações entre módulos e alertas via Web Push.
   - **Governança & Auditoria:** controle do que a IA executa no automático vs. o que exige confirmação humana, restrição de módulos por perfil (criança/tablet), cota por plano SaaS e log com opção de desfazer.

4. **🩺 Evolução da Ficha Rápida de Consulta & S.O.S. (`QuickMedicalCardModal.tsx` — atualmente desativada na UI)**
   - Transformar o modal preservado em um **Cartão de Emergência compartilhável** (link temporário com QR Code ou PDF de 1 página com alergias, tipo sanguíneo, medicações contínuas e contatos) para envio a escola, babá ou pronto-socorro.

5. **🔊 Ouvir Briefing & Atalho Lançar no Header (desabilitados no momento)**
   - Reavaliar no futuro uma versão contextual mais natural do Briefing falado e manter o botão Lançar apenas no Painel da Casa para evitar duplicidade visual no cabeçalho.
