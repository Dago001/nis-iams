<?php

namespace App\Jobs;

use App\Models\Application;
use App\Services\Integration\IntegrationEngineService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class RunApplicationHealthCheckJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 30, 60];

    public function __construct(
        public readonly int $applicationId,
    ) {}

    public function handle(IntegrationEngineService $engine): void
    {
        $application = Application::query()->with('integration')->find($this->applicationId);
        if (! $application || ! $application->is_active) {
            return;
        }

        $engine->runHealthCheck($application);
    }
}
