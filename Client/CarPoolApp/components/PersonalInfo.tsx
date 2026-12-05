import { useEffect, useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Mail, Phone, User } from './Icons';
import { Input } from './ui/input';
import type { UserProfile } from '../contexts/GlobalContext';

type PersonalInfoProps = {
  userProfile: UserProfile | null;
  onBack: () => void;
  onSave: (fullName: string, phone: string) => Promise<{ success: boolean; error?: string }>;
};

export default function PersonalInfo({ userProfile, onBack, onSave }: PersonalInfoProps) {
  const [fullName, setFullName] = useState(userProfile?.full_name || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(userProfile?.full_name || '');
    setPhone(userProfile?.phone || '');
  }, [userProfile]);

  const handleSave = async () => {
    if (!fullName.trim()) {
      Alert.alert('Name required', 'Enter your name before saving.');
      return;
    }

    setSaving(true);
    try {
      const result = await onSave(fullName.trim(), phone.trim());
      if (!result.success) {
        Alert.alert('Could not update profile', result.error || 'Please try again.');
        return;
      }
      onBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-gray-50 px-5 pt-12">
      <TouchableOpacity accessibilityRole="button" onPress={onBack} className="mb-6">
        <Text className="text-blue-700">Back</Text>
      </TouchableOpacity>
      <Text className="mb-6 text-2xl font-bold text-gray-900">Personal information</Text>
      <View className="rounded-2xl bg-white p-5">
        <View className="mb-5 flex-row items-center gap-3">
          <User className="h-5 w-5 text-gray-500" />
          <View className="flex-1">
            <Text className="mb-2 text-sm text-gray-600">Full name</Text>
            <Input value={fullName} onChangeText={setFullName} autoCapitalize="words" />
          </View>
        </View>
        <View className="mb-5 flex-row items-center gap-3">
          <Mail className="h-5 w-5 text-gray-500" />
          <View className="flex-1">
            <Text className="mb-2 text-sm text-gray-600">Email</Text>
            <Text className="py-3 text-gray-700">{userProfile?.email || 'Not set'}</Text>
          </View>
        </View>
        <View className="flex-row items-center gap-3">
          <Phone className="h-5 w-5 text-gray-500" />
          <View className="flex-1">
            <Text className="mb-2 text-sm text-gray-600">Phone number</Text>
            <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          </View>
        </View>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        className={`mt-5 items-center rounded-xl bg-blue-700 p-4 ${saving ? 'opacity-60' : ''}`}
        disabled={saving}
        onPress={handleSave}
      >
        <Text className="font-semibold text-white">{saving ? 'Saving...' : 'Save changes'}</Text>
      </TouchableOpacity>
    </View>
  );
}
