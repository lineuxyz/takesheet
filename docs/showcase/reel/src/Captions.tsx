import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLOR, FONT } from './theme.mjs';

export type Cue = { n: number; start_s: number; end_s: number; text: string; lines: string[] };
type Box = { x: number; y: number; w: number; h: number };
type CaptionsProps = { cues: Cue[]; box: Box; size: number; align: string };

const FADE_FRAMES = 4;

/**
 * Burned-in captions. The cues come from data/cues.<locale>.json, which captions.mjs wrote from
 * the narration script. One group is on screen at a time and it leaves on its end time.
 */
export function Captions({ cues, box, size, align }: CaptionsProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;
  const cue = cues.find((c) => seconds >= c.start_s && seconds < c.end_s);
  if (!cue) return null;
  const startFrame = Math.round(cue.start_s * fps);
  const opacity = interpolate(frame, [startFrame, startFrame + FADE_FRAMES], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', alignItems: 'center', justifyContent: align === 'left' ? 'flex-start' : 'center' }}>
      <div style={{ opacity, fontFamily: FONT.text, fontWeight: 500, fontSize: size, lineHeight: 1.18, color: COLOR.ink, textAlign: align === 'left' ? 'left' : 'center', textShadow: `0 2px 18px ${COLOR.night}` }}>
        {cue.lines.map((line) => <div key={line}>{line}</div>)}
      </div>
    </div>
  );
}
