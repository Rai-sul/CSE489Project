import { logger } from '../utils/logger';

const PHOTON_BASE_URL = 'https://photon.komoot.io/';
const REQUEST_TIMEOUT_MS = 5000;
const BANGLADESH_BOUNDS = '88.0,20.5,92.8,26.8';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface PhotonSuggestion {
  placeId: string;
  name: string;
  address: string;
}

export interface PhotonAddress {
  name: string;
  address: string;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: number[];
  };
  properties?: {
    osm_id?: number | string;
    osm_type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    city?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

function isValidLocation(point: LatLng): boolean {
  return Number.isFinite(point.latitude)
    && point.latitude >= -90
    && point.latitude <= 90
    && Number.isFinite(point.longitude)
    && point.longitude >= -180
    && point.longitude <= 180;
}

function addressFor(properties: NonNullable<PhotonFeature['properties']>): string {
  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  const parts = [properties.name, street, properties.city, properties.district, properties.county, properties.state, properties.country]
    .filter((part): part is string => Boolean(part?.trim()));

  return parts.map((part) => part.trim()).filter((part, index, trimmedParts) =>
    trimmedParts.findIndex((candidate) => candidate.toLowerCase() === part.toLowerCase()) === index
  ).join(', ');
}

function placeIdFor(
  osmType: string,
  osmId: number | string,
  longitude: number,
  latitude: number
): string {
  const encodeCoordinate = (value: number) =>
    `${value < 0 ? 'm' : 'p'}${Math.round(Math.abs(value) * 1_000_000)}`;
  return `photon-${osmType}-${osmId}-${encodeCoordinate(latitude)}-${encodeCoordinate(longitude)}`;
}

function addressForFeature(feature: PhotonFeature): PhotonAddress | null {
  const properties = feature.properties;
  if (!properties || properties.countrycode?.toLowerCase() !== 'bd') return null;

  const name = properties.name?.trim() || properties.street?.trim() || properties.city?.trim();
  if (!name) return null;
  return { name, address: addressFor(properties) };
}

function isValidOsmId(value: number | string): boolean {
  return typeof value === 'number'
    ? Number.isSafeInteger(value) && value >= 0
    : /^\d+$/.test(value);
}

export class PhotonService {
  async autocomplete(input: string, near?: LatLng): Promise<PhotonSuggestion[]> {
    const url = new URL('api/', PHOTON_BASE_URL);
    url.searchParams.set('q', input);
    url.searchParams.set('limit', '10');
    url.searchParams.set('lang', 'en');
    url.searchParams.set('bbox', BANGLADESH_BOUNDS);

    if (near && isValidLocation(near)) {
      url.searchParams.set('lat', String(near.latitude));
      url.searchParams.set('lon', String(near.longitude));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Photon returned HTTP ${response.status}`);
      }

      const data = await response.json() as PhotonResponse;
      return (data.features ?? []).flatMap((feature) => {
        const properties = feature.properties;
        const coordinates = feature.geometry?.coordinates;
        const longitude = coordinates?.[0];
        const latitude = coordinates?.[1];
        const osmId = properties?.osm_id;
        const osmType = properties?.osm_type;

        if (
          properties?.countrycode?.toLowerCase() !== 'bd'
          || !osmType
          || !/^(?:N|W|R)$/.test(osmType)
          || osmId === undefined
          || !isValidOsmId(osmId)
          || typeof longitude !== 'number'
          || typeof latitude !== 'number'
          || !isValidLocation({ latitude, longitude })
        ) {
          return [];
        }

        const name = properties.name?.trim() || properties.street?.trim() || properties.city?.trim();
        if (!name) return [];

        return [{
          placeId: placeIdFor(osmType, osmId, longitude, latitude),
          name,
          address: addressFor(properties),
        }];
      });
    } catch (error) {
      logger.warn('[Photon] Destination search failed', {
        error: error instanceof Error ? error.message : 'Unknown provider error',
      });
      throw new Error('Destination search is temporarily unavailable.');
    } finally {
      clearTimeout(timer);
    }
  }

  async reverseGeocode(point: LatLng): Promise<PhotonAddress | null> {
    if (!isValidLocation(point)) return null;

    const url = new URL('reverse', PHOTON_BASE_URL);
    url.searchParams.set('lat', String(point.latitude));
    url.searchParams.set('lon', String(point.longitude));
    url.searchParams.set('lang', 'en');
    url.searchParams.set('limit', '1');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`Photon returned HTTP ${response.status}`);
      const data = await response.json() as PhotonResponse;
      const feature = data.features?.[0];
      return feature ? addressForFeature(feature) : null;
    } catch (error) {
      logger.warn('[Photon] Reverse geocoding failed', {
        error: error instanceof Error ? error.message : 'Unknown provider error',
      });
      throw new Error('Address lookup is temporarily unavailable.');
    } finally {
      clearTimeout(timer);
    }
  }

  async placeLocation(placeId: string): Promise<LatLng | null> {
    const match = /^photon-(?:N|W|R)-\d+-([pm]\d+)-([pm]\d+)$/.exec(placeId);
    if (!match) return null;

    const decodeCoordinate = (value: string) =>
      (value[0] === 'm' ? -1 : 1) * Number(value.slice(1)) / 1_000_000;
    const latitude = decodeCoordinate(match[1]);
    const longitude = decodeCoordinate(match[2]);
    const location = { latitude, longitude };
    return isValidLocation(location) ? location : null;
  }
}

export const photonService = new PhotonService();
