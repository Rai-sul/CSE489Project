import { mapsService } from '../services/maps.service';
import { apiClient } from '../utils/apiClient';

jest.mock('../utils/apiClient', () => ({
  apiClient: { get: jest.fn() },
}));

const get = apiClient.get as jest.Mock;

describe('mapsService (rider app → server, never Google)', () => {
  beforeEach(() => {
    get.mockReset();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('searches places through the server', async () => {
    const data = {
      suggestions: [{ source: 'photon', placeId: 'photon-N-123-p23790000-p90400000', name: 'Banani 11', address: 'Dhaka' }],
      limited: false,
    };
    get.mockResolvedValue({ success: true, data });

    const result = await mapsService.suggestions('banani', { latitude: 23.8, longitude: 90.4 });

    expect(get).toHaveBeenCalledWith('/maps/suggestions', { q: 'banani', lat: '23.8', lng: '90.4' });
    expect(result).toEqual(data);
  });

  it('leaves out the location when it is unknown', async () => {
    get.mockResolvedValue({ success: true, data: { suggestions: [], limited: false } });

    await mapsService.suggestions('');

    expect(get).toHaveBeenCalledWith('/maps/suggestions', { q: '' });
  });

  it("gets a suggestion's coordinates from the server", async () => {
    get.mockResolvedValue({ success: true, data: { location: { latitude: 23.79, longitude: 90.4 }, limited: false } });

    const location = await mapsService.placeLocation('photon-N-123-p23790000-p90400000');

    expect(get).toHaveBeenCalledWith('/maps/places/photon-N-123-p23790000-p90400000/location');
    expect(location).toEqual({ latitude: 23.79, longitude: 90.4 });
  });

  it('looks up an address through the server', async () => {
    get.mockResolvedValue({
      success: true,
      data: { address: { name: 'Banani', address: 'Road 11, Banani, Dhaka' }, source: 'photon', limited: false },
    });

    const found = await mapsService.lookupAddress(23.7937, 90.4066);

    expect(get).toHaveBeenCalledWith('/maps/address', { lat: '23.7937', lng: '90.4066' });
    expect(found).toEqual({ name: 'Banani', address: 'Road 11, Banani, Dhaka' });
  });

  it('gives no address, instead of failing, when the lookup request fails', async () => {
    get.mockRejectedValue(new Error('Network request failed'));

    expect(await mapsService.lookupAddress(23.7937, 90.4066)).toBeNull();
  });

  it('stops waiting for a slow address lookup after a few seconds', async () => {
    jest.useFakeTimers();
    try {
      get.mockReturnValue(new Promise(() => {}));

      const pending = mapsService.lookupAddress(23.7937, 90.4066);
      jest.advanceTimersByTime(4000);

      await expect(pending).resolves.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
