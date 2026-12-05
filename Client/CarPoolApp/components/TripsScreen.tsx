import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { UserProfile } from '../contexts/GlobalContext';

type TripsScreenProps = {
  userProfile: UserProfile | null;
  onBookRide?: () => void;
};

export default function TripsScreen({ userProfile, onBookRide }: TripsScreenProps) {
  const [activeTab, setActiveTab] = useState<'past' | 'upcoming'>('past');
  const actionColor = userProfile?.gender === 'female' ? '#db2777' : '#2563eb';

  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="flex-row border-b border-gray-200">
        {(['past', 'upcoming'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === tab }}
            onPress={() => setActiveTab(tab)}
            className={`h-12 flex-1 items-center justify-center ${
              activeTab === tab ? 'border-b-2 border-blue-600' : ''
            }`}
          >
            <Text className={activeTab === tab ? 'font-semibold text-blue-600' : 'text-gray-600'}>
              {tab === 'past' ? 'Past Trips' : 'Upcoming'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-center text-gray-600">
          {activeTab === 'past' ? 'Your completed trips will appear here.' : 'You have no upcoming rides.'}
        </Text>
        {onBookRide && (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onBookRide}
            className="mt-5 rounded-xl px-6 py-3"
            style={{ backgroundColor: actionColor }}
          >
            <Text className="font-semibold text-white">Find a pool</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}
