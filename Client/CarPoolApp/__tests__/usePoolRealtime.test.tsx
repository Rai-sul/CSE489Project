import { renderHook } from '@testing-library/react-native';
import { supabase } from '../lib/supabase';
import { poolService } from '../services/pool.service';
import { usePoolRealtime } from '../hooks/usePoolRealtime';

jest.mock('../lib/supabase', () => ({
  supabase: {
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

jest.mock('../services/pool.service', () => ({
  poolService: {
    getPoolById: jest.fn(),
  },
}));

type Channel = ReturnType<typeof supabase.channel>;

describe('usePoolRealtime', () => {
  const channels = new Map<string, Channel>();

  beforeEach(() => {
    jest.clearAllMocks();
    channels.clear();
    (poolService.getPoolById as jest.Mock).mockResolvedValue({
      success: false,
      message: 'Pool unavailable',
    });

    (supabase.channel as jest.Mock).mockImplementation((topic: string) => {
      const existing = channels.get(topic);
      if (existing) return existing;

      let subscribed = false;
      const channel = {
        on: jest.fn(() => {
          if (subscribed) {
            throw new Error(`cannot add postgres_changes callbacks for ${topic} after subscribe()`);
          }
          return channel;
        }),
        subscribe: jest.fn(() => {
          subscribed = true;
          return channel;
        }),
      } as unknown as Channel;
      channels.set(topic, channel);
      return channel;
    });
  });

  it('uses separate Supabase topics for concurrent consumers of the same pool', () => {
    const first = renderHook(() => usePoolRealtime('pool-1', 'rider-1'));
    const second = renderHook(() => usePoolRealtime('pool-1', 'rider-1'));

    const topics = (supabase.channel as jest.Mock).mock.calls.map(([topic]) => topic);
    expect(topics).toHaveLength(2);
    expect(new Set(topics).size).toBe(2);

    first.unmount();
    second.unmount();
  });
});
