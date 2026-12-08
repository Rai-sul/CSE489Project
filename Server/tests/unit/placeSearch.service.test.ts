import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/supabase', () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock('../../src/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { LocalPlace, PlaceSearchService, toLocalPlaces } from '../../src/services/placeSearch.service';

const home: LocalPlace = {
  source: 'recent',
  name: 'Home',
  address: 'House 5, Road 3, Gulshan 1, Dhaka',
  latitude: 23.78,
  longitude: 90.415,
};
const mall: LocalPlace = {
  source: 'recent',
  name: 'Bashundhara City',
  address: 'Bashundhara City, Panthapath, Dhaka',
  latitude: 23.7506,
  longitude: 90.3902,
};

function makeService(options: { local?: LocalPlace[] } = {}) {
  const photon = {
    autocomplete: vi.fn().mockResolvedValue([{ placeId: 'photon-W-123-p23800000-p90400000', name: 'Mirpur 10', address: 'Dhaka' }]),
    placeLocation: vi.fn().mockResolvedValue({ latitude: 23.8069, longitude: 90.3687 }),
    reverseGeocode: vi.fn().mockResolvedValue({ name: 'Banani', address: 'Road 11, Banani, Dhaka' }),
  };
  const service = new PlaceSearchService({
    localPlaces: async () => options.local ?? [home, mall],
    photon,
  });
  return { service, photon };
}

describe('PlaceSearchService.getSuggestions', () => {
  it('lists recent trips when nothing is typed', async () => {
    const { service, photon } = makeService();

    const result = await service.getSuggestions('user-1', '');

    expect(result).toEqual({ suggestions: [home, mall], limited: false });
    expect(photon.autocomplete).not.toHaveBeenCalled();
  });

  it('answers from recent trips before calling Photon', async () => {
    const { service, photon } = makeService();

    const result = await service.getSuggestions('user-1', 'gulshan');

    expect(result.suggestions).toEqual([home]);
    expect(photon.autocomplete).not.toHaveBeenCalled();
  });

  it('uses Photon for unmatched queries with at least three characters', async () => {
    const { service, photon } = makeService();
    const near = { latitude: 23.8, longitude: 90.4 };

    const result = await service.getSuggestions('user-1', 'mirpur', near);

    expect(photon.autocomplete).toHaveBeenCalledWith('mirpur', near);
    expect(result).toEqual({
      suggestions: [{
        source: 'photon',
        placeId: 'photon-W-123-p23800000-p90400000',
        name: 'Mirpur 10',
        address: 'Dhaka',
      }],
      limited: false,
    });
  });

  it('does not make a provider request for fewer than three characters', async () => {
    const { service, photon } = makeService();

    const result = await service.getSuggestions('user-1', 'mi');

    expect(result).toEqual({ suggestions: [], limited: false });
    expect(photon.autocomplete).not.toHaveBeenCalled();
  });

  it('returns no suggestions when Photon fails', async () => {
    const { service, photon } = makeService();
    photon.autocomplete.mockRejectedValue(new Error('Photon unavailable'));

    await expect(service.getSuggestions('user-1', 'mirpur')).resolves.toEqual({
      suggestions: [],
      limited: false,
    });
  });
});

describe('PlaceSearchService.getPlaceLocation', () => {
  it('resolves a Photon place id to coordinates', async () => {
    const { service, photon } = makeService();

    const result = await service.getPlaceLocation('user-1', 'photon-W-123-p23800000-p90400000');

    expect(photon.placeLocation).toHaveBeenCalledWith('photon-W-123-p23800000-p90400000');
    expect(result).toEqual({ location: { latitude: 23.8069, longitude: 90.3687 }, limited: false });
  });
});

describe('PlaceSearchService.lookupAddress', () => {
  it('uses a recent trip within a short walk instead of Photon', async () => {
    const { service, photon } = makeService();

    const result = await service.lookupAddress('user-1', { latitude: 23.78025, longitude: 90.41515 });

    expect(result).toEqual({ address: { name: 'Home', address: home.address }, source: 'recent', limited: false });
    expect(photon.reverseGeocode).not.toHaveBeenCalled();
  });

  it('uses Photon reverse geocoding when no recent trip is nearby', async () => {
    const { service, photon } = makeService();
    const point = { latitude: 23.7937, longitude: 90.4066 };

    const result = await service.lookupAddress('user-1', point);

    expect(photon.reverseGeocode).toHaveBeenCalledWith(point);
    expect(result).toEqual({
      address: { name: 'Banani', address: 'Road 11, Banani, Dhaka' },
      source: 'photon',
      limited: false,
    });
  });
});

describe('toLocalPlaces', () => {
  it('returns distinct recent trip places, newest first', () => {
    const places = toLocalPlaces([
      {
        pickup_address: 'House 5, Road 3, Gulshan 1, Dhaka', pickup_lat: 23.78, pickup_lng: 90.415,
        dropoff_address: 'Bashundhara City, Panthapath, Dhaka', dropoff_lat: 23.7506, dropoff_lng: 90.3902,
      },
      {
        pickup_address: 'Current location', pickup_lat: 23.81, pickup_lng: 90.41,
        dropoff_address: 'bashundhara city, panthapath, dhaka', dropoff_lat: 23.7506, dropoff_lng: 90.3902,
      },
      {
        pickup_address: null, pickup_lat: 23.8, pickup_lng: 90.4,
        dropoff_address: 'Mirpur 10, Dhaka', dropoff_lat: '23.8069', dropoff_lng: '90.3687',
      },
    ]);

    expect(places).toEqual([
      { source: 'recent', name: 'Bashundhara City', address: 'Bashundhara City, Panthapath, Dhaka', latitude: 23.7506, longitude: 90.3902 },
      { source: 'recent', name: 'House 5', address: 'House 5, Road 3, Gulshan 1, Dhaka', latitude: 23.78, longitude: 90.415 },
      { source: 'recent', name: 'Mirpur 10', address: 'Mirpur 10, Dhaka', latitude: 23.8069, longitude: 90.3687 },
    ]);
  });

  it('keeps at most five recent places', () => {
    const rides = Array.from({ length: 8 }, (_, i) => ({
      pickup_address: null, pickup_lat: 0, pickup_lng: 0,
      dropoff_address: `Place ${i}, Dhaka`, dropoff_lat: 23 + i / 100, dropoff_lng: 90,
    }));

    expect(toLocalPlaces(rides)).toHaveLength(5);
  });
});
