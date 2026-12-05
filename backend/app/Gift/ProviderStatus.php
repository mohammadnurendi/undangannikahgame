<?php

namespace App\Gift;

/** A transaction status fetched by the server from the provider, normalised to our status names. */
final readonly class ProviderStatus
{
    /**
     * @param  string  $status  pending|paid|failed|expired|refunded
     * @param  int|null  $amount  integer rupiah reported by the provider (null when no transaction exists yet)
     * @param  bool  $partial  partial refund/chargeback: needs a human decision
     */
    public function __construct(
        public string $orderId,
        public string $status,
        public ?int $amount,
        public ?string $currency,
        public ?string $transactionId = null,
        public ?string $paymentType = null,
        public ?string $providerStatus = null,
        public bool $partial = false,
    ) {}
}
