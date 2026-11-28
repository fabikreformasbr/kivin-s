import React from 'react';

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  accentClass?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  percent,
  size = 48,
  strokeWidth = 4,
  accentClass = 'text-blue-600 dark:text-blue-500',
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{width: size, height: size}}
    >
      <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200 dark:text-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className={`${accentClass} transition-all duration-300`}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold font-mono tabular-nums text-slate-800 dark:text-slate-100">
        {clamped}%
      </span>
    </div>
  );
};
