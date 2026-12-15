# Manual — Open Finance Gratuito no CasaPlan (Meu Pluggy)

Este guia explica de forma simples e direta **como funciona**, **como cada adulto cria sua conta gratuita no Meu Pluggy**, **como preparar o servidor** e **como usar no dia a dia** (incluindo a revisão e renomeação de lançamentos antes de importar).

---

## 1. Como tudo isso funciona?

O CasaPlan usa o **Meu Pluggy**, uma plataforma homologada no Open Finance Brasil (regulado pelo Banco Central) que oferece **acesso gratuito via API para uso estritamente pessoal** (suas próprias contas bancárias).

```text
[Seu Banco (Nubank, Itaú, Inter...)]
          │  (Consentimento oficial Open Finance — você autoriza no app do banco)
          ▼
[Meu Pluggy (meu.pluggy.ai)]
          │  (API segura via Client ID + Client Secret + Item ID)
          ▼
[Servidor CasaPlan (server.js + MySQL gestao_familiar)]
          │  (Puxa saldos e busca o extrato do mês sem duplicar)
          ▼
[Tela Finanças → Open Finance]
          └─► Saldos da Família ao vivo + Modal de Revisão antes de importar
```

### Principais vantagens desse modelo
* **Custo zero para a casa**: cada adulto da família cria sua própria conta pessoal gratuita no Meu Pluggy e conecta seus próprios bancos.
* **Segurança total**: você **nunca** digita sua senha do banco no CasaPlan. A autorização acontece direto no aplicativo oficial do seu banco e pode ser revogada a qualquer momento.
* **Sem bagunça no financeiro**: nenhum lançamento cai direto nas suas finanças sem sua aprovação — tudo passa antes pelo **Modal de Revisão**, onde você pode renomear estabelecimentos, escolher categoria, definir rateio e desmarcar o que não quiser lançar.

---

## 2. Passo a Passo: Cadastro no Meu Pluggy (cada adulto faz o seu)

Cada adulto da casa faz este processo **apenas uma vez** (leva cerca de 5 minutos):

