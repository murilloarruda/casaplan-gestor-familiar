# ✨ Funcionalidades — CasaPlan (Gestor Familiar)

1. **Visão Geral (`/`)**: KPIs mensais de receitas, despesas, saldo projetado, alertas de vencimento, gráficos de evolução de 6 meses e distribuição por categoria, além de resumo de tarefas, projetos e próximos compromissos.
2. **Contas & Salários (`/financas`)**: Lançamento de despesas e salários com parcelamento automático (`1/N`..`N/N`), recorrência automática (semanal/mensal/anual), vínculo a cartões e projetos, controle de visibilidade e rateio.
3. **Rateio Familiar (`/rateio`)**: Cálculo automático de divisão igualitária ou proporcional ao salário base, painel de balanço por membro ("quem pagou vs. cota justa") e controle de acertos.
4. **Cartões de Crédito (`/cartoes`)**: Limite utilizado/disponível, faturas agrupadas por mês de fechamento, cartão clicável com painel completo para editar/excluir o cartão e adicionar/editar/excluir movimentações (com sincronização imediata em todo o app) e quitação de fatura em 1 clique.
5. **Tarefas da Casa (`/tarefas`)**: Distribuição por membro, prioridades, prazos e recorrência automática ao concluir.
6. **Projetos (`/projetos`)**: Checklist de etapas com progresso percentual e acompanhamento automático do orçamento gasto via transações vinculadas.
7. **Calendário & Google Calendar (`/calendario`)**: Visão mensal/semanal/diária unificada (compromissos + vencimentos + tarefas + escola + retornos médicos), botão "Adicionar ao Google Calendar" em cada item, feed iCalendar (`.ics`) assinável, suporte a OAuth2 bidirecional com a Google Calendar API e **importação de múltiplas agendas externas compartilhadas via link secreto `.ics`** (Google, Apple iCloud, Outlook) com cor própria, toggle de visibilidade, sincronização manual e proteção SSRF (box consolidado no rodapé da página).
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

22. **Modo Rotina Guiada & Paz em Casa (Painel `/`, Botão Rápido `+` e WhatsApp)**:
    - **Modo "1 Cômodo por Vez" (`15 min`)**: Guia sem distração passo a passo (1 micro-tarefa por tela + regra de ouro anti-dispersão + timer de 15 min + sinal sonoro gentil + `+15 pts`).
    - **Ciclo da Máquina até Estender (`laundry_cycles`)**: Início em 1 toque (`35/50/70/95 min` ou comando *"liguei a máquina"* no WhatsApp), banner persistente no Painel/Tablet até estender, aviso automático proativo no WhatsApp da família quando a máquina termina e botão **"Já estendi! (+15 pts)"**.
    - **Salva-Janta Anti-Delivery (`15 min`) + Lembrete Matinal do Freezer**: Lembrete gentil pela manhã para descongelar mistura e cardápio de emergência de 10–15 min com envio de ingredientes em 1 clique para a Lista de Compras (também disponível via *"janta"* no WhatsApp).
    - **Foto de Papel Médico em 1 Toque**: Abre a câmera direto no Painel ou no botão `+` e arquiva automaticamente tanto no Cofre da Casa quanto em Saúde & Vacinas da filha, sem formulários.
    - **Semáforo da Semana (`🟢 / 🟡 / 🔴`)**: Visão simples do saldo variável disponível na semana (`Seg–Dom`, descontando contas fixas recorrentes) frente ao teto semanal configurável.
    - **Preparar Amanhã da Filha**: Card de véspera destacando aulas de amanhã, itens especiais da mochila e provas/trabalhos das próximas 48h (também consultável via *"amanhã"* no WhatsApp).

23. **Design de Painel Digital & Identidade Própria CasaPlan**:
    - Ícones PWA/Favicon e logotipo exclusivos do CasaPlan (`CasaPlanLogo.tsx`, `favicon.svg`, `icon-192.png`, `icon-512.png`).
    - Menu lateral sólido com busca rápida sem acentos, recolhimento de seções, contadores por categoria, sistema de `⭐ Meus Favoritos` e filtro âmbar noturno de conforto ocular.
    - Cabeçalho contextual com ícone e pílula de categoria, atalho `S.O.S.` e barra inferior mobile de 5 pilares.
    - Hero de Comando Digital no Painel (relógio ao vivo, clima em pod translúcido e telemetria da casa) + cards e botões táteis com relevo 3D (`border-b-[3px]` / `border-b-[4px]`).

