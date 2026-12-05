import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabaseAdmin } from '../config/supabase';
import {
  GoogleCheckStats,
  InvalidCoordinatesError,
  PinNotRoutableError,
  PoolMatchOutcome,
  poolMatchingService,
} from '../services/poolMatching.service';
import { OsrmUnavailableError } from '../services/osrm.service';
import { lookupTimeService, SEARCH_TIMING } from '../services/lookupTime.service';
import { CreatePoolRequest, Pool, PoolStatus, Ride, RideStatus, Location, VehicleType } from '../types';
import { CONSTANTS } from '../config/constants';
import { h3Utils } from '../utils/h3.utils';
import { resolveGenderRestriction } from '../utils/genderRestriction';
import { logger } from '../utils/logger';
import { NEW_RIDER_ID, parseStoredStops, toStoredStops } from '../utils/stopOrder';
import { joinFilterRejection, joinRejectionFor } from '../utils/joinRules';

import { createdResponse, errorResponse, successResponse, unauthorizedResponse } from '../utils/response';

export class PoolController {
  async searchPools(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      const { pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, vehicle_type, gender_restriction } = req.query;

      if (!pickup_lat || !pickup_lng || !dropoff_lat || !dropoff_lng || !vehicle_type) {
        return errorResponse(res, 'MISSING_PARAMS', 'Missing required parameters', 400);
      }

      const pickup: Location = {
        latitude: parseFloat(pickup_lat as string),
        longitude: parseFloat(pickup_lng as string),
      };
      const dropoff: Location = {
        latitude: parseFloat(dropoff_lat as string),
        longitude: parseFloat(dropoff_lng as string),
      };

      // A female-only search is honoured only if the stored profile backs it.
      const genderRestriction = await resolveGenderRestriction(userId, gender_restriction as string);

      const searchResult = await poolMatchingService.searchPools({
        userId,
        pickup,
        dropoff,
        vehicleType: vehicle_type as VehicleType,
        genderRestriction,
      });

      successResponse(res, {
        pools: searchResult.matches,
        has_matches: searchResult.hasMatches,
        total_found: searchResult.totalPoolsFound,
        routing_unavailable: searchResult.routingUnavailable,
      });
    } catch (error) {
      if (error instanceof PinNotRoutableError) {
        return errorResponse(res, error.code, 'No road near your pin. Move it onto a street a car can reach.', 422);
      }
      if (error instanceof InvalidCoordinatesError) {
        return errorResponse(res, error.code, error.message, 400);
      }
      next(error);
    }
  }

  async createPool(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      const poolData: CreatePoolRequest = req.body;

      // Capacity is a property of the vehicle type, not of the request.
      const maxPassengers = CONSTANTS.VEHICLE_CAPACITY[poolData.vehicle_type as VehicleType];
      const genderRestriction = await resolveGenderRestriction(userId, poolData.gender_restriction);

      const pickup = {
        latitude: poolData.pickup_lat,
        longitude: poolData.pickup_lng,
      };

      const destination = {
        latitude: poolData.destination_lat,
        longitude: poolData.destination_lng,
      };

      const destinationH3 = h3Utils.latLngToH3(destination, 7);
      const pickupH3 = h3Utils.latLngToH3(pickup, 9);
      const dropoffH3 = h3Utils.latLngToH3(destination, 7);

      logger.info(`[Pool] Creating pool with destination H3: ${destinationH3}, vehicle: ${poolData.vehicle_type}, gender: ${genderRestriction}, capacity: ${maxPassengers}`);

      let creatorRide: Ride;
      if (poolData.ride_id) {
        const { data: requestedRide, error: rideError } = await supabaseAdmin
          .from('rides')
          .select('*')
          .eq('id', poolData.ride_id)
          .eq('user_id', userId)
          .single();

        if (rideError || !requestedRide) {
          return errorResponse(res, 'RIDE_NOT_FOUND', 'Ride request not found', 404);
        }

        const rideMatchesRequest =
          requestedRide.status === 'CREATING_POOL' &&
          !requestedRide.pool_id &&
          requestedRide.pickup_lat === poolData.pickup_lat &&
          requestedRide.pickup_lng === poolData.pickup_lng &&
          requestedRide.dropoff_lat === poolData.destination_lat &&
          requestedRide.dropoff_lng === poolData.destination_lng &&
          requestedRide.vehicle_type === poolData.vehicle_type &&
          requestedRide.gender_restriction === genderRestriction;

        if (!rideMatchesRequest) {
          return errorResponse(res, 'RIDE_REQUEST_MISMATCH', 'Ride request does not match this pool', 409);
        }

        creatorRide = requestedRide as Ride;
      } else {
        // Use location name instead of address for better user-friendliness in co-rider views.
        const { data: requestedRide, error: rideError } = await supabaseAdmin
          .from('rides')
          .insert({
            user_id: userId,
            pickup_lat: poolData.pickup_lat,
            pickup_lng: poolData.pickup_lng,
            pickup_address: poolData.pickup_name || poolData.pickup_address,
            pickup_h3_index: pickupH3,
            dropoff_lat: poolData.destination_lat,
            dropoff_lng: poolData.destination_lng,
            dropoff_address: poolData.destination_name || poolData.destination_address,
            dropoff_h3_index: dropoffH3,
            vehicle_type: poolData.vehicle_type,
            gender_restriction: genderRestriction,
            status: 'CREATING_POOL',
            distance_km: null,
          })
          .select()
          .single();

        if (rideError || !requestedRide) {
          logger.error(`[Pool] Failed to create ride for pool creator: ${rideError?.message || 'No ride returned'}`);
          throw rideError || new Error('Failed to create ride for pool creator');
        }

        creatorRide = requestedRide as Ride;
      }

      const { data: pool, error } = await supabaseAdmin
        .from('pools')
        .insert({
          creator_user_id: userId,
          pickup_lat: poolData.pickup_lat,
          pickup_lng: poolData.pickup_lng,
          pickup_address: poolData.pickup_name || poolData.pickup_address,
          pickup_h3_index: pickupH3,
          destination_lat: poolData.destination_lat,
          destination_lng: poolData.destination_lng,
          destination_address: poolData.destination_name || poolData.destination_address,
          destination_h3_index: destinationH3,
          vehicle_type: poolData.vehicle_type,
          max_passengers: maxPassengers,
          gender_restriction: genderRestriction,
          current_passengers: 1,
          status: 'WAITING_FOR_RIDERS' as PoolStatus,
          fare_per_person: null,
          base_distance_km: null,
          base_duration_minutes: null,
          // The creator's own two stops; every join re-plans the order.
          stop_order: toStoredStops([
            { rideId: creatorRide.id, type: 'PICKUP' },
            { rideId: creatorRide.id, type: 'DROPOFF' },
          ]),
        })
        .select()
        .single();

      if (error) {
        throw error;
      }

      // The creator's ride sits at PENDING while its pool waits for co-riders.
      // It becomes MATCHED once another rider joins.
      await supabaseAdmin
        .from('rides')
        .update({ pool_id: pool.id, status: 'PENDING' })
        .eq('id', creatorRide.id);

      // Add the creator as the first pool member with ride_id
      const { error: memberError } = await supabaseAdmin
        .from('pool_members')
        .insert({
          pool_id: pool.id,
          user_id: userId,
          ride_id: creatorRide.id,
          join_type: 'INITIAL',
          joined_at: new Date().toISOString(),
        });

      if (memberError) {
        logger.warn(`Failed to add creator as pool member: ${memberError.message}`);
      }

      // Start the 2-phase server-side timer (30s initial + 10s extended = 40s total)
      lookupTimeService.startLookupTimer(pool.id);

      createdResponse(res, {
        pool,
        ride: creatorRide,
        search_timing: {
          initial_seconds: SEARCH_TIMING.INITIAL_SECONDS,
          extended_seconds: SEARCH_TIMING.EXTENDED_SECONDS,
          total_seconds: SEARCH_TIMING.TOTAL_SECONDS,
          expires_at: new Date(Date.now() + SEARCH_TIMING.TOTAL_SECONDS * 1000).toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async joinPool(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      const { poolId } = req.params;
      const { ride_id } = req.body;

      const { data: ride, error: rideError } = await supabaseAdmin
        .from('rides')
        .select('*')
        .eq('id', ride_id)
        .eq('user_id', userId)
        .single();

      if (rideError || !ride) {
        return errorResponse(res, 'RIDE_NOT_FOUND', 'Ride not found', 404);
      }

      const candidate = await poolMatchingService.loadCandidate(poolId);
      if (!candidate) {
        return errorResponse(res, 'POOL_NOT_FOUND', 'Pool not found', 404);
      }
      const { pool } = candidate;

      // A repeated request for a join that went through (the app retries after
      // a timeout or a 5xx): answer as joined. Refusing it would make the app
      // cancel a ride that is in the pool.
      if (ride.pool_id === poolId && candidate.members.some((member) => member.rideId === ride.id)) {
        return successResponse(res, {
          pool_id: poolId,
          fare_per_person: pool.fare_per_person,
          current_passengers: pool.current_passengers,
          stop_order: parseStoredStops((pool as Pool & { stop_order?: unknown }).stop_order) ?? [],
          already_joined: true,
        });
      }

      // One line per join for tuning the rules: no coordinates or ids.
      const logJoin = (result: string, fields: Record<string, unknown> = {}) =>
        logger.info('[Match] join', {
          result,
          basic_filter_rejections: 0,
          valid_pool_count: 0,
          final_join_conflicts: 0,
          rejection_reason_counts: {},
          rule_set: null,
          google_requests: 0,
          google_failures: 0,
          google_rejections: 0,
          ...fields,
        });

      const now = new Date();
      const filtered = await joinFilterRejection(candidate, ride as Ride, userId, now);
      if (filtered) {
        logJoin(filtered.code, { basic_filter_rejections: 1 });
        return errorResponse(res, filtered.code, filtered.message, 400);
      }

      // The match again, on the ride row's own coordinates and this moment's limits.
      const rider = {
        rideId: NEW_RIDER_ID,
        pickup: { latitude: ride.pickup_lat, longitude: ride.pickup_lng },
        dropoff: { latitude: ride.dropoff_lat, longitude: ride.dropoff_lng },
      };
      const matchStartedAt = Date.now();
      const google: GoogleCheckStats = { requests: 0, latencyMs: 0, failures: 0, rejections: 0 };
      let outcome: PoolMatchOutcome;
      try {
        outcome = await poolMatchingService.matchPool(candidate, rider, { now, google: 'fetch', stats: google });
      } catch (error) {
        if (error instanceof OsrmUnavailableError) {
          logJoin(error.code);
          return errorResponse(res, error.code, 'Road routing is unavailable right now. Please try again shortly.', 503);
        }
        if (error instanceof PinNotRoutableError) {
          logJoin(error.code);
          return errorResponse(res, error.code, 'No road near your pickup or drop-off. Move the pin onto a street a car can reach.', 422);
        }
        if (error instanceof InvalidCoordinatesError) {
          logJoin(error.code);
          return errorResponse(res, error.code, error.message, 400);
        }
        throw error;
      }

      const matchFields = {
        match_ms: Date.now() - matchStartedAt,
        google_requests: google.requests,
        google_latency_ms: google.latencyMs,
        google_failures: google.failures,
        google_rejections: google.rejections,
        rule_set: outcome.ruleSet,
        traffic_checked: outcome.result.trafficChecked,
        osrm_leg_seconds: outcome.osrmLegSeconds,
        google_leg_seconds: outcome.googleLegSeconds,
      };
      if (!outcome.result.valid) {
        logJoin('ROUTE_NOT_COMPATIBLE', {
          ...matchFields,
          rejection_reason_counts: { [outcome.result.rejectionReason ?? 'UNKNOWN']: 1 },
        });
        return res.status(400).json({
          success: false,
          error: {
            code: 'ROUTE_NOT_COMPATIBLE',
            message: 'This pool no longer fits your trip',
            reason: outcome.result.rejectionReason,
          },
          timestamp: new Date().toISOString(),
        });
      }

      // The RPC saves this order only if the pool still has exactly these
      // riders; otherwise it refuses with POOL_CHANGED.
      const stopOrder = toStoredStops(outcome.result.stopOrder, { [NEW_RIDER_ID]: ride.id });
      const { data: joinResult, error: joinError } = await supabaseAdmin.rpc('atomic_join_pool', {
        p_pool_id: poolId,
        p_user_id: userId,
        p_ride_id: ride.id,
        p_stop_order: stopOrder,
        p_join_window_seconds: SEARCH_TIMING.TOTAL_SECONDS,
      });

      if (joinError) {
        // Anything the locked re-check rejected comes back as a code the
        // client can show and then refresh the pool list.
        const rejection = joinRejectionFor(joinError.message);
        logJoin(rejection?.code ?? 'JOIN_FAILED', { ...matchFields, valid_pool_count: 1, final_join_conflicts: rejection ? 1 : 0 });
        if (rejection) {
          return res.status(400).json({
            success: false,
            error: { code: rejection.code, message: rejection.message },
            timestamp: new Date().toISOString(),
          });
        }
        throw joinError;
      }

      // Everyone in the pool now shares it.
      await supabaseAdmin
        .from('rides')
        .update({
          status: 'MATCHED' as RideStatus,
          updated_at: new Date().toISOString(),
        })
        .in('id', [...candidate.members.map((member) => member.rideId), ride.id]);

      // Pool transitions (full pool → driver search) follow from the join.
      await lookupTimeService.handleMemberJoined(poolId);

      logJoin('JOINED', { ...matchFields, valid_pool_count: 1 });

      const you = outcome.result.riders.find((timing) => timing.rideId === NEW_RIDER_ID);
      successResponse(res, {
        pool_id: poolId,
        member_id: joinResult.member_id,
        fare_per_person: null,
        current_passengers: joinResult.current_passengers,
        stop_order: stopOrder,
        your_extra_minutes: Math.round((you?.extraSeconds ?? 0) / 60),
        traffic_checked: outcome.result.trafficChecked,
      });
    } catch (error) {
      next(error);
    }
  }

  async getPool(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      const { poolId } = req.params;

      const { data: pool, error } = await supabaseAdmin
        .from('pools')
        .select('*')
        .eq('id', poolId)
        .single();

      if (error) {
        logger.warn(`[Pool] Error fetching pool ${poolId}: ${error.message}`);
        return errorResponse(res, 'POOL_NOT_FOUND', 'Pool not found', 404);
      }

      if (!pool) {
        logger.warn(`[Pool] Pool ${poolId} not found in database`);
        return errorResponse(res, 'POOL_NOT_FOUND', 'Pool not found', 404);
      }

      // Calculate search timing based on pool creation time (single source of truth)
      // This works even if server restarted and timer is not in memory
      const searchTiming = pool.status === 'WAITING_FOR_RIDERS' && pool.created_at
        ? lookupTimeService.calculateTimerFromCreatedAt(pool.created_at)
        : null;

      successResponse(res, {
        pool,
        search_timing: searchTiming,
      });
    } catch (error) {
      next(error);
    }
  }

    async leavePool(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      const { poolId } = req.params;
      const { data: result, error } = await supabaseAdmin.rpc('atomic_leave_pool', {
        p_pool_id: poolId,
        p_user_id: userId,
      });

      if (error) throw error;
      if (!result.success) {
        if (result.reason === 'NOT_MEMBER') {
          return errorResponse(res, 'NOT_IN_POOL', result.message, 404);
        }
        if (result.reason === 'RIDE_IN_PROGRESS') {
          return errorResponse(res, 'RIDE_IN_PROGRESS', result.message, 400);
        }
        return errorResponse(res, result.reason, result.message, 400);
      }

      const { data: pool, error: poolError } = await supabaseAdmin
        .from('pools')
        .select('current_passengers')
        .eq('id', poolId)
        .maybeSingle();
      if (poolError) throw poolError;

      if (pool?.current_passengers === 0) {
        lookupTimeService.cancelLookupTimer(poolId);
        const { error: updateError } = await supabaseAdmin
          .from('pools')
          .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
          .eq('id', poolId);
        if (updateError) throw updateError;
      }

      successResponse(res, { message: 'Left pool successfully' });
    } catch (error) {
      next(error);
    }
  }
}

export const poolController = new PoolController();
