# Regras do Projeto: CasaPlan — Gestor Familiar

## 1. Atualização Concorrente Obrigatória
Sempre que qualquer alteração for realizada no projeto (por iniciativa própria para cumprir uma tarefa ou sob demanda do usuário) que envolva:
*   **Modificação da lógica do app** (novas rotas, alteração de regras de negócio, etc.)
*   **Adição de novas funcionalidades**
*   **Qualquer alteração no modelo de dados** (tabelas, colunas, chaves, permissões, etc.)

O assistente de IA deve **obrigatoriamente atualizar de forma concomitante**:
*   O arquivo de banco de dados consolidado [supabase/schema.sql](file:///c:/Users/muril/_ARQUIVOS/_projetos/financas/supabase/schema.sql) para garantir que ele reflita exatamente o estado atualizado do banco MySQL (`gestao_familiar`).
*   A documentação relevante na pasta [/docs](file:///c:/Users/muril/_ARQUIVOS/_projetos/financas/docs) para manter a documentação técnica perfeitamente sincronizada com o código.

## 2. Isolamento em Relação à Produção (Enf+)
*   Este projeto é totalmente independente do Enf+ (`nursing_insight_pro`).
*   Nunca utilizar banco `nursing_insight_pro`, portas `8080`/`8081` ou credenciais de VPS do Enf+.
*   Portas dedicadas: Frontend `8085` | Backend API `8086` | Banco MySQL `gestao_familiar`.
