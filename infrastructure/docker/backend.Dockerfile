# Production hardened multi-stage Dockerfile for NIS-IAMS Laravel Backend
FROM php:8.3-cli-alpine AS builder

RUN apk add --no-cache git unzip libzip-dev icu-dev oniguruma-dev \
    && docker-php-ext-install pdo_mysql intl mbstring zip bcmath opcache pcntl

COPY --from=composer:2.8 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts

COPY backend/ ./
RUN composer dump-autoload --optimize --no-dev

FROM php:8.3-fpm-alpine AS runtime

RUN apk add --no-cache libzip icu-libs oniguruma curl \
    && apk add --no-cache --virtual .build-deps libzip-dev icu-dev oniguruma-dev \
    && docker-php-ext-install pdo_mysql intl mbstring zip bcmath opcache pcntl \
    && apk del .build-deps \
    && addgroup -g 1001 -S nisapp \
    && adduser -u 1001 -S nisapp -G nisapp

WORKDIR /var/www/html
COPY --from=builder --chown=nisapp:nisapp /app /var/www/html

RUN mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R nisapp:nisapp storage bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache

USER nisapp

EXPOSE 9000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD php artisan about --only=environment || exit 1

CMD ["php-fpm"]
