# Integração Alexa — CasaPlan (Skill Privada / Modo Desenvolvedor)

Guia rápido para conectar seus dispositivos Echo / Alexa ao CasaPlan usando o endpoint nativo `/api/alexa/webhook`.

---

## 1. Pegar a URL do seu Webhook no CasaPlan
1. Acesse **Configurações → Geral & Backup** (como **Administrador**).
2. Role até o card **Integração com Alexa (Skill de Voz)**.
3. Copie a **URL do Endpoint HTTPS** (já inclui o seu token exclusivo `?token=...`):
   - Exemplo: `https://casa.enfplus.com.br/api/alexa/webhook?token=SEU_TOKEN`

---

## 2. Criar a Skill no Alexa Developer Console (Grátis)
1. Acesse https://developer.amazon.com/alexa/console/ask com a **mesma conta Amazon** dos seus dispositivos Echo.
2. Clique em **Create Skill**:
   - **Skill name:** `CasaPlan`
   - **Primary locale:** `Portuguese (BR)`
   - **Choose a model:** `Custom`
   - **Hosting:** `Provision your own`
3. No menu lateral esquerdo, vá em **Interaction Model → JSON Editor**.
4. Cole o conteúdo completo do arquivo [alexa-interaction-model-pt-BR.json](./alexa-interaction-model-pt-BR.json), clique em **Save Model** e depois em **Build Model**.
5. No menu lateral esquerdo, vá em **Endpoint**:
   - Selecione **HTTPS**.
   - Em **Default Region**, cole a **URL do Endpoint HTTPS** copiada do CasaPlan.
   - Em **Select SSL certificate type**, escolha: **`My development endpoint is a sub-domain of a domain that has a wildcard certificate from a certificate authority`** (para Let's Encrypt / Nginx).
   - Clique em **Save Endpoints**.
6. Vá na aba **Test** no topo, mude **"Skill testing is enabled in:"** para **Development**.

Pronto! Já funciona imediatamente nos seus dispositivos Echo sem precisar publicar na loja.

---

## 3. Comandos de Voz Disponíveis
- *"Alexa, abre o Casa Plan"*
- *"Alexa, peça ao Casa Plan para adicionar leite e pão na lista de compras"*
- *"Alexa, pergunte ao Casa Plan o que falta comprar"*
- *"Alexa, peça ao Casa Plan para anotar recado comprar gás"*
- *"Alexa, peça ao Casa Plan para criar tarefa lavar o quintal"*
- *"Alexa, peça ao Casa Plan para concluir tarefa lavar o quintal"*
- *"Alexa, pergunte ao Casa Plan qual o resumo de hoje"*
- *"Alexa, pergunte ao Casa Plan como está o tempo"*
- *"Alexa, pergunte ao Casa Plan se tem conta vencendo"*

---

## 4. Como converter para Produto SaaS no futuro
O endpoint `/api/alexa/webhook` já está preparado para receber `context.System.user.accessToken` via JWT. Quando quiser liberar para todas as famílias:
1. Adicione um endpoint OAuth 2.0 (Authorization + Token) no CasaPlan e configure o **Account Linking** no painel da Alexa.
2. Preencha ícone, descrição e link de privacidade (`/privacidade`) e clique em **Submit for Review** (certificação gratuita da Amazon).
