import { config } from '../config/env';
import { logger } from '../utils/logger';

/** Google reverse geocoding retained for the existing GPS pickup label. */
const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const REQUEST_TIMEOUT_MS = 5000;

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface FoundAddress {
  name: string;
  address: string;
}

interface GeocodeResult {
  formatted_address?: string;
  address_components?: { long_name: string; types: string[] }[];
}

interface GeocodeResponse {
  status?: string;
  results?: GeocodeResult[];
}

// Geocoder address types that make a short, human name, in order of preference.
const NAME_TYPES = ['establishment', 'point_of_interest', 'premise', 'neighborhood', 'sublocality_level_1', 'sublocality'];

function placeNameFrom(result: GeocodeResult): string {
  const components = result.address_components ?? [];
  for (const type of NAME_TYPES) {
    const match = components.find((component) => component.types.includes(type));
    if (match) return match.long_name;
  }

  const firstPart = String(result.formatted_address ?? '').split(',')[0]?.trim();
  return firstPart && !/^\d/.test(firstPart) ? firstPart : 'Current location';
}

export class GooglePlacesService {
  private get apiKey(): string {
    return config.googleMaps.apiKey;
  }

  /** Reverse geocoding: the address at a point, or null when Google has none. */
  async reverseGeocode(point: LatLng): Promise<FoundAddress | null> {
    if (!this.apiKey) {
      logger.warn('[GooglePlaces] GOOGLE_MAPS_API_KEY is not set; skipping reverse geocoding');
      return null;
    }

    const url = `${GEOCODE_URL}?latlng=${point.latitude},${point.longitude}&key=${encodeURIComponent(this.apiKey)}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`Reverse geocoding failed: ${response.status}`);
    }

    const data = (await response.json()) as GeocodeResponse;
    if (data.status === 'ZERO_RESULTS') return null;
    if (data.status !== 'OK') {
      throw new Error(`Reverse geocoding failed: ${data.status}`);
    }

    const result = data.results?.[0];
    if (!result?.formatted_address) return null;
    return { name: placeNameFrom(result), address: result.formatted_address };
  }
}

export const googlePlacesService = new GooglePlacesService();
