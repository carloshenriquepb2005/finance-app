# Changelog

All notable changes follow Keep a Changelog and Semantic Versioning.

## [Unreleased]

### Added

- Opening balance as a statement entry (`OPENING_BALANCE`, one per account, never income or spending) and editable accounts, including type and a negative opening balance; migrations `20261228000000_opening_balance_type` and `20261228000100_opening_balance_rows`. `initialBalance` is now applied by `PATCH /v1/accounts/:id`.
- `PATCH /v1/credit-cards/:id`; new closing and due days apply to the next invoices.
- Savings without an origin account: they count as saved and do not reduce what is left (`sourceAccountId` optional, `savedExternal` in the month totals).
- "Transferi entre contas" in the "+" menu and a Transfers block in the monthly sheet, outside every total.
- Home carousel with one card per account and credit card; cards, month totals and categories open the filtered statement.
- Statement month by month with "Exibir mais" (`previousMonth`), `kind=SAVING` filter, visible filters, and an own "Contas do banco" screen.
- "Para que serve a Família?" card, message for the empty chart, and tapping an open tab scrolls it to the top.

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

### Changed

- `DELETE /v1/transactions/:id` handles transfers, card purchases (every installment) and invoice payments instead of refusing them; the opening balance is changed by editing the account.
- Back returns to the tab that opened the screen, and leaving the app takes two presses. Forms stay above the keyboard (`react-native-keyboard-controller`; needs a new native build).
- The opening balance is required when creating an account.

### Fixed

- Invoice payments, duplicated entries and the home month use the day in Brazil: in the evening they were already on the next day (or month).
- Received transfers no longer show as spending, cancelled entries are labelled, the 12-month chart returns 12 months, and "Ex." is no longer repeated in the savings form.
- The "+" menu (Gasto / Entrada / Guardei) opens the form again; statement upload works on Android ("Unsupported FormDataPart implementation").
- Zero amounts and impossible dates (31/02) are rejected; purchases no longer land on paid invoices; budgets keep `alertAt` on update; goals complete from the stored value; unique-constraint errors return 409; account deletion no longer fails on restricted records; shared accounts can be read by recipients.
- Writes are filtered by owner everywhere; confirmations now work on web; month arrows move one month per tap; search no longer loses focus.

## [1.0.0] - 2026-09-08

### Added

- Initial Finora monorepo, financial domain schema, protected REST API, Expo app foundation, documentation, CI, and release configuration.
- Atomic transfers, credit-card installments/invoices, recurring generation, budgets, goals, reports, Premium exports, Google Play verification/RTDN, and secure notification-device registration.
- Responsive light/dark mobile flows for authentication, onboarding, dashboard, transactions, planning, profile, notifications, and paywall/restore.
