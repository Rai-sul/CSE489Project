import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import * as ExpoLocation from 'expo-location';
import LandingPage from '../components/LandingPage';
import { mapsService } from '../services/maps.service';

jest.mock('react-native-safe-area-context', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react-native-safe-area-context/jest/mock').default
);

jest.mock('../services/maps.service', () => ({
  mapsService: { lookupAddress: jest.fn() },
}));

const mockDestinationSearchProps: any[] = [];
jest.mock('../components/DestinationSearch', () => ({
  __esModule: true,
  default: function MockDestinationSearch(props: any) {
    mockDestinationSearchProps.push(props);
    return null;
  },
}));

const mockLocationSearchProps: any[] = [];
jest.mock('../components/LocationSearch', () => ({
  __esModule: true,
  default: function MockLocationSearch(props: any) {
    mockLocationSearchProps.push(props);
    return null;
  },
}));

const mockMapProps: any[] = [];
jest.mock('../components/OpenStreetMapView', () => ({
  __esModule: true,
  default: function MockOpenStreetMapView(props: any) {
    mockMapProps.push(props);
    return null;
  },
}));

const gps = { latitude: 23.8101, longitude: 90.4122 };
const destination = { name: 'Office', address: 'Gulshan 2, Dhaka', latitude: 23.7925, longitude: 90.4078 };
const manualPickup = { name: 'Home', address: 'Mirpur, Dhaka', latitude: 23.8069, longitude: 90.3687 };

function renderLanding(overrides: { onPickupSelect?: jest.Mock; onDestinationSelect?: jest.Mock } = {}) {
  const onPickupSelect = overrides.onPickupSelect ?? jest.fn();
  const onDestinationSelect = overrides.onDestinationSelect ?? jest.fn();
  const screen = render(
    <LandingPage
      userProfile={null}
      onDestinationSelect={onDestinationSelect}
      onPickupSelect={onPickupSelect}
      onProfileClick={jest.fn()}
    />
  );
  return { screen, onPickupSelect, onDestinationSelect };
}

describe('LandingPage pickup', () => {
  beforeEach(() => {
    mockMapProps.length = 0;
    mockDestinationSearchProps.length = 0;
    mockLocationSearchProps.length = 0;
    global.fetch = jest.fn();
    (mapsService.lookupAddress as jest.Mock).mockReset();
    (ExpoLocation.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (ExpoLocation.getCurrentPositionAsync as jest.Mock).mockResolvedValue({ coords: gps });
  });
  it('uses GPS without looking up the address when the app opens', async () => {
    const { screen } = renderLanding();

    await waitFor(() => expect(screen.getByText(/current location/i)).toBeTruthy());

    expect(mapsService.lookupAddress).not.toHaveBeenCalled();
  });

  it('looks up the address once when the rider picks a destination, then passes the pickup on', async () => {
    (mapsService.lookupAddress as jest.Mock).mockResolvedValue({
      name: 'Banani 11',
      address: 'Road 11, Banani, Dhaka',
    });
    const { screen, onPickupSelect, onDestinationSelect } = renderLanding();
    await waitFor(() => expect(screen.getByText(/current location/i)).toBeTruthy());

    await act(async () => {
      await mockDestinationSearchProps[mockDestinationSearchProps.length - 1].onSelectDestination(destination);
    });

    expect(mapsService.lookupAddress).toHaveBeenCalledTimes(1);
    expect(mapsService.lookupAddress).toHaveBeenCalledWith(gps.latitude, gps.longitude);
    expect(onPickupSelect).toHaveBeenCalledWith({
      name: 'Banani 11',
      address: 'Road 11, Banani, Dhaka',
      latitude: gps.latitude,
      longitude: gps.longitude,
    });
    expect(onDestinationSelect).toHaveBeenCalledWith(destination);
    expect(onPickupSelect.mock.invocationCallOrder[0]).toBeLessThan(
      onDestinationSelect.mock.invocationCallOrder[0]
    );
    expect(mockMapProps[mockMapProps.length - 1].pickupLocation).toEqual(gps);
    expect(mockMapProps[mockMapProps.length - 1].dropoffLocation).toEqual({
      latitude: destination.latitude,
      longitude: destination.longitude,
    });
  });

  it('still passes the GPS pickup on when the lookup fails', async () => {
    (mapsService.lookupAddress as jest.Mock).mockResolvedValue(null);
    const { screen, onPickupSelect, onDestinationSelect } = renderLanding();
    await waitFor(() => expect(screen.getByText(/current location/i)).toBeTruthy());

    await act(async () => {
      await mockDestinationSearchProps[mockDestinationSearchProps.length - 1].onSelectDestination(destination);
    });

    expect(onPickupSelect).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: gps.latitude, longitude: gps.longitude })
    );
    expect(onDestinationSelect).toHaveBeenCalledWith(destination);
  });

  it('requires a manual pickup when GPS is unavailable, then continues with the chosen destination', async () => {
    (ExpoLocation.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied' });
    const { screen, onPickupSelect, onDestinationSelect } = renderLanding();
    await waitFor(() => expect(ExpoLocation.requestForegroundPermissionsAsync).toHaveBeenCalled());
    expect(screen.getByText('Current location unavailable. Select a pickup manually.')).toBeTruthy();

    await act(async () => {
      await mockDestinationSearchProps[mockDestinationSearchProps.length - 1].onSelectDestination(destination);
    });

    expect(mapsService.lookupAddress).not.toHaveBeenCalled();
    expect(onDestinationSelect).not.toHaveBeenCalled();
    expect(mockLocationSearchProps[mockLocationSearchProps.length - 1].isOpen).toBe(true);

    await act(async () => {
      mockLocationSearchProps[mockLocationSearchProps.length - 1].onSelectLocation(manualPickup);
    });

    expect(onPickupSelect).toHaveBeenCalledWith(manualPickup);
    expect(onDestinationSelect).toHaveBeenCalledWith(destination);
  });

  it('passes the same pin object to the map on every render', async () => {
    const { screen } = renderLanding();
    await waitFor(() => expect(screen.getByText(/current location/i)).toBeTruthy());
    const first = mockMapProps[mockMapProps.length - 1];

    screen.rerender(
      <LandingPage
        userProfile={null}
        onDestinationSelect={jest.fn()}
        onPickupSelect={jest.fn()}
        onProfileClick={jest.fn()}
      />
    );
    await act(async () => {});

    const latest = mockMapProps[mockMapProps.length - 1];
    expect(latest.center).toEqual({ latitude: gps.latitude, longitude: gps.longitude });
    expect(latest.center).toBe(first.center);
  });
});