24. **Gestor de Carteira de Vacinação (`/saude?tab=vacinas` — Seção Saúde)**:
    - Baseado oficialmente no **Calendário Nacional de Vacinação da Criança (PNI — Ministério da Saúde)** e com seletor **SUS (PNI) | + Privada (SBIm)** para incluir proativamente na Caderneta as doses exclusivas recomendadas pela SBIm/SBP (Meningocócica B aos 3m/5m/12m, 3ª dose Pneumo 15/20 e Rotavírus Pentavalente aos 6m, 2ª dose Hepatite A aos 18m, reforço ACWY aos 5–6a e 2ª dose HPV9) com reconhecimento automático de equivalências clínicas.
    - **Navegação Enxuta em 3 Abas (`Próximas`, `Caderneta`, `Histórico`)**: barra superior compacta em 1 linha com indicador único de status para a idade atual (sem porcentagens concorrentes), ativação inteligente da faixa `9–14 anos` apenas a partir dos 8 anos, foco nas próximas visitas imediatas com expansão sob demanda para anos futuros, alternador **`Por Idade | Por Vacina`** integrado na Caderneta, recolhimento automático dos marcos 100% concluídos e seleção automática do perfil infantil ao acessar `/vacinas`.
    - **Modal Inteligente "Registrar Vacina" em 2 Camadas & Pós-Vacina Integrado**: camada principal ultrarrápida com os 4 campos essenciais (**Rede**, **Data**, **Vacina** e **Dose** + cálculo automático de próxima dose) e camada opcional recolhível para detalhes do comprovante (*Lote, UBS/Clínica, Fabricante, Via/Local, Foto e Observações*); exibição da idade exata na data de aplicação (`(0 dias)`, `(2 meses)`, `(1 ano)`) sem repetição de selos; e botão rápido **"Reação / Febre"** integrado ao **Diário de Febre**.
    - **Impressão em 1 Folha A4 (Modelo Caderneta do Posto sem cortes)**: tabela matricial compacta incluindo linha dedicada para Meningo B (quando aplicável) e grade automática em 2 colunas para campanhas/vacinas extras quando >6 itens, garantindo 0 omissões.
    - **Integrações**: agendamento em 1 clique na Agenda do CasaPlan e Google Calendar, cópia de resumo para WhatsApp/pediatra, anexo de foto do carimbo/etiqueta, Busca Global (`Ctrl+K`) e Backup/Restore.

25. **Reorganização UX & Hubs Unificados (Menu Enxuto de 10 Itens + Barra Mobile 5 Pilares)**:
    - Menu lateral simplificado em **4 seções claras** (*Dia a Dia*, *Casa*, *Filhos & Saúde* e *Financeiro*) com atalho discreto de **Configurações (Membros • Bot)** no rodapé e atalhos diretos na busca rápida para qualquer sub-aba.
    - **Saúde (`/saude`, sem PIN)**: reúne Vacinas, Febre & Remédios, Exames/Medicações/Pets e Cartão S.O.S. em abas rápidas — sem bloqueio de PIN em emergências ou madrugada.
    - **Casa (`/casa`, `/tarefas`, `/patrimonio-casa`)**: separa *Mercado & Cozinha* (Compras, Cardápio e Receitas), *Tarefas & Família* (Tarefas, Mural, Pontos/Enquetes e Contatos) e *Casa, Carro & Cofre* (Projetos, Garagem e Cofre com PIN isolado na aba Cofre).
    - **Financeiro (`/financas`, `/planejamento`)**: consolida Contas & Salários, Cartões & Faturas e Rateio no mesmo hub mensal.
    - **Barra Mobile (`MobileBottomNav`)**: 5 pilares diretos (`Painel` · `Casa` · `+ Lançar` · `Saúde` · `Finanças`) + botão `Menu` fixo no cabeçalho.

26. **Fase 10 — Ecossistema Proativo & Completo**:
    - **Agendador Proativo no WhatsApp**: envia automaticamente o **Bom Dia** no horário configurado (mochila escolar, contas do dia, tarefas), **lembrete exato da próxima dose de remédio** do Diário de Febre e **alertas diários** de vacinas e validade da Farmacinha.
    - **Novos Comandos no Bot WhatsApp**: `"febre Laura 38.2 dipirona 10 gotas 6h"`, `"vacinas"`, `"farmacinha"` e `"semana"` (Semáforo Semanal).
    - **Briefing Falado & Pulso de Saúde no Painel (`/`)**: botão **Ouvir Briefing** (`SpeechSynthesis` pt-BR) no Painel/Tablet e banner ao vivo de febre ativa, vacinas e farmacinha.
    - **Curva de Crescimento, Sincronização de Perfil & Farmacinha (`/saude?tab=farmacinha`)**: controle estruturado da Farmacinha de Casa com **Nome**, **Apresentação** (*Xarope, Gotas, Comprimido, Cápsula, Suspensão...*) e **Concentração** (`valor` + `mg`/`g` + `volume mL`), edição, controle de validade/estoque e envio em 1 clique para a Lista de Compras.
    - **Itens Fixos da Casa (`/casa`)**: chips de reposição em 1 toque na Lista de Mercado.
    - **Radar de Insights, Provisão de Contas Anuais, Reembolsos de Convênio e Relatório IRPF (`/planejamento` e `/financas`)**: comparativo mês vs. mês anterior por categoria, parcelas terminando no próximo mês, cálculo mensal para IPVA/IPTU/Seguro/Escola, pipeline de reembolsos médicos com lançamento automático em receitas e relatório anual IRPF com exportação CSV.
    - **Backup Automático Semanal no Servidor & Modo Offline PWA**: retenção automática das últimas 8 cópias `.json` em `/backups` com download em `/configuracoes` + cache local de leitura offline para Compras, Vacinas, Farmacinha e S.O.S.

