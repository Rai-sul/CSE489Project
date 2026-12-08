import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../../src/middleware/auth';

vi.mock('../../src/config/supabase', async () => {
  const { fakeSupabase } = await import('./helpers/fakeSupabase');
  return { supabase: fakeSupabase.client, supabaseAdmin: fakeSupabase.client };
});

import { poolController } from '../../src/controllers/pool.controller';
import { fakeSupabase as db } from './helpers/fakeSupabase';
import { member, NOW, PLACES, poolRow } from './helpers/matchingFixtures';

function mockResponse() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

async function getPool() {
  const req = {
    user: { id: 'rider-1' },
    params: { poolId: 'pool-1' },
  } as unknown as AuthRequest;
  const res = mockResponse();
  const next = vi.fn();
  await poolController.getPool(req, res as unknown as Response, next as unknown as NextFunction);
  return { res, next };
}

describe('GET /api/pools/:poolId', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    db.reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fetches the creator pool using its explicit vehicle and driver foreign keys', async () => {
    db.tables.pools = [poolRow('pool-1', [member('ride-1', 'rider-1')])];
    db.tables.users = [{ id: 'rider-1', full_name: 'Rider' }];
    db.tables.rides = [{
      id: 'ride-1',
      pickup_lat: PLACES.farmgate.latitude,
      pickup_lng: PLACES.farmgate.longitude,
      pickup_address: 'Farmgate',
      dropoff_lat: PLACES.motijheel.latitude,
      dropoff_lng: PLACES.motijheel.longitude,
      dropoff_address: 'Motijheel',
    }];

    const { res, next } = await getPool();

    const poolSelect = db.calls.find((call) => call.table === 'pools' && call.method === 'select');
    expect(poolSelect?.args[0]).toContain('vehicles!pools_vehicle_id_fkey');
    expect(poolSelect?.args[0]).toContain('driver:users!pools_driver_id_fkey');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ pool: expect.objectContaining({ id: 'pool-1' }) }),
    }));
    expect(next).not.toHaveBeenCalled();
  });

  it('does not report database query failures as a missing pool', async () => {
    db.readErrors.pools = {
      code: 'PGRST200',
      message: 'Could not find a relationship between pools and users',
    };

    const { res, next } = await getPool();

    expect(res.status).not.toHaveBeenCalledWith(404);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'PGRST200' }));
  });
});
