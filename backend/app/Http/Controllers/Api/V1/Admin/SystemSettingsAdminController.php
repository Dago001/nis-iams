<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SystemSettingsAdminController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function index(): JsonResponse
    {
        $settings = SystemSetting::query()
            ->orderBy('group')
            ->orderBy('key')
            ->get()
            ->map(fn (SystemSetting $s) => [
                'id' => $s->id,
                'key' => $s->key,
                'value' => $s->is_sensitive ? '••••••••' : $s->typedValue(),
                'raw_value' => $s->is_sensitive ? null : $s->value,
                'type' => $s->type,
                'group' => $s->group,
                'description' => $s->description,
                'is_sensitive' => $s->is_sensitive,
                'updated_at' => $s->updated_at?->toIso8601String(),
            ]);

        $announcements = Announcement::query()
            ->with('author:id,service_number,first_name,last_name')
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'data' => [
                'settings' => $settings,
                'announcements' => $announcements,
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => ['required', 'array', 'min:1'],
            'settings.*.key' => ['required', 'string', 'max:100', 'exists:system_settings,key'],
            'settings.*.value' => ['required'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $updatedKeys = [];

        foreach ($validated['settings'] as $item) {
            $setting = SystemSetting::query()->where('key', $item['key'])->first();
            if (! $setting) {
                continue;
            }
            $setting->forceFill([
                'value' => is_array($item['value']) ? json_encode($item['value']) : (string) $item['value'],
                'updated_by' => $actor->id,
            ])->save();
            $updatedKeys[] = $setting->key;
        }

        $this->audit->record(
            action: 'admin.settings.updated',
            actor: $actor,
            resourceType: 'system_setting',
            resourceId: implode(',', $updatedKeys),
            outcome: 'success',
            details: ['updated_keys' => $updatedKeys],
            request: $request,
        );

        return response()->json(['data' => ['updated_keys' => $updatedKeys]]);
    }

    public function createAnnouncement(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'content' => ['required', 'string', 'max:3000'],
            'severity' => ['required', 'in:info,warning,critical'],
            'target_directorate' => ['nullable', 'string', 'max:150'],
            'is_pinned' => ['sometimes', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $announcement = Announcement::query()->create(array_merge($validated, [
            'is_active' => true,
            'created_by' => $actor->id,
        ]));

        $this->audit->record(
            action: 'admin.announcement.created',
            actor: $actor,
            resourceType: 'announcement',
            resourceId: $announcement->id,
            outcome: 'success',
            details: ['title' => $announcement->title, 'severity' => $announcement->severity],
            request: $request,
        );

        return response()->json(['data' => $announcement], 201);
    }
}
