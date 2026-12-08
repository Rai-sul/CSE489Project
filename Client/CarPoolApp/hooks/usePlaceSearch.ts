import { useEffect, useState } from 'react';
import * as ExpoLocation from 'expo-location';
import type { Location } from '../contexts/GlobalContext';
import { mapsService, type LatLng, type PlaceSuggestion } from '../services/maps.service';

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;

/**
 * Place search for the pickup and destination pickers. Everything goes
 * through the server, which answers from recent trips first.
 */
export function usePlaceSearch(isOpen: boolean, near?: LatLng) {
  const [query, setQuery] = useState('');
  const [recentPlaces, setRecentPlaces] = useState<PlaceSuggestion[]>([]);
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [limited, setLimited] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);

  // Recent trips, shown before the rider types.
  useEffect(() => {
    if (!isOpen) return;
    let isActive = true;
    mapsService.suggestions('')
      .then((result) => {
        if (isActive) setRecentPlaces(result.suggestions);
      })
      .catch((error) => console.log('[PlaceSearch] Could not load recent trips:', error));
    return () => {
      isActive = false;
    };
  }, [isOpen]);

  const text = query.trim();
  const nearLat = near?.latitude;
  const nearLng = near?.longitude;

  useEffect(() => {
    if (text.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setResultsFor(null);
      setLimited(false);
      setSearchFailed(false);
      setIsSearching(false);
      return;
    }

    let isActive = true;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchFailed(false);
      try {
        const around = nearLat !== undefined && nearLng !== undefined
          ? { latitude: nearLat, longitude: nearLng }
          : undefined;
        const result = await mapsService.suggestions(text, around);
        if (!isActive) return;
        setResults(result.suggestions);
        setLimited(result.limited);
      } catch (error) {
        if (!isActive) return;
        console.log('[PlaceSearch] Search failed:', error);
        setResults([]);
        setLimited(false);
        setSearchFailed(true);
      } finally {
        if (isActive) {
          setResultsFor(text);
          setIsSearching(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [text, nearLat, nearLng]);

  /** The picked suggestion as a location, or null when its coordinates can't be had. */
  const resolve = async (suggestion: PlaceSuggestion): Promise<Location | null> => {
    if (suggestion.latitude !== undefined && suggestion.longitude !== undefined) {
      return {
        name: suggestion.name,
        address: suggestion.address,
        latitude: suggestion.latitude,
        longitude: suggestion.longitude,
      };
    }
    if (!suggestion.placeId) return null;

    try {
      // The server fetches only the coordinates; name and address come from the suggestion.
      const location = await mapsService.placeLocation(suggestion.placeId);
      if (!location) return null;
      return {
        name: suggestion.name,
        address: [suggestion.name, suggestion.address].filter(Boolean).join(', '),
        latitude: location.latitude,
        longitude: location.longitude,
      };
    } catch (error) {
      console.log('[PlaceSearch] Could not get the place location:', error);
      return null;
    }
  };

  const reset = () => {
    setQuery('');
    setResults([]);
    setResultsFor(null);
    setLimited(false);
    setSearchFailed(false);
  };

  return {
    query,
    setQuery,
    recentPlaces,
    results,
    isSearching,
    // A search for the current text has finished (so "no results" is real).
    hasSearched: text.length >= MIN_QUERY_LENGTH && resultsFor === text,
    limited,
    searchFailed,
    resolve,
    reset,
  };
}

/** The rider's GPS position, with its address looked up once because they picked it. */
export async function currentPlace(): Promise<Location | 'no-permission' | 'unavailable'> {
  let position: ExpoLocation.LocationObject;
  try {
    const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
    if (status !== 'granted') return 'no-permission';
    position = await ExpoLocation.getCurrentPositionAsync({});
  } catch {
    return 'unavailable';
  }

  const { latitude, longitude } = position.coords;
  const found = await mapsService.lookupAddress(latitude, longitude);
  return {
    name: found?.name ?? 'Current location',
    address: found?.address ?? 'Current location',
    latitude,
    longitude,
  };
}
