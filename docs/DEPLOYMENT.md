# 🚀 Guia de Git, GitHub e Deploy Isolado em Produção (VPS) — CasaPlan

Este guia garante **isolamento 100% seguro** em relação ao **Enf+ (`nursing_insight_pro`)** rodando na mesma VPS.

## 🧱 Mapa de Isolamento na VPS

| Recurso | Enf+ (Produção — NÃO TOCAR) | CasaPlan |
| :--- | :--- | :--- |
| Pasta na VPS | Pasta atual do Enf+ | `/var/www/casaplan` |
| Banco MySQL | `nursing_insight_pro` | `gestao_familiar` |
| Usuário MySQL | `enf_user` | `casaplan_user` (permissão **somente** em `gestao_familiar.*`) |
| Porta API Node | `8081` | `8086` |
| Processo PM2 | Nome atual do Enf+ | `casaplan-api` |
| Chave SSH GitHub | Chave atual do Enf+ | `~/.ssh/id_ed25519_casaplan` (chave dedicada) |
| Subdomínio Nginx | Domínio do Enf+ | `familia.seudominio.com.br` |

---

## Passo 1 — Inicializar o Git local e subir para um NOVO repositório no GitHub

1. No GitHub, clique em **New Repository**:
   - Nome: `casaplan-gestor-familiar`
   - Visibilidade: **Private** (obrigatório por ser app familiar privado)
   - **Não** marque "Add a README" ou ".gitignore" (o projeto já tem).

2. No terminal do seu Windows, dentro de `c:\Users\muril\_ARQUIVOS\_projetos\financas`:
   ```powershell
   git init
   git branch -M main
   git add .
   git status
   ```
   *(Confirme no `git status` que `.env`, `node_modules/`, `.whatsapp-session/` e `public/uploads/` **NÃO** aparecem na lista.)*

3. Faça o primeiro commit e conecte ao seu novo repositório:
   ```powershell
   git commit -m "feat: versao inicial CasaPlan Gestor Familiar"
   git remote add origin https://github.com/SEU-USUARIO/casaplan-gestor-familiar.git
   git push -u origin main
   ```

---

## Passo 2 — Gerar Chave SSH Exclusiva na VPS (sem mexer na chave do Enf+)

Conecte-se na sua VPS via SSH e gere uma chave **dedicada** apenas para o CasaPlan:

```bash
ssh-keygen -t ed25519 -C "deploy-casaplan" -f ~/.ssh/id_ed25519_casaplan -N ""
```

Configure um alias exclusivo no `~/.ssh/config` da VPS para que o Git saiba usar essa chave só para o CasaPlan:

```bash
cat << 'EOF' >> ~/.ssh/config

Host github-casaplan
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519_casaplan
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
```

Exiba a chave pública:
```bash
cat ~/.ssh/id_ed25519_casaplan.pub
```

No GitHub, abra o repositório **`casaplan-gestor-familiar` → Settings → Deploy keys → Add deploy key**:
- Title: `VPS CasaPlan (Somente Leitura)`
- Key: cole o conteúdo de `id_ed25519_casaplan.pub`
- Deixe **"Allow write access" DESMARCADO** (mais seguro).

Teste a chave na VPS:
```bash
ssh -T git@github-casaplan
```

---

## Passo 3 — Criar Banco e Usuário MySQL Isolados na VPS

Na VPS, entre no MySQL como root:
```bash
sudo mysql
```

Execute (trocando `SENHA_FORTE_AQUI` por uma senha nova e segura):
```sql
CREATE DATABASE IF NOT EXISTS gestao_familiar
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'casaplan_user'@'localhost'
  IDENTIFIED BY 'SENHA_FORTE_AQUI';

GRANT ALL PRIVILEGES ON gestao_familiar.* TO 'casaplan_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```
> Como `casaplan_user` só tem permissão em `gestao_familiar.*`, é **tecnicamente impossível** qualquer comando do CasaPlan afetar `nursing_insight_pro`.

---

## Passo 4 — Clonar, Configurar `.env`, Compilar e Subir no PM2 Isolado

