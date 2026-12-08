import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotonService } from '../../src/services/photon.service';

vi.mock('../../src/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const photonFeature = {
  geometry: { type: 'Point', coordinates: [90.3687, 23.8069] },
  properties: {
    osm_id: 123,
    osm_type: 'N',
    name: 'Mirpur 10',
    city: 'Dhaka',
    state: 'Dhaka Division',
    country: 'Bangladesh',
    countrycode: 'BD',
  },
};

describe('PhotonService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restricts results to Bangladesh and normalizes GeoJSON longitude/latitude', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ features: [photonFeature] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = new PhotonService();

    const results = await service.autocomplete('Mirpur 10', { latitude: 23.81, longitude: 90.41 });

    const requestedUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(requestedUrl.searchParams.get('bbox')).toBe('88.0,20.5,92.8,26.8');
    expect(requestedUrl.searchParams.get('lat')).toBe('23.81');
    expect(requestedUrl.searchParams.get('lon')).toBe('90.41');
    expect(results).toEqual([{
      placeId: 'photon-N-123-p23806900-p90368700',
      name: 'Mirpur 10',
      address: 'Mirpur 10, Dhaka, Dhaka Division, Bangladesh',
    }]);

    await expect(service.placeLocation(results[0].placeId)).resolves.toEqual({
      latitude: 23.8069,
      longitude: 90.3687,
    });
  });

  it('omits invalid location bias and filters out features outside Bangladesh', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [{
          ...photonFeature,
          properties: { ...photonFeature.properties, countrycode: 'in' },
        }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = new PhotonService();

    expect(await service.autocomplete('Mirpur', { latitude: 100, longitude: 90 })).toEqual([]);
    const requestedUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(requestedUrl.searchParams.has('lat')).toBe(false);
    expect(requestedUrl.searchParams.has('lon')).toBe(false);
  });

  it('rejects malformed or out-of-range place coordinates', async () => {
    const service = new PhotonService();

    await expect(service.placeLocation('google:place')).resolves.toBeNull();
    await expect(service.placeLocation('photon-N-123-p23800000-p181000000')).resolves.toBeNull();
    await expect(service.placeLocation('photon-N-123-p23800000-p90400000')).resolves.toEqual({
      latitude: 23.8,
      longitude: 90.4,
    });
  });

  it('returns a safe error when Photon fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('provider secret detail')));
    const service = new PhotonService();

    await expect(service.autocomplete('Mirpur')).rejects.toThrow(
      'Destination search is temporarily unavailable.'
    );
  });
});
