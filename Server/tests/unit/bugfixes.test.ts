/**
 * Regression tests for four defects found during the Server review.
 *
 * Each block states the bug, then pins the corrected behaviour so it cannot
 * silently come back.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/supabase', async () => {
  const { fakeSupabase } = await import('./helpers/fakeSupabase');
  return { supabase: fakeSupabase.client, supabaseAdmin: fakeSupabase.client };
});

// ---------------------------------------------------------------------------
// 3. offline sync reordered the caller's array in place
// ---------------------------------------------------------------------------
describe('offline: syncing does not reorder the caller array', () => {
  it('leaves the input array in its original order', async () => {
    const { offlineService } = await import('../../src/services/offline.service');

    const actions = [
      { id: 'c', createdAt: '2026-01-03T00:00:00Z', type: 'X', payload: {} },
      { id: 'a', createdAt: '2026-01-01T00:00:00Z', type: 'X', payload: {} },
      { id: 'b', createdAt: '2026-01-02T00:00:00Z', type: 'X', payload: {} },
    ] as any[];
    const originalOrder = actions.map((a) => a.id);

    // syncSingleAction hits the DB; stub it so we only exercise the ordering.
    vi.spyOn(offlineService as any, 'syncSingleAction')
      .mockResolvedValue({ status: 'SYNCED' });
    vi.spyOn(offlineService as any, 'logSyncAttempt').mockResolvedValue(undefined);

    await offlineService.syncOfflineActions('user-1', actions);

    expect(actions.map((a) => a.id)).toEqual(originalOrder);
  });
});

// ---------------------------------------------------------------------------
// 4. Wallet/promo results typed `error?: string`, so a controller could render
//    an error response with no message. These are compile-time guards: they
//    fail `tsc -p tsconfig.test.json` if the unions are widened back.
// ---------------------------------------------------------------------------
describe('wallet/promo results are discriminated unions', () => {
  it('guarantees a string error once narrowed to the failure branch', async () => {
    const { } = await import('../../src/services/wallet.service');
    type TopUpResult = import('../../src/services/wallet.service').TopUpResult;
    type PromoValidationResult = import('../../src/services/promo.service').PromoValidationResult;

    const walletFailure: TopUpResult = { success: false, error: 'Amount must be positive' };
    const promoFailure: PromoValidationResult = { valid: false, error: 'Invalid promo code' };

    if (!walletFailure.success) {
      // Only compiles while `error` is a required string on the failure branch.
      const message: string = walletFailure.error;
      expect(message).toBe('Amount must be positive');
    }
    if (!promoFailure.valid) {
      const message: string = promoFailure.error;
      expect(message).toBe('Invalid promo code');
    }
  });

  it('guarantees the payload fields once narrowed to the success branch', async () => {
    type TopUpResult = import('../../src/services/wallet.service').TopUpResult;

    const ok: TopUpResult = {
      success: true,
      transaction: { id: 'txn-1' } as any,
      newBalance: 250,
    };

    if (ok.success) {
      const balance: number = ok.newBalance;
      expect(balance).toBe(250);
    }
  });
});
