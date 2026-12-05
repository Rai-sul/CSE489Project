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

const mirpur = { source: 'photon', placeId: 'photon:N:123:90.3687,23.8069', name: 'Mirpur 10', address: 'Dhaka, Bangladesh' };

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
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = 'fake-key-for-tests';
    suggestions.mockImplementation(async () => ({
      suggestions: [mirpur],
      limited: false,
    }));
    placeLocation.mockResolvedValue({ latitude: 23.8069, longitude: 90.3687 });
  });

  afterEach(() => {
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    // Every Google call goes through the server now.
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('does not request search results until the rider enters a query', () => {
    const { screen } = renderSearch();

    expect(screen.getByText('Search for a place or use your current location')).toBeTruthy();
    expect(suggestions).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mi');
    expect(screen.getByText('Enter at least 3 characters to search')).toBeTruthy();
    expect(suggestions).not.toHaveBeenCalled();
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
    expect(placeLocation).toHaveBeenCalledWith('photon:N:123:90.3687,23.8069');
  });

  it('shows a fixed-coordinate map and waits for destination confirmation', async () => {
    const { screen, onSelectLocation } = renderSearch(jest.fn(), 'destination');
    fireEvent.changeText(screen.getByPlaceholderText('Search pickup location...'), 'mirpur');
    await waitFor(() => expect(screen.getByText('Mirpur 10')).toBeTruthy());

    fireEvent.press(screen.getByText('Mirpur 10'));

    await waitFor(() => expect(screen.getByText('Confirm Mirpur 10')).toBeTruthy());
    expect(screen.getByText('Confirm destination')).toBeTruthy();
    expect(onSelectLocation).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Confirm destination'));

    await waitFor(() => expect(onSelectLocation).toHaveBeenCalledWith({
      name: 'Mirpur 10',
      address: 'Mirpur 10, Dhaka, Bangladesh',
      latitude: 23.8069,
      longitude: 90.3687,
    }));
  });

  it('shows a search failure instead of reporting no matching locations', async () => {
    suggestions.mockRejectedValueOnce(new Error('Network request failed'));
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
});
