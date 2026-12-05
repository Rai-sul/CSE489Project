import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthContext } from '../contexts/AuthContext';
import type { UserProfile } from '../contexts/GlobalContext';

type ProfileScreenProps = {
  userProfile: UserProfile | null;
};

export default function ProfileScreen({ userProfile }: ProfileScreenProps) {
  const router = useRouter();
  const { logout } = useAuthContext();
  const name = [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ') || 'Rider';

  const confirmLogout = () => {
    Alert.alert('Log out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/login');
        },
      },
    ]);
  };

  return (
    <View className="flex-1 bg-gray-50 px-5 pt-12">
      <Text className="mb-6 text-2xl font-bold text-gray-900">Profile</Text>
      <View className="mb-5 rounded-2xl bg-white p-5">
        <Text className="text-xl font-semibold text-gray-900">{name}</Text>
        <Text className="mt-1 text-gray-600">{userProfile?.email || 'No email set'}</Text>
        <Text className="mt-1 text-gray-600">{userProfile?.phone || 'No phone number set'}</Text>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        className="mb-3 rounded-xl bg-white p-4"
        onPress={() => router.push('/personal-info')}
      >
        <Text className="font-semibold text-gray-900">Edit personal information</Text>
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="button"
        className="rounded-xl bg-white p-4"
        onPress={confirmLogout}
      >
        <Text className="font-semibold text-red-600">Log out</Text>
      </TouchableOpacity>
    </View>
  );
}