27. **Fase 11 — Hub Pessoal de Saúde por Membro (`/saude`)**:
    - **Prontuário Centrado na Pessoa**: seletor de membro no topo (**Criança**, **Adulto** ou **Pet**) com **Cartão Clínico Fixo** exibindo idade/tipo, sangue, alerta de alergias, convênio + carteirinha, CNS/SUS, médico/pediatra, último peso, sincronização com o Cartão S.O.S. e botão **Dossiê p/ Consulta** (resumo pronto para WhatsApp e impressão).
    - **Acesso Coletivo da Casa**: atalhos em 1 clique no topo para a **Farmacinha de Casa** (`?tab=farmacinha`) e **Cartão S.O.S.** (`?tab=sos`).
    - **Linha do Tempo da Saúde (estilo Google Photos)**: unifica automaticamente episódios médicos (doenças, consultas, pronto-socorro, internações, cirurgias, alergias/reações e marcos) com exames e vacinas daquele membro; conta com seletor temporal **`Anos | Meses | Semanas | Dias`**, barra lateral de salto rápido por ano, grade visual com miniatura de fotos/receitas anexadas e **modo `Agrupar itens`** para selecionar múltiplos registros (ex.: PS + exame + receita) e gerar um evento consolidado na linha do tempo.
    - **Exames & Laudos com Evolução de Marcadores**: upload de PDFs/fotos de laudos (laboratoriais, imagem, cardiológicos, oftalmológicos etc.) + registro de marcadores numéricos (Glicemia, HbA1c, Colesterol LDL/HDL, TSH, Vitamina D, Ferritina etc.) que geram automaticamente gráficos de evolução ao longo dos anos.
    - **Abas Adaptadas para Criança**:
        - **Vacinas**: Carteira PNI/SBIm integrada ao perfil selecionado com impressão em 1 folha A4.
        - **Medicações (`?tab=meds`)**: Tabela de Doses Prescritas pelo pediatra (com alerta automático quando o peso da criança muda ≥15%), Medicações de Uso Contínuo e Checklist de Tratamentos Ativos (antibióticos/xaropes por dias).
        - **Sintomas (`?tab=sintomas`)**: Prontuário Clínico Dinâmico (igual para criança e adulto) com assistente em 2 passos (*Temperatura/Febre*, *SSVV PA/FC/SatO₂*, *Glicemia*, *Dor EVA*, *Náusea/Vômito/Diarreia*, *Respiratório/Tosse*, *Pele/Alergia* e *Outro*), organização em formato de prontuário hospitalar e resumo para médico/pediatra.
        - **Crescimento OMS**: gráfico de Peso e Altura sobreposto às faixas de referência P3/P50/P97 da OMS (0–60 meses) + rotina de Puericultura e Dentista.
    - **Abas Adaptadas para Adulto**:
        - **Corpo & Treinos (`?tab=corpo`)**: registro de peso, altura, cintura e % de gordura com cálculo automático de **IMC + régua visual OMS + faixa de peso saudável**, definição de **Metas de Controle de Peso** (perder, ganhar massa ou manter) com gráfico de evolução + linha tracejada da meta, e **Diário de Atividade Física** com atalhos por modalidade, estimativa automática de calorias (ACSM/MET) e acompanhamento semanal (treinos/semana e meta OMS de 150 min/semana).
        - **Medicações (`?tab=meds`)**: Medicações Contínuas com estimativa de dias restantes na caixa e Tratamentos Temporários.
        - **Sintomas (`?tab=sintomas`)**: Prontuário Clínico Dinâmico compartilhado com SSVV (PA com gráfico, FC, SatO₂), Glicemia, Termometria, Queixas de Dor/GI/Respiratório e resumo para médico.
        - **Check-ups & Vacinas**: checklist de Check-ups Preventivos com sugestões prontas em 1 clique, cálculo automático do próximo vencimento ("Fiz hoje ✓") e controle do Calendário Vacinal do Adulto (dT/dTpa, Gripe anual, Hepatite B, Febre Amarela, Tríplice Viral, Covid-19).
    - **Integração Completa**: todos os registros cobertos pela Busca Global (`Ctrl+K`) e Backup/Restore JSON completo.
    - **Lapidação UX, Edição & Pontes Inteligentes com o Ecossistema**:
        - **Edição (`Editar`) + Proteção contra Exclusão Acidental (`useConfirm`)** em exames/laudos, episódios da linha do tempo, medicações, check-ups, pesagens e treinos.
        - **Diário de Febre Contextualizado por Membro (`HealthFeverTracker`)**: filtra automaticamente a criança/adulto selecionado, exibe janela ativa da última dose nas últimas 24h e permite administrar em **1 clique** a dose exata da *Tabela de Doses Prescritas*.
        - **Pontes Automáticas**: datas de **Retorno Médico** e **Check-ups Preventivos** sincronizadas na Agenda (`/calendario`) e no *Pulso de Saúde* do Painel; botão **Repor / Enviar p/ Lista de Compras (Farmácia)** em medicações de uso contínuo; e botão **Solicitar Reembolso ao Convênio** em 1 clique direto em consultas e exames.
        - **Perfil `Pet` Sob Medida**: formulário limpo sem campos humanos (SUS/Tipo Sanguíneo), **Controle de Peso Veterinário** (para faixa de antipulgas/vermífugo) e **Carteira de Vacinas Veterinárias** (Polivalente V8/V10/V4/V5, Antirrábica, Giárdia, Gripe, Leishmaniose).

