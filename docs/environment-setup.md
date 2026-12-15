# Environment setup

1. Create a project in the Supabase dashboard. In **Connect**, copy the runtime and direct PostgreSQL URLs. In **Project Settings → API**, copy the project URL and publishable key; store the service-role key only in backend secrets.
2. Configure Supabase Auth email confirmation, redirect URLs, password policy, and Google provider credentials if enabled.
3. Copy both `.env.example` files to `.env`; never commit them.
4. Run `npm install`, `npm run db:generate -w backend`, and `npm run db:migrate:deploy -w backend`.
5. Create an Expo account/project and set `EAS_PROJECT_ID`, `ANDROID_PACKAGE_NAME`, and `IOS_BUNDLE_IDENTIFIER` in `mobile/.env`.
6. Create the Play Console app, subscription products/base plans, and a Google Cloud service account with Play Developer API access. Store its JSON as a platform secret.
7. Create the Pub/Sub topic/subscription for RTDN and configure the authenticated push endpoint.
8. Create optional Sentry projects and place DSNs in environment secrets.

The API starts without Sentry, Google Play, or Expo credentials in development, but protected financial features require Supabase and PostgreSQL values.
