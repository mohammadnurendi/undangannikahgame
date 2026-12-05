<?php

namespace Tests\Unit;

use App\Gift\GiftLedger;
use App\Gift\MidtransSandboxProvider;
use Tests\TestCase;

class GiftProviderEnvironmentTest extends TestCase
{
    public function test_production_resolves_no_gateway_and_staging_only_the_midtrans_sandbox(): void
    {
        $this->app['env'] = 'production';
        foreach (['mock', 'midtrans_sandbox'] as $provider) {
            config(['wedding.gifts.provider' => $provider, 'wedding.deployment' => 'production']);
            $this->assertNull(GiftLedger::provider(), $provider);
        }
        config(['wedding.gifts.provider' => 'mock', 'wedding.deployment' => 'staging']);
        $this->assertNull(GiftLedger::provider());
        config(['wedding.gifts.provider' => 'midtrans_sandbox', 'wedding.deployment' => 'staging']);
        $this->assertInstanceOf(MidtransSandboxProvider::class, GiftLedger::provider());
        $this->assertSame('sandbox', GiftLedger::provider()->environment());
    }
}
