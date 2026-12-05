import { VehicleType } from '../types';

export const CONSTANTS = {
  // Passenger capacity is fixed per vehicle type and derived on the server.
  VEHICLE_CAPACITY: {
    CNG: 2,
    CAR: 3,
  } as Record<VehicleType, number>,
};
