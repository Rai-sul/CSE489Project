import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Pool } from '../types';
import { poolService } from '../services/pool.service';

type PoolState = {
  pool: Pool | null;
  error: string | null;
};

const POLLING_INTERVAL_MS = 5000;

export const usePoolRealtime = (
  poolId: string | null,
  currentUserId: string | null,
  initialPool?: Pool | null
) => {
  const [pool, setPool] = useState<Pool | null>(initialPool || null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!poolId || !currentUserId) return;

    let active = true;
    const fetchPool = async () => {
      try {
        const response = await poolService.getPoolById(poolId);
        if (!active) return;
        if (!response.success || !response.data?.pool) {
          setError(response.message || 'Pool is no longer available.');
          return;
        }

        const updatedPool = response.data.pool;
        if (updatedPool.status === 'CANCELLED') {
          setPool(null);
          setError('This pool was cancelled.');
          return;
        }

        setPool(updatedPool);
        setError(null);
      } catch (fetchError) {
        if (active) {
          setError(fetchError instanceof Error ? fetchError.message : 'Failed to load pool.');
        }
      }
    };

    void fetchPool();
    const channel = supabase
      .channel(`pool-realtime:${poolId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'pools',
        filter: `id=eq.${poolId}`,
      }, () => void fetchPool())
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'pool_members',
        filter: `pool_id=eq.${poolId}`,
      }, () => void fetchPool())
      .subscribe();
    const polling = setInterval(() => void fetchPool(), POLLING_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(polling);
      void supabase.removeChannel(channel);
    };
  }, [poolId, currentUserId]);

  return { pool, error };
};
