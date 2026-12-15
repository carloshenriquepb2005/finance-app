# Security

The mobile app may contain only Expo-public values and the Supabase publishable key. The backend validates bearer tokens, derives the user ID from the verified token, rate-limits requests, uses Helmet, restricts CORS, validates DTOs, and removes unknown input fields.

Production logs must never include passwords, authorization headers, refresh/access tokens, purchase tokens, service-role keys, balances, amounts, or transaction descriptions. Error responses do not expose stack traces. RLS policies require `auth.uid() = user_id` as defense in depth.

Secret rotation and incident response: rotate the affected provider secret, revoke sessions when relevant, redeploy, review redacted audit events, and notify affected users/legal contacts according to the privacy incident plan. A legal and security review is required before production.
