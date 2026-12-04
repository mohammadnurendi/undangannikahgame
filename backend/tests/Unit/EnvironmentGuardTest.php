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
}