28. **Fase 12 — Centro de Equilíbrio Financeiro Familiar (`/financas`)**:
    - **Seletor Único de Mês & Lente Familiar no Topo**: um único seletor de mês sincroniza todas as 4 abas (`Contas & Salários`, `Cartões & Faturas`, `Divisão & Acerto`, `Categorias & Tetos`), e o seletor de lente alterna em 1 clique entre **🏠 Família Unificada**, **🤝 Só Contas da Casa** e **👤 Visão Individual de cada Membro**.
    - **Raio-X Pessoal & Equilíbrio da Casa**: na lente individual, calcula automaticamente *Renda do Membro → Parte nas Contas da Casa + Gastos Individuais = Sobra Livre Pessoal* e mostra nas contas rateadas exatamente *"Sua parte (de R$ total)"*.
    - **Abas dedicadas no `/financas`**: separação de **Contas** (somente gastos, com botão próprio `+ Novo Gasto`), **Proventos** (somente salários e entradas, com botão próprio `+ Novo Provento`), **Cartões**, **Divisão & Acerto**, **Categorias & Tetos** e **Open Finance**.
    - **Faturas Agrupadas sem Poluição**: switch ligado por padrão em *Contas* agrupa compras de cartão de crédito em cards expansíveis por fatura (com botão *Ver itens* e *Pagar Fatura*), mantendo boletos, Pix e contas fixas limpos.
    - **Modal Inteligente de Lançamento**: seletor visual *Compartilhada da Casa* vs. *Gasto Individual*, aplicação automática da **Regra Padrão da Família** (Proporcional à Renda ou 50/50), suporte aos 4 modos de divisão (incluindo **Personalizado em `%` ou `R$`**) com prévia ao vivo por membro e campo *Quem pagou?*.
    - **Matemática Real de Rateio & Acerto Pix**: separa planejamento (contas a vencer) de acerto de bolso (apenas contas rateadas **já pagas** e não quitadas), calcula a compensação líquida exata (*"Fulano transfere R$ X para Ciclano"*), permite **Quitar Acerto em 1 Clique** (`/api/splits/settle-month`) e copiar o resumo para o WhatsApp.
    - **Central Única de Categorias & Limites (`/financas?tab=categorias`)**: gestão hierárquica de **10 Grupos Principais + Subcategorias** (e categorias de **Proventos**): criar, editar nome/cor/grupo (`PUT /api/categories/:id`), excluir e definir limites mensais no grupo (somando subcategorias automaticamente) ou na subcategoria individual; distribuição agrupada expansível por grupo e select encadeado **Categoria Principal → Subcategoria** (com `+ Nova subcategoria`) no modal **Nova Conta / Despesa**.

