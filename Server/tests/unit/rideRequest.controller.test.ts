/**
 * POST /api/rides/request only creates the ride.
 *
 * The app calls it right before joining a pool. It used to run the whole pool
 * search again, so every join paid for the road and traffic checks twice.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../../src/middleware/auth';

const h = vi.hoisted(() => ({
  inserted: [] as unknown[],
  matcher: {
    searchPools: vi.fn(),
    matchPool: vi.fn(),
    loadCandidate: vi.fn(),
  },
}));

const RIDE = {
  id: 'ride-1',
  user_id: 'user-1',
  pickup_lat: 23.757502,
  pickup_lng: 90.389992,
  dropoff_lat: 23.733,
  dropoff_lng: 90.4172,
  vehicle_type: 'CAR',
  gender_restriction: 'ANY',
  status: 'CREATING_POOL',
};

vi.mock('../../src/config/supabase', () => {
  const rides = () => {
    const builder: any = {
      insert: (values: unknown) => {
        h.inserted.push(values);
        return builder;
      },
      select: () => builder,
      single: async () => ({ data: RIDE, error: null }),
    };
    return builder;
  };
  return { supabase: { from: rides }, supabaseAdmin: { from: rides } };
});

vi.mock('../../src/services/poolMatching.service', () => ({ poolMatchingService: h.matcher }));

import { rideController } from '../../src/controllers/ride.controller';

function mockResponse() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

describe('POST /api/rides/request', () => {
  beforeEach(() => {
    h.inserted.length = 0;
    Object.values(h.matcher).forEach((spy) => spy.mockReset());
  });

  it('creates the ride and never runs the pool search', async () => {
    const req = {
      user: { id: 'user-1' },
      body: {
        pickup_lat: RIDE.pickup_lat,
        pickup_lng: RIDE.pickup_lng,
        dropoff_lat: RIDE.dropoff_lat,
        dropoff_lng: RIDE.dropoff_lng,
        vehicle_type: 'CAR',
      },
    } as unknown as AuthRequest;
    const res = mockResponse();
    const next = vi.fn();

    await rideController.requestRide(req, res as unknown as Response, next as unknown as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(h.inserted).toHaveLength(1);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: RIDE,
      message: expect.any(String),
      timestamp: expect.any(String),
    });
    for (const spy of Object.values(h.matcher)) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
