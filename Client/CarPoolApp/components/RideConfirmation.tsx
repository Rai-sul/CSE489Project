import { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Destination, Location, UserProfile } from '../contexts/GlobalContext';
import type { Pool, VehicleType } from '../types';
import { usePools } from '../hooks/usePools';
import { useRides } from '../hooks/useRides';
import { poolService, type CreatePoolRequest, type SearchPoolsParams } from '../services/pool.service';

type RideConfirmationProps = {
  pickupLocation?: Location | null;
  destination: Destination | null;
  userProfile: UserProfile | null;
  rideType: 'female-only' | 'regular' | null;
  onPoolSelect: (pool: Pool) => void;
  onBack: () => void;
};

export default function RideConfirmation({
  pickupLocation,
  destination,
  userProfile,
  rideType,
  onPoolSelect,
  onBack,
}: RideConfirmationProps) {
  const [vehicleType, setVehicleType] = useState<VehicleType | null>(null);
  const [femaleOnly, setFemaleOnly] = useState(rideType === 'female-only');
  const [pendingRideId, setPendingRideId] = useState<string | null>(null);
  const [matches, setMatches] = useState<PoolSearchSummary[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [joiningPoolId, setJoiningPoolId] = useState<string | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);
  const { searchPools, createPool, joinPool } = usePools();
  const { requestRide } = useRides();

  const isFemale = userProfile?.gender === 'female';
  const genderRestriction = isFemale && femaleOnly ? 'FEMALE_ONLY' : 'ANY';
  const readyToSearch = Boolean(
    pickupLocation &&
    destination?.latitude !== undefined &&
    destination.longitude !== undefined &&
    vehicleType
  );

  const getSearchParams = (): SearchPoolsParams | null => {
    if (!pickupLocation || destination?.latitude === undefined ||
      destination.longitude === undefined || !vehicleType) {
      return null;
    }

    return {
      pickup_lat: pickupLocation.latitude,
      pickup_lng: pickupLocation.longitude,
      dropoff_lat: destination.latitude,
      dropoff_lng: destination.longitude,
      vehicle_type: vehicleType,
      gender_restriction: genderRestriction,
    };
  };

  const getPoolRequest = (): CreatePoolRequest | null => {
    if (!pickupLocation || destination?.latitude === undefined ||
      destination.longitude === undefined || !vehicleType) {
      return null;
    }

    return {
      pickup_lat: pickupLocation.latitude,
      pickup_lng: pickupLocation.longitude,
      pickup_address: pickupLocation.address,
      pickup_name: pickupLocation.name,
      destination_lat: destination.latitude,
      destination_lng: destination.longitude,
      destination_address: destination.address,
      destination_name: destination.name,
      vehicle_type: vehicleType,
      gender_restriction: genderRestriction,
    };
  };

  const handleSearchPools = async () => {
    const searchParams = getSearchParams();
    const poolRequest = getPoolRequest();
    if (!searchParams || !poolRequest) {
      setScreenError('Choose a pickup, destination, and vehicle before searching.');
      return;
    }

    setIsSearching(true);
    setScreenError(null);
    setMatches([]);

    try {
      let rideId = pendingRideId;
      if (!rideId) {
        const rideResult = await requestRide({
          pickup_lat: searchParams.pickup_lat,
          pickup_lng: searchParams.pickup_lng,
          pickup_address: pickupLocation?.name || pickupLocation?.address,
          dropoff_lat: searchParams.dropoff_lat,
          dropoff_lng: searchParams.dropoff_lng,
          dropoff_address: destination?.name || destination?.address,
          vehicle_type: searchParams.vehicle_type,
          gender_restriction: searchParams.gender_restriction,
        });

        if (!rideResult.success || !rideResult.data) {
          setScreenError(rideResult.error || 'Could not submit your ride request. Please try again.');
          return;
        }

        rideId = rideResult.data.id;
        setPendingRideId(rideId);
      }

      const searchResult = await searchPools(searchParams);
      if (!searchResult.success || !searchResult.data) {
        setScreenError(searchResult.error || 'Pool search failed. Please try again.');
        return;
      }

      if (searchResult.data.pools.length > 0) {
        setMatches(searchResult.data.pools);
        return;
      }

      const createResult = await createPool({ ...poolRequest, ride_id: rideId });
      if (!createResult.success || !createResult.data?.pool) {
        setScreenError(createResult.error || 'No pools were found, and a new pool could not be started.');
        return;
      }

      setPendingRideId(null);
      onPoolSelect(createResult.data.pool);
    } catch (error) {
      setScreenError(error instanceof Error ? error.message : 'Pool search failed. Please try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleJoinPool = async (pool: PoolSearchSummary) => {
    if (!pendingRideId) {
      setScreenError('Submit your ride request before joining a pool.');
      return;
    }

    setJoiningPoolId(pool.poolId);
    setScreenError(null);
    try {
      const result = await joinPool(pool.poolId, pendingRideId);
      if (!result.success) {
        setScreenError(result.error || 'Could not join this pool. Search again to refresh the results.');
        return;
      }

      const response = await poolService.getPoolById(pool.poolId);
      if (!response.success || !response.data?.pool) {
        setScreenError(response.message || 'You joined the pool, but its latest details could not be loaded. Try again.');
        return;
      }

      setPendingRideId(null);
      onPoolSelect(response.data.pool);
    } catch (error) {
      setScreenError(error instanceof Error ? error.message : 'Could not join this pool. Please try again.');
    } finally {
      setJoiningPoolId(null);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="flex-row items-center border-b border-gray-200 px-4 py-4">
        <TouchableOpacity accessibilityRole="button" onPress={onBack} className="mr-4 py-2">
          <Text className="font-semibold text-blue-700">Back</Text>
        </TouchableOpacity>
        <Text className="text-xl font-bold text-gray-900">Find a pool</Text>
      </View>

      <View className="flex-1 px-5 py-6">
        <View className="mb-6 rounded-xl bg-gray-50 p-4">
          <Text className="text-xs font-medium uppercase text-gray-500">Pickup</Text>
          <Text className="mb-4 mt-1 text-base font-semibold text-gray-900">
            {pickupLocation?.name || 'Choose a pickup location'}
          </Text>
          <Text className="text-xs font-medium uppercase text-gray-500">Drop-off</Text>
          <Text className="mt-1 text-base font-semibold text-gray-900">
            {destination?.name || 'Choose a destination'}
          </Text>
        </View>

        <Text className="mb-3 text-base font-semibold text-gray-900">Select vehicle</Text>
        <View className="mb-6 flex-row gap-3">
          {(['CAR', 'CNG'] as const).map((vehicle) => (
            <TouchableOpacity
              key={vehicle}
              accessibilityRole="button"
              accessibilityState={{ selected: vehicleType === vehicle }}
              onPress={() => setVehicleType(vehicle)}
              className={`flex-1 items-center rounded-xl border-2 p-4 ${
                vehicleType === vehicle ? 'border-blue-600 bg-blue-50' : 'border-gray-200'
              }`}
            >
              <Text className="font-semibold text-gray-900">{vehicle === 'CAR' ? 'Car' : 'CNG'}</Text>
              <Text className="mt-1 text-xs text-gray-500">
                Up to {vehicle === 'CAR' ? '3' : '2'} riders
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {isFemale && (
          <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityState={{ checked: femaleOnly }}
            onPress={() => setFemaleOnly(value => !value)}
            className="mb-5 flex-row items-center"
          >
            <View className={`mr-3 h-5 w-5 rounded border ${femaleOnly ? 'border-pink-600 bg-pink-600' : 'border-gray-400'}`} />
            <Text className="text-gray-800">Female-only pool</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          accessibilityRole="button"
          onPress={handleSearchPools}
          disabled={!readyToSearch || isSearching || joiningPoolId !== null}
          className={`items-center rounded-xl p-4 ${readyToSearch ? 'bg-blue-600' : 'bg-gray-300'}`}
        >
          {isSearching ? (
            <View className="flex-row items-center">
              <ActivityIndicator color="white" />
              <Text className="ml-2 font-bold text-white">Searching for pools...</Text>
            </View>
          ) : (
            <Text className="font-bold text-white">Search Pool</Text>
          )}
        </TouchableOpacity>

        {screenError && (
          <Text accessibilityRole="alert" className="mt-4 text-center text-red-700">
            {screenError}
          </Text>
        )}

        {matches.length > 0 && (
          <View className="mt-6">
            <Text className="mb-3 text-lg font-bold text-gray-900">Matching pools</Text>
            {matches.map((pool) => (
              <View key={pool.poolId} className="mb-3 rounded-xl border border-gray-200 p-4">
                <Text className="font-semibold text-gray-900">
                  {pool.currentPassengers} rider{pool.currentPassengers === 1 ? '' : 's'} · {pool.seatsLeft} seat{pool.seatsLeft === 1 ? '' : 's'} left
                </Text>
                <Text className="mt-1 text-sm text-gray-600">
                  Adds about {pool.yourExtraMinutes} minutes to your trip
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => handleJoinPool(pool)}
                  disabled={joiningPoolId !== null || isSearching}
                  className="mt-3 items-center rounded-lg bg-green-600 p-3"
                >
                  {joiningPoolId === pool.poolId ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text className="font-semibold text-white">Join this pool</Text>
                  )}
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

type PoolSearchSummary = {
  poolId: string;
  currentPassengers: number;
  seatsLeft: number;
  yourExtraMinutes: number;
};
