import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Constants from 'expo-constants';
import StaticMapView, { type MapMarkerPoint } from './StaticMapView';

type LatLng = { latitude: number; longitude: number };
type MapLibreExports = typeof import('@maplibre/maplibre-react-native');

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const isExpoGo = Constants.appOwnership === 'expo';

let mapLibre: MapLibreExports | null = null;
if (!isExpoGo) {
  try {
    // Load only in development/production builds; Expo Go has no MapLibre native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mapLibre = require('@maplibre/maplibre-react-native') as MapLibreExports;
  } catch (error) {
    console.warn('MapLibre native module is unavailable:', error);
  }
}

type DestinationMapViewProps = {
  location: LatLng;
  markers?: MapMarkerPoint[];
  style?: StyleProp<ViewStyle>;
};

function getCamera(location: LatLng, markers?: MapMarkerPoint[]) {
  if (!markers?.length) {
    return { center: [location.longitude, location.latitude] as [number, number], zoom: 15 };
  }

  const latitudes = markers.map(marker => marker.latitude);
  const longitudes = markers.map(marker => marker.longitude);
  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);
  const latitude = (minLatitude + maxLatitude) / 2;
  const longitude = (minLongitude + maxLongitude) / 2;
  const span = Math.max(
    maxLatitude - minLatitude,
    (maxLongitude - minLongitude) * Math.cos(latitude * Math.PI / 180)
  );
  const zoom = span < 0.0001
    ? 15
    : Math.max(3, Math.min(15, Math.floor(Math.log2(360 / span) - 1)));

  return { center: [longitude, latitude] as [number, number], zoom };
}

export default function DestinationMapView({ location, markers, style }: DestinationMapViewProps) {
  if (!mapLibre) {
    const camera = getCamera(location, markers);
    return (
      <StaticMapView
        location={{ latitude: camera.center[1], longitude: camera.center[0] }}
        markers={markers}
        zoom={camera.zoom}
        style={style}
      />
    );
  }

  const { Camera, Map, Marker } = mapLibre;
  const camera = getCamera(location, markers);
  const visibleMarkers = markers ?? [{ id: 'destination-marker', ...location, type: 'destination' as const }];

  return (
    <View style={[styles.container, style]}>
      <Map
        key={`${camera.center[0]},${camera.center[1]},${camera.zoom}`}
        testID="destination-map"
        style={StyleSheet.absoluteFill}
        mapStyle={MAP_STYLE_URL}
        attribution
        dragPan={false}
        touchZoom={false}
        doubleTapZoom={false}
        touchRotate={false}
        touchPitch={false}
      >
        <Camera initialViewState={camera} />
        {visibleMarkers.map(marker => (
          <Marker
            key={marker.id}
            id={marker.id}
            testID={marker.id}
            lngLat={[marker.longitude, marker.latitude]}
          >
            <View style={[styles.marker, marker.type === 'pickup' ? styles.pickupMarker : styles.destinationMarker]}>
              <View style={styles.markerCenter} />
            </View>
          </Marker>
        ))}
      </Map>
      <Text pointerEvents="none" style={styles.attribution}>
        © OpenStreetMap contributors | OpenFreeMap
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  marker: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#ffffff',
    elevation: 4,
  },
  pickupMarker: {
    backgroundColor: '#2563eb',
  },
  destinationMarker: {
    backgroundColor: '#ef4444',
  },
  markerCenter: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ffffff',
  },
  attribution: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    color: '#374151',
    fontSize: 10,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
});
