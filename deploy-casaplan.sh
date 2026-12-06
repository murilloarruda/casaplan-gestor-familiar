#!/usr/bin/env bash
# ==============================================================================
# CasaPlan — Script de Deploy Automático Isolado na VPS
# NUNCA interfere no Enf+ (nursing_insight_pro / portas 8080-8081 / PM2 Enf+)
# ==============================================================================
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PM2_APP_NAME="casaplan-api"
EXPECTED_PORT="8086"
BRANCH="main"

cd "$APP_DIR"

echo "========================================================================"
echo "  🏠 CASAPLAN — DEPLOY AUTOMÁTICO ISOLADO"
echo "  Pasta: $APP_DIR | Processo PM2: $PM2_APP_NAME | Porta: $EXPECTED_PORT"
echo "========================================================================"
echo ""

# 1. Trava de segurança: garante que .env existe e NÃO aponta para o Enf+
if [ ! -f ".env" ]; then
  echo "❌ [ERRO] Arquivo .env não encontrado em $APP_DIR."
  echo "   Crie o .env apontando para MYSQL_DATABASE=gestao_familiar e PORT=8086."
  exit 1
fi

if grep -qi "nursing_insight_pro" .env; then
  echo "🛑 [SEGURANÇA] Deploy ABORTADO! O .env referencia 'nursing_insight_pro' (Enf+)."
  exit 1
fi

if grep -qE '^PORT="?808[01]"?' .env; then
  echo "🛑 [SEGURANÇA] Deploy ABORTADO! O .env usa porta 8080/8081 reservada ao Enf+."
  exit 1
fi

echo "✅ [1/6] Isolamento validado (banco e porta dedicados ao CasaPlan)."

# 2. Atualiza código do GitHub (preserva .env, .whatsapp-session/ e public/uploads/)
echo "⏳ [2/6] Puxando atualizações do GitHub (branch: $BRANCH)..."
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"
chmod +x "$APP_DIR/deploy-casaplan.sh" 2>/dev/null || true

# 3. Instala dependências
echo "⏳ [3/6] Instalando dependências..."
npm install --legacy-peer-deps --no-audit --no-fund

# 4. Executa migrações pendentes no banco gestao_familiar
echo "⏳ [4/6] Executando migrações MySQL (gestao_familiar)..."
npm run migrate

# 5. Compila o Frontend (Vite + PWA)
echo "⏳ [5/6] Compilando frontend de produção..."
npm run build

# 6. Reinicia SOMENTE o processo PM2 do CasaPlan (nunca usa 'pm2 restart all')
echo "⏳ [6/6] Reiniciando processo PM2 '$PM2_APP_NAME'..."
if pm2 describe "$PM2_APP_NAME" > /dev/null 2>&1; then
  pm2 restart "$PM2_APP_NAME" --update-env
else
  pm2 start ecosystem.casaplan.cjs
fi
pm2 save

# Health check pós-deploy
echo ""
echo "🔍 Verificando saúde da API CasaPlan (http://127.0.0.1:${EXPECTED_PORT}/api/health)..."
sleep 3
if curl -sf "http://127.0.0.1:${EXPECTED_PORT}/api/health" > /dev/null; then
  echo "✅ [SUCESSO] CasaPlan atualizado e rodando com saúde na porta ${EXPECTED_PORT}!"
else
  echo "⚠️  [AVISO] API não respondeu imediatamente. Verifique os logs com:"
  echo "    pm2 logs $PM2_APP_NAME --lines 50"
  exit 1
fi
