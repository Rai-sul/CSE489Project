import React, { useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGlobalContext } from '../contexts/GlobalContext';
import { usePoolRealtime } from '../hooks/usePoolRealtime';

type PoolWaitingScreenProps = {
  onCancel: () => void;
};

export default function PoolWaitingScreen({ onCancel }: PoolWaitingScreenProps) {
  const [leaving, setLeaving] = useState(false);
  const { selectedPool, userProfile, cancelTrip } = useGlobalContext();
  const { pool, error } = usePoolRealtime(selectedPool?.id || null, userProfile?.id || null, selectedPool);
  const currentPassengers = pool?.current_passengers ?? selectedPool?.current_passengers ?? 1;

  const handleLeave = async () => {
    setLeaving(true);
    try {
      if (!await cancelTrip()) {
        Alert.alert('Could not leave pool', 'Please try again.');
        return;
      }
      onCancel();
    } finally {
      setLeaving(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-white p-6">
      <View className="w-full max-w-md items-center rounded-2xl border border-gray-200 p-6">
        <ActivityIndicator size="large" color="#1d4ed8" />
        <Text className="mt-5 text-xl font-bold text-gray-900">Looking for riders</Text>
        <Text className="mt-2 text-center text-gray-600">
          Your pool has {currentPassengers} {currentPassengers === 1 ? 'rider' : 'riders'}.
          We’ll update this screen as matching changes.
        </Text>
        {error && <Text className="mt-3 text-center text-red-600">{error}</Text>}
        <TouchableOpacity
          onPress={handleLeave}
          disabled={leaving}
          className="mt-6 w-full items-center rounded-xl border border-red-300 p-4"
        >
          {leaving
            ? <ActivityIndicator color="#b91c1c" />
            : <Text className="font-semibold text-red-700">Leave pool</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
