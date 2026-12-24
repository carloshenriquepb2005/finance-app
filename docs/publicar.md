# Publicar o Finora Família

## 1. Banco (Supabase)

As migrações ficam em `backend/prisma/migrations/`. Para aplicar as pendentes:

```powershell
npm run db:migrate:deploy -w backend
```

## 2. IA (Groq, grátis)

1. Crie uma chave em https://console.groq.com.
2. Em `backend/.env` (e depois no Render), preencha `GROQ_API_KEY`.
3. Recomendado: em *Data Controls* no console do Groq, ative a retenção zero de dados.

Sem a chave o app funciona normalmente, só o lançamento por IA fica indisponível.

## 3. Backend (Render, grátis)

1. No Render: **New > Blueprint** e escolha este repositório. O `render.yaml` já descreve o serviço.
2. Preencha as variáveis pedidas. Em `CORS_ORIGINS` vai a URL do site (passo 4). `DATABASE_URL` é a URL do *session pooler* do Supabase.
3. Confira em `https://SEU-SERVICO.onrender.com/health`.

O plano grátis dorme após um tempo sem uso: o primeiro acesso demora e as
transações recorrentes (tarefa das 06:00 UTC) não rodam enquanto ele dorme.

## 4. Site (Cloudflare, grátis)

As variáveis `EXPO_PUBLIC_*` entram no build, então preencha `mobile/.env` antes:
`EXPO_PUBLIC_API_URL` (URL do Render), `EXPO_PUBLIC_SUPABASE_URL`,
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `EXPO_PUBLIC_DEMO_MODE=false`.

```powershell
npm run build -w mobile
```

```powershell
cd mobile; npx wrangler deploy
```

Depois, adicione a URL do site em *Authentication > URL Configuration* no Supabase
e em `CORS_ORIGINS` no Render.

## 5. APK para Android

1. Em `mobile/.env`: `ANDROID_PACKAGE_NAME=br.com.finora.familia` e
   `EXPO_PUBLIC_WEB_URL` com a URL do site (é o que monta o link de convite no celular
   e faz o Android abrir o app ao tocar no link `https://<site>/join?code=...`).
   Para o link abrir direto no app, copie a impressão SHA-256 do certificado
   (`npx eas-cli credentials` > Android > Keystore) para
   `ANDROID_SHA256_CERT_FINGERPRINTS` e publique o site de novo: o build gera
   `/.well-known/assetlinks.json`. Sem isso o link abre no navegador, que oferece
   "Abrir no app Finora".
2. Cadastre as mesmas variáveis `EXPO_PUBLIC_*` no ambiente *preview* do EAS.
3. Gere o APK:

```powershell
cd mobile; npx eas-cli build --platform android --profile preview
```

4. Baixe o APK, conecte o celular por USB com a depuração USB ligada e instale:

```powershell
adb install caminho\para\finora.apk
```
