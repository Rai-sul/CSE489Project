import { logger } from '../utils/logger';
import { FoundAddress, googlePlacesService } from './googlePlaces.service';
import { MapsQuota, mapsQuota } from './mapsQuota.service';
import { LatLng, PhotonService, PhotonSuggestion, photonService } from './photon.service';

export type PlaceSuggestion = { source: 'photon' } & PhotonSuggestion;

export interface SuggestionsResult {
  suggestions: PlaceSuggestion[];
  limited: boolean;
}

export interface PlaceLocationResult {
  location: LatLng | null;
  limited: boolean;
}

export interface AddressResult {
  address: FoundAddress | null;
  limited: boolean;
}

interface PhotonClient {
  autocomplete(input: string, near?: LatLng): Promise<PhotonSuggestion[]>;
  placeLocation(placeId: string): Promise<LatLng | null>;
}

const MIN_QUERY_LENGTH = 3;

export class PlaceSearchService {
  private readonly photon: PhotonClient;
  private readonly quota: MapsQuota;

  constructor(deps: {
    photon?: PhotonClient;
    quota?: MapsQuota;
  } = {}) {
    this.photon = deps.photon ?? photonService;
    this.quota = deps.quota ?? mapsQuota;
  }

  async getSuggestions(_userId: string, query: string, near?: LatLng): Promise<SuggestionsResult> {
    const text = query.trim();
    if (text.length < MIN_QUERY_LENGTH) return { suggestions: [], limited: false };

    const suggestions = await this.photon.autocomplete(text, near);
    return {
      suggestions: suggestions.map((suggestion) => ({ source: 'photon', ...suggestion })),
      limited: false,
    };
  }

  async getPlaceLocation(_userId: string, placeId: string): Promise<PlaceLocationResult> {
    return { location: await this.photon.placeLocation(placeId), limited: false };
  }

  async lookupAddress(userId: string, point: LatLng): Promise<AddressResult> {
    if (!this.quota.tryConsume(userId)) return { address: null, limited: true };

    try {
      return { address: await googlePlacesService.reverseGeocode(point), limited: false };
    } catch (error) {
      logger.warn('[PlaceSearch] Google reverse geocoding failed', { error });
      return { address: null, limited: false };
    }
  }
}

export const placeSearchService = new PlaceSearchService();
