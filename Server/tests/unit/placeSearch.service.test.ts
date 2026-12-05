import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('../../src/services/googlePlaces.service', () => ({
  googlePlacesService: {
    reverseGeocode: vi.fn().mockResolvedValue({ name: 'Banani', address: 'Road 11, Banani, Dhaka' }),
  },
}));

import { PlaceSearchService } from '../../src/services/placeSearch.service';
import { MapsQuota } from '../../src/services/mapsQuota.service';
import { googlePlacesService } from '../../src/services/googlePlaces.service';

beforeEach(() => {
  vi.mocked(googlePlacesService.reverseGeocode).mockClear();
});

function makeService(options: { perUser?: number; total?: number } = {}) {
  const photon = {
    autocomplete: vi.fn().mockResolvedValue([{
      placeId: 'photon:N:123:90.3687,23.8069',
      name: 'Mirpur 10',
      address: 'Mirpur 10, Dhaka',
    }]),
    placeLocation: vi.fn().mockResolvedValue({ latitude: 23.8069, longitude: 90.3687 }),
  };
  const quota = new MapsQuota(() => ({ perUser: options.perUser ?? 10, total: options.total ?? 100 }));
  const service = new PlaceSearchService({ photon, quota });
  return { service, photon };
}

describe('PlaceSearchService.getSuggestions', () => {
  it('uses Photon for typed search and ranks near the rider', async () => {
    const { service, photon } = makeService();
    const near = { latitude: 23.8, longitude: 90.4 };

    const result = await service.getSuggestions('user-1', '  mirpur  ', near);

    expect(photon.autocomplete).toHaveBeenCalledWith('mirpur', near);
    expect(result).toEqual({
      suggestions: [{
        source: 'photon',
        placeId: 'photon:N:123:90.3687,23.8069',
        name: 'Mirpur 10',
        address: 'Mirpur 10, Dhaka',
      }],
      limited: false,
    });
  });

  it('does not ask Photon for fewer than 3 characters', async () => {
    const { service, photon } = makeService();

    const result = await service.getSuggestions('user-1', 'mi');

    expect(result).toEqual({ suggestions: [], limited: false });
    expect(photon.autocomplete).not.toHaveBeenCalled();
  });

  it('does not apply the Google daily budget to Photon searches', async () => {
    const { service, photon } = makeService({ perUser: 0 });

    const result = await service.getSuggestions('user-1', 'mirpur');

    expect(result.limited).toBe(false);
    expect(photon.autocomplete).toHaveBeenCalledTimes(1);
  });

  it('surfaces sanitized Photon autocomplete failures', async () => {
    const { service, photon } = makeService();
    const error = new Error('Destination search is temporarily unavailable.');
    photon.autocomplete.mockRejectedValue(error);

    await expect(service.getSuggestions('user-1', 'mirpur')).rejects.toThrow(error);
  });
});

describe('PlaceSearchService.getPlaceLocation', () => {
  it('returns coordinates for a Photon suggestion', async () => {
    const { service, photon } = makeService();
    const placeId = 'photon:N:123:90.3687,23.8069';

    const result = await service.getPlaceLocation('user-1', placeId);

    expect(photon.placeLocation).toHaveBeenCalledWith(placeId);
    expect(result).toEqual({ location: { latitude: 23.8069, longitude: 90.3687 }, limited: false });
  });

  it('does not apply the Google daily budget to Photon coordinates', async () => {
    const { service, photon } = makeService({ perUser: 0 });

    const result = await service.getPlaceLocation('user-1', 'photon:N:123:90.3687,23.8069');

    expect(result).toEqual({ location: { latitude: 23.8069, longitude: 90.3687 }, limited: false });
    expect(photon.placeLocation).toHaveBeenCalledTimes(1);
  });
});

describe('PlaceSearchService.lookupAddress', () => {
  it('reverse geocodes the selected GPS coordinates', async () => {
    const { service } = makeService();
    const point = { latitude: 23.7937, longitude: 90.4066 };

    const result = await service.lookupAddress('user-1', point);

    expect(googlePlacesService.reverseGeocode).toHaveBeenCalledWith(point);
    expect(result).toEqual({
      address: { name: 'Banani', address: 'Road 11, Banani, Dhaka' },
      limited: false,
    });
  });

  it('returns no address once the daily cap is used', async () => {
    const { service } = makeService({ perUser: 0 });

    const result = await service.lookupAddress('user-1', { latitude: 23.7937, longitude: 90.4066 });

    expect(result).toEqual({ address: null, limited: true });
    expect(googlePlacesService.reverseGeocode).not.toHaveBeenCalled();
  });
});
