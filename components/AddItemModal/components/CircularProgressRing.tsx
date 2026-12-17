'use client';

import React, { memo } from 'react';

interface CircularProgressRingProps {
    progress?: number;
    size?: number;
    strokeWidth?: number;
    showLabel?: boolean;
    className?: string;
}

/**
 * Smooth SVG circular progress ring (0-100%) in Klozet pink (#FF66C4).
 * Lightweight, non-blocking, replaces GIF spinners on garment previews and thumbnails.
 */
export const CircularProgressRing = memo(function CircularProgressRing({
    progress = 0,
    size = 52,
    strokeWidth = 4.5,
    showLabel = true,
    className = '',
}: CircularProgressRingProps) {
    const clamped = Math.max(4, Math.min(100, Math.round(progress)));
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (clamped / 100) * circumference;

    return (
        <div
            className={`relative inline-flex items-center justify-center select-none ${className}`}
            style={{ width: size, height: size }}
            role="progressbar"
            aria-valuenow={clamped}
            aria-valuemin={0}
            aria-valuemax={100}
        >
            <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
            >
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.24)"
                    strokeWidth={strokeWidth}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="#FF66C4"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    className="transition-[stroke-dashoffset] duration-200 ease-out"
                />
            </svg>
            {showLabel && (
                <span className="absolute text-[11px] font-bold text-white tabular-nums drop-shadow-sm">
                    {clamped}%
                </span>
            )}
        </div>
    );
});
