export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type GenderPreference = 'ANY' | 'FEMALE_ONLY';
export type VehicleType = 'CAR' | 'CNG';

export interface User {
  id: string;
  email: string;
  phone?: string;
  full_name?: string;
  gender?: Gender;
  gender_preference?: GenderPreference;
  phone_verified?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  token_type?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

export type RideStatus =
  | 'CREATING_POOL'
  | 'PENDING'
  | 'MATCHED'
  | 'WAITING_FOR_DRIVER'
  | 'IN_PROGRESS'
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
  created_at: string;
  updated_at: string;
  cancelled_reason: string | null;
}

export type PoolStatus = 'WAITING_FOR_RIDERS' | 'WAITING_FOR_DRIVER' | 'CANCELLED' | 'COMPLETED';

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
  fare_per_person?: number | null;
  created_at: string;
  updated_at: string;
}

export interface PoolMatchSummary {
  poolId: string;
  currentPassengers: number;
  maxPassengers: number;
  seatsLeft: number;
  yourExtraMinutes: number;
}
