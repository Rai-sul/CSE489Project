import React from 'react';
import { render } from '@testing-library/react-native';
import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import DestinationMapView from '../components/DestinationMapView';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { appOwnership: 'standalone' },
}));

describe('DestinationMapView', () => {
  it('centers a fixed marker at the selected longitude/latitude without map gestures', () => {
    const screen = render(
      <DestinationMapView
        location={{ latitude: 23.7806, longitude: 90.407 }}
        style={{ height: 200 }}
      />
    );

    expect(Map).toHaveBeenCalledWith(expect.objectContaining({
      mapStyle: 'https://tiles.openfreemap.org/styles/liberty',
      attribution: true,
      dragPan: false,
      touchZoom: false,
      doubleTapZoom: false,
      touchRotate: false,
      touchPitch: false,
    }), undefined);
    expect(Marker).toHaveBeenCalledWith(expect.objectContaining({
      id: 'destination-marker',
      lngLat: [90.407, 23.7806],
    }), undefined);
  });

  it('shows pickup and destination points and fits both in the map view', () => {
    render(
      <DestinationMapView
        location={{ latitude: 23.8, longitude: 90.4 }}
        markers={[
          { id: 'pickup-marker', latitude: 23.8, longitude: 90.4, type: 'pickup' },
          { id: 'destination-marker', latitude: 23.81, longitude: 90.41, type: 'destination' },
        ]}
      />
    );

    expect(Camera).toHaveBeenCalledWith(expect.objectContaining({
      initialViewState: { center: [90.405, 23.805], zoom: 14 },
    }), undefined);
    expect(Marker).toHaveBeenCalledWith(expect.objectContaining({
      id: 'pickup-marker',
      lngLat: [90.4, 23.8],
    }), undefined);
    expect(Marker).toHaveBeenCalledWith(expect.objectContaining({
      id: 'destination-marker',
      lngLat: [90.41, 23.81],
    }), undefined);
  });
});
