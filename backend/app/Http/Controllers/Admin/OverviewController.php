<?php

namespace App\Http\Controllers\Admin;

use App\Admin\OverviewMetrics;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class OverviewController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $period = $request->validate(['period' => ['nullable', 'in:'.implode(',', array_keys(OverviewMetrics::PERIODS))]])['period'] ?? '30d';

        return Inertia::render('dashboard', ['metrics' => OverviewMetrics::build($period)]);
    }
}
