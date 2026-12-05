import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const StaticMapView = require('../components/StaticMapView').default;

describe('StaticMapView (Expo Go)', () => {
  it('renders OpenStreetMap tiles and a marker at the selected location', () => {
    const screen = render(
      <StaticMapView location={{ latitude: 23.7806, longitude: 90.407 }} />
    );

    fireEvent(screen.getByTestId('static-map-container'), 'layout', {
      nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } },
    });

    const tiles = screen.getAllByTestId('map-tile');
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles[0].props.source.uri).toMatch(/^https:\/\/tile\.openstreetmap\.org\/15\/\d+\/\d+\.png$/);
    expect(screen.getByTestId('map-marker-destination-marker')).toBeTruthy();
    expect(screen.getByText('© OpenStreetMap contributors')).toBeTruthy();
  });

  it('renders separate pickup and destination points', () => {
    const screen = render(
      <StaticMapView
        location={{ latitude: 23.8, longitude: 90.4 }}
        markers={[
          { id: 'pickup', latitude: 23.8, longitude: 90.4, type: 'pickup' },
          { id: 'destination', latitude: 23.81, longitude: 90.41, type: 'destination' },
        ]}
        style={{ height: 240 }}
      />
    );
    fireEvent(screen.getByTestId('static-map-container'), 'layout', {
      nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } },
    });

    expect(screen.getByTestId('map-marker-pickup')).toBeTruthy();
    expect(screen.getByTestId('map-marker-destination')).toBeTruthy();
  });

  it('does not offer Google Maps requests', () => {
    const screen = render(
      <StaticMapView location={{ latitude: 23.8103, longitude: 90.4125 }} />
    );
    expect(screen.queryByText(/Google Maps/i)).toBeNull();
  });

  it('does not request tiles for invalid latitude rows outside the world map', () => {
    const screen = render(
      <StaticMapView location={{ latitude: 90, longitude: 90 }} />
    );
    fireEvent(screen.getByTestId('static-map-container'), 'layout', {
      nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } },
    });

    expect(screen.getAllByTestId('map-tile').every(tile => {
      const uri = tile.props.source.uri as string;
      const y = Number(uri.split('/').at(-1)?.replace('.png', ''));
      return y >= 0 && y < 2 ** 15;
    })).toBe(true);
  });
});
