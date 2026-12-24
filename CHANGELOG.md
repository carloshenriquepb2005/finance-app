# Changelog

All notable changes follow Keep a Changelog and Semantic Versioning.

## [Unreleased]

### Added

- Monthly sheet: editable table (desktop) and cards (phone) that save each cell at once, with live totals; `GET /v1/monthly-sheet`.
- "Lançar o mês" wizard and atomic `POST /v1/transactions/batch` (expenses, incomes, card purchases and savings).
- Bank statement import (OFX, CSV, PDF): review one line at a time, resumable, no duplicates; migration `20261216000000_statement_imports`.
- Edit/delete credit-card purchases and reverse an invoice payment.
- Simpler entry flow: single form with card/installments, today/yesterday/other-day dates, visible money field, saving money, "+" menu, Cards and Family reachable on phones, biometric lock on open, password-reset screen.

### Fixed

- Zero amounts and impossible dates (31/02) are rejected; purchases no longer land on paid invoices; budgets keep `alertAt` on update; goals complete from the stored value; unique-constraint errors return 409; account deletion no longer fails on restricted records; shared accounts can be read by recipients.
- Writes are filtered by owner everywhere; confirmations now work on web; month arrows move one month per tap; search no longer loses focus.

## [1.0.0] - 2026-09-08

### Added

- Initial Finora monorepo, financial domain schema, protected REST API, Expo app foundation, documentation, CI, and release configuration.
- Atomic transfers, credit-card installments/invoices, recurring generation, budgets, goals, reports, Premium exports, Google Play verification/RTDN, and secure notification-device registration.
- Responsive light/dark mobile flows for authentication, onboarding, dashboard, transactions, planning, profile, notifications, and paywall/restore.
