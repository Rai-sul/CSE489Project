import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

type LatLng = { latitude: number; longitude: number };

export type MapMarkerPoint = LatLng & {
  id: string;
  type: 'pickup' | 'destination';
};

type StaticMapViewProps = {
  location: LatLng;
  markers?: MapMarkerPoint[];
  zoom?: number;
  style?: StyleProp<ViewStyle>;
};

type MapTile = {
  key: string;
  uri: string;
  left: number;
  top: number;
};

const TILE_SIZE = 256;
const ZOOM = 15;
const MAX_MERCATOR_LATITUDE = 85.05112878;
const TILE_URL = 'https://tile.openstreetmap.org';

function getTiles(latitude: number, longitude: number, zoom: number, width: number, height: number): MapTile[] {
  if (width <= 0 || height <= 0) return [];

  const clampedLatitude = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, latitude));
  const clampedLongitude = Math.max(-180, Math.min(180, longitude));
  const worldSize = TILE_SIZE * 2 ** zoom;
  const latitudeRadians = clampedLatitude * Math.PI / 180;
  const centerX = ((clampedLongitude + 180) / 360) * worldSize;
  const centerY = (
    (1 - Math.log(Math.tan(latitudeRadians) + 1 / Math.cos(latitudeRadians)) / Math.PI) / 2
  ) * worldSize;

  const firstTileX = Math.floor((centerX - width / 2) / TILE_SIZE);
  const lastTileX = Math.floor((centerX + width / 2) / TILE_SIZE);
  const firstTileY = Math.floor((centerY - height / 2) / TILE_SIZE);
  const lastTileY = Math.floor((centerY + height / 2) / TILE_SIZE);
  const tileCount = 2 ** zoom;
  const tiles: MapTile[] = [];

  for (let tileY = firstTileY; tileY <= lastTileY; tileY += 1) {
    if (tileY < 0 || tileY >= tileCount) continue;

    for (let tileX = firstTileX; tileX <= lastTileX; tileX += 1) {
      const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}/${tileX}/${tileY}`,
        uri: `${TILE_URL}/${zoom}/${wrappedX}/${tileY}.png`,
        left: width / 2 + tileX * TILE_SIZE - centerX,
        top: height / 2 + tileY * TILE_SIZE - centerY,
      });
    }
  }

  return tiles;
}

function markerPosition(marker: MapMarkerPoint, center: LatLng, zoom: number, width: number, height: number) {
  const worldSize = TILE_SIZE * 2 ** zoom;
  const centerLatitude = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, center.latitude));
  const markerLatitude = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, marker.latitude));
  const centerX = ((Math.max(-180, Math.min(180, center.longitude)) + 180) / 360) * worldSize;
  const markerX = ((Math.max(-180, Math.min(180, marker.longitude)) + 180) / 360) * worldSize;
  const centerRadians = centerLatitude * Math.PI / 180;
  const markerRadians = markerLatitude * Math.PI / 180;
  const centerY = (
    (1 - Math.log(Math.tan(centerRadians) + 1 / Math.cos(centerRadians)) / Math.PI) / 2
  ) * worldSize;
  const markerY = (
    (1 - Math.log(Math.tan(markerRadians) + 1 / Math.cos(markerRadians)) / Math.PI) / 2
  ) * worldSize;
  let deltaX = markerX - centerX;
  if (deltaX > worldSize / 2) deltaX -= worldSize;
  if (deltaX < -worldSize / 2) deltaX += worldSize;

  return {
    left: width / 2 + deltaX - 14,
    top: height / 2 + markerY - centerY - 14,
  };
}

export default function StaticMapView({
  location,
  markers,
  zoom = ZOOM,
  style,
}: StaticMapViewProps) {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [tileLoadFailed, setTileLoadFailed] = useState(false);
  const tiles = useMemo(
    () => getTiles(location.latitude, location.longitude, zoom, dimensions.width, dimensions.height),
    [location.latitude, location.longitude, zoom, dimensions.width, dimensions.height]
  );
  const visibleMarkers = markers ?? [{ id: 'destination-marker', ...location, type: 'destination' as const }];

  useEffect(() => {
    setTileLoadFailed(false);
  }, [location.latitude, location.longitude]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setDimensions(current => current.width === width && current.height === height
      ? current
      : { width, height });
  };

  return (
    <View
      testID="static-map-container"
      accessibilityLabel="Map preview"
      style={[styles.container, style]}
      onLayout={handleLayout}
    >
      {tiles.map(tile => (
        <Image
          key={tile.key}
          testID="map-tile"
          source={{
            uri: tile.uri,
            headers: {
              'User-Agent': 'RidePool/1.0 (Android; https://github.com/Rai-sul/CSE489_Project)',
            },
          }}
          resizeMode="stretch"
          onError={() => setTileLoadFailed(true)}
          style={[styles.tile, { left: tile.left, top: tile.top }]}
        />
      ))}

      {visibleMarkers.map(marker => (
        <View
          key={marker.id}
          testID={`map-marker-${marker.id}`}
          accessibilityLabel={marker.type === 'pickup' ? 'Pickup location' : 'Destination'}
          style={[
            styles.marker,
            marker.type === 'pickup' ? styles.pickupMarker : styles.destinationMarker,
            markerPosition(marker, location, zoom, dimensions.width, dimensions.height),
          ]}
        >
          <View style={styles.markerCenter} />
        </View>
      ))}

      {tileLoadFailed && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>Map tiles could not be loaded.</Text>
        </View>
      )}

      <Text style={styles.attribution}>© OpenStreetMap contributors</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
  },
  tile: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  marker: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#ffffff',
    elevation: 5,
  },
  pickupMarker: {
    backgroundColor: '#2563eb',
  },
  destinationMarker: {
    backgroundColor: '#ef4444',
  },
  markerCenter: {
    width: 7,
    height: 7,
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
  errorBanner: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    padding: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  errorText: {
    color: '#991b1b',
    fontSize: 12,
    textAlign: 'center',
  },
});
