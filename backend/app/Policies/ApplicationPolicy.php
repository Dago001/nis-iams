<?php

namespace App\Policies;

use App\Models\Application;
use App\Models\User;

class ApplicationPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isActive();
    }

    public function view(User $user, Application $application): bool
    {
        if ($user->hasPermission('applications.manage')) {
            return true;
        }

        return $user->canAccessApplication($application);
    }

    public function launch(User $user, Application $application): bool
    {
        return $user->canAccessApplication($application);
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('applications.manage');
    }

    public function update(User $user, Application $application): bool
    {
        return $user->hasPermission('applications.manage');
    }

    public function delete(User $user, Application $application): bool
    {
        return $user->hasPermission('applications.manage');
    }
}
