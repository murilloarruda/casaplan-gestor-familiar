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
- **Arquitetura de Contraste 60-30-10 & Relevo Tátil**: Fundo slate frio (`--background: 213 27% 93.5%`) contrastando com cards brancos elevados (`border-b-[3px]`, luz interna superior e micro-sombras), menu lateral sólido com busca instantânea e favoritos fixáveis (`⭐ Meus Favoritos`), filtro âmbar noturno de conforto ocular e Hero Digital no Painel (`/`).
