'use client';

import { useEffect, useRef } from 'react';
import { useUiStore } from '@/store/uiStore';

/**
 * Hook to automatically trigger a function when the app gains focus
 * or when the user returns to the tab.
 * 
 * @param onRefetch The function to execute for data revalidation
 * @param dependencies Optional dependencies to control when the effect re-runs
 */
export function useFocusRefetch(onRefetch: () => void, dependencies: any[] = []) {
    const refetchTrigger = useUiStore((state) => state.refetchTrigger);
    const lastRefetchTrigger = useRef(refetchTrigger);
    const onRefetchRef = useRef(onRefetch);
    onRefetchRef.current = onRefetch;

    useEffect(() => {
        // If the global refetch trigger has incremented, it means focus was regained
        if (refetchTrigger > lastRefetchTrigger.current) {
            lastRefetchTrigger.current = refetchTrigger;
            onRefetchRef.current();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refetchTrigger, ...dependencies]);
}
