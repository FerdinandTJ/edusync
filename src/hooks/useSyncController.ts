import { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { cacheAcademicData, db } from '../lib/localDb';
import { isSupabaseConfigured } from '../lib/supabase';
import { pullAcademicData, refreshGrades, syncPendingGrades } from '../lib/sync';
import type { SyncState } from '../lib/types';
import { useOnlineStatus } from './useOnlineStatus';

export function useSyncController(graderId?: string) {
  const isOnline = useOnlineStatus();
  const [syncState, setSyncState] = useState<SyncState>(() => (navigator.onLine ? 'synced' : 'offline'));
  const [lastError, setLastError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const subscription = liveQuery(() => db.gradeMutations.count()).subscribe({
      next: setPendingCount,
      error: console.error,
    });
    return () => subscription.unsubscribe();
  }, []);

  const runSync = useCallback(async () => {
    if (!graderId || !isSupabaseConfigured || !navigator.onLine) {
      setSyncState('offline');
      return;
    }

    setSyncState('syncing');
    setLastError(null);
    try {
      const academicData = await pullAcademicData();
      await cacheAcademicData(academicData.courses, academicData.groups, academicData.students);
      await syncPendingGrades();
      await refreshGrades(graderId);
      const count = await db.gradeMutations.count();
      setPendingCount(count);
      setSyncState(count > 0 ? 'error' : 'synced');
    } catch (error) {
      setSyncState('error');
      setLastError(error instanceof Error ? error.message : 'Sync failed');
    }
  }, [graderId]);

  useEffect(() => {
    if (!isOnline) {
      setSyncState('offline');
      return;
    }
    void runSync();
  }, [isOnline, runSync]);

  useEffect(() => {
    if (!graderId) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) void runSync();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [graderId, runSync]);

  return { isOnline, syncState, lastError, pendingCount, runSync };
}