### Etapa A — Conectar seus bancos
1. Acesse **[https://meu.pluggy.ai](https://meu.pluggy.ai)** e crie sua conta gratuita com seu e-mail.
2. Clique em **Conectar Minha Conta** e escolha seu banco (Nubank, Itaú, Bradesco, Inter, Banco do Brasil, Caixa, Santander, C6, BTG, XP, etc.).
3. Você será direcionado para o ambiente oficial do seu banco (Open Finance). Autorize o compartilhamento e aguarde voltar automaticamente para o Meu Pluggy até seu banco aparecer com o saldo atualizado.
4. Repita para quantos bancos você tiver.

### Etapa B — Pegar o `Client ID` e `Client Secret`
1. Acesse **[https://dashboard.pluggy.ai](https://dashboard.pluggy.ai)** fazendo login com o **mesmo e-mail** usado no Meu Pluggy.
   > *Nota: se aparecer um aviso de "teste de 15 dias", pode ignorar — esse limite vale apenas para empresas/uso comercial com contas de clientes terceiros. Para ler suas próprias contas do Meu Pluggy, o acesso pessoal continua gratuito.*
2. No menu lateral, vá em **Aplicações (Applications)** e crie uma aplicação (ex.: `CasaPlan`).
3. Copie e guarde:
   * **Client ID**
   * **Client Secret**

### Etapa C — Pegar o `Item ID` de cada banco
1. No Dashboard da Pluggy (ou nos detalhes da conexão no Meu Pluggy), abra o banco que você conectou.
2. Copie o **Item ID** — é um código no formato UUID, por exemplo:
   `5f8a2b1c-4d3e-4f5a-9b8c-1d2e3f4a5b6c`
3. Cada banco conectado possui o seu próprio **Item ID**.

---

## 3. Configuração do Servidor (PC Local e VPS)

### Precisa colocar chaves no arquivo `.env`?
**Não!** As credenciais de cada adulto ficam salvas diretamente no banco MySQL (`gestao_familiar`), configuradas pela própria tela do CasaPlan (protegida pelo PIN). Assim, os dois adultos podem gerenciar suas conexões sem precisar editar arquivos no servidor.

### O que precisa fazer no servidor?
Apenas garantir que a migração do banco de dados (`migrations/20261215161000_openfinance_pluggy.sql`) foi aplicada:

* **Na VPS de produção** (faz tudo sozinho: puxa do GitHub, aplica a migração no `gestao_familiar`, compila o frontend e reinicia o `casaplan-api` na porta `8086`):
  ```bash
  cd /var/www/casaplan && bash deploy-casaplan.sh
  ```
* **No computador local** (com o MySQL ligado):
  ```bash
  npm run migrate
  ```

> **Requisito de rede**: o servidor onde roda o `server.js` só precisa de acesso comum à internet (HTTPS de saída para `https://api.pluggy.ai`). Não é necessário abrir nenhuma porta extra nem configurar webhook.

---

## 4. Configurar dentro do CasaPlan

1. Abra o CasaPlan e acesse **Finanças → aba `Open Finance`** (`/financas?tab=bancos`).
2. Localize o card do **primeiro adulto** e clique em **Configurar Meu Pluggy**:
   * Cole o **Client ID** e o **Client Secret**.
   * Clique em **Validar & Salvar** (o CasaPlan testa na hora na API da Pluggy para confirmar que está tudo certo).
3. No mesmo card, clique em **+ Vincular Banco**:
   * Cole o **Item ID** do banco.
   * Clique em **Conectar & Puxar Saldos**.
   * O CasaPlan identifica automaticamente o nome/logo do banco e lista suas contas correntes, poupanças e cartões com saldo atual.
4. Repita os passos 2 e 3 no card do **segundo adulto** da casa.

---

## 5. Como usar no dia a dia

### Atualizar saldos da família
* Na aba **Open Finance**, clique em **Atualizar Saldos da Família** (ou em **Atualizar** em um banco específico).
* No topo aparecem automaticamente:
  * **Saldo em Contas (Família)** — soma de contas correntes e poupanças dos adultos.
  * **Faturas em Aberto (Cartões)** — total atual informado pelos cartões conectados.
  * **Saldo individual** no cabeçalho de cada membro.

### Revisar, renomear e importar lançamentos
1. Escolha o **mês desejado** no seletor de mês no topo da página de Finanças.
2. Na conta corrente ou cartão que quiser conferir, clique em **Revisar & Importar**.
3. O **Modal de Revisão** abrirá com todos os lançamentos daquele mês:
   * **Renomear estabelecimento**: edite livremente o nome para algo fácil de entender (ex.: `PAG*JOSEPADARIA` → `Padaria da Esquina`). O texto original vindo do banco continua visível logo abaixo em cinza para você nunca ter dúvida.
   * **Escolher o que entra**: desmarque transferências entre contas próprias ou qualquer item que não queira lançar.
   * **Categoria**: já vem sugerida automaticamente, mas você pode trocar na hora.
   * **Rateio da Casa**: escolha por item entre **Casa — Dividir Proporcional**, **Casa — Dividir 50/50**, **Individual (sem rateio)** ou **Individual Privado (só eu)**.
4. Clique em **Importar X Lançamento(s)**.
5. Os lançamentos entram já marcados como **pagos**, vinculados ao membro dono da conta e com o rateio calculado automaticamente.

> **Proteção anti-duplicidade**: cada lançamento importado guarda o identificador único do banco (`external_id`). Se você abrir a revisão do mesmo mês de novo amanhã, tudo que já foi importado aparecerá bloqueado com o selo **✓ Já importado** (ou oculto) e nunca será duplicado.

---

## 6. Resolução rápida de problemas

| Situação | Como resolver |
| :--- | :--- |
| **"Falha na autenticação Pluggy (401)"** | Confira se copiou o `Client ID` e o `Client Secret` sem espaços extras em `dashboard.pluggy.ai`. |
| **Banco não atualiza saldo novo** | O consentimento do Open Finance pode ter expirado ou o banco pediu reautenticação. Entre em `meu.pluggy.ai`, clique em atualizar/reconectar no banco e depois clique em **Atualizar** no CasaPlan. |
| **Erro de tabela não encontrada no servidor** | A migração ainda não foi rodada no MySQL. Execute `npm run migrate` (local) ou `bash deploy-casaplan.sh` (VPS). |
| **Lançamento veio com nome estranho** | Use o campo editável no **Modal de Revisão** antes de clicar em Importar — o nome original fica guardado apenas nas observações para conferência futura. |
