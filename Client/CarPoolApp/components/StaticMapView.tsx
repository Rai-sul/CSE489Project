import React, { useMemo, useState } from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

export type LatLng = { latitude: number; longitude: number };

export type MapMarkerPoint = LatLng & {
  id: string;
  type: 'pickup' | 'destination' | 'driver' | 'stop' | 'pool';
  label?: string;
  done?: boolean;
  title?: string;
};

type StaticMapViewProps = {
  location: LatLng;
  markers?: MapMarkerPoint[];
  style?: StyleProp<ViewStyle>;
  zoom?: number;
  children?: React.ReactNode;
};

const TILE_SIZE = 256;
const MAX_MERCATOR_LATITUDE = 85.05112878;

function toTile(point: LatLng, zoom: number) {
  const scale = 2 ** zoom;
  const latitude = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, point.latitude));
  const latitudeRadians = latitude * Math.PI / 180;
  const longitude = Math.max(-180, Math.min(180, point.longitude));
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (1 - Math.asinh(Math.tan(latitudeRadians)) / Math.PI) / 2 * scale,
  };
}

function wrapTileX(x: number, worldSize: number): number {
  return ((x % worldSize) + worldSize) % worldSize;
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

export default function StaticMapView({
  location,
  markers,
  style,
  zoom = 15,
  children,
}: StaticMapViewProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const level = Math.max(0, Math.min(19, Math.floor(zoom)));
  const worldSize = 2 ** level;
  const centerTile = toTile(location, level);
  const visibleMarkers = markers?.length
    ? markers
    : [{ id: 'destination-marker', ...location, type: 'destination' as const }];
  const tiles = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return [];
    const minX = Math.floor(centerTile.x - size.width / (2 * TILE_SIZE));
    const maxX = Math.floor(centerTile.x + size.width / (2 * TILE_SIZE));
    const minY = Math.max(0, Math.floor(centerTile.y - size.height / (2 * TILE_SIZE)));
    const maxY = Math.min(worldSize - 1, Math.floor(centerTile.y + size.height / (2 * TILE_SIZE)));

    return Array.from({ length: maxY - minY + 1 }, (_, row) => minY + row)
      .flatMap(y => Array.from({ length: maxX - minX + 1 }, (_, column) => minX + column)
        .map(x => ({
          x: wrapTileX(x, worldSize),
          y,
          left: size.width / 2 + (x - centerTile.x) * TILE_SIZE,
          top: size.height / 2 + (y - centerTile.y) * TILE_SIZE,
        })));
  }, [centerTile.x, centerTile.y, size.height, size.width, worldSize]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  };

  const openInOpenStreetMap = () => {
    const pickup = visibleMarkers.find(marker => marker.type === 'pickup');
    const destination = visibleMarkers.find(marker => marker.type === 'destination') ?? location;
    const url = pickup
      ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${pickup.latitude},${pickup.longitude};${destination.latitude},${destination.longitude}`
      : `https://www.openstreetmap.org/?mlat=${destination.latitude}&mlon=${destination.longitude}#map=${level}/${destination.latitude}/${destination.longitude}`;
    void Linking.openURL(url);
  };

  return (
    <View testID="static-map-container" onLayout={handleLayout} style={[styles.container, style]}>
      {tiles.map(tile => (
        <Image
          key={`${level}/${tile.x}/${tile.y}`}
          testID="map-tile"
          source={{ uri: `https://tile.openstreetmap.org/${level}/${tile.x}/${tile.y}.png` }}
          style={[styles.tile, { left: tile.left, top: tile.top }]}
          resizeMode="stretch"
        />
      ))}
      {visibleMarkers.map(marker => {
        const point = toTile(marker, level);
        const left = size.width / 2 + (point.x - centerTile.x) * TILE_SIZE;
        const top = size.height / 2 + (point.y - centerTile.y) * TILE_SIZE;
        return (
          <View
            key={marker.id}
            testID={`map-marker-${marker.id}`}
            style={[styles.marker, { left, top, backgroundColor: markerColor(marker) }]}
          >
            <Text style={styles.markerLabel}>{marker.label ?? ''}</Text>
          </View>
        );
      })}
      <View pointerEvents="none" style={styles.attribution}>
        <Text style={styles.attributionText}>© OpenStreetMap contributors</Text>
      </View>
      <TouchableOpacity style={styles.openButton} onPress={openInOpenStreetMap}>
        <Text style={styles.openButtonText}>Open in OpenStreetMap</Text>
      </TouchableOpacity>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
    position: 'relative',
  },
  tile: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  marker: {
    position: 'absolute',
    zIndex: 2,
    width: 26,
    height: 26,
    marginLeft: -13,
    marginTop: -13,
    borderRadius: 13,
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerLabel: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  attribution: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  attributionText: {
    color: '#374151',
    fontSize: 9,
  },
  openButton: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    elevation: 2,
  },
  openButtonText: {
    color: '#166534',
    fontSize: 12,
    fontWeight: '600',
  },
});
