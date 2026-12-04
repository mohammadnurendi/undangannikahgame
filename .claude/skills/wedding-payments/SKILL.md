---
name: wedding-payments
description: Implement safe wedding gift manual transfer, cash records and sandbox gateway adapters in Laravel.
---

# wedding-payments

Read payment rules. Verify merchant eligibility, bank ownership and current Midtrans docs; live disabled by config ceiling pending owner approval. `PaymentProvider` interface with Mock (labeled) and Midtrans sandbox adapters, provider-hosted checkout only; keys only in env, never frontend/repo. Backend creates order id and amount; webhook route CSRF-exempt but signature-verified, re-fetches status server-side, checks amount/currency/order, dedupes via unique event key in a transaction, allowlisted state transitions; browser redirects never mark paid. Manual claims pending until admin reconciliation against bank statement; cash entries by admin; corrections append-only with audit; gross/fee/net/settlement stored as integer rupiah, unknown shown as unknown; anonymous gifts hidden from recipient views and exports. Recipient account change: owner approval + reauth, audited. Do not store card/OTP, route payouts to developer, fake fees or activate production. Test forged/duplicate/out-of-order webhooks, tampering, expired/refunded, anonymous leak and manual correction.