29. **Fase 13 — Elevação Completa da Seção CASA (`/casa`, `/tarefas`, `/casa-veiculos`, `/cofre`)**:
    - **Mercado & Cardápio (`/casa`)**: Lista de Compras agrupada automaticamente por **Corredor / Categoria** (Hortifruti, Açougue, Padaria, Mercado, Limpeza, Farmácia, Pet), cópia formatada para WhatsApp, botão **Só Limpar Carrinho**, edição de itens; Cardápio Semanal ordenado de Segunda a Domingo com destaque para **Hoje**, seletor para puxar receitas salvas direto no dia e botão **Enviar Semana p/ Compras**; Livro de Receitas com busca, edição e confirmação de exclusão.
    - **Tarefas & Recados (`/tarefas`)**: Barra de **Criação Rápida em 1 linha** (`Título + Responsável + Data + Enter`), **Rotinas Prontas da Casa** em 1 clique, **Equilíbrio de Carga por Membro** (filtro + contador de abertas/concluídas), agrupamento por urgência real (**Atrasadas / Hoje / Próximas / Concluídas**); Mural de Recados com **Pin no topo** e edição.
    - **Casa & Veículos (`/casa-veiculos`) e Cofre & Garantias (`/cofre`)**: Garagem & Manutenção com busca/filtro por bem, edição e botão **"Fiz hoje ✓"** (agenda a próxima revisão + opção de lançar custo no Financeiro); Projetos & Obras com **Edição completa** e botão **Lançar Gasto no Projeto**; Contatos & Prestadores junto da manutenção da casa com WhatsApp/Ligar em 1 clique; e Cofre & Garantias isolado em `/cofre` com PIN, busca, filtro por categoria, botão **Copiar** em 1 toque e confirmação anti-exclusão acidental.

30. **Fase 14 — Arquitetura de Navegação por Contexto Puro (Desacoplamento de Páginas-Combo)**:
    - Reorganização do menu lateral em **5 seções sem mistura de contextos mentais**:
      1. **Dia a Dia**: *Painel da Casa* (`/`), *Agenda* (`/calendario`), *Tarefas* (`/tarefas`), *Rotinas & Hábitos* (`/rotinas`), *Mural de Recados* (`/recados`) e *Alimentação* (`/alimentacao` — Lista de Compras + Modo Carrinho, Cardápio Semanal e Livro de Receitas).
      2. **Manutenção** *(seção exclusiva, `/manutencao`)*: *Veículos & Preventivas* (com preventivas prontas em 1 clique), *Pequenos Reparos*, *Orçamentos Comparativos* (com aprovação e lançamento em Finanças), *Projetos & Obras*, *Inventário de Bens & Eletrodomésticos* e *Contatos & Prestadores*.
      3. **Saúde** *(seção exclusiva)*: *Família* (`/saude` — prontuários individuais por membro, Farmacinha coletiva no seletor do topo e Ficha S.O.S. integrada com 192/193/190 + endereço, sem página duplicada; `/farmacinha-sos` e `/emergencia` redirecionam automaticamente).
      - **Perfil `Pet` Sob Medida**: formulário limpo sem campos humanos (SUS/Tipo Sanguíneo), **Sintomas veterinários** (com faixa normal de temperatura 37.8–39.2°C sem falso alarme), **Controle de Peso Veterinário** e **Carteira de Vacinas Veterinárias**.
      4. **Família & Rotina**: *Escola* (`/escola`) e *Viagens & Datas* (`/viagens-datas` — viagens/malas, aniversários, lista de desejos e pontos/enquetes).
      5. **Financeiro & Documentos** *(com PIN 🔒)*: *Finanças do Mês* (`/financas`), *Planejamento* (`/planejamento`) e *Cofre & Garantias* (`/cofre`).
    - Redirecionamentos inteligentes preservando 100% de compatibilidade com URLs e atalhos anteriores.

