import { GenderPreference, VehicleType } from './user';

export type RideStatus =
  | 'CREATING_POOL'
  | 'PENDING'
  | 'MATCHED'
  | 'WAITING_FOR_DRIVER'
  | 'CANCELLED';

export type PoolStatus = 'WAITING_FOR_RIDERS' | 'WAITING_FOR_DRIVER' | 'CANCELLED';

export interface Ride {
  id: string;
  user_id: string;
  pool_id: string | null;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string | null;
  dropoff_lat: number;
  dropoff_lng: number;
  dropoff_address: string | null;
  vehicle_type: VehicleType;
  gender_restriction: GenderPreference;
  status: RideStatus;
  created_at: string;
  updated_at: string;
  cancelled_reason: string | null;
}

export interface Pool {
  id: string;
  creator_user_id: string;
  status: PoolStatus;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string | null;
  destination_lat: number;
  destination_lng: number;
  destination_address: string | null;
  vehicle_type: VehicleType;
  gender_restriction: GenderPreference;
  current_passengers: number;
  max_passengers: number;
  created_at: string;
  updated_at: string;
}

export interface PoolMember {
  id: string;
  pool_id: string;
  user_id: string;
  ride_id: string;
  join_type: 'INITIAL' | 'MATCHED';
  joined_at: string;
  left_at: string | null;
}

export interface CreateRideRequest {
  pickup_lat: number;
  pickup_lng: number;
  pickup_address?: string;
  dropoff_lat: number;
  dropoff_lng: number;
  dropoff_address?: string;
  vehicle_type: VehicleType;
  gender_restriction?: GenderPreference;
}

export interface CreatePoolRequest {
  pickup_lat: number;
  pickup_lng: number;
  pickup_address?: string;
  pickup_name?: string;
  destination_lat: number;
  destination_lng: number;
  destination_address?: string;
  destination_name?: string;
  vehicle_type: VehicleType;
  gender_restriction?: GenderPreference;
}

export interface JoinPoolRequest {
  ride_id: string;
}

export interface PoolSearchRequest {
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  vehicle_type: VehicleType;
  gender_restriction?: GenderPreference;
}

export interface PoolMatchSummary {
  poolId: string;
  currentPassengers: number;
  maxPassengers: number;
  seatsLeft: number;
  yourExtraMinutes: number;
}

export interface PoolSearchResult {
  pools: PoolMatchSummary[];
  has_matches: boolean;
  total_found: number;
}
