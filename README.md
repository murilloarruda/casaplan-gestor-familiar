# 🏠 CasaPlan — Gestor Familiar

Plataforma privada de gestão familiar para centralizar finanças (contas a pagar, salários, cartões de crédito e rateio entre membros), tarefas da casa, projetos com orçamento integrado e calendário de compromissos com integração ao Google Calendar.

---

## 🔒 Isolamento Técnico (Ambiente Independente)

Este projeto foi estruturado de forma totalmente isolada para não interferir em nenhuma outra aplicação local ou em produção:
- **Frontend (Vite)**: `http://localhost:8085`
- **Backend API (Express)**: `http://localhost:8086`
- **Banco de Dados MySQL**: `gestao_familiar` (criado automaticamente na primeira execução)

---

## 🚀 Como Executar

1. Certifique-se de que o **MySQL local** (XAMPP/MariaDB/MySQL) está ativo.
2. Verifique o arquivo `.env` na raiz do projeto (por padrão conecta em `localhost:3306`, usuário `root`, banco `gestao_familiar`).
3. Dê um duplo clique em **`iniciar-casaplan.bat`** (ele verifica/inicia o MySQL local, exibe o IP da sua rede Wi-Fi para celular/tablet, sobe o backend na porta `8086` + frontend na porta `8085` e abre o navegador) — ou execute manualmente:
   ```bash
   npm run dev
   ```
   *(Para acessar do celular ou tablet no Wi-Fi pela primeira vez, execute `liberar-firewall-casaplan.bat` como Administrador.)*
4. Acesse **`http://localhost:8085`**. No primeiro acesso, o sistema exibirá a tela de **Configuração Inicial** para criar o nome da família e o primeiro usuário **Administrador**.

---

## 📚 Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelo de Dados](docs/DATA_MODEL.md)
- [Funcionalidades](docs/FEATURES.md)
- [Schema Consolidado MySQL](supabase/schema.sql)
