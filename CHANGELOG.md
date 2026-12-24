# Changelog

All notable changes follow Keep a Changelog and Semantic Versioning.

## [Unreleased]

### Added

- Family posting on shared accounts and cards: the entry belongs to the owner and records the author (`created_by_id`, migration `20261224000000_shared_posting`). The family view now shows only shared resources; personal spending stays private, also from admins.
- "Vou pagar" with a payment date, local reminder and an in-app question to confirm or cancel; `GET /v1/transactions/awaiting-confirmation`.
- Statement import review: AI category suggestions, summarized list with select/approve and `POST /v1/statement-imports/:id/confirm-batch`.
- Money fields with automatic cents (max 17 digits), 50-character descriptions, new confirmation dialog, sheet summary cards with full view, month picker and step validation in "Lançar mês", savings created and selected in place, account type when creating an account.
- Invite card with copy/share, Android App Links for `/join` (`ANDROID_SHA256_CERT_FINGERPRINTS`) and a join dialog after sign-in or sign-up.
- PDF and CSV exports on phones (share sheet).

- Monthly sheet: editable table (desktop) and cards (phone) that save each cell at once, with live totals; `GET /v1/monthly-sheet`.
- "Lançar o mês" wizard and atomic `POST /v1/transactions/batch` (expenses, incomes, card purchases and savings).
- Bank statement import (OFX, CSV, PDF): review one line at a time, resumable, no duplicates; migration `20261216000000_statement_imports`.
- Edit/delete credit-card purchases and reverse an invoice payment.
- Simpler entry flow: single form with card/installments, today/yesterday/other-day dates, visible money field, saving money, "+" menu, Cards and Family reachable on phones, biometric lock on open, password-reset screen.

### Fixed

- The "+" menu (Gasto / Entrada / Guardei) opens the form again; statement upload works on Android ("Unsupported FormDataPart implementation").
- Zero amounts and impossible dates (31/02) are rejected; purchases no longer land on paid invoices; budgets keep `alertAt` on update; goals complete from the stored value; unique-constraint errors return 409; account deletion no longer fails on restricted records; shared accounts can be read by recipients.
- Writes are filtered by owner everywhere; confirmations now work on web; month arrows move one month per tap; search no longer loses focus.

## [1.0.0] - 2026-09-08

### Added

- Initial Finora monorepo, financial domain schema, protected REST API, Expo app foundation, documentation, CI, and release configuration.
- Atomic transfers, credit-card installments/invoices, recurring generation, budgets, goals, reports, Premium exports, Google Play verification/RTDN, and secure notification-device registration.
- Responsive light/dark mobile flows for authentication, onboarding, dashboard, transactions, planning, profile, notifications, and paywall/restore.