31. **Fase 15 — Tablet da Casa (bancada/parede) + Gestão pelo Computador**:
    - **Modo Tablet persistente**: não desmonta mais ao navegar; barra fixa `← Voltar ao Painel da Casa` + `+ Lançar` em todas as telas, e **retorno automático ao Painel após 2 min sem toque**.
    - **"Este dispositivo é o Tablet da Casa"** (`/configuracoes`): por navegador, abre em tela cheia, mantém Modo Tablet e ativa Modo Visitas por padrão (o computador continua com a interface completa).
    - **Relógio Noturno OLED** (`TabletStandbyClock`): entra após 3 min parado entre 22h–6h (ou pelo botão), com hora, data, clima, febre ativa/próxima dose e máquina de lavar, com micro-deslocamento anti burn-in; toque para acordar.
    - **PIN com auto-bloqueio de 3 min** sem interação, botão **🔒 Trancar** no Painel e Lançamento Rápido sem opções financeiras enquanto o tablet estiver trancado.
    - **Modo Visitas (👁️)**: oculta valores em R$ e contadores de contas no Painel (semáforo vira mensagem qualitativa).
    - **Painel enxuto**: relógio não repete no Modo Tablet; card único **Escola & Mochila (Hoje | Amanhã)**, alterna para Amanhã após as 17h; balcão rápido `+ Faltou em casa` / `+ Recado` e `+ Nova tarefa rápida` direto no Painel; alvos de toque maiores.
    - **Computador**: botão **`+ Lançar`** em todos os cabeçalhos e atalho **`Alt + N`** abrem o Lançamento Rápido de qualquer tela.
    - **Ergonomia de Toque (`@media screen and (pointer: coarse)`)**: alvos mínimos de `44px` e `touch-action: manipulation` automáticos em tablets/celulares sem alterar a densidade do computador com mouse.
    - **Agenda Adaptativa (`/calendario`)**: visões **`Hoje | Semana | Mês`** com padrão automático em **Semana** no Tablet da Casa e **Mês** no Computador, cobrindo semanas que cruzam virada de mês.
    - **Modo Carrinho & Grade Rápida (`/casa`)**: botão **`Modo Carrinho`** na Lista de Compras com linhas grandes de toque (`60px`) sem botões de editar/excluir para uso no supermercado; e visão **`Cards | Grade Rápida (PC)`** no Cardápio Semanal com edição inline em tabela (7 dias × Almoço/Jantar), autocomplete das receitas da família e salvamento automático ao sair do campo/pressionar `Enter`.
    - **Cache Offline & Banner de Conexão (`src/lib/offline-cache.ts`, `AppLayout.tsx`)**: persiste no navegador o último snapshot sincronizado das consultas operacionais do painel (até 48h), exibe aviso *"Sem internet — exibindo últimos dados sincronizados às HH:MM"* quando o Wi-Fi cai e atualiza automaticamente ao reconectar.

32. **Fase 16 — Experiência Mobile-First no Celular (Rua ↔ Tablet ↔ Computador)**:
    - **Barra Inferior de Polegar (`MobileBottomNav`)**: 5 pilares reais no alcance do polegar (`Painel | Mercado | + Lançar | Finanças | Menu`), onde **`Menu`** abre um drawer inferior com todas as áreas da casa (Agenda, Tarefas, Saúde, Farmacinha, Modo Carrinho, Escola, Casa & Veículos, Viagens, Cofre e Configurações) sem precisar esticar o dedo até o topo da tela.
    - **Painel limpo no Celular (`DashboardPage`)**: oculta controles exclusivos de bancada/parede (`Modo Tablet`, `Modo Visitas`, `Briefing`) em telas de celular e adiciona no topo uma faixa de **4 atalhos de rua** (`Carrinho`, `Agenda`, `S.O.S.`, `Recado`).
    - **`+ Lançar` (`QuickActionSheet`) turbinado**:
      - **Recado p/ Casa**: envia recados direto do celular para o mural do Tablet (com cor de post-it e suporte a voz `"recado ..."`).
      - **Papel Médico por Membro**: seletor do membro da família antes de fotografar/enviar exames ou receitas (corrigindo o vínculo fixo anterior).
      - **Lista de Compras com Corredores**: chips rápidos (`Mercado`, `Hortifruti`, `Açougue`, `Padaria`, `Farmácia`, `Limpeza`, `Outros`).
    - **PWA Shortcuts & URLs diretas (`vite.config.ts`)**: atalhos ao segurar o ícone do app instalado no celular para abrir direto **Modo Carrinho** (`/casa?tab=shopping&cart=1`), **Lançar Gasto** (`/?quick=expense`), **Agenda de Hoje** (`/calendario?view=day`) e **S.O.S. & Farmacinha** (`/farmacinha-sos`).
    - **Ficha Rápida de Consulta / S.O.S. (`QuickMedicalCardModal`)**: modal unificado por membro acessível em `/saude` e `/farmacinha-sos` reunindo idade, tipo sanguíneo, peso/altura, alergias em destaque, carteirinha do convênio e SUS com cópia em 1 toque, médico/telefone clicável, histórico recente de febre/doses, medicações em uso e estoque da Farmacinha de Casa.
    - **Resumo & Atalhos da Casa (`CockpitCluster` em `DashboardPage.tsx`)**: cabeçalho adaptável a Light/Dark no padrão visual do CasaPlan com paleta de conforto ocular (canvas slate suave, cards porcelana com brilho interno e sombras multicamadas), relógio ao vivo, saudação/data, pods limpos de **Ritmo da Casa** e **Clima**, botão primário 3D **`+ Lançamento`** (`Alt + N`), chips-botão clicáveis de status do dia e grade de **8 botões táteis 3D** com micro-seta e contadores. Cards operacionais enriquecidos: **Rotinas & Hábitos** (destaque da próxima rotina pendente), **Agenda (7d)** agrupada em *Hoje / Amanhã / Próximos dias* com local e origem, **Tarefas** com progresso, destaque de atrasadas e criação rápida inline, **Escola** com alternador *Hoje | Amanhã* e provas próximas, **Cardápio** com atalho *Salva-Janta* e almoço de amanhã, **Mercado Rápido** (preview dos itens + *Modo Carrinho*) e **Mural de Recados** (sempre acessível com destaque de fixados `📌`).

