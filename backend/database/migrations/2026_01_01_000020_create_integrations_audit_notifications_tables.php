<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('application_integrations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('application_id')->unique()->constrained('applications')->cascadeOnDelete();
            $table->enum('adapter_type', ['oidc', 'saml', 'rest_api', 'legacy_adapter'])->default('oidc');
            $table->string('endpoint_url', 500);
            $table->string('health_check_url', 500)->nullable();
            $table->text('auth_config_encrypted')->nullable()->comment('Encrypted JSON for client_id, issuer, scopes, headers');
            $table->unsignedSmallInteger('timeout_seconds')->default(10);
            $table->unsignedTinyInteger('retry_max_attempts')->default(3);
            $table->unsignedInteger('retry_backoff_ms')->default(500);
            $table->unsignedInteger('rate_limit_per_minute')->default(120);
            $table->unsignedInteger('health_check_interval_seconds')->default(60);
            $table->json('allowed_hosts')->nullable();
            $table->enum('circuit_state', ['closed', 'open', 'half_open'])->default('closed');
            $table->unsignedInteger('consecutive_failures')->default(0);
            $table->timestamp('last_tested_at')->nullable();
            $table->string('last_test_status', 32)->nullable();
            $table->string('last_test_message', 500)->nullable();
            $table->boolean('is_enabled')->default(true);
            $table->timestamps();
        });

        Schema::create('integration_credentials_references', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('integration_id')->constrained('application_integrations')->cascadeOnDelete();
            $table->string('credential_name', 120);
            $table->enum('credential_type', ['client_secret', 'api_key', 'certificate', 'webhook_secret']);
            $table->string('vault_reference', 255)->nullable();
            $table->text('encrypted_secret')->nullable()->comment('AES-256 encrypted via Laravel Crypt; never returned in API responses');
            $table->timestamp('last_rotated_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['integration_id', 'credential_name'], 'icr_integration_cred_unique');
        });

        Schema::create('application_health_checks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->enum('status', ['operational', 'degraded', 'unavailable', 'maintenance', 'integration_pending', 'not_monitored']);
            $table->unsignedSmallInteger('http_status_code')->nullable();
            $table->unsignedInteger('response_time_ms')->nullable();
            $table->string('error_message', 500)->nullable();
            $table->timestamp('checked_at')->useCurrent();

            $table->index(['application_id', 'checked_at']);
        });

        Schema::create('integration_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('integration_id')->constrained('application_integrations')->cascadeOnDelete();
            $table->uuid('correlation_id')->index();
            $table->string('idempotency_key', 128)->nullable()->unique();
            $table->string('event_type', 80)->index();
            $table->enum('direction', ['outbound', 'inbound', 'health_check'])->default('outbound');
            $table->enum('status', ['pending', 'processing', 'succeeded', 'failed', 'dead_letter'])->default('pending')->index();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unsignedTinyInteger('max_attempts')->default(3);
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->unsignedInteger('latency_ms')->nullable();
            $table->json('payload_summary')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->index(['integration_id', 'created_at']);
        });

        Schema::create('notifications', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->enum('type', ['outage', 'integration_failure', 'maintenance', 'security', 'admin_change', 'announcement'])->index();
            $table->enum('severity', ['info', 'warning', 'critical'])->default('info');
            $table->string('title', 200);
            $table->text('message');
            $table->json('metadata')->nullable();
            $table->string('required_permission', 100)->nullable()->index()->comment('Restricts sensitive notifications to authorised personnel');
            $table->timestamp('read_at')->nullable()->index();
            $table->timestamps();

            $table->index(['user_id', 'read_at']);
        });

        Schema::create('announcements', function (Blueprint $table): void {
            $table->id();
            $table->string('title', 200);
            $table->text('content');
            $table->enum('severity', ['info', 'warning', 'critical'])->default('info');
            $table->string('target_directorate', 150)->nullable()->index();
            $table->boolean('is_pinned')->default(false);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->uuid('event_uuid')->unique();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_service_number', 40)->nullable()->index();
            $table->string('action', 100)->index();
            $table->string('resource_type', 80)->nullable()->index();
            $table->string('resource_id', 80)->nullable();
            $table->enum('outcome', ['success', 'failure', 'denied'])->default('success')->index();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 512)->nullable();
            $table->string('request_id', 64)->nullable()->index();
            $table->json('details')->nullable();
            $table->string('previous_hash', 64)->nullable();
            $table->string('entry_hash', 64)->unique()->comment('SHA-256 tamper-evident audit hash chain');
            $table->timestamp('occurred_at')->useCurrent()->index();
        });

        Schema::create('system_settings', function (Blueprint $table): void {
            $table->id();
            $table->string('key', 100)->unique();
            $table->text('value')->nullable();
            $table->enum('type', ['string', 'integer', 'boolean', 'json'])->default('string');
            $table->string('group', 64)->default('general')->index();
            $table->string('description', 500)->nullable();
            $table->boolean('is_sensitive')->default(false);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_settings');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('announcements');
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('integration_events');
        Schema::dropIfExists('application_health_checks');
        Schema::dropIfExists('integration_credentials_references');
        Schema::dropIfExists('application_integrations');
    }
};
