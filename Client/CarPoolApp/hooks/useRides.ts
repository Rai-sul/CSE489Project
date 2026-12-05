import { useState, useCallback } from 'react';
import { rideService, CreateRideRequest } from '../services/ride.service';

export const useRides = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestRide = useCallback(async (data: CreateRideRequest) => {
    try {
      setLoading(true);
      setError(null);
      const response = await rideService.requestRide(data);
      if (response.success && response.data) {
        return { success: true, data: response.data };
      }
      throw new Error(response.message || 'Failed to request ride');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to request ride';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  }, []);

  const cancelRide = useCallback(async (rideId: string, reason?: string) => {
    try {
      setLoading(true);
      setError(null);
      const response = await rideService.cancelRide(rideId, reason);
      if (response.success) {
        return { success: true };
      }
      throw new Error(response.message || 'Failed to cancel ride');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to cancel ride';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    loading,
    error,
    requestRide,
    cancelRide,
  };
};
