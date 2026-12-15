# Google Play release

Create the app in Play Console with the exact package from `app.config.ts`. Add `finora_premium_monthly` and `finora_premium_yearly` subscriptions with active base plans; prices come from Play Billing, never source code. Link the service account, enable Android Publisher API, and configure RTDN Pub/Sub.

Run `eas build --platform android --profile preview` for internal testing, verify purchases with license testers, cancellation/grace/restore paths, account deletion, deep links, privacy disclosures, and screenshots. Then run the production profile and `eas submit --platform android --profile production`. Start with internal testing and a staged production rollout.