```bash
sudo mkdir -p /var/www/casaplan
sudo chown -R $USER:$USER /var/www/casaplan
git clone git@github-casaplan:SEU-USUARIO/casaplan-gestor-familiar.git /var/www/casaplan
cd /var/www/casaplan
```

Crie o `.env` de produção do CasaPlan:
```bash
cat << 'EOF' > /var/www/casaplan/.env
MYSQL_HOST="localhost"
MYSQL_PORT="3306"
MYSQL_USER="casaplan_user"
MYSQL_PASSWORD="SENHA_FORTE_AQUI"
MYSQL_DATABASE="gestao_familiar"

PORT="8086"
NODE_ENV="production"
JWT_SECRET="GERE_UM_SEGREDO_ALEATORIO_LONGO_AQUI"
ENCRYPTION_SECRET="GERE_OUTRO_SEGREDO_ALEATORIO_LONGO_AQUI"
FRONTEND_URL="https://familia.seudominio.com.br"
CORS_ORIGINS="https://familia.seudominio.com.br"

# SMTP (opcional inicialmente — habilita envio de e-mail para "Esqueci minha senha")
# SMTP_HOST="smtp.seudominio.com.br"
# SMTP_PORT="587"
# SMTP_SECURE="false"
# SMTP_USER="no-reply@seudominio.com.br"
# SMTP_PASS="SUA_SENHA_SMTP"
# SMTP_FROM="CasaPlan <no-reply@seudominio.com.br>"

# Mercado Pago & Super-Admin (opcional inicialmente — Fase C SaaS)
# MP_ACCESS_TOKEN="APP_USR-..."
# MP_WEBHOOK_SECRET="segredo-opcional-webhook-mp"
# SUPER_ADMIN_EMAILS="seuemail@dominio.com"
EOF
```
*(Dica: gere `JWT_SECRET` e `ENCRYPTION_SECRET` fortes rodando `openssl rand -hex 32`. Em produção `NODE_ENV=production`, o servidor recusa iniciar se qualquer um dos dois estiver ausente ou com menos de 24 caracteres.)*

Instale dependências, gere o build do frontend e inicie com um processo PM2 **próprio**:
```bash
npm install --legacy-peer-deps
npm run build
pm2 start server.js --name casaplan-api
pm2 save
```
> **Regra de ouro**: nunca use `pm2 restart all` na VPS — use sempre `pm2 restart casaplan-api` para nunca reiniciar o Enf+.

---

## Passo 5 — Configurar Subdomínio Próprio no Nginx + HTTPS (SSL)

1. No painel de DNS do seu domínio, crie um registro **A** apontando `familia.seudominio.com.br` para o IP da sua VPS.
2. Crie um arquivo Nginx **exclusivo** para o CasaPlan (sem editar o arquivo do Enf+):

```bash
sudo tee /etc/nginx/sites-available/casaplan > /dev/null << 'EOF'
server {
    listen 80;
    server_name familia.seudominio.com.br;

    client_max_body_size 15M;

    location / {
        proxy_pass http://127.0.0.1:8086;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF
```

Ative, valide a sintaxe do Nginx **antes** de recarregar, e gere o SSL gratuito:
```bash
sudo ln -s /etc/nginx/sites-available/casaplan /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d familia.seudominio.com.br
```

---

## 🔄 Como Atualizar o CasaPlan no Futuro (1 Comando, Sem Afetar o Enf+)

No seu PC (Windows):
```powershell
git add .
git commit -m "feat: minha melhoria"
git push
```

Na VPS (na primeira vez dê permissão de execução com `chmod +x /var/www/casaplan/deploy-casaplan.sh`):
```bash
/var/www/casaplan/deploy-casaplan.sh
```
O script valida o isolamento (aborta se detectar banco ou porta do Enf+), puxa o código do GitHub, instala dependências, executa `npm run migrate`, compila o frontend (`npm run build`), reinicia **somente** o processo `casaplan-api` no PM2 e valida o `/api/health`!
