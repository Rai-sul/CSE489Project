import PersonalInfo from '../components/PersonalInfo';
import { useGlobalContext } from '../contexts/GlobalContext';
import { useAuthContext } from '../contexts/AuthContext';
import { useRouter } from 'expo-router';

export default function PersonalInfoScreen() {
  const { userProfile } = useGlobalContext();
  const { updateProfile } = useAuthContext();
  const router = useRouter();

  const handleBack = () => {
    router.back();
  };

  return (
    <PersonalInfo
      userProfile={userProfile}
      onBack={handleBack}
      onSave={(full_name, phone) => updateProfile({ full_name, phone })}
    />
  );
}
