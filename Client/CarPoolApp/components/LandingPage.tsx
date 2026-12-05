import React, { useEffect, useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ExpoLocation from 'expo-location';
import { MapPin, Navigation, Search, User } from './Icons';
import DestinationMapView from './DestinationMapView';
import type { MapMarkerPoint } from './StaticMapView';
import LocationSearch from './LocationSearch';
import type { Destination, Location, UserProfile } from '../contexts/GlobalContext';
import { mapsService } from '../services/maps.service';

type LandingPageProps = {
  userProfile: UserProfile | null;
  onDestinationSelect: (destination: Destination) => void;
  onPickupSelect?: (location: Location) => void;
  onProfileClick: () => void;
};

export default function LandingPage({
  userProfile,
  onDestinationSelect,
  onPickupSelect,
  onProfileClick,
}: LandingPageProps) {
  const [pickup, setPickup] = useState<Location | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [pickupSearchOpen, setPickupSearchOpen] = useState(false);
  const [destinationSearchOpen, setDestinationSearchOpen] = useState(false);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const result = await ExpoLocation.getCurrentPositionAsync({});
        if (!active) return;

        setPickup(current => current ?? {
          name: 'Current location',
          address: 'Current location',
          latitude: result.coords.latitude,
          longitude: result.coords.longitude,
        });
      } catch (error) {
        console.error('Unable to get current location:', error);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const destinationCoordinates = useMemo(
    () => destination?.latitude !== undefined && destination.longitude !== undefined
      ? { latitude: destination.latitude, longitude: destination.longitude }
      : undefined,
    [destination]
  );
  const pickupCoordinates = useMemo(
    () => pickup ? { latitude: pickup.latitude, longitude: pickup.longitude } : undefined,
    [pickup]
  );
  const mapMarkers = useMemo<MapMarkerPoint[]>(() => [
    ...(pickupCoordinates ? [{ id: 'pickup-marker', ...pickupCoordinates, type: 'pickup' as const }] : []),
    ...(destinationCoordinates ? [{ id: 'destination-marker', ...destinationCoordinates, type: 'destination' as const }] : []),
  ], [pickupCoordinates, destinationCoordinates]);

  const selectPickup = (location: Location) => {
    setPickup(location);
    onPickupSelect?.(location);
  };

  const selectDestination = async (selected: Location) => {
    setDestination(selected);

    if (pickup) {
      let confirmedPickup = pickup;
      if (pickup.address === 'Current location') {
        const address = await mapsService.lookupAddress(pickup.latitude, pickup.longitude);
        if (address) {
          confirmedPickup = { ...pickup, name: address.name, address: address.address };
          setPickup(confirmedPickup);
        }
      }
      onPickupSelect?.(confirmedPickup);
    }

    onDestinationSelect(selected);
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="flex-row items-center justify-between bg-gray-900 px-6 py-5">
        <View>
          <Text className="text-sm text-white">Welcome back</Text>
          <Text className="mt-1 text-2xl font-bold text-white">
            {userProfile?.firstName || 'Rider'}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          onPress={onProfileClick}
          className="h-11 w-11 items-center justify-center rounded-full bg-white"
        >
          <User className="h-6 w-6" color="#111827" />
        </TouchableOpacity>
      </View>

      <View className="mx-4 mt-4 rounded-2xl border border-gray-200 bg-white p-4">
        <TouchableOpacity
          onPress={() => setPickupSearchOpen(true)}
          className="flex-row items-center gap-3 border-b border-gray-200 py-3"
        >
          <Navigation className="h-5 w-5" color="#16a34a" />
          <View className="flex-1">
            <Text className="text-xs text-gray-500">Pickup</Text>
            <Text numberOfLines={1} className="font-medium text-gray-900">
              {pickup?.name || 'Choose pickup location'}
            </Text>
          </View>
          <Search className="h-5 w-5" color="#6b7280" />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setDestinationSearchOpen(true)}
          className="flex-row items-center gap-3 py-3"
        >
          <MapPin className="h-5 w-5" color="#ef4444" />
          <View className="flex-1">
            <Text className="text-xs text-gray-500">Drop-off</Text>
            <Text numberOfLines={1} className={destination ? 'font-medium text-gray-900' : 'text-gray-400'}>
              {destination?.name || 'Choose destination'}
            </Text>
          </View>
          <Search className="h-5 w-5" color="#6b7280" />
        </TouchableOpacity>
      </View>

      <View className="mx-4 mt-4 flex-1 overflow-hidden rounded-2xl bg-gray-100">
        <DestinationMapView
          location={destinationCoordinates ?? pickupCoordinates ?? { latitude: 23.8103, longitude: 90.4125 }}
          markers={mapMarkers}
          style={{ flex: 1 }}
        />
      </View>

      <LocationSearch
        isOpen={destinationSearchOpen}
        onClose={() => setDestinationSearchOpen(false)}
        onSelectLocation={selectDestination}
        title="Select drop-off location"
        placeholder="Search destination"
        type="destination"
        near={pickupCoordinates}
      />
      <LocationSearch
        isOpen={pickupSearchOpen}
        onClose={() => setPickupSearchOpen(false)}
        onSelectLocation={selectPickup}
        title="Select pickup location"
        placeholder="Search pickup location"
        type="pickup"
        near={pickupCoordinates}
      />
    </SafeAreaView>
  );
}
