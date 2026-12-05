import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { useAuthContext } from './AuthContext';
import { Pool as ApiPool } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { poolService } from '../services/pool.service';

// Storage key for persisting active trip
const ACTIVE_TRIP_STORAGE_KEY = '@carpool_active_trip';

export type UserProfile = {
  firstName: string;
  lastName: string;
  email: string;
  gender: 'male' | 'female';
  full_name?: string;
  phone?: string;
  id?: string;
};

export type Pool = ApiPool;

export type Destination = {
  name: string;
  address: string;
  latitude?: number;
  longitude?: number;
};

export type Location = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

// Active trip state that persists across navigation
export type ActiveTripState = {
  poolId: string;
  pool: Pool;
  pickupLocation: Location | null;
  destination: Destination | null;
  rideType: 'female-only' | 'regular' | null;
  createdAt: string;
};

type GlobalContextType = {
  userProfile: UserProfile | null;
  setUserProfile: (profile: UserProfile | null) => void;
  pickupLocation: Location | null;
  setPickupLocation: (location: Location | null) => void;
  selectedDestination: Destination | null;
  setSelectedDestination: (destination: Destination | null) => void;
  selectedPool: Pool | null;
  setSelectedPool: (pool: Pool | null) => void;
  selectedRideType: 'female-only' | 'regular' | null;
  setSelectedRideType: (rideType: 'female-only' | 'regular' | null) => void;
  // New: Active trip management
  activeTrip: ActiveTripState | null;
  startTrip: (pool: Pool, options?: { pickupLocation?: Location | null; destination?: Destination | null; rideType?: 'female-only' | 'regular' | null }) => void;
  cancelTrip: () => Promise<boolean>;
};

const GlobalContext = createContext<GlobalContextType>({
  userProfile: null,
  setUserProfile: () => { },
  pickupLocation: null,
  setPickupLocation: () => { },
  selectedDestination: null,
  setSelectedDestination: () => { },
  selectedPool: null,
  setSelectedPool: () => { },
  selectedRideType: null,
  setSelectedRideType: () => { },
  // New: Active trip defaults
  activeTrip: null,
  startTrip: () => { },
  cancelTrip: async () => false,
});

