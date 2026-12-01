# ✨ Funcionalidades — CasaPlan (Gestor Familiar)

1. **Visão Geral (`/`)**: KPIs mensais de receitas, despesas, saldo projetado, alertas de vencimento, gráficos de evolução de 6 meses e distribuição por categoria, além de resumo de tarefas, projetos e próximos compromissos.
2. **Contas & Salários (`/financas`)**: Lançamento de despesas e salários com parcelamento automático (`1/N`..`N/N`), recorrência automática (semanal/mensal/anual), vínculo a cartões e projetos, controle de visibilidade e rateio.
3. **Rateio Familiar (`/rateio`)**: Cálculo automático de divisão igualitária ou proporcional ao salário base, painel de balanço por membro ("quem pagou vs. cota justa") e controle de acertos.
4. **Cartões de Crédito (`/cartoes`)**: Limite utilizado/disponível, faturas agrupadas por mês de fechamento, cartão clicável com painel completo para editar/excluir o cartão e adicionar/editar/excluir movimentações (com sincronização imediata em todo o app) e quitação de fatura em 1 clique.
5. **Tarefas da Casa (`/tarefas`)**: Distribuição por membro, prioridades, prazos e recorrência automática ao concluir.
6. **Projetos (`/projetos`)**: Checklist de etapas com progresso percentual e acompanhamento automático do orçamento gasto via transações vinculadas.
7. **Calendário & Google Calendar (`/calendario`)**: Visão mensal unificada (compromissos + vencimentos + tarefas), botão "Adicionar ao Google Calendar" em cada item, feed iCalendar (`.ics`) assinável e suporte completo a OAuth2 bidirecional com a Google Calendar API.
8. **Membros & Configurações (`/membros`, `/configuracoes`)**: Gestão de membros da família, renda base, categorias personalizadas e configurações globais.
9. **Experiência Multi-Dispositivo (Desktop, Tablet e Celular)**:
   - **Desktop**: Sidebar retrátil, gráficos completos e gestão detalhada.
   - **Tablet — Painel da Casa (`/painel`)**: Modo mural em tela cheia com relógio ao vivo, auto-atualização a cada 60 segundos, Wake Lock (mantém a tela ligada), **Modo Privacidade** (oculta valores R$ com 1 toque para visitas), conclusão de tarefas por toque e acompanhamento de agenda/vencimentos.
   - **Celular (Mobile-First + PWA)**: Barra inferior com botão central **`+` (Lançamento Rápido)** que abre o Bottom Sheet (`QuickActionSheet`) para registrar contas, salários, tarefas ou compromissos em segundos de qualquer tela, além de suporte a instalação PWA (`orientation: any`) e `safe-area` para iOS/Android.

10. **Casa & Rotina (`/casa`)**: Lista de compras compartilhada com fechamento no caixa direto no Financeiro, cardápio semanal (exibido no Tablet), mural de post-its e contatos úteis da casa.
11. **Inteligência Financeira (`/planejamento`)**: Cofrinhos/Metas com aportes por membro, Teto de Gastos por categoria (alertas 80% e 100%), Radar de Assinaturas & Custo Fixo e Importador de Extrato/Fatura CSV.
12. **Cofre, Garagem & Saúde (`/cofre`)**: Cofre de documentos e garantias com upload de arquivos, Garagem/Manutenção preventiva de veículos e casa, e Saúde & Pets (vacinas, medicações e exames).
13. **Engajamento & Resumo Diário (`/engajamento`)**: Placar de pontos automático ao concluir tarefas, loja de recompensas/mesada e Resumo Diário pronto para envio em 1 toque no WhatsApp ou Notificação Push.

14. **Gestão Escolar (`/escola`)**: Perfis por criança (escola, turma, turno, professora, telefone e portal), agenda de provas/trabalhos/deveres sincronizada com o Calendário e o Painel do Tablet, grade horária semanal com lembrete de "o que levar na mochila", boletim de notas com médias automáticas e checklist de materiais integrado à Lista de Compras.

15. **Painel Unificado (`/`) com Modo Tela Cheia para Tablet (`/?tablet=1`)**: Página inicial focada no dia a dia operacional (clima ao vivo com alerta de chuva, radar de atenção, mochila escolar do dia, tarefas clicáveis, cardápio, recados e aniversários — sem expor saldos financeiros), com auto-atualização a cada 60s, Wake Lock, relógio ao vivo e botão **Tela Cheia** que remove sidebar e bordas para uso em Tablet.
16. **Cartão de Emergência (`/emergencia`)**: Ligações 1-toque (SAMU, Bombeiros, Polícia), endereço completo da residência e fichas médicas da família.
17. **Viagens, Aniversários & Wishlists (`/viagens-datas`)**: Checklist de malas com modelos prontos, contagem regressiva de aniversários e lista de desejos.
18. **Previsão 12 Meses, PDF Mensal & Backup Total**: Projeção de fluxo de caixa de 12 meses em `/planejamento`, relatório de fechamento mensal em PDF em `/financas` e download de backup completo `.json` em `/configuracoes`.

19. **Nível Diamante**:
    - **Comprovantes & Câmera** em `/financas` (`attachment_url` com captura direta no celular).
    - **Patrimônio Líquido & Contas Bancárias** em `/planejamento` (aba Patrimônio).
    - **PIN Parental de 4 Dígitos** (`PinGuard` configurável em `/configuracoes`) protegendo áreas financeiras e cofre no Tablet das crianças.
    - **Busca Global Instantânea (`Ctrl+K`)** no cabeçalho de todas as telas.
    - **Lançamento por Voz** no Quick Action Sheet do celular (`Web Speech API`).
    - **Livro de Receitas da Família** em `/casa` integrado ao Cardápio e à Lista de Compras.
    - **Enquetes / Votações da Família** em `/engajamento` e **Restauração de Backup (`.JSON`)** em `/configuracoes`.

20. **Bot de WhatsApp da Casa (`/whatsapp-bot`)**: Conector local via QR Code (`@whiskeysockets/baileys`) + Webhook REST (`/api/whatsapp/webhook`) + Simulador de Chat ao vivo, com motor híbrido inteligente (comandos naturais em português para lançar despesas/salários/compras/tarefas/recados e consultar resumo/saldo/escola/cardápio + Gemini AI opcional) e whitelist de números autorizados da família.

21. **Diário de Febre & Remédios (`/cofre?tab=fever`)**: Registro rápido (ideal no celular de madrugada) de temperatura com alerta visual (normal/febrícula/febre), atalhos de medicações e intervalos (`4h/6h/8h/12h`), contagem regressiva automática da próxima dose por criança e exportação em 1 toque para enviar ao pediatra no WhatsApp.
