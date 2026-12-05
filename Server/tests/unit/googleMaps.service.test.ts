import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../src/config/env';
import { GoogleMapsService } from '../../src/services/googleMaps.service';

describe('GoogleMapsService traffic checks', () => {
  const originalApiKey = config.googleMaps.apiKey;

  beforeEach(() => {
    config.googleMaps.apiKey = 'test-key';
  });

  afterEach(() => {
    config.googleMaps.apiKey = originalApiKey;
    vi.unstubAllGlobals();
  });

  it('returns traffic durations and distances in the requested stop order', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      routes: [{
        legs: [
          { duration: '300s', staticDuration: '240s', distanceMeters: 1200 },
          { duration: '600s', staticDuration: '540s', distanceMeters: 2400 },
        ],
      }],
    }), { status: 200 })));

    const service = new GoogleMapsService();
    const stops = [
      { latitude: 23.8, longitude: 90.4 },
      { latitude: 23.81, longitude: 90.41 },
      { latitude: 23.82, longitude: 90.42 },
    ];

    await expect(service.computeLegDurations(stops)).resolves.toEqual([
      { durationSeconds: 300, staticDurationSeconds: 240, distanceMeters: 1200 },
      { durationSeconds: 600, staticDurationSeconds: 540, distanceMeters: 2400 },
    ]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/directions/v2:computeRoutes'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-Goog-Api-Key': 'test-key' }),
      })
    );
  });

  it('rejects a response with a different number of legs than stops', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      routes: [{ legs: [] }],
    }), { status: 200 })));

    const service = new GoogleMapsService();
    await expect(service.computeLegDurations([
      { latitude: 23.8, longitude: 90.4 },
      { latitude: 23.81, longitude: 90.41 },
    ])).resolves.toBeNull();
    expect(service.isTrafficCheckAvailable()).toBe(false);
  });
});