export function GlobalProvider({ children }: { children: React.ReactNode }) {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [pickupLocation, setPickupLocation] = useState<Location | null>(null);
  const [selectedDestination, setSelectedDestination] = useState<Destination | null>(null);
  const [selectedPool, setSelectedPool] = useState<Pool | null>(null);
  const [selectedRideType, setSelectedRideType] = useState<'female-only' | 'regular' | null>(null);
  const [activeTrip, setActiveTrip] = useState<ActiveTripState | null>(null);

  // Sync with AuthContext
  const { user: authUser } = useAuthContext();

  // Load persisted active trip on mount and validate against database
  useEffect(() => {
    const loadActiveTrip = async () => {
      try {
        const stored = await AsyncStorage.getItem(ACTIVE_TRIP_STORAGE_KEY);
        if (stored) {
          const trip = JSON.parse(stored) as ActiveTripState & { status?: string };
          if (trip.status !== 'completed') {
            // Validate that the pool still exists in the database
            try {
              const response = await poolService.getPoolById(trip.poolId);
              if (response.success && response.data?.pool) {
                const pool = response.data.pool;
                // Check if pool is still active (not cancelled or completed)
                if (pool.status === 'CANCELLED' || pool.status === 'COMPLETED') {
                  console.log('[GlobalContext] Pool is no longer active, clearing stored trip');
                  await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
                  return;
                }
                console.log('[GlobalContext] Restored active trip:', trip.poolId, 'status:', pool.status);
                // Use fresh pool data from API, not stale data from storage
                const freshTrip = { ...trip, pool: pool as Pool };
                setActiveTrip(freshTrip);
                setSelectedPool(pool as Pool);
                setPickupLocation(trip.pickupLocation);
                setSelectedDestination(trip.destination);
                setSelectedRideType(trip.rideType);
                // Persist the updated trip data
                await AsyncStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, JSON.stringify(freshTrip));
              } else {
                // API returned success=false - check if pool is genuinely not found
                const errorMessage = response.message || '';
                const isNotFound = errorMessage.toLowerCase().includes('not found');
                const isCancelled = errorMessage.toLowerCase().includes('cancelled');

                if (isNotFound || isCancelled) {
                  console.log('[GlobalContext] Pool not found in database, clearing stored trip');
                  await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
                } else {
                  // Other API error - restore trip anyway (server might be temporarily unavailable)
                  console.log('[GlobalContext] API returned error but restoring trip anyway:', errorMessage);
                  setActiveTrip(trip);
                  setSelectedPool(trip.pool);
                  setPickupLocation(trip.pickupLocation);
                  setSelectedDestination(trip.destination);
                  setSelectedRideType(trip.rideType);
                }
              }
            } catch (err: any) {
              // Network error or server unavailable - restore trip anyway
              // Only clear if it's a definitive "not found" error (HTTP 404)
              const errorMessage = err.message || '';
              const isNotFound = errorMessage.toLowerCase().includes('not found') || err.status === 404;
              const isCancelled = errorMessage.toLowerCase().includes('cancelled');

              if (isNotFound || isCancelled) {
                console.log('[GlobalContext] Pool not found, clearing stored trip:', errorMessage);
                await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
              } else {
                // Network error - restore trip anyway (server might be temporarily down)
                console.log('[GlobalContext] Network error, restoring trip anyway:', errorMessage);
                setActiveTrip(trip);
                setSelectedPool(trip.pool);
                setPickupLocation(trip.pickupLocation);
                setSelectedDestination(trip.destination);
                setSelectedRideType(trip.rideType);
              }
            }
          } else {
            // Clear completed trips
            await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
          }
        }
      } catch (err) {
        console.warn('[GlobalContext] Failed to load active trip:', err);
      }
    };

    loadActiveTrip();
  }, []);

  useEffect(() => {
    if (authUser) {
      // Parse full_name into firstName and lastName
      let firstName = '';
      let lastName = '';

      if (authUser.full_name) {
        const nameParts = authUser.full_name.trim().split(' ');
        firstName = nameParts[0] || '';
        lastName = nameParts.slice(1).join(' ') || '';
      }

      setUserProfile({
        firstName,
        lastName,
        email: authUser.email,
        gender: authUser.gender?.toLowerCase() as 'male' | 'female' || 'male',
        full_name: authUser.full_name,
        phone: authUser.phone,
        id: authUser.id,
      });
    } else {
      setUserProfile(null);
    }
  }, [authUser]);

  // Start a new trip (when user creates or joins a pool)
  const startTrip = async (
    pool: Pool,
    options?: { pickupLocation?: Location | null; destination?: Destination | null; rideType?: 'female-only' | 'regular' | null }
  ) => {
    const resolvedPickup = options?.pickupLocation ?? pickupLocation;
    const resolvedDestination = options?.destination ?? selectedDestination;
    const resolvedRideType = options?.rideType ?? selectedRideType;

    const trip: ActiveTripState = {
      poolId: pool.id,
      pool,
      pickupLocation: resolvedPickup || null,
      destination: resolvedDestination || null,
      rideType: resolvedRideType || null,
      createdAt: new Date().toISOString(),
    };

    setActiveTrip(trip);
    setSelectedPool(pool);
    if (options?.pickupLocation) {
      setPickupLocation(options.pickupLocation);
    }
    if (options?.destination) {
      setSelectedDestination(options.destination);
    }
    if (options?.rideType !== undefined) {
      setSelectedRideType(options.rideType);
    }

    // Persist to storage
    try {
      await AsyncStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, JSON.stringify(trip));
      console.log('[GlobalContext] Active trip saved:', pool.id);
    } catch (err) {
      console.warn('[GlobalContext] Failed to save active trip:', err);
    }
  };

  // Leave the selected pool and clear its persisted state.
  const cancelTrip = useCallback(async (): Promise<boolean> => {
    if (!activeTrip) return false;

    try {
      // Call API to leave the pool
      const response = await poolService.leavePool(activeTrip.poolId);

      if (response.success) {
        console.log('[GlobalContext] Successfully left pool:', activeTrip.poolId);
        // Clear local state
        setActiveTrip(null);
        setSelectedPool(null);
        await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
        return true;
      } else {
        console.warn('[GlobalContext] Failed to leave pool:', response.message);
        // Still clear local state if pool doesn't exist or is already cancelled
        if (response.message?.includes('not found') || response.message?.includes('cancelled')) {
          console.log('[GlobalContext] Pool already gone, clearing local state anyway');
          setActiveTrip(null);
          setSelectedPool(null);
          await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
          return true;
        }
        return false;
      }
    } catch (err: any) {
      console.warn('[GlobalContext] Error leaving pool:', err.message);
      // If pool doesn't exist, clear local state anyway
      if (err.message?.includes('not found') || err.message?.includes('404')) {
        console.log('[GlobalContext] Pool not found in API, clearing local state anyway');
        setActiveTrip(null);
        setSelectedPool(null);
        await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
        return true;
      }
      return false;
    }
  }, [activeTrip]);

  return (
    <GlobalContext.Provider value={{
      userProfile,
      setUserProfile,
      pickupLocation,
      setPickupLocation,
      selectedDestination,
      setSelectedDestination,
      selectedPool,
      setSelectedPool,
      selectedRideType,
      setSelectedRideType,
      activeTrip,
      startTrip,
      cancelTrip,
    }}>
      {children}
    </GlobalContext.Provider>
  );
}

export function useGlobalContext() {
  return useContext(GlobalContext);
}
