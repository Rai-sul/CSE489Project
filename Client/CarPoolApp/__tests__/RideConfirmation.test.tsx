import { fireEvent, render, waitFor } from '@testing-library/react-native';
import RideConfirmation from '../components/RideConfirmation';
import { usePools } from '../hooks/usePools';
import { useRides } from '../hooks/useRides';
import { poolService } from '../services/pool.service';
import type { Pool } from '../types';

jest.mock('react-native-safe-area-context', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react-native-safe-area-context/jest/mock').default
);

jest.mock('../hooks/usePools', () => ({ usePools: jest.fn() }));
jest.mock('../hooks/useRides', () => ({ useRides: jest.fn() }));
jest.mock('../services/pool.service', () => ({
  poolService: { getPoolById: jest.fn() },
}));

const pickup = {
  name: 'Pickup',
  address: 'Pickup Road',
  latitude: 23.8,
  longitude: 90.4,
};
const destination = {
  name: 'Drop-off',
  address: 'Drop-off Road',
  latitude: 23.81,
  longitude: 90.41,
};
const ride = { id: 'ride-1' };
const pool: Pool = {
  id: 'pool-1',
  creator_user_id: 'rider-1',
  status: 'WAITING_FOR_RIDERS',
  pickup_lat: pickup.latitude,
  pickup_lng: pickup.longitude,
  pickup_address: pickup.address,
  destination_lat: destination.latitude!,
  destination_lng: destination.longitude!,
  destination_address: destination.address,
  vehicle_type: 'CAR',
  gender_restriction: 'ANY',
  current_passengers: 1,
  max_passengers: 3,
  created_at: '2026-12-05T00:00:00.000Z',
  updated_at: '2026-12-05T00:00:00.000Z',
};

const mockSearchPools = jest.fn();
const mockCreatePool = jest.fn();
const mockJoinPool = jest.fn();
const mockRequestRide = jest.fn();

describe('RideConfirmation pool search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (usePools as jest.Mock).mockReturnValue({
      searchPools: mockSearchPools,
      createPool: mockCreatePool,
      joinPool: mockJoinPool,
    });
    (useRides as jest.Mock).mockReturnValue({ requestRide: mockRequestRide });
    mockRequestRide.mockResolvedValue({ success: true, data: ride });
  });

  it('submits the ride request and creates a waiting pool when no matches are found', async () => {
    const onPoolSelect = jest.fn();
    mockSearchPools.mockResolvedValue({ success: true, data: { pools: [] } });
    mockCreatePool.mockResolvedValue({ success: true, data: { pool } });

    const screen = render(
      <RideConfirmation
        pickupLocation={pickup}
        destination={destination}
        userProfile={null}
        rideType={null}
        onPoolSelect={onPoolSelect}
        onBack={jest.fn()}
      />
    );
    fireEvent.press(screen.getByText('Car'));
    fireEvent.press(screen.getByText('Search Pool'));

    await waitFor(() => expect(onPoolSelect).toHaveBeenCalledWith(pool));
    expect(mockRequestRide).toHaveBeenCalledWith(expect.objectContaining({
      pickup_lat: pickup.latitude,
      dropoff_lat: destination.latitude,
      vehicle_type: 'CAR',
    }));
    expect(mockSearchPools).toHaveBeenCalledWith(expect.objectContaining({
      pickup_lat: pickup.latitude,
      dropoff_lat: destination.latitude,
      vehicle_type: 'CAR',
    }));
    expect(mockCreatePool).toHaveBeenCalledWith(expect.objectContaining({
      ride_id: ride.id,
      pickup_name: pickup.name,
      destination_name: destination.name,
    }));
  });

  it('shows matching pools and joins one with the submitted ride id', async () => {
    const onPoolSelect = jest.fn();
    mockSearchPools.mockResolvedValue({
      success: true,
      data: {
        pools: [{
          poolId: pool.id,
          currentPassengers: 1,
          maxPassengers: 3,
          seatsLeft: 2,
          yourExtraMinutes: 2,
        }],
      },
    });
    mockJoinPool.mockResolvedValue({ success: true });
    (poolService.getPoolById as jest.Mock).mockResolvedValue({
      success: true,
      data: { pool },
    });

    const screen = render(
      <RideConfirmation
        pickupLocation={pickup}
        destination={destination}
        userProfile={null}
        rideType={null}
        onPoolSelect={onPoolSelect}
        onBack={jest.fn()}
      />
    );
    fireEvent.press(screen.getByText('Car'));
    fireEvent.press(screen.getByText('Search Pool'));

    fireEvent.press(await screen.findByText('Join this pool'));
    await waitFor(() => expect(onPoolSelect).toHaveBeenCalledWith(pool));
    expect(mockJoinPool).toHaveBeenCalledWith(pool.id, ride.id);
    expect(mockCreatePool).not.toHaveBeenCalled();
  });
});
