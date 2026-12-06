<?php

namespace App\Services\Integration;

use App\Models\ApplicationIntegration;
use Throwable;

interface IntegrationAdapterInterface
{
    public function adapterType(): string;

    /**
     * Validate connectivity and protocol metadata against the integrated application.
     *
     * @return array{ok: bool, status: string, http_status: int|null, latency_ms: int, message: string, details: array<string, mixed>}
     */
    public function validateConnection(ApplicationIntegration $integration): array;

    /**
     * Execute a live health check against the application's approved health endpoint.
     *
     * @return array{status: string, http_status: int|null, latency_ms: int, message: string}
     */
    public function healthCheck(ApplicationIntegration $integration): array;

    /**
     * Execute an outbound API request with timeout, SSRF check, and idempotent retry policy.
     *
     * @param  array<string, mixed>  $payload
     * @return array{ok: bool, http_status: int|null, latency_ms: int, data: mixed, error: string|null, attempts: int}
     */
    public function executeRequest(
        ApplicationIntegration $integration,
        string $method,
        string $path,
        array $payload = [],
        ?string $idempotencyKey = null,
    ): array;

    /**
     * Normalize adapter exceptions into safe, operator-visible error structures (no secrets or stack traces).
     *
     * @return array{code: string, message: string, retryable: bool}
     */
    public function normalizeError(Throwable $exception): array;

    /**
     * Summarize current adapter configuration and operational readiness.
     *
     * @return array<string, mixed>
     */
    public function statusReport(ApplicationIntegration $integration): array;
}
