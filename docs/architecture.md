# Architecture

Finora starts as a modular monolith to keep transactions and operations simple.

```mermaid
flowchart TD
  M[Expo React Native] -->|Bearer JWT / REST v1| A[NestJS API]
  M -->|sign in and refresh| S[Supabase Auth]
  A -->|verify JWT/JWKS| S
  A --> P[(Supabase PostgreSQL)]
  M --> G[Google Play Billing]
  G -->|purchase token| A
  A --> D[Google Play Developer API]
  D --> R[Pub/Sub RTDN]
  R --> A
```

Controllers are transport-only, services enforce ownership and business rules, and Prisma is the persistence boundary. Financial mutations spanning more than one record use database transactions. The first release does not use microservices, Redis, Kafka, or Kubernetes.
