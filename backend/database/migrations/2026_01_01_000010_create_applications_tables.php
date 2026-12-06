<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('application_categories', function (Blueprint $table): void {
            $table->id();
            $table->string('slug', 80)->unique();
            $table->string('name', 120);
            $table->text('description')->nullable();
            $table->string('icon', 60)->default('Layers');
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('applications', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 160);
            $table->string('acronym', 32)->index();
            $table->string('slug', 100)->unique();
            $table->text('description');
            $table->string('logo_url', 500)->nullable();
            $table->foreignId('category_id')->constrained('application_categories')->restrictOnDelete();
            $table->string('application_url', 500);
            $table->enum('application_type', ['web', 'api', 'mobile', 'desktop', 'internal_service'])->default('web');
            $table->enum('hosting_environment', ['on_premise_hq', 'zonal_server', 'gov_cloud', 'external_managed', 'simulator'])->default('on_premise_hq');
            $table->enum('integration_method', ['oidc', 'saml', 'api', 'legacy_adapter', 'external_controlled', 'local_secure_network'])->default('oidc')->index();
            $table->enum('auth_protocol', ['oidc', 'saml2', 'oauth2', 'api_key', 'mtls', 'legacy_adapter', 'none'])->default('oidc');
            $table->string('api_base_url', 500)->nullable();
            $table->json('assigned_user_groups')->nullable();
            $table->string('application_owner', 160);
            $table->string('technical_administrator', 160);
            $table->string('support_contact', 255);
            $table->enum('deployment_environment', ['production', 'staging', 'testing', 'development'])->default('production')->index();
            $table->enum('operational_status', ['operational', 'degraded', 'unavailable', 'maintenance', 'integration_pending', 'not_monitored'])
                ->default('not_monitored')->index();
            $table->boolean('sso_enabled')->default(false)->comment('True ONLY when genuine OIDC/SAML/adapter SSO is configured and verified');
            $table->boolean('is_simulator')->default(false)->comment('Explicitly marks development/test integration simulators');
            $table->boolean('is_active')->default(true)->index();
            $table->timestamp('last_health_check_at')->nullable();
            $table->string('last_health_status', 64)->nullable();
            $table->unsignedInteger('last_response_time_ms')->nullable();
            $table->foreignId('registered_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['category_id', 'is_active']);
            $table->index(['operational_status', 'is_active']);
        });

        Schema::create('application_permissions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->foreignId('role_id')->nullable()->constrained('roles')->cascadeOnDelete();
            $table->string('directorate', 150)->nullable()->index();
            $table->string('formation', 150)->nullable()->index();
            $table->enum('access_level', ['launch', 'read', 'write', 'admin'])->default('launch');
            $table->timestamps();
        });

        Schema::create('user_application_access', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->enum('access_level', ['launch', 'read', 'write', 'admin'])->default('launch');
            $table->foreignId('granted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('granted_at')->useCurrent();
            $table->timestamp('expires_at')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->string('notes', 500)->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'application_id']);
        });

        Schema::create('user_favourites', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['user_id', 'application_id']);
        });

        Schema::create('recently_accessed_applications', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->timestamp('accessed_at')->useCurrent()->index();
            $table->unsignedInteger('access_count')->default(1);
            $table->string('last_ip', 45)->nullable();

            $table->unique(['user_id', 'application_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recently_accessed_applications');
        Schema::dropIfExists('user_favourites');
        Schema::dropIfExists('user_application_access');
        Schema::dropIfExists('application_permissions');
        Schema::dropIfExists('applications');
        Schema::dropIfExists('application_categories');
    }
};
