import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockConfig = vi.hoisted(() => ({ googleMaps: { apiKey: 'fake-server-key' } }));
vi.mock('../../src/config/env', () => ({ config: mockConfig }));
vi.mock('../../src/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { GooglePlacesService } from '../../src/services/googlePlaces.service';

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) };
}

describe('GooglePlacesService (GPS pickup reverse geocoding only)', () => {
  let service: GooglePlacesService;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockConfig.googleMaps.apiKey = 'fake-server-key';
    service = new GooglePlacesService();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('reverseGeocode', () => {
    it('turns the first geocoder result into a short name and the full address', async () => {
      fetchMock.mockResolvedValue(jsonResponse({
        status: 'OK',
        results: [{
          formatted_address: 'Road 11, Banani, Dhaka 1213, Bangladesh',
          address_components: [
            { long_name: 'Road 11', types: ['route'] },
            { long_name: 'Banani', types: ['sublocality_level_1', 'sublocality'] },
          ],
        }],
      }));

      const found = await service.reverseGeocode({ latitude: 23.7937, longitude: 90.4066 });

      expect(found).toEqual({ name: 'Banani', address: 'Road 11, Banani, Dhaka 1213, Bangladesh' });
      const [url] = fetchMock.mock.calls[0];
      expect(url).toContain('https://maps.googleapis.com/maps/api/geocode/json?latlng=23.7937,90.4066');
    });

    it('returns null when Google finds no address', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ status: 'ZERO_RESULTS', results: [] }));

      expect(await service.reverseGeocode({ latitude: 0, longitude: 0 })).toBeNull();
    });
  });
});
