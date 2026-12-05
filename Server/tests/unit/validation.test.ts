import { describe, expect, it } from 'vitest';
import { CreatePoolSchema, JoinPoolSchema, SearchPoolsSchema } from '../../src/middleware/validation';

describe('Core request validation', () => {
  const pool = {
    pickup_lat: 23.8103,
    pickup_lng: 90.4125,
    destination_lat: 23.7808,
    destination_lng: 90.4193,
    vehicle_type: 'CAR',
  };

  it('requires valid pickup and destination coordinates when creating a pool', () => {
    expect(CreatePoolSchema.safeParse(pool).success).toBe(true);
    expect(CreatePoolSchema.safeParse({ ...pool, pickup_lat: 91 }).success).toBe(false);
  });

  it('defaults the gender option and ignores client-supplied capacity', () => {
    const result = CreatePoolSchema.safeParse({ ...pool, max_passengers: 99 });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.gender_restriction).toBe('ANY');
      expect(result.data).not.toHaveProperty('max_passengers');
    }
  });

  it('only accepts CAR or CNG and ANY or FEMALE_ONLY', () => {
    expect(CreatePoolSchema.safeParse({ ...pool, vehicle_type: 'BIKE' }).success).toBe(false);
    expect(CreatePoolSchema.safeParse({ ...pool, gender_restriction: 'MALE_ONLY' }).success).toBe(false);
  });

  it('validates pool search coordinates and joining ride ids', () => {
    const search = {
      pickup_lat: '23.8103',
      pickup_lng: '90.4125',
      dropoff_lat: '23.7808',
      dropoff_lng: '90.4193',
      vehicle_type: 'CNG',
    };

    expect(SearchPoolsSchema.safeParse(search).success).toBe(true);
    expect(SearchPoolsSchema.safeParse({ ...search, pickup_lat: '' }).success).toBe(false);
    expect(JoinPoolSchema.safeParse({ ride_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' }).success).toBe(true);
    expect(JoinPoolSchema.safeParse({ ride_id: 'not-a-uuid' }).success).toBe(false);
  });
});
