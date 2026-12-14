'use client';

import { useRef, useEffect, useCallback } from 'react';
import { ClothingItem } from '@/types/clothing';
import { X, RotateCw, Maximize2 } from 'lucide-react';
import { resolveImageUrl } from '@/lib/imageUtils';

export interface DraggableItemState {
    x: number;
    y: number;
    scale: number;
    rotation: number;
    zIndex: number;
}

interface DraggableItemProps {
    item: ClothingItem;
    state: DraggableItemState;
    isSelected: boolean;
    onSelect: () => void;
    onChange: (updates: Partial<DraggableItemState>) => void;
    onCommit?: () => void;
    onRemove: () => void;
    containerRef: React.RefObject<HTMLDivElement | null>;
    registerLiveTransform?: (id: string, fn: ((scale: number) => void) | null) => void;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 3.5;

export const DraggableItem = ({
    item,
    state,
    isSelected,
    onSelect,
    onChange,
    onCommit,
    onRemove,
    containerRef,
    registerLiveTransform,
}: DraggableItemProps) => {
    const itemRef = useRef<HTMLDivElement>(null);
    const transformRef = useRef<HTMLDivElement>(null);

    // Keep live geometry in a ref so 120fps gestures never trigger React re-renders mid-gesture
    // and never reset transforms on release (eliminates flash/jump completely).
    const liveRef = useRef({
        x: state.x,
        y: state.y,
        scale: state.scale,
        rotation: state.rotation,
    });
    const isInteractingRef = useRef(false);

    const applyDomGeometry = useCallback((x: number, y: number, rotation: number, scale: number) => {
        if (itemRef.current) {
            itemRef.current.style.left = `${x}%`;
            itemRef.current.style.top = `${y}%`;
        }
        if (transformRef.current) {
            transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`;
        }
    }, []);

    // Sync external state changes (undo/redo, initial load, pinch commit) when idle
    useEffect(() => {
        if (isInteractingRef.current) return;
        liveRef.current = {
            x: state.x,
            y: state.y,
            scale: state.scale,
            rotation: state.rotation,
        };
        applyDomGeometry(state.x, state.y, state.rotation, state.scale);
    }, [state.x, state.y, state.scale, state.rotation, applyDomGeometry]);

    // Allow FreeDragCanvas to drive 120fps pinch-to-zoom directly on this item
    useEffect(() => {
        if (!registerLiveTransform) return;
        registerLiveTransform(item.id, (nextScale: number) => {
            const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
            liveRef.current.scale = clamped;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${liveRef.current.rotation}deg) scale(${clamped})`;
            }
        });
        return () => registerLiveTransform(item.id, null);
    }, [item.id, registerLiveTransform]);

    // Prevent iOS long-press magnifying loupe / callout on touchstart
    useEffect(() => {
        const el = itemRef.current;
        if (!el) return;
        const onTouchStart = (e: TouchEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('button[data-canvas-action="remove"]')) return;
            // Prevent iOS native magnifier loupe & text selection callout
            e.preventDefault();
        };
        el.addEventListener('touchstart', onTouchStart, { passive: false });
        return () => el.removeEventListener('touchstart', onTouchStart);
    }, []);

    // Pure Pointer Drag (zero Framer Motion drag offset reset -> zero flash on release)
    const activePointerIdRef = useRef<number | null>(null);
    const activeTouchCountRef = useRef<number>(0);

    const handleBodyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-canvas-handle="true"]') || target?.closest('button[data-canvas-action="remove"]')) {
            return;
        }
        e.stopPropagation();
        e.preventDefault();

        onSelect();

        // If a 2nd finger comes down, let FreeDragCanvas pinch-zoom take over cleanly
        activeTouchCountRef.current += 1;
        if (activeTouchCountRef.current > 1 || !e.isPrimary) {
            return;
        }

        const container = containerRef.current;
        if (!container) return;

        const pointerId = e.pointerId;
        activePointerIdRef.current = pointerId;
        isInteractingRef.current = true;

        const containerRect = container.getBoundingClientRect();
        const startClientX = e.clientX;
        const startClientY = e.clientY;
        const startX = liveRef.current.x;
        const startY = liveRef.current.y;
        let moved = false;

        const onPointerMove = (moveEv: PointerEvent) => {
            if (moveEv.pointerId !== pointerId) return;
            // Abort single-finger drag if multi-touch pinch is active
            if (activeTouchCountRef.current > 1) return;

            const dx = moveEv.clientX - startClientX;
            const dy = moveEv.clientY - startClientY;
            if (!moved && Math.hypot(dx, dy) < 2) return;
            moved = true;

            const nextX = startX + (dx / Math.max(1, containerRect.width)) * 100;
            const nextY = startY + (dy / Math.max(1, containerRect.height)) * 100;

            // Soft bounds so garment can't get completely lost off-canvas
            const clampedX = Math.max(-15, Math.min(115, nextX));
            const clampedY = Math.max(-15, Math.min(115, nextY));

            liveRef.current.x = clampedX;
            liveRef.current.y = clampedY;
            if (itemRef.current) {
                itemRef.current.style.left = `${clampedX}%`;
                itemRef.current.style.top = `${clampedY}%`;
            }
        };

        const finishDrag = (upEv: PointerEvent) => {
            if (upEv.pointerId !== pointerId) {
                activeTouchCountRef.current = Math.max(0, activeTouchCountRef.current - 1);
                return;
            }
            activeTouchCountRef.current = Math.max(0, activeTouchCountRef.current - 1);
            activePointerIdRef.current = null;
            isInteractingRef.current = false;

            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);

            if (moved) {
                const finalX = Number(liveRef.current.x.toFixed(3));
                const finalY = Number(liveRef.current.y.toFixed(3));
                liveRef.current.x = finalX;
                liveRef.current.y = finalY;
                if (itemRef.current) {
                    itemRef.current.style.left = `${finalX}%`;
                    itemRef.current.style.top = `${finalY}%`;
                }
                onChange({ x: finalX, y: finalY });
                onCommit?.();
            }
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', finishDrag);
        window.addEventListener('pointercancel', finishDrag);
    };

    // Smooth Rotate gesture using exact canvas-relative center (never drifts on rotated bounds)
    const handleRotatePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.preventDefault();
        const container = containerRef.current;
        if (!container) return;

        const target = e.currentTarget;
        try {
            target.setPointerCapture(e.pointerId);
        } catch {}

        isInteractingRef.current = true;
        const containerRect = container.getBoundingClientRect();
        const centerX = containerRect.left + (liveRef.current.x / 100) * containerRect.width;
        const centerY = containerRect.top + (liveRef.current.y / 100) * containerRect.height;

        const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
        const initialRotation = liveRef.current.rotation;
        const pointerId = e.pointerId;

        const onPointerMove = (moveEv: PointerEvent) => {
            if (moveEv.pointerId !== pointerId) return;
            const currentAngle = Math.atan2(moveEv.clientY - centerY, moveEv.clientX - centerX) * (180 / Math.PI);
            const delta = currentAngle - startAngle;
            const newRotation = Math.round(initialRotation + delta);
            liveRef.current.rotation = newRotation;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${newRotation}deg) scale(${liveRef.current.scale})`;
            }
        };

        const onPointerUp = (upEv: PointerEvent) => {
            if (upEv.pointerId !== pointerId) return;
            try {
                target.releasePointerCapture(upEv.pointerId);
            } catch {}
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
            isInteractingRef.current = false;

            const finalRotation = Math.round(liveRef.current.rotation);
            liveRef.current.rotation = finalRotation;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${finalRotation}deg) scale(${liveRef.current.scale})`;
            }
            onChange({ rotation: finalRotation });
            onCommit?.();
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
    };

    // Smooth Resize handle gesture using exact canvas-relative center
    const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.preventDefault();
        const container = containerRef.current;
        if (!container) return;

        const target = e.currentTarget;
        try {
            target.setPointerCapture(e.pointerId);
        } catch {}

        isInteractingRef.current = true;
        const containerRect = container.getBoundingClientRect();
        const centerX = containerRect.left + (liveRef.current.x / 100) * containerRect.width;
        const centerY = containerRect.top + (liveRef.current.y / 100) * containerRect.height;

        const initialDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY));
        const initialScale = liveRef.current.scale;
        const pointerId = e.pointerId;

        const onPointerMove = (moveEv: PointerEvent) => {
            if (moveEv.pointerId !== pointerId) return;
            const currentDist = Math.hypot(moveEv.clientX - centerX, moveEv.clientY - centerY);
            const ratio = currentDist / initialDist;
            const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number((initialScale * ratio).toFixed(3))));
            liveRef.current.scale = newScale;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${liveRef.current.rotation}deg) scale(${newScale})`;
            }
        };

        const onPointerUp = (upEv: PointerEvent) => {
            if (upEv.pointerId !== pointerId) return;
            try {
                target.releasePointerCapture(upEv.pointerId);
            } catch {}
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
            isInteractingRef.current = false;

            const finalScale = Number(liveRef.current.scale.toFixed(3));
            liveRef.current.scale = finalScale;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${liveRef.current.rotation}deg) scale(${finalScale})`;
            }
            onChange({ scale: finalScale });
            onCommit?.();
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
    };

    return (
        <div
            ref={itemRef}
            data-canvas-item-id={item.id}
            onPointerDown={handleBodyPointerDown}
            onClick={(e) => {
                e.stopPropagation();
                onSelect();
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{
                position: 'absolute',
                left: `${state.x}%`,
                top: `${state.y}%`,
                zIndex: isSelected ? Math.max(state.zIndex, 1000) : state.zIndex,
                width: 0,
                height: 0,
                touchAction: 'none',
                userSelect: 'none',
                WebkitUserSelect: 'none',
                WebkitTouchCallout: 'none',
                WebkitTapHighlightColor: 'transparent',
                cursor: isSelected ? 'move' : 'pointer',
            }}
            className="group select-none"
        >
            <div
                ref={transformRef}
                style={{
                    position: 'absolute',
                    width: '150px',
                    transform: `translate3d(-50%, -50%, 0) rotate(${state.rotation}deg) scale(${state.scale})`,
                    willChange: 'transform',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    touchAction: 'none',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    WebkitTouchCallout: 'none',
                }}
            >
                <div className="relative w-full h-full p-0">
                    {/* Image */}
                    <div className="relative w-full h-full overflow-visible pointer-events-none select-none">
                        {(item.imageUrl || (item as any).image_url) && (
                            <img
                                src={resolveImageUrl(item.imageUrl || (item as any).image_url)}
                                alt={item.name}
                                crossOrigin="anonymous"
                                className="w-full h-auto object-contain drop-shadow-md pointer-events-none select-none"
                                style={{
                                    WebkitTouchCallout: 'none',
                                    WebkitUserSelect: 'none',
                                    userSelect: 'none',
                                }}
                                draggable={false}
                            />
                        )}
                    </div>

                    {/* Controls Overlay - Only when selected */}
                    {isSelected && (
                        <div className="absolute inset-0 border-2 border-[var(--brand-pink)] rounded-lg pointer-events-none">
                            {/* Remove Button (Top Left) */}
                            <div className="absolute -top-3 -left-3 pointer-events-auto">
                                <button
                                    type="button"
                                    data-canvas-action="remove"
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onRemove();
                                    }}
                                    className="bg-red-500 text-white p-1.5 rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                                    aria-label="Eliminar prenda"
                                >
                                    <X size={14} />
                                </button>
                            </div>

                            {/* Rotate Handle (Top Right) */}
                            <div
                                data-canvas-handle="true"
                                onPointerDown={handleRotatePointerDown}
                                className="absolute -top-3 -right-3 pointer-events-auto cursor-grab active:cursor-grabbing bg-[var(--brand-pink)] text-white p-1.5 rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform"
                                aria-label="Rotar prenda"
                            >
                                <RotateCw size={14} className="pointer-events-none" />
                            </div>

                            {/* Resize Handle (Bottom Right) */}
                            <div
                                data-canvas-handle="true"
                                onPointerDown={handleResizePointerDown}
                                className="absolute -bottom-3 -right-3 pointer-events-auto cursor-nwse-resize bg-[var(--brand-pink)] text-white p-1.5 rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform"
                                aria-label="Cambiar tamaño"
                            >
                                <Maximize2 size={14} className="pointer-events-none" />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
