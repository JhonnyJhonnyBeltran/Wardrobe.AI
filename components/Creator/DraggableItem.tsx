'use client';

import React, { useRef, useEffect, useCallback } from 'react';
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
    onSelect: (id: string) => void;
    onChange: (id: string, updates: Partial<DraggableItemState>) => void;
    onCommit?: () => void;
    onRemove: (id: string) => void;
    containerRef: React.RefObject<HTMLDivElement | null>;
    isPinchingRef?: React.RefObject<boolean>;
    registerLiveTransform?: (id: string, fn: ((scale: number) => void) | null) => void;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 3.5;

export const DraggableItem = React.memo(function DraggableItem({
    item,
    state,
    isSelected,
    onSelect,
    onChange,
    onCommit,
    onRemove,
    containerRef,
    isPinchingRef,
    registerLiveTransform,
}: DraggableItemProps) {
    const itemRef = useRef<HTMLDivElement>(null);
    const transformRef = useRef<HTMLDivElement>(null);

    // Live geometry in a ref so 120fps gestures never trigger React re-renders mid-gesture
    const liveRef = useRef({
        x: state.x,
        y: state.y,
        scale: state.scale,
        rotation: state.rotation,
    });
    const isInteractingRef = useRef(false);
    const activeCleanupRef = useRef<(() => void) | null>(null);
    const rafIdRef = useRef<number | null>(null);

    const applyDomGeometry = useCallback((x: number, y: number, rotation: number, scale: number, dxPx = 0, dyPx = 0) => {
        if (itemRef.current && dxPx === 0 && dyPx === 0) {
            itemRef.current.style.left = `${x}%`;
            itemRef.current.style.top = `${y}%`;
        }
        if (transformRef.current) {
            transformRef.current.style.transform =
                dxPx !== 0 || dyPx !== 0
                    ? `translate3d(${dxPx}px, ${dyPx}px, 0) translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`
                    : `translate3d(-50%, -50%, 0) rotate(${rotation}deg) scale(${scale})`;
        }
    }, []);

    // Cleanup any active gesture listeners/RAF on unmount
    useEffect(() => {
        return () => {
            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
            activeCleanupRef.current?.();
            activeCleanupRef.current = null;
        };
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
            // If a single-finger drag was running, cancel it cleanly before pinching
            if (isInteractingRef.current) {
                activeCleanupRef.current?.();
                activeCleanupRef.current = null;
            }
            const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
            liveRef.current.scale = clamped;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${liveRef.current.rotation}deg) scale(${clamped})`;
            }
        });
        return () => registerLiveTransform(item.id, null);
    }, [item.id, registerLiveTransform]);

    // Pure GPU-composited Pointer Drag (translate3d in rAF -> zero layout reflow, zero freeze)
    const handleBodyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-canvas-handle="true"]') || target?.closest('button[data-canvas-action="remove"]')) {
            return;
        }
        // Only primary pointer starts single-finger drag; 2nd finger is handled by FreeDragCanvas pinch
        if (!e.isPrimary || isPinchingRef?.current) {
            return;
        }

        e.stopPropagation();

        // Cancel any stale gesture before starting a fresh one
        activeCleanupRef.current?.();
        activeCleanupRef.current = null;

        onSelect(item.id);

        const container = containerRef.current;
        const dragEl = itemRef.current;
        if (!container || !dragEl) return;

        const pointerId = e.pointerId;
        try {
            dragEl.setPointerCapture(pointerId);
        } catch {}

        isInteractingRef.current = true;

        const containerRect = container.getBoundingClientRect();
        const containerW = Math.max(1, containerRect.width);
        const containerH = Math.max(1, containerRect.height);
        const startClientX = e.clientX;
        const startClientY = e.clientY;
        const startX = liveRef.current.x;
        const startY = liveRef.current.y;

        let moved = false;
        let pendingDx = 0;
        let pendingDy = 0;
        let finished = false;

        const flushFrame = () => {
            rafIdRef.current = null;
            if (finished || !isInteractingRef.current) return;
            const nextX = Math.max(-15, Math.min(115, startX + (pendingDx / containerW) * 100));
            const nextY = Math.max(-15, Math.min(115, startY + (pendingDy / containerH) * 100));
            const clampedDx = ((nextX - startX) / 100) * containerW;
            const clampedDy = ((nextY - startY) / 100) * containerH;
            liveRef.current.x = nextX;
            liveRef.current.y = nextY;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(${clampedDx}px, ${clampedDy}px, 0) translate3d(-50%, -50%, 0) rotate(${liveRef.current.rotation}deg) scale(${liveRef.current.scale})`;
            }
        };

        const onPointerMove = (moveEv: PointerEvent) => {
            if (moveEv.pointerId !== pointerId) return;
            if (isPinchingRef?.current) {
                cleanup(true);
                return;
            }

            const dx = moveEv.clientX - startClientX;
            const dy = moveEv.clientY - startClientY;
            if (!moved && Math.hypot(dx, dy) < 2) return;
            moved = true;
            pendingDx = dx;
            pendingDy = dy;

            if (rafIdRef.current === null) {
                rafIdRef.current = requestAnimationFrame(flushFrame);
            }
        };

        const cleanup = (commitIfMoved: boolean) => {
            if (finished) return;
            finished = true;

            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }

            try {
                if (dragEl.hasPointerCapture(pointerId)) {
                    dragEl.releasePointerCapture(pointerId);
                }
            } catch {}

            dragEl.removeEventListener('pointermove', onPointerMove);
            dragEl.removeEventListener('pointerup', onPointerEnd);
            dragEl.removeEventListener('pointercancel', onPointerEnd);
            dragEl.removeEventListener('lostpointercapture', onLostCapture);
            window.removeEventListener('blur', onWindowBlur);

            isInteractingRef.current = false;
            if (activeCleanupRef.current === cancelCleanup) {
                activeCleanupRef.current = null;
            }

            if (moved) {
                const finalX = Number(
                    Math.max(-15, Math.min(115, startX + (pendingDx / containerW) * 100)).toFixed(3)
                );
                const finalY = Number(
                    Math.max(-15, Math.min(115, startY + (pendingDy / containerH) * 100)).toFixed(3)
                );
                liveRef.current.x = finalX;
                liveRef.current.y = finalY;
                applyDomGeometry(finalX, finalY, liveRef.current.rotation, liveRef.current.scale, 0, 0);
                if (commitIfMoved) {
                    onChange(item.id, { x: finalX, y: finalY });
                    onCommit?.();
                }
            }
        };

        const cancelCleanup = () => cleanup(true);
        const onPointerEnd = (upEv: PointerEvent) => {
            if (upEv.pointerId !== pointerId) return;
            cleanup(true);
        };
        const onLostCapture = () => cleanup(true);
        const onWindowBlur = () => cleanup(true);

        activeCleanupRef.current = cancelCleanup;
        dragEl.addEventListener('pointermove', onPointerMove, { passive: true });
        dragEl.addEventListener('pointerup', onPointerEnd);
        dragEl.addEventListener('pointercancel', onPointerEnd);
        dragEl.addEventListener('lostpointercapture', onLostCapture);
        window.addEventListener('blur', onWindowBlur);
    };

    // Smooth Rotate gesture using exact canvas-relative center
    const handleRotatePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.preventDefault();
        const container = containerRef.current;
        if (!container) return;

        activeCleanupRef.current?.();
        activeCleanupRef.current = null;

        const target = e.currentTarget;
        const pointerId = e.pointerId;
        try {
            target.setPointerCapture(pointerId);
        } catch {}

        isInteractingRef.current = true;
        const containerRect = container.getBoundingClientRect();
        const centerX = containerRect.left + (liveRef.current.x / 100) * containerRect.width;
        const centerY = containerRect.top + (liveRef.current.y / 100) * containerRect.height;

        const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
        const initialRotation = liveRef.current.rotation;
        let finished = false;

        const onPointerMove = (moveEv: PointerEvent) => {
            if (moveEv.pointerId !== pointerId) return;
            const currentAngle = Math.atan2(moveEv.clientY - centerY, moveEv.clientX - centerX) * (180 / Math.PI);
            const newRotation = Math.round(initialRotation + (currentAngle - startAngle));
            liveRef.current.rotation = newRotation;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${newRotation}deg) scale(${liveRef.current.scale})`;
            }
        };

        const cleanup = () => {
            if (finished) return;
            finished = true;
            try {
                if (target.hasPointerCapture(pointerId)) {
                    target.releasePointerCapture(pointerId);
                }
            } catch {}
            target.removeEventListener('pointermove', onPointerMove);
            target.removeEventListener('pointerup', onPointerEnd);
            target.removeEventListener('pointercancel', onPointerEnd);
            target.removeEventListener('lostpointercapture', cleanup);
            window.removeEventListener('blur', cleanup);
            isInteractingRef.current = false;
            if (activeCleanupRef.current === cleanup) activeCleanupRef.current = null;

            const finalRotation = Math.round(liveRef.current.rotation);
            liveRef.current.rotation = finalRotation;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${finalRotation}deg) scale(${liveRef.current.scale})`;
            }
            onChange(item.id, { rotation: finalRotation });
            onCommit?.();
        };

        const onPointerEnd = (upEv: PointerEvent) => {
            if (upEv.pointerId !== pointerId) return;
            cleanup();
        };

        activeCleanupRef.current = cleanup;
        target.addEventListener('pointermove', onPointerMove, { passive: true });
        target.addEventListener('pointerup', onPointerEnd);
        target.addEventListener('pointercancel', onPointerEnd);
        target.addEventListener('lostpointercapture', cleanup);
        window.addEventListener('blur', cleanup);
    };

    // Smooth Resize handle gesture using exact canvas-relative center
    const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.preventDefault();
        const container = containerRef.current;
        if (!container) return;

        activeCleanupRef.current?.();
        activeCleanupRef.current = null;

        const target = e.currentTarget;
        const pointerId = e.pointerId;
        try {
            target.setPointerCapture(pointerId);
        } catch {}

        isInteractingRef.current = true;
        const containerRect = container.getBoundingClientRect();
        const centerX = containerRect.left + (liveRef.current.x / 100) * containerRect.width;
        const centerY = containerRect.top + (liveRef.current.y / 100) * containerRect.height;

        const initialDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY));
        const initialScale = liveRef.current.scale;
        let finished = false;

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

        const cleanup = () => {
            if (finished) return;
            finished = true;
            try {
                if (target.hasPointerCapture(pointerId)) {
                    target.releasePointerCapture(pointerId);
                }
            } catch {}
            target.removeEventListener('pointermove', onPointerMove);
            target.removeEventListener('pointerup', onPointerEnd);
            target.removeEventListener('pointercancel', onPointerEnd);
            target.removeEventListener('lostpointercapture', cleanup);
            window.removeEventListener('blur', cleanup);
            isInteractingRef.current = false;
            if (activeCleanupRef.current === cleanup) activeCleanupRef.current = null;

            const finalScale = Number(liveRef.current.scale.toFixed(3));
            liveRef.current.scale = finalScale;
            if (transformRef.current) {
                transformRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${liveRef.current.rotation}deg) scale(${finalScale})`;
            }
            onChange(item.id, { scale: finalScale });
            onCommit?.();
        };

        const onPointerEnd = (upEv: PointerEvent) => {
            if (upEv.pointerId !== pointerId) return;
            cleanup();
        };

        activeCleanupRef.current = cleanup;
        target.addEventListener('pointermove', onPointerMove, { passive: true });
        target.addEventListener('pointerup', onPointerEnd);
        target.addEventListener('pointercancel', onPointerEnd);
        target.addEventListener('lostpointercapture', cleanup);
        window.addEventListener('blur', cleanup);
    };

    const renderX = isInteractingRef.current ? liveRef.current.x : state.x;
    const renderY = isInteractingRef.current ? liveRef.current.y : state.y;
    const renderRot = isInteractingRef.current ? liveRef.current.rotation : state.rotation;
    const renderScale = isInteractingRef.current ? liveRef.current.scale : state.scale;

    return (
        <div
            ref={itemRef}
            data-canvas-item-id={item.id}
            onPointerDown={handleBodyPointerDown}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            style={{
                position: 'absolute',
                left: `${renderX}%`,
                top: `${renderY}%`,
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
                    transform: `translate3d(-50%, -50%, 0) rotate(${renderRot}deg) scale(${renderScale})`,
                    willChange: 'transform',
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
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
                    {/* Image (no heavy drop-shadow filter during drag so WebKit stays 120fps) */}
                    <div className="relative w-full h-full overflow-visible pointer-events-none select-none">
                        {(item.imageUrl || (item as any).image_url) && (
                            <img
                                src={resolveImageUrl(item.imageUrl || (item as any).image_url)}
                                alt={item.name}
                                crossOrigin="anonymous"
                                decoding="async"
                                className="w-full h-auto object-contain pointer-events-none select-none"
                                style={{
                                    WebkitTouchCallout: 'none',
                                    WebkitUserSelect: 'none',
                                    userSelect: 'none',
                                    transform: 'translateZ(0)',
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
                                        onRemove(item.id);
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
});
