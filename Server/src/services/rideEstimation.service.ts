import { Location, VehicleType } from '../types';
import { fareService, FareBreakdown } from './fare.service';
import { calculateDistance, estimateTravelTime } from '../utils/helper';
import { osrmService, OsrmNoSegmentError, OsrmUnavailableError } from './osrm.service';

// ============================================
// RIDE ESTIMATION TYPES
// ============================================

export interface RideEstimate {
  // Distance and time
  distanceKm: number;
  durationMinutes: number; // OSRM free-flow duration
  durationInTraffic: number; // Kept for API compatibility; same as durationMinutes without live traffic
  
  // Fare estimates for different passenger counts
  fareEstimates: {
    solo: number;
    with2Passengers: number;
    with3Passengers: number;
    with4Passengers: number;
  };
  
  // Current estimate based on expected pool size
  estimatedFare: number;
  estimatedSavings: number;
  
  // Route information
  route?: {
    summary: string;
  };
  
  // Traffic-aware data
  trafficLevel: 'unavailable';
  alternativeRoutes: AlternativeRoute[];
  selectedRouteReason: string; // Why this route was selected (e.g., "Fastest route with light traffic")
}

export interface AlternativeRoute {
  distanceKm: number;
  durationMinutes: number;
  durationInTraffic: number;
  description: string;
  timeDifference: number; // Difference from best route in minutes (+ve means slower)
  trafficLevel: 'unavailable';
}

export interface PoolMemberLocation {
  userId: string;
  pickup: Location;
  dropoff: Location;
  pickupAddress?: string;
  dropoffAddress?: string;
}

// ============================================
// RIDE ESTIMATION SERVICE
// ============================================

export class RideEstimationService {
  /**
   * Get ride estimate for pickup to destination
   * Shows ETA and fare before user confirms ride
   * Uses OSRM road distance and free-flow duration. Live traffic is unavailable.
   */
  async getRideEstimate(
    pickup: Location,
    destination: Location,
    vehicleType: VehicleType,
    estimatedPassengers: number = 2
  ): Promise<RideEstimate> {
    let distanceKm: number;
    let durationMinutes: number;
    let routeSummary = 'OpenStreetMap road route';
    try {
      const table = await osrmService.getTable([pickup, destination], vehicleType);
      const roadDistance = table.distances[0]?.[1];
      const roadDuration = table.durations[0]?.[1];
      if (typeof roadDistance !== 'number' || typeof roadDuration !== 'number') {
        throw new OsrmNoSegmentError('No road route between the selected points', null);
      }
      distanceKm = roadDistance / 1000;
      durationMinutes = Math.ceil(roadDuration / 60);
    } catch (error) {
      if (!(error instanceof OsrmUnavailableError) && !(error instanceof OsrmNoSegmentError)) throw error;
      distanceKm = calculateDistance(
        pickup.latitude,
        pickup.longitude,
        destination.latitude,
        destination.longitude
      );
      durationMinutes = estimateTravelTime(distanceKm);
      routeSummary = 'Straight-line estimate; road routing unavailable';
    }
    const durationInTraffic = durationMinutes;
    const route = { summary: routeSummary };
    const alternativeRoutes: AlternativeRoute[] = [];
    const trafficLevel = 'unavailable' as const;
    const selectedRouteReason = 'Live traffic is not available; estimate uses OpenStreetMap road data';

    // Calculate fare for different passenger counts using the OSRM duration.
    const soloFare = fareService.calculateFullFare(distanceKm, durationInTraffic, vehicleType, 1);
    const fare2 = fareService.calculateFullFare(distanceKm, durationInTraffic, vehicleType, 2);
    const fare3 = fareService.calculateFullFare(distanceKm, durationInTraffic, vehicleType, 3);
    const fare4 = fareService.calculateFullFare(distanceKm, durationInTraffic, vehicleType, 4);

    // Get estimate based on expected passengers
    const estimatedFareBreakdown = fareService.calculateFullFare(
      distanceKm,
      durationInTraffic,
      vehicleType,
      estimatedPassengers
    );

    return {
      distanceKm: Math.round(distanceKm * 10) / 10,
      durationMinutes,
      durationInTraffic,
      fareEstimates: {
        solo: soloFare.displayedFare,
        with2Passengers: fare2.farePerPerson,
        with3Passengers: fare3.farePerPerson,
        with4Passengers: fare4.farePerPerson,
      },
      estimatedFare: estimatedFareBreakdown.farePerPerson,
      estimatedSavings: estimatedFareBreakdown.savings,
      route,
      trafficLevel,
      alternativeRoutes,
      selectedRouteReason,
    };
  }

  /**
   * Recalculate fare when pool membership changes. The route's distance and
   * time come from OSRM along the pool's stop order (the join's match, or
   * smartRouteService.routeTotals); the formula is unchanged.
   */
  async recalculatePoolFare(
    members: PoolMemberLocation[],
    vehicleType: VehicleType,
    route: { distanceKm: number; durationMinutes: number }
  ): Promise<{
    farePerPerson: number;
    totalFare: number;
    breakdown: FareBreakdown;
    memberFares: Array<{
      userId: string;
      fare: number;
      distanceKm: number;
      savings: number;
    }>;
  }> {
    if (members.length === 0) {
      return {
        farePerPerson: 0,
        totalFare: 0,
        breakdown: {
          baseFare: 0,
          distanceFare: 0,
          timeFare: 0,
          poolDiscount: 0,
          fullPoolBonus: 0,
          displayedFare: 0,
          actualCharge: 0,
          platformSurcharge: 0,
          savings: 0,
          farePerPerson: 0,
        },
        memberFares: [],
      };
    }

    // Calculate full fare breakdown
    const breakdown = fareService.calculateFullFare(
      route.distanceKm,
      route.durationMinutes,
      vehicleType,
      members.length
    );

    // Calculate individual member fares based on their trip distance
    const memberFares = await Promise.all(
      members.map(async (member) => {
        const memberDistance = calculateDistance(
          member.pickup.latitude,
          member.pickup.longitude,
          member.dropoff.latitude,
          member.dropoff.longitude
        );
        const memberDuration = estimateTravelTime(memberDistance);

        // Solo fare for comparison
        const soloFare = fareService.calculateFullFare(memberDistance, memberDuration, vehicleType, 1);

        // Member's share (proportional to their distance)
        const distanceRatio = route.distanceKm > 0 ? memberDistance / route.distanceKm : 0;
        const memberFare = Math.round(breakdown.farePerPerson * distanceRatio * members.length);

        return {
          userId: member.userId,
          fare: Math.max(memberFare, breakdown.farePerPerson), // At least the average
          distanceKm: Math.round(memberDistance * 10) / 10,
          savings: Math.max(0, soloFare.displayedFare - breakdown.farePerPerson),
        };
      })
    );

    return {
      farePerPerson: breakdown.farePerPerson,
      totalFare: breakdown.displayedFare * members.length,
      breakdown,
      memberFares,
    };
  }
}

export const rideEstimationService = new RideEstimationService();
