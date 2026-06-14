import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';

export function useLiveQuery<T>(factory: () => Promise<T>, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);

  useEffect(() => {
    const subscription = liveQuery(factory).subscribe({
      next: setValue,
      error: console.error,
    });
    return () => subscription.unsubscribe();
  }, [factory]);

  return value;
}
