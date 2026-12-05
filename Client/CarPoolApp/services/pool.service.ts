import { apiClient } from '../utils/apiClient';
import { API_ENDPOINTS } from '../config/api.config';
import type {
  ApiResponse,
  GenderPreference,
  Pool,
  PoolMatchSummary,
  Ride,
  VehicleType,
} from '../types';

type StopType = 'PICKUP' | 'DROPOFF';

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

export interface SearchTiming {
  elapsedSeconds: number;
  remainingSeconds: number;
  phase: 'INITIAL' | 'EXTENDED' | 'EXPIRED';
  isExpired: boolean;
  initialSeconds: number;
  extendedSeconds: number;
  totalSeconds: number;
}

export interface CreatePoolResponse {
  pool: Pool;
  ride: Ride;
  search_timing: {
    initial_seconds: number;
    extended_seconds: number;
    total_seconds: number;
    expires_at: string;
  };
}

export interface JoinPoolRequest {
  ride_id: string;
}

export interface JoinPoolResponse {
  pool_id: string;
  member_id: string;
  fare: number | null;
  fare_per_person: number | null;
  current_passengers: number;
  stop_order: Array<{ ride_id: string; type: StopType; done_at?: string }>;
  your_extra_minutes: number;
  traffic_checked: boolean;
}

export interface SearchPoolsParams {
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  vehicle_type: VehicleType;
  gender_restriction?: GenderPreference;
}

export interface PoolSearchResult {
  pools: PoolMatchSummary[];
  has_matches: boolean;
  total_found: number;
  routing_unavailable?: boolean;
}

export interface GetPoolResponse {
  pool: Pool;
  search_timing: SearchTiming | null;
}

export const poolService = {
  async createPool(data: CreatePoolRequest): Promise<ApiResponse<CreatePoolResponse>> {
    return apiClient.post(API_ENDPOINTS.POOL.CREATE, data);
  },

  async getPoolById(poolId: string): Promise<ApiResponse<GetPoolResponse>> {
    return apiClient.get(API_ENDPOINTS.POOL.GET_BY_ID(poolId));
  },

  async joinPool(poolId: string, data: JoinPoolRequest): Promise<ApiResponse<JoinPoolResponse>> {
    return apiClient.post(API_ENDPOINTS.POOL.JOIN(poolId), data);
  },

  async leavePool(poolId: string): Promise<ApiResponse<{ message: string }>> {
    return apiClient.post(API_ENDPOINTS.POOL.LEAVE(poolId));
  },

  async searchPools(params: SearchPoolsParams): Promise<ApiResponse<PoolSearchResult>> {
    return apiClient.get(API_ENDPOINTS.POOL.SEARCH, params);
  },
};
