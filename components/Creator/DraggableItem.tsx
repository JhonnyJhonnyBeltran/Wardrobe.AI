'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, useDragControls, useMotionValue } from 'framer-motion';
import { ClothingItem } from '@/types/clothing';
import { X, RotateCw, Maximize2 } from 'lucide-react';
import { resolveImageUrl } from '@/lib/imageUtils';

interface DraggableItemProps {
    item: ClothingItem;
    state: { x: number; y: number; scale: number; rotation: number; zIndex: number };
    isSelected: boolean;
    onSelect: () => void;
    onChange: (updates: Partial<{ x: number; y: number; scale: number; rotation: number; zIndex: number }>) => void;
    onCommit?: () => void;
    onRemove: () => void;
    containerRef: React.RefObject<HTMLDivElement | null>;
}

export const DraggableItem = ({
    item,
    state,
    isSelected,
    onSelect,
    onChange,
    onCommit,
    onRemove,
    containerRef
}: DraggableItemProps) => {
    const controls = useDragControls();
    const itemRef = useRef<HTMLDivElement>(null);
    
    // Bind internal drag state and transform values to MotionValues for 120fps GPU performance
    const dragX = useMotionValue(0);
    const dragY = useMotionValue(0);
    const rotateVal = useMotionValue(state.rotation);
    const scaleVal = useMotionValue(state.scale);

    // Sync MotionValues if state changes externally (e.g. undo/redo, initial load)
    useEffect(() => {
        rotateVal.set(state.rotation);
    }, [state.rotation, rotateVal]);

    useEffect(() => {
        scaleVal.set(state.scale);
    }, [state.scale, scaleVal]);

    // Handle Drag End to update X/Y
    const handleDragEnd = (_: any, info: any) => {
        if (!containerRef.current || !itemRef.current) return;
        const containerRect = containerRef.current.getBoundingClientRect();
        const itemRect = itemRef.current.getBoundingClientRect();

        // Calculate absolute center of the item
        const itemCenterX = itemRect.left + itemRect.width / 2;
        const itemCenterY = itemRect.top + itemRect.height / 2;

        // Convert to percentage relative to container
        const xPercent = ((itemCenterX - containerRect.left) / containerRect.width) * 100;
        const yPercent = ((itemCenterY - containerRect.top) / containerRect.height) * 100;

        // Instantly update DOM position
        itemRef.current.style.left = `${xPercent}%`;
        itemRef.current.style.top = `${yPercent}%`;
        
        // Reset the drag translation so it doesn't double-apply the offset
        dragX.set(0);
        dragY.set(0);
        
        // Update state and commit once
        onChange({ x: xPercent, y: yPercent });
        onCommit?.();
    };

    // Smooth Rotate gesture with PointerCapture and trigonometry
    const handleRotatePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.preventDefault();
        const target = e.currentTarget;
        target.setPointerCapture(e.pointerId);

        if (!containerRef.current || !itemRef.current) return;
        const itemRect = itemRef.current.getBoundingClientRect();
        const centerX = itemRect.left + itemRect.width / 2;
        const centerY = itemRect.top + itemRect.height / 2;

        const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
        const initialRotation = rotateVal.get();

        const onPointerMove = (moveEv: PointerEvent) => {
            const currentAngle = Math.atan2(moveEv.clientY - centerY, moveEv.clientX - centerX) * (180 / Math.PI);
            const delta = currentAngle - startAngle;
            const newRotation = Math.round((initialRotation + delta) % 360);
            rotateVal.set(newRotation);
        };

        const onPointerUp = (upEv: PointerEvent) => {
            try {
                target.releasePointerCapture(upEv.pointerId);
            } catch {}
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            const finalRotation = Math.round(rotateVal.get() % 360);
            onChange({ rotation: finalRotation });
            onCommit?.();
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp, { once: true });
    };

    // Smooth Resize gesture with PointerCapture and distance ratio
    const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        e.preventDefault();
        const target = e.currentTarget;
        target.setPointerCapture(e.pointerId);

        if (!containerRef.current || !itemRef.current) return;
        const itemRect = itemRef.current.getBoundingClientRect();
        const centerX = itemRect.left + itemRect.width / 2;
        const centerY = itemRect.top + itemRect.height / 2;

        const initialDist = Math.max(10, Math.hypot(e.clientX - centerX, e.clientY - centerY));
        const initialScale = scaleVal.get();

        const onPointerMove = (moveEv: PointerEvent) => {
            const currentDist = Math.hypot(moveEv.clientX - centerX, moveEv.clientY - centerY);
            const ratio = currentDist / initialDist;
            const newScale = Math.max(0.3, Math.min(3.5, Number((initialScale * ratio).toFixed(3))));
            scaleVal.set(newScale);
        };

        const onPointerUp = (upEv: PointerEvent) => {
            try {
                target.releasePointerCapture(upEv.pointerId);
            } catch {}
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            const finalScale = Number(scaleVal.get().toFixed(3));
            onChange({ scale: finalScale });
            onCommit?.();
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp, { once: true });
    };

    return (
        <motion.div
            ref={itemRef}
            drag
            dragMomentum={false}
            dragControls={controls}
            onDragStart={onSelect}
            onDragEnd={handleDragEnd}
            onTap={onSelect}
            style={{
                position: 'absolute',
                left: `${state.x}%`,
                top: `${state.y}%`,
                x: dragX,
                y: dragY,
                rotate: rotateVal,
                scale: scaleVal,
                zIndex: state.zIndex,
                width: 0,
                height: 0,
                touchAction: 'none',
                cursor: isSelected ? 'move' : 'pointer',
            }}
            className={`group relative select-none ${isSelected ? 'z-[1000]' : ''}`}
        >
            <div 
                style={{ 
                    position: 'absolute', 
                    width: '150px', 
                    transform: 'translate(-50%, -50%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                <div className="relative w-full h-full p-0">
                    {/* Image */}
                    <div className="relative w-full h-full overflow-visible pointer-events-none">
                        {(item.imageUrl || (item as any).image_url) && (
                            <img
                                src={resolveImageUrl(item.imageUrl || (item as any).image_url)}
                                alt={item.name}
                                crossOrigin="anonymous"
                                className="w-full h-auto object-contain drop-shadow-md pointer-events-none select-none"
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
                                    onClick={(e) => { e.stopPropagation(); onRemove(); }}
                                    className="bg-red-500 text-white p-1.5 rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                                    aria-label="Eliminar prenda"
                                >
                                    <X size={14} />
                                </button>
                            </div>

                            {/* Rotate Handle (Top Right) */}
                            <div 
                                onPointerDown={handleRotatePointerDown}
                                className="absolute -top-3 -right-3 pointer-events-auto cursor-grab active:cursor-grabbing bg-[var(--brand-pink)] text-white p-1.5 rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform"
                                aria-label="Rotar prenda"
                            >
                                <RotateCw size={14} className="pointer-events-none" />
                            </div>

                            {/* Resize Handle (Bottom Right) */}
                            <div 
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
        </motion.div>
    );
};
