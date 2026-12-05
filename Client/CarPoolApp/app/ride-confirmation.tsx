
import RideConfirmation from '../components/RideConfirmation';
import { useGlobalContext } from '../contexts/GlobalContext';
import { useRouter } from 'expo-router';
import type { Pool } from '../types';

export default function RideConfirmationScreen() {
  const { userProfile, pickupLocation, selectedDestination, selectedRideType, setSelectedPool, startTrip } = useGlobalContext();
  const router = useRouter();

  const handlePoolSelect = (pool: Pool) => {
    setSelectedPool(pool);
    void startTrip(pool);
    router.replace('/searching');
  };

  const handleBack = () => {
    router.back();
  };

  return (
    <RideConfirmation
      pickupLocation={pickupLocation}
      destination={selectedDestination}
      userProfile={userProfile}
      rideType={selectedRideType}
      onPoolSelect={handlePoolSelect}
      onBack={handleBack}
    />
  );
}
