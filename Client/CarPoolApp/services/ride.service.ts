import { apiClient } from '../utils/apiClient';
import { API_ENDPOINTS } from '../config/api.config';
import type { ApiResponse, GenderPreference, Ride, VehicleType } from '../types';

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

export const rideService = {
  async requestRide(data: CreateRideRequest): Promise<ApiResponse<Ride>> {
    return apiClient.post(API_ENDPOINTS.RIDE.REQUEST, data);
  },

  async cancelRide(rideId: string, reason?: string): Promise<ApiResponse> {
    return apiClient.put(API_ENDPOINTS.RIDE.CANCEL(rideId), { reason });
  },
};
