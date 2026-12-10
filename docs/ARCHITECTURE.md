# 🏗️ Arquitetura — CasaPlan (Gestor Familiar)

## Stack Tecnológica
- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query v5 + Recharts + PWA (`vite-plugin-pwa`).
- **Backend**: Node.js + Express (`server.js`) com autenticação JWT (`bcryptjs`), upload local via `multer` (`public/uploads/`) e rate limiting.
- **Banco de Dados**: MySQL (`mysql2/promise`) com schema consolidado em `supabase/schema.sql` e runner de migrações em `scripts/migrate.js`.

## Portas e Isolamento
- Frontend dev server: `8085` (proxy `/api` e `/uploads` → `http://localhost:8086`).
- Backend Express API: `8086`.
- Banco de dados dedicado: `gestao_familiar`.

## Controle de Acesso e Visibilidade
- **Papéis (`users.role`)**:
  - `admin`: gerencia membros da família, preferências globais e token do feed `.ics`.
  - `member`: acesso completo aos módulos financeiros, tarefas, projetos e agenda conforme visibilidade.
- **Visibilidade por registro (`visibility`)**:
  - `family`: visível para todos os membros ativos.
  - `selected`: visível apenas para o titular e os membros listados em `shared_with`.
  - `private`: visível apenas para o titular.

## Identidade Visual & Design System (Painel Digital)
- **Ícones Exclusivos CasaPlan**: `public/favicon.svg`, `public/favicon.ico`, `public/icon-192.png`, `public/icon-512.png` e componente vetorial `src/components/CasaPlanLogo.tsx` (100% independentes do Enf+).
- **Arquitetura de Navegação por Contexto (5 Seções Claras — 1 Assunto por Tela)**:
  - **Dia a Dia**: Painel da Casa (`/`), Agenda (`/calendario`) e Tarefas & Recados (`/tarefas` — afazeres domésticos e mural de avisos).
  - **Casa & Manutenção**: Mercado & Cardápio (`/casa`) e Casa & Veículos (`/casa-veiculos` — Garagem/Manutenção preventiva, Projetos/Obras e Contatos de Prestadores).
  - **Saúde** *(sem bloqueio de PIN para acesso imediato)*: Prontuário & Vacinas (`/saude` — saúde individual por membro: adulto, criança e pet) e Farmacinha & S.O.S. (`/farmacinha-sos` — estoque/validade de remédios da casa e cartões/telefones de emergência).
  - **Família & Rotina**: Escola (`/escola` — grade, provas, notas e materiais) e Viagens & Datas (`/viagens-datas` — viagens/malas, aniversários, lista de desejos e pontos/enquetes da família).
  - **Financeiro & Documentos** *(protegido por PIN)*: Finanças do Mês (`/financas` — lançamentos, cartões e rateio), Planejamento (`/planejamento`) e Cofre & Garantias (`/cofre` — documentos pessoais, contratos, notas fiscais e garantias).
  - **Rodapé / Sistema** *(com PIN)*: Configurações (`/configuracoes` — Geral & Backup, Membros da Família e Bot WhatsApp).
  - Todas as rotas e abas legadas (`/patrimonio-casa`, `/vacinas`, `/emergencia`, `/saude?tab=farmacinha`, `/saude?tab=sos`, `/tarefas?tab=contatos`, `/tarefas?tab=engajamento`, `/cartoes`, `/rateio`, `/projetos`, `/engajamento`, `/membros`, `/whatsapp-bot`) possuem redirecionamento automático inteligente para o novo destino exato.
- **Arquitetura de Contraste 60-30-10 & Relevo Tátil**: Fundo slate frio (`--background: 213 27% 93.5%`) contrastando com cards brancos elevados (`border-b-[3px]`, luz interna superior e micro-sombras), menu lateral sólido com busca instantânea (com atalhos diretos para sub-abas) e favoritos fixáveis (`⭐ Meus Favoritos`), filtro âmbar noturno de conforto ocular e Hero Digital no Painel (`/`).
