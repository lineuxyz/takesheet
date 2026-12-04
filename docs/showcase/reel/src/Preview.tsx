import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Reel } from './Reel';
import type { Locale } from './Reel';
import { CANVASES } from './layout.mjs';
import { COLOR, FONT } from './theme.mjs';

export type PreviewProps = { locale: Locale; guides: boolean };
type CanvasId = keyof typeof CANVASES;

export const PREVIEW = { width: 1640, height: 600 };
const FRAME_HEIGHT = 460;
const GAP = 28;
const LABEL_SIZE = 20;
const LABELS: Record<CanvasId, string> = {
  'Reel-9x16': '9:16  ·  1080 × 1920',
  'Reel-1x1': '1:1  ·  1080 × 1080',
  'Reel-16x9': '16:9  ·  1920 × 1080',
};
const IDS = Object.keys(CANVASES) as CanvasId[];

/** The three canvases side by side, playing the same frame, without sound. Used for the README preview. */
export function Preview({ locale, guides }: PreviewProps) {
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.sheet, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: GAP }}>
      {IDS.map((id) => {
        const { width, height } = CANVASES[id];
        const scale = FRAME_HEIGHT / height;
        return (
          <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ position: 'relative', width: width * scale, height: FRAME_HEIGHT, overflow: 'hidden', borderRadius: 6 }}>
              <div style={{ position: 'absolute', left: 0, top: 0, width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
                <Reel canvas={id} locale={locale} guides={guides} isSilent />
              </div>
            </div>
            <div style={{ fontFamily: FONT.text, fontSize: LABEL_SIZE, letterSpacing: '0.06em', color: COLOR.dim }}>{LABELS[id]}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
