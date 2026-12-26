'use client';

import { useState, useRef, forwardRef, useImperativeHandle, useEffect, useCallback } from 'react';
import { ClothingItem } from '@/types/clothing';
import { DraggableItem } from './DraggableItem';

export interface ItemState {
    x: number;
    y: number;
    scale: number;
    rotation: number;
    zIndex: number;
}

interface FreeDragCanvasProps {
    items: ClothingItem[]; // Flat list of items to show
    onRemoveItem?: (itemId: string) => void;
    initialState?: Record<string, any>;
    onStateChange?: (state: Record<string, ItemState>) => void;
    onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
}

export interface FreeDragCanvasRef {
    exportToImage: () => Promise<string | null>;
    getItemsState: () => Record<string, any>;
    undo: () => void;
    redo: () => void;
    canUndo: () => boolean;
    canRedo: () => boolean;
}

export const FreeDragCanvas = forwardRef<FreeDragCanvasRef, FreeDragCanvasProps>(function FreeDragCanvas(
    { items, onRemoveItem, initialState, onStateChange, onHistoryChange },
    ref
) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [itemStates, setItemStates] = useState<Record<string, ItemState>>({});
    const maxZIndexRef = useRef(10);
    const isPinchingRef = useRef(false);
    const initialStateRef = useRef(initialState);
    initialStateRef.current = initialState;
    const onRemoveItemRef = useRef(onRemoveItem);
    onRemoveItemRef.current = onRemoveItem;

    // Live transform registry for 120fps pinch-to-zoom without React re-renders mid-gesture
    const liveScaleAppliersRef = useRef<Map<string, (scale: number) => void>>(new Map());
    const registerLiveTransform = useCallback((id: string, fn: ((scale: number) => void) | null) => {
        if (fn) {
            liveScaleAppliersRef.current.set(id, fn);
        } else {
            liveScaleAppliersRef.current.delete(id);
        }
    }, []);

    // Track selectedId in a ref for native touch event listeners
    const selectedIdRef = useRef<string | null>(null);
    selectedIdRef.current = selectedId;

    // Keep track of latest state in ref for instantaneous commits
    const latestItemStatesRef = useRef<Record<string, ItemState>>({});
    latestItemStatesRef.current = itemStates;

    // History stack for undo / redo
    const historyRef = useRef<Record<string, ItemState>[]>([]);
    const historyIndexRef = useRef<number>(-1);

    // Ref callbacks
    const onStateChangeRef = useRef(onStateChange);
    useEffect(() => {
        onStateChangeRef.current = onStateChange;
    }, [onStateChange]);

    const onHistoryChangeRef = useRef(onHistoryChange);
    useEffect(() => {
        onHistoryChangeRef.current = onHistoryChange;
    }, [onHistoryChange]);

    const notifyHistory = useCallback(() => {
        const canUndo = historyIndexRef.current > 0;
        const canRedo = historyIndexRef.current >= 0 && historyIndexRef.current < historyRef.current.length - 1;
        onHistoryChangeRef.current?.(canUndo, canRedo);
    }, []);

    const commitToHistory = useCallback((stateToCommit?: Record<string, ItemState>) => {
        const target = stateToCommit || latestItemStatesRef.current;
        if (!target || Object.keys(target).length === 0) return;

        const currentSnapshot = historyRef.current[historyIndexRef.current];
        if (currentSnapshot && JSON.stringify(currentSnapshot) === JSON.stringify(target)) {
            return;
        }

        const snapshot = JSON.parse(JSON.stringify(target));
        const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
        newHistory.push(snapshot);

        // Keep maximum 40 history snapshots
        if (newHistory.length > 40) {
            newHistory.shift();
        }

        historyRef.current = newHistory;
        historyIndexRef.current = newHistory.length - 1;

        notifyHistory();
    }, [notifyHistory]);

    const undo = useCallback(() => {
        if (historyIndexRef.current > 0) {
            historyIndexRef.current -= 1;
            const targetState = JSON.parse(JSON.stringify(historyRef.current[historyIndexRef.current]));
            latestItemStatesRef.current = targetState;
            setItemStates(targetState);
            onStateChangeRef.current?.(targetState);
            notifyHistory();
        }
    }, [notifyHistory]);

    const redo = useCallback(() => {
        if (historyIndexRef.current < historyRef.current.length - 1) {
            historyIndexRef.current += 1;
            const targetState = JSON.parse(JSON.stringify(historyRef.current[historyIndexRef.current]));
            latestItemStatesRef.current = targetState;
            setItemStates(targetState);
            onStateChangeRef.current?.(targetState);
            notifyHistory();
        }
    }, [notifyHistory]);

    const previousItemStates = useRef<Record<string, ItemState>>({});
    useEffect(() => {
        if (onStateChangeRef.current && Object.keys(itemStates).length > 0) {
            if (JSON.stringify(previousItemStates.current) !== JSON.stringify(itemStates)) {
                previousItemStates.current = itemStates;
                onStateChangeRef.current(itemStates);
            }
        }
    }, [itemStates]);

    // Initialize/Update items
    useEffect(() => {
        setItemStates(prev => {
            const next = { ...prev };
            let hasChanges = false;

            // Set grid positions for new items
            items.forEach((item, index) => {
                if (!next[item.id]) {
                    hasChanges = true;
                    const saved = initialStateRef.current?.[item.id];
                    
                    const col = index % 3;
                    const row = Math.floor(index / 3);

                    next[item.id] = {
                        x: saved?.x ?? (30 + col * 20),
                        y: saved?.y ?? (30 + row * 20),
                        scale: saved?.scale ?? 1,
                        rotation: saved?.rotation ?? 0,
                        zIndex: saved?.zIndex ?? (index + 1)
                    };
                }
            });

            // Cleanup removed items
            Object.keys(next).forEach(id => {
                if (!items.find(i => i.id === id)) {
                    hasChanges = true;
                    delete next[id];
                }
            });

            if (hasChanges) {
                latestItemStatesRef.current = next;
                setTimeout(() => {
                    commitToHistory(next);
                }, 30);
                return next;
            }

            return prev;
        });
    }, [items, commitToHistory]);

    useImperativeHandle(ref, () => ({
        getItemsState: () => latestItemStatesRef.current,
        undo,
        redo,
        canUndo: () => historyIndexRef.current > 0,
        canRedo: () => historyIndexRef.current >= 0 && historyIndexRef.current < historyRef.current.length - 1,
        exportToImage: async () => {
            if (!containerRef.current) return null;
            // Deselect before capture
            setSelectedId(null);

            // Wait for React to render the deselection (next tick)
            await new Promise(resolve => setTimeout(resolve, 120));

            try {
                const html2canvas = (await import('html2canvas')).default;
                const canvas = await html2canvas(containerRef.current, {
                    backgroundColor: '#ffffff',
                    scale: 2.5, // Crisp 2.5x retina quality
                    useCORS: true,
                    allowTaint: false,
                    logging: false,
                    imageTimeout: 12000,
                });
                try {
                    return canvas.toDataURL('image/webp', 0.95);
                } catch {
                    return canvas.toDataURL('image/png');
                }
            } catch (error) {
                console.error('Canvas export failed:', error);
                return null;
            }
        }
    }), [undo, redo]);

    const updateState = useCallback((id: string, updates: Partial<ItemState>) => {
        const current = latestItemStatesRef.current[id];
        if (!current) return;
        const merged = { ...current, ...updates };
        latestItemStatesRef.current = {
            ...latestItemStatesRef.current,
            [id]: merged
        };
        setItemStates(prev => ({
            ...prev,
            [id]: prev[id] ? { ...prev[id], ...updates } : merged
        }));
    }, []);

    const handleSelect = useCallback((id: string) => {
        setSelectedId(id);
        const currentZ = latestItemStatesRef.current[id]?.zIndex ?? 0;
        if (currentZ >= maxZIndexRef.current) return;
        const nextZ = maxZIndexRef.current + 1;
        maxZIndexRef.current = nextZ;
        updateState(id, { zIndex: nextZ });
    }, [updateState]);

    const handleRemove = useCallback((id: string) => {
        onRemoveItemRef.current?.(id);
    }, []);

    const handleCommit = useCallback(() => {
        commitToHistory();
    }, [commitToHistory]);

    // 2-finger pinch-to-zoom + anti-iOS-loupe on the canvas container
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let pinchActive = false;
        let pinchItemId: string | null = null;
        let pinchStartDist = 1;
        let pinchStartScale = 1;
        let pinchLastScale = 1;

        const getTouchDistance = (t1: Touch, t2: Touch) =>
            Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

        const resolveTargetItemId = (e: TouchEvent): string | null => {
            if (selectedIdRef.current && latestItemStatesRef.current[selectedIdRef.current]) {
                return selectedIdRef.current;
            }
            for (let i = 0; i < e.touches.length; i++) {
                const target = e.touches[i].target as HTMLElement | null;
                const itemEl = target?.closest?.('[data-canvas-item-id]') as HTMLElement | null;
                const id = itemEl?.getAttribute('data-canvas-item-id');
                if (id && latestItemStatesRef.current[id]) {
                    setSelectedId(id);
                    selectedIdRef.current = id;
                    return id;
                }
            }
            return null;
        };

        const onTouchStart = (e: TouchEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('button[data-canvas-action="remove"]')) return;

            // Block iOS long-press magnifying glass & Safari page zoom
            if (e.touches.length >= 2) {
                e.preventDefault();
                const targetId = resolveTargetItemId(e);
                if (!targetId) return;
                const itemState = latestItemStatesRef.current[targetId];
                if (!itemState) return;
                pinchActive = true;
                isPinchingRef.current = true;
                pinchItemId = targetId;
                pinchStartDist = Math.max(10, getTouchDistance(e.touches[0], e.touches[1]));
                pinchStartScale = itemState.scale ?? 1;
                pinchLastScale = pinchStartScale;
            }
        };

        const onTouchMove = (e: TouchEvent) => {
            if (!pinchActive || !pinchItemId) return;
            if (e.touches.length < 2) return;
            e.preventDefault();

            const dist = getTouchDistance(e.touches[0], e.touches[1]);
            const ratio = dist / pinchStartDist;
            const nextScale = Math.max(0.3, Math.min(3.5, Number((pinchStartScale * ratio).toFixed(3))));
            pinchLastScale = nextScale;

            const applyLive = liveScaleAppliersRef.current.get(pinchItemId);
            if (applyLive) {
                applyLive(nextScale);
            }
        };

        const finishPinch = () => {
            isPinchingRef.current = false;
            if (!pinchActive || !pinchItemId) return;
            const committedId = pinchItemId;
            const committedScale = pinchLastScale;
            pinchActive = false;
            pinchItemId = null;

            updateState(committedId, { scale: committedScale });
            commitToHistory();
        };

        const onTouchEnd = (e: TouchEvent) => {
            if (pinchActive && e.touches.length < 2) {
                finishPinch();
            }
        };

        container.addEventListener('touchstart', onTouchStart, { passive: false });
        container.addEventListener('touchmove', onTouchMove, { passive: false });
        container.addEventListener('touchend', onTouchEnd, { passive: true });
        container.addEventListener('touchcancel', finishPinch, { passive: true });
        window.addEventListener('blur', finishPinch);

        return () => {
            isPinchingRef.current = false;
            container.removeEventListener('touchstart', onTouchStart);
            container.removeEventListener('touchmove', onTouchMove);
            container.removeEventListener('touchend', onTouchEnd);
            container.removeEventListener('touchcancel', finishPinch);
            window.removeEventListener('blur', finishPinch);
        };
    }, [updateState, commitToHistory]);

    return (
        <div
            className="w-full h-full min-h-[320px] bg-white overflow-hidden relative touch-none select-none overscroll-none"
            ref={containerRef}
            onClick={() => setSelectedId(null)} // Click background to deselect
            onContextMenu={(e) => e.preventDefault()}
            style={{
                touchAction: 'none',
                userSelect: 'none',
                WebkitUserSelect: 'none',
                WebkitTouchCallout: 'none',
                WebkitTapHighlightColor: 'transparent',
                contain: 'layout style',
            }}
        >
            {/* Grid pattern background */}
            <div
                className="absolute inset-0 pointer-events-none opacity-[0.035]"
                style={{ backgroundImage: 'radial-gradient(circle, #000 1px, transparent 1px)', backgroundSize: '20px 20px' }}
            />

            {items.map(item => {
                const state = itemStates[item.id];
                if (!state) return null;

                return (
                    <DraggableItem
                        key={item.id}
                        item={item}
                        state={state}
                        isSelected={selectedId === item.id}
                        onSelect={handleSelect}
                        onChange={updateState}
                        onCommit={handleCommit}
                        onRemove={handleRemove}
                        containerRef={containerRef}
                        isPinchingRef={isPinchingRef}
                        registerLiveTransform={registerLiveTransform}
                    />
                );
            })}
        </div>
    );
});
