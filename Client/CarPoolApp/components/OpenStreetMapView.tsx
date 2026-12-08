import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Constants from 'expo-constants';
import StaticMapView, { type MapMarkerPoint } from './StaticMapView';

type LatLng = { latitude: number; longitude: number };
type MapLibreExports = typeof import('@maplibre/maplibre-react-native');

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const isExpoGo = Constants.appOwnership === 'expo';
const DEFAULT_LOCATION = { latitude: 23.8103, longitude: 90.4125 };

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

type OpenStreetMapViewProps = {
  location?: LatLng;
  center?: LatLng;
  markers?: MapMarkerPoint[];
  pickupLocation?: LatLng;
  dropoffLocation?: LatLng;
  driverLocation?: LatLng;
  style?: StyleProp<ViewStyle>;
  zoom?: number;
  children?: React.ReactNode;
};

function getCamera(location: LatLng, markers: MapMarkerPoint[]) {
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

function mergeMarkers(
  markers: MapMarkerPoint[],
  pickupLocation?: LatLng,
  dropoffLocation?: LatLng,
  driverLocation?: LatLng
): MapMarkerPoint[] {
  const result = [...markers];
  const addIfMissing = (marker: MapMarkerPoint) => {
    if (!result.some(point => point.latitude === marker.latitude && point.longitude === marker.longitude)) {
      result.push(marker);
    }
  };

  if (pickupLocation) addIfMissing({ id: 'pickup-marker', ...pickupLocation, type: 'pickup' });
  if (dropoffLocation) addIfMissing({ id: 'destination-marker', ...dropoffLocation, type: 'destination' });
  if (driverLocation) result.push({ id: 'driver-marker', ...driverLocation, type: 'driver' });
  return result;
}

function markerColor(marker: MapMarkerPoint): string {
  if (marker.done) return '#9ca3af';
  switch (marker.type) {
    case 'pickup': return '#22c55e';
    case 'destination': return '#ef4444';
    case 'driver': return '#3b82f6';
    case 'pool': return '#8b5cf6';
    default: return '#f59e0b';
  }
}

export default function OpenStreetMapView({
  location,
  center,
  markers = [],
  pickupLocation,
  dropoffLocation,
  driverLocation,
  style,
  zoom,
  children,
}: OpenStreetMapViewProps) {
  const mapCenter = center ?? location ?? DEFAULT_LOCATION;
  const visibleMarkers = mergeMarkers(markers, pickupLocation, dropoffLocation, driverLocation);
  if (!visibleMarkers.length) {
    visibleMarkers.push({ id: 'destination-marker', ...mapCenter, type: 'destination' });
  }
  const camera = getCamera(mapCenter, visibleMarkers);
  if (zoom !== undefined && visibleMarkers.length <= 1) camera.zoom = zoom;

  if (!mapLibre) {
    return (
      <StaticMapView
        location={mapCenter}
        markers={visibleMarkers}
        zoom={camera.zoom}
        style={style}
      >
        {children}
      </StaticMapView>
    );
  }

  const { Camera, Map, Marker } = mapLibre;

  return (
    <View style={[styles.container, style]}>
      <Map
        key={`${camera.center[0]},${camera.center[1]},${camera.zoom}`}
        testID="destination-map"
        style={StyleSheet.absoluteFill}
        mapStyle={MAP_STYLE_URL}
        attribution
      >
        <Camera initialViewState={camera} />
        {visibleMarkers.map(marker => (
          <Marker
            key={marker.id}
            id={marker.id}
            testID={marker.id}
            lngLat={[marker.longitude, marker.latitude]}
          >
            <View style={[styles.marker, { backgroundColor: markerColor(marker) }]}>
              <Text style={styles.markerLabel}>{marker.label ?? ''}</Text>
            </View>
          </Marker>
        ))}
      </Map>
      <Text pointerEvents="none" style={styles.attribution}>
        © OpenStreetMap contributors | OpenFreeMap
      </Text>
      {children}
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
  markerLabel: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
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
