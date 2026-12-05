<?php

namespace App\Http\Controllers;

use App\Gift\GiftLedger;
use App\Gift\MockProvider;
use App\Models\Gift;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The fake provider's checkout page (local/E2E only). Pressing a button changes the fake provider's state and
 * delivers its signed notification through the same path as a real webhook. No money moves.
 */
class MockCheckoutController extends Controller
{
    public function show(string $order): Response
    {
        $gift = $this->gift($order);

        return response()->view('mock-checkout', ['gift' => $gift, 'simulations' => MockProvider::SIMULATIONS])
            ->header('Cache-Control', 'no-store');
    }

    public function store(Request $request, MockProvider $mock, GiftLedger $ledger, string $order): RedirectResponse
    {
        $gift = $this->gift($order);
        $status = $request->validate(['status' => ['required', 'in:'.implode(',', MockProvider::SIMULATIONS)]])['status'];
        $notification = $mock->simulate($order, $status);
        $ledger->sync($gift, 'provider', hash('sha256', 'mock|'.$notification['body']));

        // Like a real finish redirect: carries only the gift id; the game asks the server for the status.
        return redirect('/?amplop='.$gift->id);
    }

    private function gift(string $order): Gift
    {
        abort_unless(config('wedding.gifts.provider') === 'mock' && ! app()->isProduction(), 404);

        return Gift::where('provider', 'mock')->where('provider_order_id', $order)->firstOrFail();
    }
}
