import SettingsScreen from '../components/SettingsScreen';
import { useRouter } from 'expo-router';

export default function Settings() {
  const router = useRouter();

  const handleBack = () => {
    router.back();
  };

  return <SettingsScreen onBack={handleBack} />;
}
