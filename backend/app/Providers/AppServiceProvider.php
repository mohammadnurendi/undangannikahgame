<?php

namespace App\Providers;

use App\Guest\GuestSessions;
use App\Models\BrowserSession;
use App\Support\EnvironmentGuard;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use RuntimeException;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->guardProductionEnvironment();
        $this->configureDefaults();
        $this->configureGuestGuard();
        $this->configureRateLimiting();
    }

    private function guardProductionEnvironment(): void
    {
        if (! $this->app->isProduction()) {
            return;
        }

        $problems = EnvironmentGuard::problems([
            'app.key' => config('app.key'),
            'app.debug' => config('app.debug'),
            'app.url' => config('app.url'),
            'session.secure' => config('session.secure'),
            'session.http_only' => config('session.http_only'),
            'session.encrypt' => config('session.encrypt'),
            'hashing.driver' => config('hashing.driver'),
            'database.password' => config('database.connections.'.config('database.default').'.password'),
            'wedding.dev_login.requested' => config('wedding.dev_login.requested'),
            'services.google.client_id' => (string) config('services.google.client_id'),
            'wedding.turnstile.site_key' => (string) config('wedding.turnstile.site_key'),
            'wedding.turnstile.secret_key' => (string) config('wedding.turnstile.secret_key'),
            'services.google.redirect' => config('services.google.redirect'),
            'wedding.gifts.provider' => (string) config('wedding.gifts.provider'),
            'wedding.deployment' => (string) config('wedding.deployment'),
        ]);

        if ($problems !== []) {
            throw new RuntimeException('Unsafe production configuration: '.implode('; ', $problems));
        }
    }

    private function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands($this->app->isProduction());

        Model::preventLazyLoading(! $this->app->isProduction());

        $proxies = array_values(array_filter(array_map('trim', explode(',', (string) config('wedding.trusted_proxies')))));
        if ($proxies !== []) {
            TrustProxies::at($proxies);
        }

        Password::defaults(fn (): Password => $this->app->isProduction()
            ? Password::min(12)->mixedCase()->letters()->numbers()->symbols()->uncompromised()
            : Password::min(12));
    }

    /** Guest API guard: authenticated by the opaque guest cookie, never by the admin session. */
    private function configureGuestGuard(): void
    {
        Auth::viaRequest('guest-cookie', fn (Request $request): ?BrowserSession => app(GuestSessions::class)->fromRequest($request));
    }

    private function configureRateLimiting(): void
    {
        RateLimiter::for('guest-session', fn (Request $request) => Limit::perMinute(config('wedding.guest.rate_limits.session_per_ip_per_minute'))
            ->by('guest-session|'.$request->ip()));

        // Per guest session (never per IP alone: a whole venue can share one Wi-Fi address).
        RateLimiter::for('memory-upload', fn (Request $request) => Limit::perHour(config('wedding.memories.uploads_per_session_per_hour'))
            ->by('memory-upload|'.$request->user('guest_session')?->getAuthIdentifier()));

        RateLimiter::for('gift-create', fn (Request $request) => Limit::perHour(config('wedding.gifts.creates_per_session_per_hour'))
            ->by('gift-create|'.$request->user('guest_session')?->getAuthIdentifier()));

        // Provider notifications come from the provider's servers (no session); a generous per-IP ceiling only.
        RateLimiter::for('gift-webhook', fn (Request $request) => Limit::perMinute(300)->by('gift-webhook|'.$request->ip()));

        // Loaded once per page view by every guest; a venue may share one address.
        RateLimiter::for('content', fn (Request $request) => Limit::perMinute(3000)->by('content|'.$request->ip()));
        RateLimiter::for('content-upload', fn (Request $request) => Limit::perHour(config('wedding.content.uploads_per_admin_per_hour'))
            ->by('content-upload|'.$request->user()?->getAuthIdentifier()));

        RateLimiter::for('guest-api', fn (Request $request) => [
            Limit::perMinute(config('wedding.guest.rate_limits.api_per_session_per_minute'))
                ->by('guest-api|'.$request->user('guest_session')?->getAuthIdentifier()),
            Limit::perMinute(config('wedding.guest.rate_limits.api_per_ip_per_minute'))
                ->by('guest-api-ip|'.$request->ip()),
        ]);
    }
}
