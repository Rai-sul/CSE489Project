import React, { useState } from 'react';
import { View, Text, Modal, TouchableOpacity, ScrollView, KeyboardAvoidingView, ActivityIndicator } from 'react-native';
import { MapPin, Search, Navigation, X } from './Icons';
import { Button } from './ui/button';
import { Input } from './ui/input';
import type { Location } from '../contexts/GlobalContext';
import type { LatLng, PlaceSuggestion } from '../services/maps.service';
import { currentPlace, usePlaceSearch } from '../hooks/usePlaceSearch';
import DestinationMapView from './DestinationMapView';

type LocationSearchProps = {
  isOpen: boolean;
  onClose: () => void;
  onSelectLocation: (location: Location) => void;
  title?: string;
  placeholder?: string;
  type: 'pickup' | 'destination';
  // The rider's position, so nearby places rank first.
  near?: LatLng;
};

export default function LocationSearch({
  isOpen,
  onClose,
  onSelectLocation,
  title = 'Search Location',
  placeholder = 'Search for a location...',
  type,
  near,
}: LocationSearchProps) {
  const search = usePlaceSearch(near);
  const [isPicking, setIsPicking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isGettingCurrentLocation, setIsGettingCurrentLocation] = useState(false);
  const [pendingDestination, setPendingDestination] = useState<Location | null>(null);

  const handleSelect = (location: Location) => {
    onSelectLocation(location);
    onClose();
    search.reset();
    setPendingDestination(null);
    setNotice(null);
  };

  const handleClose = () => {
    setPendingDestination(null);
    setNotice(null);
    onClose();
  };

  const handleSuggestionSelect = async (suggestion: PlaceSuggestion) => {
    setIsPicking(true);
    const location = await search.resolve(suggestion);
    setIsPicking(false);
    if (location) {
      if (type === 'destination') {
        setPendingDestination(location);
      } else {
        handleSelect(location);
      }
    } else {
      setNotice("Couldn't get that place right now. Please try again.");
    }
  };

  const handleSearchChange = (query: string) => {
    setPendingDestination(null);
    setNotice(null);
    search.setQuery(query);
  };

  const getCurrentLocation = async () => {
    setIsGettingCurrentLocation(true);
    try {
      const place = await currentPlace();
      if (place === 'no-permission') {
        setNotice('Allow location access to use your current location.');
      } else if (type === 'destination') {
        setPendingDestination(place);
      } else {
        handleSelect(place);
      }
    } catch (error) {
      console.error('Location error:', error);
      setNotice("Couldn't get your location. Please try again.");
    } finally {
      setIsGettingCurrentLocation(false);
    }
  };

  const accentColor = type === 'pickup' ? '#22c55e' : '#ef4444';
  const accentBgClass = type === 'pickup' ? 'bg-green-100' : 'bg-red-100';
  const isLoading = search.isSearching || isPicking;
  const busyNotice = search.limited && search.results.length === 0
    ? 'Place search is temporarily unavailable. Try again or use your current location.'
    : null;
  const searchNotice = search.searchFailed ? 'Search failed. Please try again.' : busyNotice;

  const renderPlace = (place: PlaceSuggestion, index: number, iconColor: string, iconBgClass: string) => (
    <TouchableOpacity
      key={`${place.source}-${place.placeId ?? place.address}-${index}`}
      onPress={() => handleSuggestionSelect(place)}
      className="p-3 flex-row items-start gap-3 bg-gray-50 rounded-xl"
      activeOpacity={0.7}
      disabled={isPicking}
    >
      <View className={`w-10 h-10 ${iconBgClass} rounded-full items-center justify-center`}>
        <MapPin className="w-5 h-5" color={iconColor} />
      </View>
      <View className="flex-1">
        <Text className="font-medium">{place.name}</Text>
        <Text className="text-sm text-gray-500" numberOfLines={2}>
          {place.address}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={isOpen}
      animationType="slide"
      transparent={true}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior="height"
        className="flex-1"
      >
        <View className="flex-1 bg-black/50">
          <TouchableOpacity
            className="flex-1"
            activeOpacity={1}
            onPress={handleClose}
          />
          <View className="bg-white rounded-t-3xl h-[90%]">
            {/* Header */}
            <View className="flex-row items-center gap-3 p-4 border-b border-gray-200">
              <Button
                variant="ghost"
                size="icon"
                onPress={handleClose}
                className="rounded-full h-10 w-10"
              >
                <X className="w-5 h-5" color="#000" />
              </Button>
              <View className="flex-1">
                <Text style={{ fontSize: 18, fontWeight: '600', marginBottom: 8 }}>{title}</Text>
                <View className="relative">
                  <View className="absolute left-3 top-0 bottom-0 justify-center z-10" style={{ pointerEvents: 'none' }}>
                    <Search className="w-5 h-5" color="#9ca3af" />
                  </View>
                  <Input
                    autoFocus
                    placeholder={placeholder}
                    value={search.query}
                    onChangeText={handleSearchChange}
                    className="pl-10 h-12"
                  />
                </View>
              </View>
            </View>

            {/* Current Location */}
            <View className="border-b border-gray-200">
              <TouchableOpacity
                onPress={getCurrentLocation}
                className="p-4 flex-row items-center gap-3"
                activeOpacity={0.7}
                disabled={isGettingCurrentLocation}
              >
                <View className={`w-10 h-10 ${accentBgClass} rounded-full items-center justify-center`}>
                  {isGettingCurrentLocation ? (
                    <ActivityIndicator size="small" color={accentColor} />
                  ) : (
                    <Navigation className="w-5 h-5" color={accentColor} />
                  )}
                </View>
                <View className="flex-1">
                  <Text className="font-medium">Use Current Location</Text>
                  <Text className="text-sm text-gray-500">Via GPS</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Scrollable Content */}
            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
              {pendingDestination && (
                <View className="p-4 gap-3">
                  <Text className="text-base font-semibold text-gray-900">
                    Confirm {pendingDestination.name}
                  </Text>
                  <DestinationMapView
                    location={{
                      latitude: pendingDestination.latitude,
                      longitude: pendingDestination.longitude,
                    }}
                    style={{ height: 220, borderRadius: 16 }}
                  />
                  <TouchableOpacity
                    onPress={() => handleSelect(pendingDestination)}
                    className="items-center rounded-xl bg-gray-900 p-4"
                  >
                    <Text className="font-semibold text-white">Confirm destination</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setPendingDestination(null)}
                    className="items-center p-2"
                  >
                    <Text className="font-medium text-gray-600">Choose another destination</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Loading State */}
              {!pendingDestination && isLoading && (
                <View className="p-4 items-center">
                  <ActivityIndicator size="small" color={accentColor} />
                  <Text className="text-gray-500 mt-2">Searching...</Text>
                </View>
              )}

              {!pendingDestination && (notice || searchNotice) && (
                <View className="px-4 pt-4">
                  <Text className="text-sm text-gray-500 text-center">{notice || searchNotice}</Text>
                </View>
              )}

              {!pendingDestination && search.query.trim().length > 0 && search.query.trim().length < 3 && (
                <View className="p-4 items-center">
                  <Text className="text-gray-400">Enter at least 3 characters to search</Text>
                </View>
              )}

              {/* Search Results */}
              {!pendingDestination && search.query && search.results.length > 0 && (
                <View className="p-4 gap-3">
                  <View className="flex-row items-center gap-2">
                    <Search className="w-4 h-4" color="#6b7280" />
                    <Text className="text-sm font-semibold text-gray-600">Search Results</Text>
                  </View>
                  <View className="gap-2">
                    {search.results.map((place, idx) => renderPlace(place, idx, accentColor, accentBgClass))}
                  </View>
                </View>
              )}

              {/* No Results */}
              {!pendingDestination && search.hasSearched && !isLoading && search.results.length === 0 && !searchNotice && (
                <View className="items-center py-8">
                  <Text className="text-gray-500">No locations found</Text>
                  <Text className="text-sm text-gray-400">Try a different search term</Text>
                </View>
              )}

              {!pendingDestination && !search.query && (
                <View className="p-4 items-center">
                  <Text className="text-gray-400">Search for a place or use your current location</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
