<?php

namespace Tests\Unit;

use App\Support\EnvironmentGuard;
use PHPUnit\Framework\TestCase;

class EnvironmentGuardTest extends TestCase
{
    private const SAFE = [
        'app.key' => 'base64:abc', 'app.debug' => false, 'app.url' => 'https://undangan.example',
        'session.secure' => true, 'session.http_only' => true, 'session.encrypt' => true,
        'hashing.driver' => 'argon2id', 'database.password' => 'x',
        'wedding.turnstile.site_key' => '0x4AAAAAAAexampleSite', 'wedding.turnstile.secret_key' => '0x4AAAAAAAexampleSecret',
    ];

    public function test_safe_production_configuration_passes(): void
    {
        $this->assertSame([], EnvironmentGuard::problems(self::SAFE));
    }

    public function test_each_unsafe_setting_is_reported(): void
    {
        $problems = EnvironmentGuard::problems([...self::SAFE, 'app.debug' => true, 'app.url' => 'http://x', 'session.secure' => false, 'hashing.driver' => 'bcrypt', 'database.password' => '']);

        $this->assertSame([
            'APP_DEBUG must be false', 'APP_URL must use https', 'SESSION_SECURE_COOKIE must be true', 'HASH_DRIVER must be argon2id', 'DB_PASSWORD must be set',
        ], $problems);
    }

    public function test_production_refuses_any_gift_gateway_until_a_live_adapter_is_approved(): void
    {
        $this->assertSame([], EnvironmentGuard::problems([...self::SAFE, 'wedding.gifts.provider' => 'none']));
        foreach (['mock', 'midtrans_sandbox', 'midtrans'] as $provider) {
            $this->assertSame(['GIFT_PROVIDER must be none in production'], EnvironmentGuard::problems([...self::SAFE, 'wedding.gifts.provider' => $provider]), $provider);
        }
    }

    public function test_staging_may_use_only_the_midtrans_sandbox_and_only_on_a_staging_host(): void
    {
        $staging = [...self::SAFE, 'app.url' => 'https://staging.undangan.example', 'wedding.deployment' => 'staging'];
        $this->assertSame([], EnvironmentGuard::problems([...$staging, 'wedding.gifts.provider' => 'midtrans_sandbox']));
        $this->assertSame([], EnvironmentGuard::problems([...$staging, 'wedding.gifts.provider' => 'none']));
        foreach (['mock', 'midtrans'] as $provider) {
            $this->assertSame(['GIFT_PROVIDER must be none in production'], EnvironmentGuard::problems([...$staging, 'wedding.gifts.provider' => $provider]), $provider);
        }
        // The staging flag on the production host is refused outright and never unlocks the sandbox there.
        $this->assertSame(['WEDDING_DEPLOYMENT=staging requires a staging.* APP_URL', 'GIFT_PROVIDER must be none in production'],
            EnvironmentGuard::problems([...self::SAFE, 'wedding.deployment' => 'staging', 'wedding.gifts.provider' => 'midtrans_sandbox']));
        $this->assertSame(['WEDDING_DEPLOYMENT must be production or staging'], EnvironmentGuard::problems([...self::SAFE, 'wedding.deployment' => 'local']));
        // Production on a staging-looking host still refuses the sandbox without the explicit flag.
        $this->assertSame(['GIFT_PROVIDER must be none in production'], EnvironmentGuard::problems([...self::SAFE, 'app.url' => 'https://staging.undangan.example', 'wedding.gifts.provider' => 'midtrans_sandbox']));
        // Every other production guard still applies on staging.
        $this->assertContains('Turnstile testing keys are not allowed in production', EnvironmentGuard::problems([...$staging, 'wedding.turnstile.site_key' => '1x00000000000000000000AA']));
    }

    public function test_turnstile_must_be_on_and_never_use_cloudflare_testing_keys(): void
    {
        $this->assertSame(['TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY must be set'], EnvironmentGuard::problems([...self::SAFE, 'wedding.turnstile.secret_key' => '']));
        foreach (['1x00000000000000000000AA', '2x00000000000000000000AB', '1x00000000000000000000BB', '3x00000000000000000000FF'] as $siteKey) {
            $this->assertSame(['Turnstile testing keys are not allowed in production'], EnvironmentGuard::problems([...self::SAFE, 'wedding.turnstile.site_key' => $siteKey]), $siteKey);
        }
        foreach (['1x0000000000000000000000000000000AA', '2x0000000000000000000000000000000AA', '3x0000000000000000000000000000000AA'] as $secret) {
            $this->assertSame(['Turnstile testing keys are not allowed in production'], EnvironmentGuard::problems([...self::SAFE, 'wedding.turnstile.secret_key' => $secret]), $secret);
        }
    }
}
