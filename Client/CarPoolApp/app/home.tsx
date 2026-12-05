import LandingPage from '../components/LandingPage';
import { useGlobalContext, type Destination, type Location } from '../contexts/GlobalContext';
import { useRouter } from 'expo-router';

export default function HomeScreen() {
  const { userProfile, setPickupLocation, setSelectedDestination, setSelectedRideType } = useGlobalContext();
  const router = useRouter();

  const handleDestinationSelect = (
    destination: Destination,
    rideType?: 'female-only' | 'regular'
  ) => {
    setSelectedDestination(destination);
    setSelectedRideType(rideType ?? null);
    router.push('/ride-confirmation');
  };

  const handlePickupSelect = (location: Location) => {
    setPickupLocation(location);
  };

  const handleProfileClick = () => {
    router.push('/profile');
  };

  return (
    <LandingPage
      userProfile={userProfile}
      onDestinationSelect={handleDestinationSelect}
      onPickupSelect={handlePickupSelect}
      onProfileClick={handleProfileClick}
    />
  );
}