---
name: wedding-payments
description: Implement safe wedding gift manual transfer and sandbox gateway integration.
---

# wedding-payments

Read payment rules. Verify merchant eligibility, bank ownership and current provider docs; live disabled pending owner approval. Build provider-neutral adapter, mock clearly labeled and sandbox, provider-hosted checkout only. Backend order id and amount authoritative, signature/status/currency verification, idempotent webhook with safe transitions; paid not inferred from frontend. Manual claim pending until bank statement reconciliation, cash entries, append-only correction, anonymous recipient view across exports. Do not store card/OTP, expose keys, route payouts to developer, fake fees or activate production. Test forged/duplicate/out-of-order events, tampering, expired/refunded transactions, anonymous leak and manual correction.
