# syntax=docker/dockerfile:1
# Production images (build context = repository root):
#   docker build -f deployment/Dockerfile --target app -t jalan-berdua-app:<release> .
#   docker build -f deployment/Dockerfile --target web -t jalan-berdua-web:<release> .
FROM node:24-trixie-slim AS node
FROM composer:2 AS composer

# ---- build: Composer + Vite (the Vite build runs `php artisan wayfinder:generate`, so PHP and Node share a stage)
FROM php:8.5-cli-trixie AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip libicu-dev libzip-dev \
 && docker-php-ext-install -j"$(nproc)" intl zip pdo_mysql bcmath pcntl \
 && rm -rf /var/lib/apt/lists/*
COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm
WORKDIR /app
# Build-time only: not production, so the boot guard (which needs runtime secrets) does not run here.
ENV APP_ENV=build APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DB_CONNECTION=sqlite DB_DATABASE=:memory: CACHE_STORE=array
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-interaction --prefer-dist --no-scripts --no-autoloader
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/ ./
# storage/ is not in the build context (never ship local data); Laravel needs its cache dirs to boot.
RUN mkdir -p storage/app/private storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
 && composer dump-autoload --optimize \
 && npm run build \
 && composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader \
 && rm -rf node_modules tests storage/logs/* storage/framework/*/* bootstrap/cache/*.php .env* phpunit.xml \
 && mkdir -p storage/app/private storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs

# ---- app: PHP-FPM (also used by the queue worker and scheduler)
FROM php:8.5-fpm-trixie AS app
RUN apt-get update \
 && apt-get install -y --no-install-recommends libicu-dev libzip-dev ffmpeg \
 && docker-php-ext-install -j"$(nproc)" intl zip pdo_mysql bcmath pcntl \
 && rm -rf /var/lib/apt/lists/* /usr/local/etc/php-fpm.d/www.conf /usr/local/etc/php-fpm.d/zz-docker.conf \
 && php -r 'exit(defined("PASSWORD_ARGON2ID") ? 0 : 1);'
COPY deployment/php/php.ini /usr/local/etc/php/conf.d/zz-wedding.ini
COPY deployment/php/www.conf /usr/local/etc/php-fpm.d/www.conf
COPY --chmod=0755 deployment/php/entrypoint.sh /usr/local/bin/wedding-entrypoint
COPY --from=build --chown=www-data:www-data /app /app
WORKDIR /app
USER www-data
ENTRYPOINT ["wedding-entrypoint"]
CMD ["php-fpm", "--nodaemonize"]

# ---- web: Nginx (non-root) serving the static game + dashboard build assets, PHP via FastCGI
FROM nginxinc/nginx-unprivileged:1.28-alpine AS web
COPY deployment/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY deployment/nginx/fastcgi_laravel /etc/nginx/templates/fastcgi_laravel.template
COPY --chmod=0755 deployment/nginx/40-basic-auth.sh /docker-entrypoint.d/40-basic-auth.sh
COPY sites/rifqi-nadzhifah-game/dist /srv/game
COPY --from=build /app/public/build /srv/laravel/build
