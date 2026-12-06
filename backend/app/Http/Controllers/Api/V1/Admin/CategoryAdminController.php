<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\ApplicationCategory;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class CategoryAdminController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function index(): JsonResponse
    {
        $categories = ApplicationCategory::query()
            ->withCount('applications')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return response()->json(['data' => $categories]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'icon' => ['nullable', 'string', 'max:60'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $slug = Str::slug($validated['name']);
        if (ApplicationCategory::query()->where('slug', $slug)->exists()) {
            $slug .= '-'.strtolower(Str::random(4));
        }

        $category = ApplicationCategory::query()->create([
            'name' => $validated['name'],
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'icon' => $validated['icon'] ?? 'Layers',
            'sort_order' => $validated['sort_order'] ?? 50,
            'is_active' => true,
        ]);

        $this->audit->record(
            action: 'admin.category.created',
            actor: $actor,
            resourceType: 'application_category',
            resourceId: $category->id,
            outcome: 'success',
            details: ['name' => $category->name],
            request: $request,
        );

        return response()->json(['data' => $category], 201);
    }

    public function update(Request $request, ApplicationCategory $category): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'icon' => ['sometimes', 'string', 'max:60'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $category->fill($validated)->save();

        $this->audit->record(
            action: 'admin.category.updated',
            actor: $actor,
            resourceType: 'application_category',
            resourceId: $category->id,
            outcome: 'success',
            details: ['name' => $category->name, 'is_active' => $category->is_active],
            request: $request,
        );

        return response()->json(['data' => $category]);
    }
}
