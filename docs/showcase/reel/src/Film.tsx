import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Easing, Html5Audio, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from 'remotion';
import data from '../data/films.json';
import { Captions } from './Captions';
import type { Cue } from './Captions';
import { FPS } from './layout.mjs';
import { COLOR, FONT, FONT_PROBES } from './theme.mjs';

/**
 * A photoreal film: four generated takes, an end card drawn here, narration and captions.
 * One entry of data/films.json per film. The takes are copied to public/<clips>/ before rendering.
 */
type FilmConfig = {
  id: string; brand: string; title: string; url: string; lang: string;
  night: string; glow: string; accent: string; wordmark: string; scrim: boolean;
  clips: string; voice: string; cuts: number[]; cues: Cue[];
};
export type FilmProps = { film: string };

export const FILMS = data.films as Record<string, FilmConfig>;
export const FILM = { width: 1080, height: 1920, durationS: 15 };
export const FILM_FRAMES = FILM.durationS * FPS;

const BED = 'voice/vesper-film.bed.wav';
const OPEN_FADE_FRAMES = 12;
const DISSOLVE_FRAMES = 14;
const CLOSE_FADE_FRAMES = 10;
// The takes come back 1076 x 1924. A hair of scale covers the 1080 x 1920 canvas.
const COVER_SCALE = 1.006;
const BOX = {
  wordmark: { x: 96, y: 286, w: 888, h: 56 },
  endText: { x: 96, y: 800, w: 888, h: 260 },
  captions: { x: 96, y: 1110, w: 888, h: 124 },
};
const TYPE = { wordmark: 30, name: 140, small: 30, caption: 52 };
// Bright footage needs something behind white text: a soft dark band, strongest at the text.
const SCRIM_TOP = 'linear-gradient(to bottom, rgba(0,0,0,0.34) 0, rgba(0,0,0,0.22) 330px, rgba(0,0,0,0) 520px)';
const SCRIM_CAPTIONS = 'linear-gradient(to bottom, rgba(0,0,0,0) 930px, rgba(0,0,0,0.38) 1130px, rgba(0,0,0,0.38) 1220px, rgba(0,0,0,0) 1420px)';
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const f = (seconds: number) => Math.round(seconds * FPS);

export function useFonts(): void {
  const [handle] = useState(() => delayRender('Loading typefaces'));
  useEffect(() => {
    Promise.all(FONT_PROBES.map(([font, text]) => document.fonts.load(font, text)))
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
}

function EndCard({ film, startS }: { film: FilmConfig; startS: number }) {
  const frame = useCurrentFrame();
  const start = f(startS);
  const enter = interpolate(frame, [start, start + 24], [0, 1], { ...CLAMP, easing: EASE_OUT });
  const hairline = interpolate(frame, [start + 8, start + 40], [0, 1], { ...CLAMP, easing: EASE_OUT });
  return (
    <AbsoluteFill style={{ backgroundColor: film.night }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 540px 1900px, ${film.glow} 0, ${film.night} 900px)`, opacity: 0.85 }} />
      <div style={{ position: 'absolute', left: BOX.endText.x, top: BOX.endText.y, width: BOX.endText.w, height: BOX.endText.h, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', opacity: enter, transform: `translateY(${(1 - enter) * 22}px)` }}>
        <div style={{ fontFamily: FONT.display, fontStyle: 'italic', fontWeight: 500, fontSize: TYPE.name, lineHeight: 1.1, color: COLOR.ink, letterSpacing: '-0.01em' }}>{film.title}</div>
        <div style={{ height: 1, width: `${hairline * 300}px`, background: film.accent, margin: '26px auto' }} />
        <div style={{ fontFamily: FONT.text, fontWeight: 400, fontSize: TYPE.small, color: film.accent, letterSpacing: '0.16em' }}>{film.url}</div>
      </div>
    </AbsoluteFill>
  );
}

export function Film({ film: key }: FilmProps) {
  useFonts();
  const frame = useCurrentFrame();
  const film = FILMS[key];
  const cuts = film.cuts;
  const endStartS = cuts[cuts.length - 1];
  const endStart = f(endStartS);
  const open = interpolate(frame, [0, OPEN_FADE_FRAMES], [0, 1], CLAMP);
  const close = interpolate(frame, [FILM_FRAMES - CLOSE_FADE_FRAMES, FILM_FRAMES], [1, 0], CLAMP);
  const endCard = interpolate(frame, [endStart - DISSOLVE_FRAMES / 2, endStart + DISSOLVE_FRAMES / 2], [0, 1], CLAMP);
  const wordmark = interpolate(frame, [8, 30], [0, 0.9], { ...CLAMP, easing: EASE_OUT });
  const shots = cuts.slice(0, -1).map((from, index) => ({ id: `s0${index + 1}`, from, to: cuts[index + 1] }));

  return (
    <AbsoluteFill style={{ backgroundColor: film.night, overflow: 'hidden' }}>
      <AbsoluteFill style={{ opacity: open }}>
        {shots.map((shot, index) => {
          const isLast = index === shots.length - 1;
          const from = f(shot.from);
          const length = f(shot.to) - from + (isLast ? DISSOLVE_FRAMES / 2 : 0);
          return (
            <Sequence key={shot.id} from={from} durationInFrames={length}>
              <OffthreadVideo muted src={staticFile(`${film.clips}/${shot.id}.mp4`)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${COVER_SCALE})` }} />
            </Sequence>
          );
        })}
        {film.scrim ? <AbsoluteFill style={{ background: `${SCRIM_TOP}, ${SCRIM_CAPTIONS}` }} /> : null}
      </AbsoluteFill>

      {endCard > 0 ? <AbsoluteFill style={{ opacity: endCard }}><EndCard film={film} startS={endStartS} /></AbsoluteFill> : null}

      <div style={{ position: 'absolute', left: BOX.wordmark.x, top: BOX.wordmark.y, width: BOX.wordmark.w, height: BOX.wordmark.h, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: FONT.text, fontWeight: 500, fontSize: TYPE.wordmark, letterSpacing: '0.42em', paddingLeft: '0.42em', color: film.wordmark, opacity: wordmark, textShadow: `0 1px 14px ${COLOR.night}` }}>{film.brand}</div>
      </div>

      <Captions cues={film.cues} box={BOX.captions} size={TYPE.caption} align="center" />
      <AbsoluteFill style={{ backgroundColor: film.night, opacity: 1 - close, pointerEvents: 'none' }} />
      <Html5Audio src={staticFile(film.voice)} />
      <Html5Audio src={staticFile(BED)} />
    </AbsoluteFill>
  );
}