33. **Fase 17 — Open Finance Brasil Gratuito (Meu Pluggy por Membro) com Modal de Revisão (`/financas?tab=bancos`)**:
    - **Credenciais individuais por adulto**: cada adulto da família cadastra gratuitamente seu próprio `Client ID` e `Client Secret` do **Meu Pluggy** (`meu.pluggy.ai` + `dashboard.pluggy.ai`), validado na hora contra a API oficial da Pluggy.
    - **Saldos ao Vivo da Família**: sincronização de contas correntes, poupanças e cartões por `Item ID`, somando **Saldo Total em Contas da Família**, **Total em Faturas** e detalhamento por membro em 1 clique.
    - **Modal de Revisão antes de Importar**: ao clicar em *"Revisar & Importar"* em qualquer conta ou cartão, o usuário visualiza os lançamentos do mês com **limpeza automática do nome** (mantendo a descrição original do banco abaixo para conferência), pode **renomear qualquer estabelecimento**, ajustar **categoria** (no formato `Grupo › Subcategoria`), escolher **rateio** (*Casa Proporcional*, *50/50*, *Individual* ou *Privado*) e desmarcar itens indesejados — com proteção anti-duplicidade via `external_id` e **detecção automática de pagamento de fatura / transferências internas** (já vêm desmarcadas com selo de aviso para não contar em dobro).

34. **Fase 18 — Fluxo Completo de Entrada (Entrar | Criar Família | Conectar Tablet) & Usuário Tablet Blindado com PIN**:
    - **Tela de Login unificada (`/login`)**: 3 caminhos explícitos no topo (`Entrar`, `Criar Família` com PIN opcional desde o 1º acesso, e `Tablet` com escolha entre **Código de 6 dígitos / Link `?pair=`** ou **E-mail e Senha**).
    - **Perfil dedicado `Tablet da Casa` (`role: 'tablet'`)**: sessão de 365 dias, ativa automaticamente Modo Tablet + Modo Visitas ao entrar, fica fora do rateio de contas e do Open Finance, e pode ser revogado em 1 clique pelo Administrador.
    - **Modal Conectar Tablet da Casa (`/configuracoes?tab=membros`)**: permite ao adulto definir/atualizar o **PIN de 4 dígitos** na hora e escolher entre gerar um **Código de Pareamento de 6 dígitos** (válido por 10 min + link direto) ou criar um login `e-mail + senha` para o Tablet.
    - **Proteção Blindada contra Visitantes/Babá (`PinGuard` + Backend)**: quando logado como usuário `tablet`, áreas sensíveis (`/financas`, `/planejamento`, `/cofre`, `/configuracoes`) ficam bloqueadas mesmo se o PIN ainda não tiver sido configurado; a validação do PIN ocorre no servidor (`POST /api/auth/verify-pin`) sem trafegar o número do PIN para o navegador do Tablet; a **Busca Global (`/api/search`)**, o **Resumo (`/api/digest/today`)** e a **Agenda (`/api/calendar/unified`)** ocultam Finanças/Cofre no Tablet e filtram estritamente itens privados (`visibility = 'private'`), e o **WhatsApp** envia apenas itens marcados como `family`.

35. **Fase 19 — Rotinas & Hábitos por Membro com Monitor de Consistência (`/rotinas`)**:
    - **Seletor por membro da família** (adultos e crianças) com linha do tempo ordenada por horário (`08:00 Fazer café`, `09:00 Academia`, `10:00 Ver e-mail`...), dias da semana configuráveis (`Todos`, `Seg–Sex` ou personalizado) e sugestões rápidas.
    - **Monitor de Consistência & Sequência**: cards de **Progresso do Dia**, **Consistência (7 dias)**, **Consistência (30 dias)** e **Melhor Sequência (`🔥 Xd seguidos`)**, além de mini-histórico visual dos últimos 7 dias em cada item e navegação `← Hoje →` para marcar dias anteriores.

36. **Fase 21 — Rotinas no Painel Cockpit, Alertas Inteligentes no WhatsApp & Fundação Multi-Família**:
    - **Card `Rotinas & Hábitos de Hoje` no Painel Cockpit (`TodayRoutinesCard`)**: exibe os horários do dia direto na tela inicial com filtro rápido por membro (`Todos` ou cada pessoa), barra de progresso, sequência (`🔥 Xd`) e check em 1 toque no Tablet ou Celular.
    - **WhatsApp Proativo turbinado (`server.js`)**: o **Bom Dia Automático** agora inclui as **Rotinas de hoje** com horários por membro, e os **Alertas Diários (09:00)** avisam automaticamente quando qualquer Grupo Principal ou subcategoria atingir **≥ 80% (🟡)** ou **≥ 100% (🔴)** do limite mensal.
    - **Multi-Família ativa (`/login` → `Criar Família`)**: tabela `families` + `family_id` no JWT (`req.familyId`) permitindo criar múltiplas famílias isoladas no mesmo servidor (mantendo 100% de compatibilidade com a família atual `'fam-default'`).

