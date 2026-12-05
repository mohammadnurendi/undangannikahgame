#!/bin/sh
# Caches config/routes/views at start (the env is injected at runtime). config:cache boots the app, so the
# production EnvironmentGuard refuses unsafe settings here and the container stops instead of running insecurely.
set -e
php artisan config:cache >/dev/null
php artisan route:cache >/dev/null
php artisan view:cache >/dev/null
php artisan event:cache >/dev/null
exec "$@"
