# Finora

Finora is a privacy-conscious family finance app for Android and the web: family groups with admins, per-person card and account sharing, and AI-assisted expense entry (Groq). The monorepo contains an Expo/React Native client and a modular NestJS REST API backed by Supabase PostgreSQL and Supabase Auth.

## Architecture and stack

- `mobile/`: Expo SDK 57, Expo Router, TypeScript, TanStack Query, React Hook Form, Zod, Supabase Auth.
- `backend/`: NestJS 11, Prisma 7, PostgreSQL, OpenAPI, class-validator, bearer-token authorization.
- `docs/`: architecture, database, security, business rules, deployment, Play Store, privacy, and operations.

The backend owns all financial rules. The app only uses Supabase's publishable key for authentication; all financial writes go through the API.

## Prerequisites

- Node.js 24 LTS recommended (minimum `22.22.3` for the current Nest CLI toolchain)
- npm 11+
- PostgreSQL 15+ or a Supabase project
- Android Studio/JDK 17+ for a local Android build
- Expo and Google Play accounts for distribution

## Install

```bash
npm install
copy backend\.env.example backend\.env
copy mobile\.env.example mobile\.env
npm run db:generate -w backend
```

Fill the environment files with values from your Supabase project. Apply versioned migrations with `npm run db:migrate:deploy -w backend`. Never use `db push` as a production workflow.

## Development

```bash
npm run dev:api
npm run dev:mobile
```

API documentation is served at `http://localhost:3000/api/docs`; health is at `http://localhost:3000/health`.

## Quality

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Supabase

Create a project, copy its direct connection URL to `DIRECT_URL`, the runtime pooler URL to `DATABASE_URL`, and the URL/publishable key to both apps as documented in the examples. Run migrations using the direct connection. RLS is defense in depth; API services also scope every query by authenticated user.

## Production and Google Play

The backend includes a non-root multi-stage Docker image. Mobile builds use EAS profiles from `mobile/eas.json`. Publishing on Cloudflare + Render and building the APK is described step by step in [docs/publicar.md](docs/publicar.md). Secret locations, rollout, recovery, and troubleshooting are in [docs/deployment.md](docs/deployment.md), [docs/play-store.md](docs/play-store.md), and [docs/environment-setup.md](docs/environment-setup.md).

External credentials and store resources are intentionally not invented. See [docs/production-checklist.md](docs/production-checklist.md) before release.

Known upstream advisories and their release impact are tracked in [docs/dependency-security.md](docs/dependency-security.md).
