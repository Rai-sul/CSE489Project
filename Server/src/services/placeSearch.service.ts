import { supabaseAdmin } from '../config/supabase';
import { logger } from '../utils/logger';
import { LatLng, PhotonAddress, photonService, PhotonSuggestion } from './photon.service';

/**
 * Place search and address lookup for riders. Recent trips answer first;
 * Photon provides OpenStreetMap-based search for anything else.
 */

export type LocalPlace = {
  source: 'recent';
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

export type PlaceSuggestion = LocalPlace | ({ source: 'photon' } & PhotonSuggestion);

export interface SuggestionsResult {
  suggestions: PlaceSuggestion[];
  // Retained for compatibility with older clients; Photon has no daily quota here.
  limited: boolean;
}

export interface PlaceLocationResult {
  location: LatLng | null;
  limited: boolean;
}

export interface AddressResult {
  address: PhotonAddress | null;
  source: 'recent' | 'photon' | null;
  limited: boolean;
}

interface PhotonClient {
  autocomplete(input: string, near?: LatLng): Promise<PhotonSuggestion[]>;
  placeLocation(placeId: string): Promise<LatLng | null>;
  reverseGeocode(point: LatLng): Promise<PhotonAddress | null>;
}

interface RideRow {
  pickup_address: string | null;
  pickup_lat: number | string;
  pickup_lng: number | string;
  dropoff_address: string | null;
  dropoff_lat: number | string;
  dropoff_lng: number | string;
}

const MIN_PHOTON_QUERY_LENGTH = 3;
const MAX_RECENT_PLACES = 5;
const RECENT_RIDES_TO_SCAN = 20;
// A recent trip this close to a GPS point answers an address lookup.
const NEARBY_METERS = 75;
// What the app sends when it had no address for a GPS pickup.
const PLACEHOLDER_ADDRESS = 'current location';

/** Distinct places from recent trips, newest first. */
export function toLocalPlaces(rideRows: RideRow[]): LocalPlace[] {
  const seen = new Set<string>();
  const recent: LocalPlace[] = [];
  const addRecent = (address: string | null, lat: number | string, lng: number | string) => {
    const key = address?.trim().toLowerCase();
    if (!address || !key || key === PLACEHOLDER_ADDRESS || seen.has(key)) return;
    if (recent.length >= MAX_RECENT_PLACES) return;
    seen.add(key);
    recent.push({
      source: 'recent',
      name: address.split(',')[0].trim(),
      address: address.trim(),
      latitude: Number(lat),
      longitude: Number(lng),
    });
  };

  for (const ride of rideRows) {
    addRecent(ride.dropoff_address, ride.dropoff_lat, ride.dropoff_lng);
    addRecent(ride.pickup_address, ride.pickup_lat, ride.pickup_lng);
  }

  return recent;
}

async function loadLocalPlaces(userId: string): Promise<LocalPlace[]> {
  const { data: rides, error } = await supabaseAdmin
    .from('rides')
    .select('pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(RECENT_RIDES_TO_SCAN);

  if (error) throw error;
  return toLocalPlaces(rides ?? []);
}

function distanceMeters(a: LatLng, b: LatLng): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export class PlaceSearchService {
  private readonly localPlaces: (userId: string) => Promise<LocalPlace[]>;
  private readonly photon: PhotonClient;

  constructor(deps: {
    localPlaces?: (userId: string) => Promise<LocalPlace[]>;
    photon?: PhotonClient;
  } = {}) {
    this.localPlaces = deps.localPlaces ?? loadLocalPlaces;
    this.photon = deps.photon ?? photonService;
  }

  async getSuggestions(userId: string, query: string, near?: LatLng): Promise<SuggestionsResult> {
    const local = await this.localPlaces(userId);
    const text = query.trim();
    if (!text) return { suggestions: local, limited: false };

    const needle = text.toLowerCase();
    const matches = local.filter((place) =>
      place.name.toLowerCase().includes(needle) || place.address.toLowerCase().includes(needle)
    );
    if (matches.length > 0 || text.length < MIN_PHOTON_QUERY_LENGTH) {
      return { suggestions: matches, limited: false };
    }

    try {
      const found = await this.photon.autocomplete(text, near);
      return {
        suggestions: found.map((suggestion) => ({ source: 'photon' as const, ...suggestion })),
        limited: false,
      };
    } catch (error) {
      logger.warn('[PlaceSearch] Photon autocomplete failed; returning local results', { error });
      return { suggestions: [], limited: false };
    }
  }

  async getPlaceLocation(_userId: string, placeId: string): Promise<PlaceLocationResult> {
    try {
      return { location: await this.photon.placeLocation(placeId), limited: false };
    } catch (error) {
      logger.warn('[PlaceSearch] Photon place lookup failed', { error });
      return { location: null, limited: false };
    }
  }

  async lookupAddress(userId: string, point: LatLng): Promise<AddressResult> {
    const local = await this.localPlaces(userId);
    const nearby = local
      .map((place) => ({ place, meters: distanceMeters(point, place) }))
      .filter(({ meters }) => meters <= NEARBY_METERS)
      .sort((a, b) => a.meters - b.meters)[0]?.place;
    if (nearby) {
      return { address: { name: nearby.name, address: nearby.address }, source: nearby.source, limited: false };
    }

    try {
      const found = await this.photon.reverseGeocode(point);
      return { address: found, source: found ? 'photon' : null, limited: false };
    } catch (error) {
      logger.warn('[PlaceSearch] Photon reverse geocoding failed', { error });
      return { address: null, source: null, limited: false };
    }
  }
}

export const placeSearchService = new PlaceSearchService();