### 16. Qualidade SaaS, Segurança, Acessibilidade WCAG 2.2 AA & Modos de Exibição do Tablet
- **Isolamento Multi-Tenant & Segurança (Degrau 1)**:
  - Isolamento 100% por `family_id` em todas as rotas REST, busca global, bots WhatsApp, agendador proativo e backups automáticos.
  - Validação server-side do PIN Parental (`X-Pin-Token`) impedindo bypass direto na API em sessões `role = 'tablet'`.
  - Criptografia **AES-256-GCM** em repouso para `openfinance_credentials.client_secret`, webhook WhatsApp autenticado por token por família, upload endurecido contra HTML/SVG/JS + `Content-Security-Policy: sandbox` em `/uploads`.
  - Geocodificação automática de cidade via Open-Meteo ao salvar `weather_city`, datas 100% em fuso local (`getLocalTodayISO`) e sincronização completa de perfil de saúde com Cartão S.O.S.
- **CRUD Completo, Formulários BRL & Performance (Degrau 2)**:
  - Edição completa (`PUT`) em **Agenda** (`/calendario`) e **Escola** (`/escola`: Crianças, Provas/Deveres, Grade com Domingo, Boletim e Materiais).
  - `<CurrencyInput />` em pt-BR (`1.234,56`) com teclado decimal, validação em tempo real de rateio personalizado, diálogo de 3 opções ao excluir séries recorrentes/parceladas (*Só este mês* vs *Este e futuros*), confirmações destrutivas padronizadas e proteção contra fechamento acidental de modais com dados preenchidos.
  - Relógio de 1 segundo isolado no `CockpitCluster` (zero re-render do Dashboard inteiro), `jspdf` carregado sob demanda (`dynamic import`) e eliminação de loops SQL `N+1`.
- **Acessibilidade WCAG 2.2 AA & Responsividade (Degrau 3)**:
  - Skip Link (`#main-content`), suporte a `prefers-reduced-motion`, suporte completo a teclado físico (`0–9`, `Backspace`, `Esc`) no `PinGuard`, marcadores `<Check />` em seletores de cor, grade adaptativa nas 6 abas de Finanças (`sm:grid-cols-3 xl:grid-cols-6`) e alvos táteis ampliados.
- **Modos de Exibição Personalizáveis no Modo Tablet**:
  - 3 layouts selecionáveis no cabeçalho do Modo Tablet: **Cockpit Lateral** (cockpit vertical dedicado fixo à esquerda + cards personalizáveis ocupando toda a direita), **Mural Foco** (mosaico amplo de parede) e **Clássico**.
  - Modal **Modos de Exibição & Cards do Tablet** para ativar/desativar, reordenar (↑/↓) e escolher largura (**Normal** ou **Largo / 2 col**) dos 8 cards de informações (`Rotinas`, `Agenda`, `Tarefas`, `Escola`, `Cardápio`, `Pulso de Saúde`, `Mural de Recados` e `Rotina Guiada`), salvo por dispositivo.
- **Redesign Visual & UX do Hub Financeiro (`/financas`)**:
  - **Hero Executivo ("Termômetro do Mês")**: unifica seletor de lente familiar (*Família / Só da Casa / por membro*), status clicável de acerto Pix, saldo livre em destaque com `% comprometido`, 3 indicadores compactos e **barra proporcional segmentada** (*Casa · Individual · Livre*).
  - **Navegação 4 + 2**: 4 abas diárias principais (`Contas`, `Proventos`, `Cartões`, `Divisão & Acerto`) separadas dos 2 atalhos de gestão (`Categorias & Tetos` e `Open Finance`), com botões de ação rápida (`+ Novo Gasto` e `Provento`) fixos no cabeçalho.
  - **Layout em 2 Colunas com Agrupamento Temporal (`FinancePage`)**: coluna esquerda separa automaticamente **Atrasadas & Vence Hoje**, **Faturas de Cartão Agrupadas**, **Próximos Vencimentos** e **Já Pagas no Mês** (recolhível); coluna direita fixa exibe **Para onde foi o dinheiro (Top 5 categorias clicáveis com progresso de teto)** e **Ritmo de Pagamento** (ou **Participação na Renda** em *Proventos*).
