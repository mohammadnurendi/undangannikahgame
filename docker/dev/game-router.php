<?php

// Local development only. Mirrors the production layout (Nginx): the static game is served at "/"
// from /game (read-only mount), and /api/v1 + /admin go to Laravel — one origin, as in production.
// Game responses get the CSP planned for Nginx, so violations show up during local tests.

$path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

if (! preg_match('#^/(api|admin|build|up)(/|$)#', $path)) {
    $root = '/game';
    $file = realpath($root.($path === '/' ? '/index.html' : $path));

    if ($file !== false && str_starts_with($file, $root.'/') && is_file($file)) {
        $types = [
            'html' => 'text/html; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'css' => 'text/css; charset=utf-8',
            'webp' => 'image/webp', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'svg' => 'image/svg+xml',
            'mp3' => 'audio/mpeg', 'ogg' => 'audio/ogg', 'm4a' => 'audio/mp4', 'json' => 'application/json', 'woff2' => 'font/woff2',
        ];
        header('Content-Type: '.($types[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? 'application/octet-stream'));
        header('Content-Length: '.filesize($file));
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Content-Security-Policy: '.implode('; ', [
            "default-src 'self'",
            "script-src 'self' https://challenges.cloudflare.com",
            "style-src 'self' https://fonts.googleapis.com",
            'font-src https://fonts.gstatic.com',
            "img-src 'self' data: blob:",
            "media-src 'self' blob:",
            "connect-src 'self'",
            'frame-src https://challenges.cloudflare.com',
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ]));
        // The HTML must always be revalidated so a new release is picked up; static files may be cached briefly.
        header('Cache-Control: '.(str_ends_with($file, '.html') ? 'no-cache' : 'public, max-age=300'));
        readfile($file);

        return true;
    }
}

return require '/app/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
