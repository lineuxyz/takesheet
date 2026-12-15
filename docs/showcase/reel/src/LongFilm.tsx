import React from 'react';
import { AbsoluteFill, Easing, Html5Audio, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import data from '../data/mirelva-long.json';
import { Captions } from './Captions';
import type { Cue } from './Captions';
import { useFonts } from './Film';
import { FPS } from './layout.mjs';
import { COLOR, FONT } from './theme.mjs';

/**
 * A longer photoreal film that mixes generated video takes with stills moved in code: a push or a
 * pan on a generated frame, a drifting shadow laid over it, a cut-out product over a texture.
 * Shots come from data/mirelva-long.json; the takes and stills are copied to public/<dir>/ first.
 */
type Pose = { scale: number; x: number; y: number; rotate?: number };
type Overlay = { src: string; opacity: number; driftX: [number, number]; driftY: [number, number] };
type Shot =
  | { id: string; kind: 'video'; src: string }
  | { id: string; kind: 'move'; src: string; from: Pose; to: Pose; overlay?: Overlay }
  | { id: string; kind: 'packshot'; bg: string; product: string };
type LongFilmConfig = {
  id: string; brand: string; title: string; url: string; durationS: number;
  night: string; glow: string; accent: string; wordmark: string;
  voice: string; bed: string; endBg: string; cuts: number[]; shots: Shot[]; cues: Cue[];
};

export const LONG_FILM = data as unknown as LongFilmConfig;
export const LONG_FILM_SIZE = { width: 1080, height: 1920 };
export const LONG_FILM_FRAMES = LONG_FILM.durationS * FPS;

const DISSOLVE_FRAMES = 10;
const OPEN_FADE_FRAMES = 12;
const CLOSE_FADE_FRAMES = 12;
const TRIM_BEFORE_FRAMES = 2;
const COVER_SCALE = 1.006;
const BOX = {
  wordmark: { x: 96, y: 286, w: 888, h: 56 },
  endText: { x: 96, y: 800, w: 888, h: 260 },
  captions: { x: 96, y: 1110, w: 888, h: 124 },
};
// The cut-out is 9:16 with the tin in its middle; placed so the tin ends above the captions.
const PACK = { x: 160, y: 40, w: 760, h: 1351 };
const TYPE = { wordmark: 30, name: 140, small: 30, caption: 52 };
const SCRIM = 'linear-gradient(to bottom, rgba(0,0,0,0.34) 0, rgba(0,0,0,0.2) 330px, rgba(0,0,0,0) 520px, rgba(0,0,0,0) 930px, rgba(0,0,0,0.38) 1130px, rgba(0,0,0,0.38) 1220px, rgba(0,0,0,0) 1420px)';
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_IN_OUT = Easing.bezier(0.45, 0, 0.55, 1);
const f = (seconds: number) => Math.round(seconds * FPS);
const COVER: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function Move({ shot, length }: { shot: Extract<Shot, { kind: 'move' }>; length: number }) {
  const t = interpolate(useCurrentFrame(), [0, length], [0, 1], { ...CLAMP, easing: EASE_IN_OUT });
  const { from, to, overlay } = shot;
  const transform = `translate(${mix(from.x, to.x, t)}px, ${mix(from.y, to.y, t)}px) scale(${mix(from.scale, to.scale, t)}) rotate(${mix(from.rotate ?? 0, to.rotate ?? 0, t)}deg)`;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Img src={staticFile(shot.src)} style={{ ...COVER, transform }} />
      {overlay ? (
        <Img
          src={staticFile(overlay.src)}
          style={{ ...COVER, mixBlendMode: 'multiply', opacity: overlay.opacity, transform: `translate(${mix(overlay.driftX[0], overlay.driftX[1], t)}px, ${mix(overlay.driftY[0], overlay.driftY[1], t)}px) scale(1.15)` }}
        />
      ) : null}
    </AbsoluteFill>
  );
}

