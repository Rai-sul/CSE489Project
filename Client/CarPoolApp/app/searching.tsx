import { useRouter } from 'expo-router';
import PoolWaitingScreen from '../components/PoolWaitingScreen';

export default function SearchingScreen() {
  const router = useRouter();
  
  const handleCancel = () => {
    router.replace('/home');
  };

  return <PoolWaitingScreen onCancel={handleCancel} />;
}