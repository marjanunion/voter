import React from 'react';
import { MinutiaePoint, PatternType } from '../types';
import { Check, ShieldAlert, Fingerprint } from 'lucide-react';

export type ScannerState = 'idle' | 'scanning' | 'verified' | 'rejected';

interface FingerprintPadProps {
  state: ScannerState;
  patternType: PatternType;
  minutiae?: MinutiaePoint[];
  label: string;
  sublabel: string;
  disabled?: boolean;
  onScan: () => void;
  actionText: string;
  progress?: number;
}

function buildRidgePaths(pattern: PatternType): string[] {
  if (pattern === 'arch' || pattern === 'tented-arch') {
    const peak = pattern === 'tented-arch' ? -8 : 0;
    return [
      `M 16 78 Q 50 ${42 + peak} 84 78`,
      `M 18 68 Q 50 ${28 + peak} 82 68`,
      `M 20 58 Q 50 ${16 + peak} 80 58`,
      `M 23 48 Q 50 ${6 + peak} 77 48`,
      `M 28 38 Q 50 ${-2 + peak} 72 38`,
      `M 34 28 Q 50 ${-6 + peak} 66 28`,
      `M 22 86 Q 50 56 78 86`,
      `M 30 91 Q 50 70 70 91`,
    ];
  }

  if (pattern === 'loop') {
    return [
      'M 22 84 C 18 46, 32 16, 56 18 C 76 20, 82 48, 76 80',
      'M 28 84 C 24 50, 36 24, 55 25 C 70 26, 75 50, 68 80',
      'M 34 83 C 30 55, 40 32, 54 32 C 64 33, 68 54, 60 80',
      'M 40 82 C 37 59, 44 39, 53 40 C 59 41, 61 58, 53 79',
      'M 46 78 C 44 62, 47 48, 52 48 C 56 49, 56 62, 49 76',
      'M 16 72 C 14 38, 28 10, 56 11 C 80 12, 88 42, 83 74',
      'M 28 91 C 42 88, 56 88, 72 90',
    ];
  }

  // Classic whorl concentric ellipses
  return [
    'M 50 44 m -5 0 a 5 7 0 1 0 10 0 a 5 7 0 1 0 -10 0',
    'M 50 45 m -11 0 a 11 14 0 1 0 22 0 a 11 14 0 1 0 -22 0',
    'M 50 46 m -17 0 a 17 21 0 1 0 34 0 a 17 21 0 1 0 -34 0',
    'M 50 48 m -23 0 a 23 28 0 1 0 46 0 a 23 28 0 1 0 -46 0',
    'M 21 68 C 20 34, 34 12, 50 12 C 66 12, 80 34, 79 68',
    'M 16 58 C 16 26, 30 8, 50 8 C 70 8, 84 26, 84 58',
    'M 26 81 C 34 75, 66 75, 74 81',
    'M 32 89 C 42 84, 58 84, 68 89',
  ];
}

export const FingerprintPad: React.FC<FingerprintPadProps> = ({
  state,
  patternType,
  minutiae = [],
  label,
  sublabel,
  disabled,
  onScan,
  actionText,
  progress,
}) => {
  const ridgePaths = buildRidgePaths(patternType);

  const frameClass =
    state === 'verified'
      ? 'border-emerald-600/40 bg-emerald-50/40'
      : state === 'rejected'
      ? 'border-red-600/40 bg-red-50/40'
      : state === 'scanning'
      ? 'border-blue-600/50 bg-blue-50/30'
      : 'border-slate-300 bg-slate-950/[0.02] hover:border-blue-600/50';

  const ridgeStroke =
    state === 'verified'
      ? '#15803d'
      : state === 'rejected'
      ? '#b91c1c'
      : state === 'scanning'
      ? '#1d4ed8'
      : '#334155';

  const pointFill =
    state === 'verified'
      ? '#16a34a'
      : state === 'rejected'
      ? '#dc2626'
      : '#2563eb';

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onScan}
        disabled={disabled || state === 'scanning'}
        aria-label={`Optical sensor platen — ${actionText}`}
        data-testid="fingerprint-scanner-pad"
        data-scanner-state={state}
        className={`relative w-52 h-64 rounded-2xl border transition-colors duration-200 flex items-center justify-center overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer ${frameClass}`}
      >
        {/* Subtle optical glass crosshairs */}
        <span
          aria-hidden="true"
          className="absolute inset-x-6 top-6 h-px bg-slate-300/60"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-6 bottom-6 h-px bg-slate-300/60"
        />

        {/* Corner platen markers */}
        <span aria-hidden="true" className="absolute top-3 left-3 w-3 h-3 border-t border-l border-slate-400/70" />
        <span aria-hidden="true" className="absolute top-3 right-3 w-3 h-3 border-t border-r border-slate-400/70" />
        <span aria-hidden="true" className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-slate-400/70" />
        <span aria-hidden="true" className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-slate-400/70" />

        {/* Fingerprint ridge SVG */}
        <svg
          viewBox="0 0 100 100"
          className={`w-36 h-44 transition-opacity duration-200 ${
            state === 'idle' ? 'opacity-65' : 'opacity-100'
          }`}
          aria-hidden="true"
        >
          <g
            fill="none"
            stroke={ridgeStroke}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {ridgePaths.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>

          {/* Minutiae markers revealed during/after capture */}
          {state !== 'idle' &&
            minutiae.slice(0, 18).map((pt, i) => (
              <circle
                key={i}
                cx={pt.x}
                cy={pt.y}
                r={pt.kind === 'bifurcation' ? '1.6' : '1.25'}
                fill={pt.kind === 'bifurcation' ? pointFill : 'none'}
                stroke={pointFill}
                strokeWidth="0.9"
                opacity={state === 'scanning' ? 0.55 : 0.9}
              />
            ))}
        </svg>

        {/* Active scan light sweep */}
        {state === 'scanning' && (
          <div
            aria-hidden="true"
            className="scan-beam absolute inset-x-3 top-0 bottom-0 flex items-center pointer-events-none"
          >
            <div className="w-full h-1 bg-blue-600/80 shadow-[0_0_16px_rgba(37,99,235,0.65)] rounded-full" />
          </div>
        )}
      </button>

      {/* Progress / status label directly below pad */}
      <div className="mt-4 text-center max-w-xs">
        <div className="flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-900">
          {state === 'verified' && <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />}
          {state === 'rejected' && <ShieldAlert className="w-4 h-4 text-red-700" aria-hidden="true" />}
          {state === 'idle' && <Fingerprint className="w-4 h-4 text-slate-500" aria-hidden="true" />}
          <span>{label}</span>
        </div>
        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
          {sublabel}
        </p>
        {typeof progress === 'number' && state === 'scanning' && (
          <p className="mt-2 font-mono tabular-nums text-xs text-blue-700 font-medium">
            {progress}% captured
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onScan}
        disabled={disabled || state === 'scanning'}
        className="mt-4 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
      >
        {state === 'scanning' ? 'Scanning print...' : actionText}
      </button>
    </div>
  );
};
