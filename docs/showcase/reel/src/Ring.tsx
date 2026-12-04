import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { COLOR, STONE } from './theme.mjs';

// The ring is drawn in a 400 x 400 box: a band seen from the front, an oval stone on top.
const BAND = { cx: 200, cy: 246, outer: 122, inner: 104 };
const GEM = { cx: 200, cy: 108, rx: 50, ry: 36 };
const FACETS = 8;
const TABLE_SCALE = 0.54;
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

type Point = [number, number];

const gemPoint = (i: number, scale = 1): Point => {
  const angle = (Math.PI * 2 * (i + 0.5)) / FACETS;
  return [GEM.cx + Math.cos(angle) * GEM.rx * scale, GEM.cy + Math.sin(angle) * GEM.ry * scale];
};
const points = (list: Point[]): string => list.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
const circumference = (r: number): number => 2 * Math.PI * r;

type GlintProps = { x: number; y: number; size: number; opacity: number; turn: number };

function Glint({ x, y, size, opacity, turn }: GlintProps) {
  const s = size;
  const d = `M0 ${-s} C ${s * 0.12} ${-s * 0.12}, ${s * 0.12} ${-s * 0.12}, ${s} 0 C ${s * 0.12} ${s * 0.12}, ${s * 0.12} ${s * 0.12}, 0 ${s} C ${-s * 0.12} ${s * 0.12}, ${-s * 0.12} ${s * 0.12}, ${-s} 0 C ${-s * 0.12} ${-s * 0.12}, ${-s * 0.12} ${-s * 0.12}, 0 ${-s} Z`;
  return <path d={d} transform={`translate(${x} ${y}) rotate(${turn})`} fill={COLOR.ink} opacity={opacity} />;
}

/**
 * Everything derives from the frame number: no timers, no CSS transitions, no randomness.
 * `drawStart` is the frame at which the band starts to draw.
 */
type RingProps = { drawStart?: number };

export function Ring({ drawStart = 0 }: RingProps) {
  const frame = useCurrentFrame();
  const t = frame - drawStart;
  const draw = interpolate(t, [0, 54], [0, 1], { ...CLAMP, easing: EASE_OUT });
  const settle = interpolate(t, [0, 70], [0.94, 1], { ...CLAMP, easing: EASE_OUT });
  const sweep = ((frame * 0.9) % 360) - 180;
  const outerLength = circumference(BAND.outer);
  const innerLength = circumference(BAND.inner);

  const table = Array.from({ length: FACETS }, (_, i) => gemPoint(i, TABLE_SCALE));
  const girdle = Array.from({ length: FACETS }, (_, i) => gemPoint(i));
  const facetOpacity = (i: number): number => interpolate(t, [30 + i * 3, 46 + i * 3], [0, 1], { ...CLAMP, easing: EASE_OUT });
  // Each facet brightens and dims on its own phase, which reads as the stone catching light.
  const facetTone = (i: number): string => STONE[(i + Math.floor(frame / 18)) % STONE.length];
  const shimmer = (i: number): number => 0.82 + 0.18 * Math.sin(frame / 11 + i * 1.7);

  const glintA = interpolate(frame % 120, [20, 34, 52], [0, 1, 0], CLAMP);
  const glintB = interpolate((frame + 60) % 120, [20, 34, 52], [0, 0.8, 0], CLAMP);
  const gemIn = interpolate(t, [30, 60], [0, 1], CLAMP);

  return (
    <svg viewBox="0 0 400 400" width="100%" height="100%" style={{ overflow: 'visible', transform: `scale(${settle})` }}>
      <defs>
        <linearGradient id="band" gradientUnits="userSpaceOnUse" x1="70" y1="120" x2="330" y2="380" gradientTransform={`rotate(${sweep} 200 246)`}>
          <stop offset="0" stopColor={COLOR.goldDeep} />
          <stop offset="0.45" stopColor={COLOR.gold} />
          <stop offset="0.55" stopColor={COLOR.goldLight} />
          <stop offset="0.7" stopColor={COLOR.gold} />
          <stop offset="1" stopColor={COLOR.goldDeep} />
        </linearGradient>
      </defs>

      <ellipse cx="200" cy="384" rx={110 * draw} ry={7 * draw} fill={COLOR.amber} opacity={0.16 * draw} />

      <g fill="none" stroke="url(#band)" strokeLinecap="round" transform={`rotate(-90 ${BAND.cx} ${BAND.cy})`}>
        <circle cx={BAND.cx} cy={BAND.cy} r={BAND.outer} strokeWidth="5" strokeDasharray={outerLength} strokeDashoffset={outerLength * (1 - draw)} />
        <circle cx={BAND.cx} cy={BAND.cy} r={BAND.inner} strokeWidth="2.5" strokeDasharray={innerLength} strokeDashoffset={innerLength * (1 - draw)} opacity="0.75" />
      </g>

      <g opacity={gemIn}>
        <path d={`M ${GEM.cx - 34} ${GEM.cy + 30} L ${GEM.cx - 20} ${BAND.cy - BAND.outer + 3} L ${GEM.cx + 20} ${BAND.cy - BAND.outer + 3} L ${GEM.cx + 34} ${GEM.cy + 30} Z`} fill={COLOR.goldDeep} opacity="0.9" />
        {girdle.map((p, i) => {
          const next = (i + 1) % FACETS;
          return <polygon key={i} points={points([p, girdle[next], table[next], table[i]])} fill={facetTone(i)} opacity={facetOpacity(i) * shimmer(i)} />;
        })}
        <polygon points={points(table)} fill={STONE[0]} opacity={0.96} />
        <polygon points={points(girdle)} fill="none" stroke={COLOR.goldLight} strokeWidth="1.2" opacity="0.9" />
        {[1, 2, 5, 6].map((i) => {
          const [x, y] = gemPoint(i, 1.04);
          return <circle key={i} cx={x} cy={y} r="5" fill={COLOR.gold} />;
        })}
        <Glint x={GEM.cx - 24} y={GEM.cy - 20} size={26} opacity={glintA} turn={frame * 0.6} />
        <Glint x={GEM.cx + 30} y={GEM.cy + 6} size={14} opacity={glintB} turn={-frame * 0.4} />
      </g>
    </svg>
  );
}