function Packshot({ shot, length }: { shot: Extract<Shot, { kind: 'packshot' }>; length: number }) {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, length], [0, 1], CLAMP);
  const rise = interpolate(frame, [0, 30], [0, 1], { ...CLAMP, easing: EASE_OUT });
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.night, overflow: 'hidden' }}>
      <Img src={staticFile(shot.bg)} style={{ ...COVER, opacity: 0.55, filter: 'blur(6px)', transform: `translateY(${mix(40, -60, t)}px) scale(1.2)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(circle at 540px 980px, rgba(255,240,215,0.16) 0, rgba(0,0,0,0) 560px)' }} />
      <div style={{ position: 'absolute', left: PACK.x, top: PACK.y, width: PACK.w, height: PACK.h, opacity: rise, transform: `translateY(${(1 - rise) * 40}px) scale(${mix(1, 1.04, t)})` }}>
        <div style={{ position: 'absolute', left: '30%', right: '30%', bottom: '24.5%', height: 50, borderRadius: '50%', background: 'rgba(0,0,0,0.6)', filter: 'blur(20px)' }} />
        <Img src={staticFile(shot.product)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
      </div>
    </AbsoluteFill>
  );
}

function ShotView({ shot, length }: { shot: Shot; length: number }) {
  if (shot.kind === 'video') {
    return <OffthreadVideo muted trimBefore={TRIM_BEFORE_FRAMES} src={staticFile(shot.src)} style={{ ...COVER, transform: `scale(${COVER_SCALE})` }} />;
  }
  if (shot.kind === 'move') return <Move shot={shot} length={length} />;
  return <Packshot shot={shot} length={length} />;
}

function Dissolve({ isFirst, children }: { isFirst: boolean; children: React.ReactNode }) {
  const opacity = isFirst ? 1 : interpolate(useCurrentFrame(), [0, DISSOLVE_FRAMES], [0, 1], CLAMP);
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
}

function EndCard({ film }: { film: LongFilmConfig }) {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [4, 28], [0, 1], { ...CLAMP, easing: EASE_OUT });
  const hairline = interpolate(frame, [12, 44], [0, 1], { ...CLAMP, easing: EASE_OUT });
  return (
    <AbsoluteFill style={{ backgroundColor: film.night }}>
      <Img src={staticFile(film.endBg)} style={{ ...COVER, opacity: 0.28 }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 540px 1900px, ${film.glow} 0, rgba(0,0,0,0) 900px)`, opacity: 0.85 }} />
      <div style={{ position: 'absolute', left: BOX.endText.x, top: BOX.endText.y, width: BOX.endText.w, height: BOX.endText.h, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', opacity: enter, transform: `translateY(${(1 - enter) * 22}px)` }}>
        <div style={{ fontFamily: FONT.display, fontStyle: 'italic', fontWeight: 500, fontSize: TYPE.name, lineHeight: 1.1, color: COLOR.ink, letterSpacing: '-0.01em' }}>{film.title}</div>
        <div style={{ height: 1, width: `${hairline * 300}px`, background: film.accent, margin: '26px auto' }} />
        <div style={{ fontFamily: FONT.text, fontWeight: 400, fontSize: TYPE.small, color: film.accent, letterSpacing: '0.16em' }}>{film.url}</div>
      </div>
    </AbsoluteFill>
  );
}

export function LongFilm() {
  useFonts();
  const frame = useCurrentFrame();
  const film = LONG_FILM;
  const cuts = film.cuts;
  const endStart = f(cuts[cuts.length - 1]);
  const open = interpolate(frame, [0, OPEN_FADE_FRAMES], [0, 1], CLAMP);
  const close = interpolate(frame, [LONG_FILM_FRAMES - CLOSE_FADE_FRAMES, LONG_FILM_FRAMES], [1, 0], CLAMP);
  const wordmark = interpolate(frame, [8, 30], [0, 0.9], { ...CLAMP, easing: EASE_OUT });

  return (
    <AbsoluteFill style={{ backgroundColor: film.night, overflow: 'hidden' }}>
      <AbsoluteFill style={{ opacity: open }}>
        {film.shots.map((shot, index) => {
          const from = Math.max(0, f(cuts[index]) - (index === 0 ? 0 : DISSOLVE_FRAMES));
          const length = f(cuts[index + 1]) - from;
          return (
            <Sequence key={shot.id} from={from} durationInFrames={length}>
              <Dissolve isFirst={index === 0}><ShotView shot={shot} length={length} /></Dissolve>
            </Sequence>
          );
        })}
        <AbsoluteFill style={{ background: SCRIM }} />
      </AbsoluteFill>

      <Sequence from={endStart - DISSOLVE_FRAMES}>
        <Dissolve isFirst={false}><EndCard film={film} /></Dissolve>
      </Sequence>

      <div style={{ position: 'absolute', left: BOX.wordmark.x, top: BOX.wordmark.y, width: BOX.wordmark.w, height: BOX.wordmark.h, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: FONT.text, fontWeight: 500, fontSize: TYPE.wordmark, letterSpacing: '0.42em', paddingLeft: '0.42em', color: film.wordmark, opacity: wordmark, textShadow: `0 1px 14px ${COLOR.night}` }}>{film.brand}</div>
      </div>

      <Captions cues={film.cues} box={BOX.captions} size={TYPE.caption} align="center" />
      <AbsoluteFill style={{ backgroundColor: film.night, opacity: 1 - close, pointerEvents: 'none' }} />
      <Html5Audio src={staticFile(film.voice)} />
      <Html5Audio src={staticFile(film.bed)} />
    </AbsoluteFill>
  );
}
