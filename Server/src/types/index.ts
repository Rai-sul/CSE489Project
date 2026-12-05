export interface Location {
  latitude: number;
  longitude: number;
}

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type GenderPreference = 'FEMALE_ONLY' | 'ANY';
export type VehicleType = 'CAR' | 'CNG';

export interface User {
  id: string;
  email?: string;
  phone: string;
  phone_verified: boolean;
  full_name?: string;
  gender: Gender;
  gender_preference: GenderPreference;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type RideStatus =
  | 'CREATING_POOL'
  | 'PENDING'
  | 'MATCHED'
  | 'WAITING_FOR_DRIVER'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type PoolStatus =
  | 'WAITING_FOR_RIDERS'
  | 'WAITING_FOR_DRIVER'
  | 'DRIVER_ASSIGNED'
  | 'READY_TO_START'
  | 'STARTED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface Ride {
  id: string;
  user_id: string;
  pool_id: string | null;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string | null;
  pickup_h3_index: string;
  dropoff_lat: number;
  dropoff_lng: number;
  dropoff_address: string | null;
  dropoff_h3_index: string;
  vehicle_type: VehicleType;
  gender_restriction: GenderPreference;
  status: RideStatus;
  fare: number | null;
  distance_km: number | null;
  is_on_front_route: boolean;
  route_deviation_km: number | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  cancelled_reason: string | null;
}

export interface Pool {
  id: string;
  creator_user_id: string;
  status: PoolStatus;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string | null;
  pickup_h3_index: string;
  destination_lat: number;
  destination_lng: number;
  destination_address: string | null;
  destination_h3_index: string;
  vehicle_type: VehicleType;
  gender_restriction: GenderPreference;
  current_passengers: number;
  max_passengers: number;
  fare_per_person: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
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
  ride_id?: string;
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

export interface PoolSearchAnalytics {
  totalPoolsChecked: number;
  destinationHexagonsSearched: number;
  pickupHexagonsSearched: number;
  incompatibleReasons: Record<string, number>;
  searchRadius: number;
}

export * from './matching';
