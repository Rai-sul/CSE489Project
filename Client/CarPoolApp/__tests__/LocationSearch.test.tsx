import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as ExpoLocation from 'expo-location';
import LocationSearch from '../components/LocationSearch';
import { mapsService } from '../services/maps.service';

jest.mock('../services/maps.service', () => ({
  mapsService: {
    suggestions: jest.fn(),
    placeLocation: jest.fn(),
    lookupAddress: jest.fn(),
  },
}));

const suggestions = mapsService.suggestions as jest.Mock;
const placeLocation = mapsService.placeLocation as jest.Mock;
const lookupAddress = mapsService.lookupAddress as jest.Mock;

const mirpur = { source: 'photon', placeId: 'photon-N-123-p23806900-p90368700', name: 'Mirpur 10', address: 'Dhaka, Bangladesh' };

function renderSearch(onSelectLocation = jest.fn(), type: 'pickup' | 'destination' = 'pickup') {
  const screen = render(
    <LocationSearch
      isOpen
      onClose={jest.fn()}
      onSelectLocation={onSelectLocation}
      placeholder="Search pickup location..."
      type={type}
    />
  );
  return { screen, onSelectLocation };
}

describe('LocationSearch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
    suggestions.mockImplementation(async () => ({
      suggestions: [mirpur],
      limited: false,
    }));
    placeLocation.mockResolvedValue({ latitude: 23.8069, longitude: 90.3687 });
  });

  afterEach(() => {
    // Geocoding goes through the server.
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('loads recent trips on open and waits for a query before searching', async () => {
    const { screen } = renderSearch();

    expect(screen.getByText('Start typing to search for a location')).toBeTruthy();
    await waitFor(() => expect(suggestions).toHaveBeenCalledWith(''));
    expect(suggestions).toHaveBeenCalledTimes(1);

    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'm');
    expect(suggestions).toHaveBeenCalledTimes(1);

    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mi');
    await waitFor(() => expect(suggestions).toHaveBeenCalledWith('mi', undefined));
  });

  it("searches through the server and keeps a suggestion's own name when picked", async () => {
    const { screen, onSelectLocation } = renderSearch();

    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mirpur');
    await waitFor(() => expect(screen.getByText('Mirpur 10')).toBeTruthy());
    expect(suggestions).toHaveBeenCalledWith('mirpur', undefined);

    fireEvent.press(screen.getByText('Mirpur 10'));

    await waitFor(() => expect(onSelectLocation).toHaveBeenCalledWith({
      name: 'Mirpur 10',
      address: 'Mirpur 10, Dhaka, Bangladesh',
      latitude: 23.8069,
      longitude: 90.3687,
    }));
    expect(placeLocation).toHaveBeenCalledWith('photon-N-123-p23806900-p90368700');
  });

  it('selects a destination place with its resolved coordinates', async () => {
    const { screen, onSelectLocation } = renderSearch(jest.fn(), 'destination');
    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mirpur');
    await waitFor(() => expect(screen.getByText('Mirpur 10')).toBeTruthy());

    fireEvent.press(screen.getByText('Mirpur 10'));

    await waitFor(() => expect(onSelectLocation).toHaveBeenCalledWith({
      name: 'Mirpur 10',
      address: 'Mirpur 10, Dhaka, Bangladesh',
      latitude: 23.8069,
      longitude: 90.3687,
    }));
  });

  it('shows a search failure instead of reporting no matching locations', async () => {
    suggestions.mockImplementation(async (query: string) => {
      if (query === 'mirpur') throw new Error('Network request failed');
      return { suggestions: [], limited: false };
    });
    const { screen } = renderSearch();

    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mirpur');

    await waitFor(() => expect(screen.getByText('Search failed. Please try again.')).toBeTruthy());
    expect(screen.queryByText('No locations found')).toBeNull();
  });

  it('does not pick a made-up spot when the place has no coordinates', async () => {
    placeLocation.mockResolvedValue(null);
    const { screen, onSelectLocation } = renderSearch();
    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mirpur');
    await waitFor(() => expect(screen.getByText('Mirpur 10')).toBeTruthy());

    fireEvent.press(screen.getByText('Mirpur 10'));

    await waitFor(() => expect(placeLocation).toHaveBeenCalled());
    expect(onSelectLocation).not.toHaveBeenCalled();
  });

  it('looks up the address of the current location through the server', async () => {
    (ExpoLocation.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (ExpoLocation.getCurrentPositionAsync as jest.Mock).mockResolvedValue({
      coords: { latitude: 23.7937, longitude: 90.4066 },
    });
    lookupAddress.mockResolvedValue({ name: 'Banani', address: 'Road 11, Banani, Dhaka' });
    const { screen, onSelectLocation } = renderSearch();

    fireEvent.press(screen.getByText('Use Current Location'));

    await waitFor(() => expect(onSelectLocation).toHaveBeenCalledWith({
      name: 'Banani',
      address: 'Road 11, Banani, Dhaka',
      latitude: 23.7937,
      longitude: 90.4066,
    }));
    expect(lookupAddress).toHaveBeenCalledWith(23.7937, 90.4066);
  });

  it('keeps manual pickup search available when GPS cannot get a fix', async () => {
    (ExpoLocation.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (ExpoLocation.getCurrentPositionAsync as jest.Mock).mockRejectedValue(
      new Error('Current location is unavailable')
    );
    const { screen, onSelectLocation } = renderSearch();

    fireEvent.press(screen.getByText('Use Current Location'));

    await waitFor(() => {
      expect(screen.getByText(
        'Current location unavailable. Search for a place or turn on device location services.'
      )).toBeTruthy();
    });
    expect(screen.getByPlaceholderText('Search pickup location...')).toBeTruthy();
    expect(onSelectLocation).not.toHaveBeenCalled();
    expect(lookupAddress).not.toHaveBeenCalled();
  });
});
