# Dependency security

Run `npm audit` before every release and evaluate the advisory path, not only the aggregate count.

At the 1.0.0 baseline, npm reports advisories in three upstream groups for which its suggested automatic fix is an incompatible downgrade:

- Nest's Express adapter pins Multer 2.2.0. Finora does not expose multipart or file-upload routes; avatar uploads are delegated to Supabase Storage. Keep uploads disabled and update as soon as Nest adopts Multer 2.3.0 or newer.
- Prisma CLI dependencies include `deepmerge-ts` and `mysql2`. The deployed API uses PostgreSQL through `@prisma/adapter-pg`; the Prisma CLI and its MySQL adapter are build/migration tooling and are not called by HTTP requests.
- Expo tooling and Expo Router include transitive advisories for `uuid` and `query-string`. Do not accept npm's suggested downgrade to an obsolete Expo SDK. Upgrade within the Expo SDK compatibility matrix when fixed packages are published.

None of these notes suppresses the audit. A release owner must re-run it, review updated advisories and block the release if the vulnerable code becomes reachable. Dependabot is configured for weekly updates.
