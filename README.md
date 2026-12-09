# RunFlow — Sistema Inteligente de Treinos de Corrida

Sistema Full-Stack (Node.js + TypeScript + Fastify + Prisma + PostgreSQL + Next.js PWA) para registro de treinos, calibração automática de zonas fisiológicas, geração semanal parametrizada (com prevenção de conflito pós-treino de pernas na academia), integração via Webhook do Strava e dashboard Analytics.

## Estrutura do Projeto

- `docker-compose.yml`: Banco PostgreSQL 16 local.
- `runflow-api/`: Backend REST, motor de zonas, algoritmo gerador semanal, parser de CSV e integração OAuth2/Webhook do Strava.
- `runflow-web/`: Frontend mobile-first (PWA) em Next.js + Tailwind CSS.

## Como Rodar Localmente

### 1. Subir o Banco de Dados
```bash
docker compose up -d
```

### 2. Configurar e Iniciar o Backend (`runflow-api`)
```bash
cd runflow-api
cp .env.example .env
npm install
npx prisma db push
npm run import:csv
npm run dev
```
A API estará disponível em `http://localhost:3333`.

### 3. Configurar e Iniciar o Frontend (`runflow-web`)
Em outro terminal:
```bash
cd runflow-web
cp .env.example .env.local
npm install
npm run dev
```
Acesse `http://localhost:3000`.
