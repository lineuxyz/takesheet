import React from 'react';
import { CANVASES } from './layout.mjs';

type GuidesProps = { canvas: keyof typeof CANVASES };

const TINT = 'rgba(214, 72, 58, 0.30)';
const LINE = '#FF7A6B';
const BOX_LINE = 'rgba(120, 220, 255, 0.9)';
const LABEL_FONT = '"Jost", Arial, sans-serif';

/**
 * Overlay for the documentation stills: the area a network covers with its interface is tinted,
 * the safe area is outlined, and every text or product box of the layout is drawn.
 */
export function Guides({ canvas }: GuidesProps) {
  const layout = CANVASES[canvas];
  const { safe, width, height } = layout;
  const boxes = [['wordmark', layout.wordmark], ['ring', layout.ring], ['title', layout.title], ['captions', layout.captions]] as const;
  const label = `safe area  x ${safe.x_min} to ${safe.x_max}   y ${safe.y_min} to ${safe.y_max}`;
  const fontSize = Math.round(Math.min(width, height) * 0.022);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', left: 0, top: 0 }}>
      <path fillRule="evenodd" fill={TINT} d={`M0 0 H${width} V${height} H0 Z M${safe.x_min} ${safe.y_min} V${safe.y_max} H${safe.x_max} V${safe.y_min} Z`} />
      <rect x={safe.x_min} y={safe.y_min} width={safe.x_max - safe.x_min} height={safe.y_max - safe.y_min} fill="none" stroke={LINE} strokeWidth="3" strokeDasharray="14 10" />
      {boxes.map(([name, b]) => (
        <g key={name}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke={BOX_LINE} strokeWidth="2" />
          <text x={b.x} y={b.y - 8} fill={BOX_LINE} fontFamily={LABEL_FONT} fontSize={fontSize}>{name}</text>
        </g>
      ))}
      <text x={safe.x_min} y={safe.y_min - 12} fill={LINE} fontFamily={LABEL_FONT} fontSize={fontSize}>{label}</text>
    </svg>
  );
}
