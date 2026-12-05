# Development image only (production images live in deployment/, Phase 8).
# PHP 8.5 CLI + Composer + Node 24 in one image because the Vite build runs
# `php artisan wayfinder:generate`, so PHP and Node must share a filesystem.
# ffmpeg provides ffprobe for server-side media validation (Phase 4) and synthetic test media.
FROM node:24-trixie-slim AS node
FROM composer:2 AS composer

FROM php:8.5-cli-trixie
RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip libicu-dev libzip-dev mariadb-client ffmpeg \
 && docker-php-ext-install -j"$(nproc)" intl zip pdo_mysql bcmath pcntl \
 && rm -rf /var/lib/apt/lists/* \
 && php -r 'exit(defined("PASSWORD_ARGON2ID") ? 0 : 1);'
COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
# Dev only: runs as root so bind mounts from Windows stay writable. Production runs non-root.
WORKDIR /app
