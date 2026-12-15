# Subscriptions

The app fetches product metadata and localized prices from Google Play through `expo-iap`. After purchase it sends only `productId` and the opaque purchase token over TLS to the backend. The server calls `purchases.subscriptionsv2.get`, maps the authoritative lifecycle state, encrypts the token at rest while indexing only its SHA-256 hash, updates entitlement transactionally, and acknowledges a pending purchase.

RTDN messages are accepted only with the configured channel token; production must additionally configure a Pub/Sub push subscription using an OIDC service account and restrict ingress at the host. Every event triggers a fresh `subscriptionsv2.get`; notification payload state is never trusted. Unknown tokens are accepted but do not grant entitlement until linked by an authenticated verification call.

Entitlement is granted for `ACTIVE` and `GRACE_PERIOD`. `PENDING`, `PAUSED`, `CANCELLED`, and `EXPIRED` do not grant Premium. Purchase tokens and service-account contents must never be logged.
