import { config } from '../config/env';
import { Location, TrafficLeg } from '../types';

const ROUTES_BASE_URL = 'https://routes.googleapis.com';
const TRAFFIC_CHECK_TIMEOUT_MS = 5000;

type RoutesApiFailureReason =
  | 'SERVICE_DISABLED'
  | 'PERMISSION_DENIED'
  | 'RATE_LIMITED'
  | 'INVALID_REQUEST'
  | 'NETWORK_ERROR'
  | 'MALFORMED_RESPONSE';

interface RoutesApiResponse {
  routes?: Array<{
    legs?: Array<{
      distanceMeters?: number;
      duration?: string;
      staticDuration?: string;
    }>;
  }>;
}

interface RoutesApiFailure {
  reason: RoutesApiFailureReason;
  status?: number;
  retryAt: number;
}

export class GoogleMapsService {
  private readonly apiKey = config.googleMaps.apiKey;
  private routesApiFailure: RoutesApiFailure | null = null;

  constructor() {
    if (!this.apiKey) {
      console.warn('[GoogleMapsService] GOOGLE_MAPS_API_KEY is not configured; traffic checks are disabled.');
    }
  }

  private canRequestRoutes(): boolean {
    return !this.routesApiFailure || Date.now() >= this.routesApiFailure.retryAt;
  }

  isTrafficCheckAvailable(): boolean {
    return !!this.apiKey && this.canRequestRoutes();
  }

  async computeLegDurations(orderedStops: Location[]): Promise<TrafficLeg[] | null> {
    if (!this.apiKey || orderedStops.length < 2 || !this.canRequestRoutes()) return null;

    const asStop = (location: Location) => ({
      location: { latLng: { latitude: location.latitude, longitude: location.longitude } },
      sideOfRoad: true,
      vehicleStopover: true,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRAFFIC_CHECK_TIMEOUT_MS);
    try {
      const response = await fetch(`${ROUTES_BASE_URL}/directions/v2:computeRoutes`, {
        signal: controller.signal,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': 'routes.legs.duration,routes.legs.staticDuration,routes.legs.distanceMeters',
        },
        body: JSON.stringify({
          origin: asStop(orderedStops[0]),
          destination: asStop(orderedStops[orderedStops.length - 1]),
          intermediates: orderedStops.slice(1, -1).map(asStop),
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
          computeAlternativeRoutes: false,
        }),
      });

      if (!response.ok) {
        const responseText = await response.text();
        this.recordRoutesApiFailure(response.status, responseText);
        console.error(`[GoogleMapsService] Traffic check error: ${response.status} ${responseText}`);
        return null;
      }

      const legs = (await response.json() as RoutesApiResponse).routes?.[0]?.legs;
      if (!Array.isArray(legs) || legs.length !== orderedStops.length - 1) {
        this.recordRoutesApiFailure(response.status);
        console.error('[GoogleMapsService] Traffic check returned legs that do not match the stops');
        return null;
      }

      this.routesApiFailure = null;
      return legs.map((leg) => ({
        durationSeconds: this.parseGoogleDuration(leg.duration),
        staticDurationSeconds: this.parseGoogleDuration(leg.staticDuration ?? leg.duration),
        distanceMeters: leg.distanceMeters ?? 0,
      }));
    } catch (error) {
      this.recordRoutesApiFailure(null);
      console.error('[GoogleMapsService] Traffic check failed:', error);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private recordRoutesApiFailure(status: number | null, responseText = ''): void {
    const normalized = responseText.toUpperCase();
    let reason: RoutesApiFailureReason;
    let cooldownMs: number;

    if (status === null) {
      reason = 'NETWORK_ERROR';
      cooldownMs = 30_000;
    } else if (status >= 200 && status < 300) {
      reason = 'MALFORMED_RESPONSE';
      cooldownMs = 60_000;
    } else if (normalized.includes('SERVICE_DISABLED')) {
      reason = 'SERVICE_DISABLED';
      cooldownMs = 30 * 60_000;
    } else if (status === 403) {
      reason = 'PERMISSION_DENIED';
      cooldownMs = 30 * 60_000;
    } else if (status === 429) {
      reason = 'RATE_LIMITED';
      cooldownMs = 60_000;
    } else if (status >= 500) {
      reason = 'NETWORK_ERROR';
      cooldownMs = 30_000;
    } else {
      reason = 'INVALID_REQUEST';
      cooldownMs = 5 * 60_000;
    }

    this.routesApiFailure = {
      reason,
      ...(status !== null ? { status } : {}),
      retryAt: Date.now() + cooldownMs,
    };
  }

  private parseGoogleDuration(value?: string): number {
    if (!value) return 0;
    const seconds = Number.parseFloat(value.replace(/s$/, ''));
    return Number.isFinite(seconds) ? seconds : 0;
  }
}

export const googleMapsService = new GoogleMapsService();
