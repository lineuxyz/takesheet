import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Easing, Html5Audio, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import cuesEn from '../data/cues.en.json';
import cuesEs from '../data/cues.es.json';
import cuesPt from '../data/cues.pt-BR.json';
import strings from '../data/strings.json';
import { Captions } from './Captions';
import { Guides } from './Guides';
import { Ring } from './Ring';
import { CANVASES, SCENES, frames } from './layout.mjs';
import { COLOR, FONT, FONT_PROBES } from './theme.mjs';

export type Locale = 'en' | 'pt-BR' | 'es';
export type ReelProps = { canvas: keyof typeof CANVASES; locale: Locale; guides: boolean; isSilent?: boolean };
type Box = { x: number; y: number; w: number; h: number };
type SceneName = keyof typeof SCENES;

const CUES = { en: cuesEn.cues, 'pt-BR': cuesPt.cues, es: cuesEs.cues };
// One narration track per language, written by voice/make_narration.py into public/voice/.
const VOICE: Record<Locale, string> = { en: 'voice/vesper.en.wav', 'pt-BR': 'voice/vesper.pt-BR.wav', es: 'voice/vesper.es.wav' };
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN_FRAMES = 16;
const OUT_FRAMES = 8;
const RISE_PX = 26;
const FACT_STAGGER = 14;
const HALO_SCALE = 1.3;

/** Opacity and vertical offset of a block that enters at `from` and leaves at `to` (seconds). */
function useEntrance(from: number, to: number, delay = 0): { opacity: number; y: number } {
  const frame = useCurrentFrame();
  const start = frames(from) + delay;
  const end = frames(to);
  const enter = interpolate(frame, [start, start + IN_FRAMES], [0, 1], { ...CLAMP, easing: EASE_OUT });
  const leave = interpolate(frame, [end - OUT_FRAMES, end], [1, 0], CLAMP);
  return { opacity: Math.min(enter, leave), y: (1 - enter) * RISE_PX };
}

/** Hold the first frame until the two typefaces can draw every string in the piece. */
function useFonts(): void {
  const [handle] = useState(() => delayRender('Loading typefaces'));
  useEffect(() => {
    Promise.all(FONT_PROBES.map(([font, text]) => document.fonts.load(font, text)))
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
}

function Block({ box, align, children }: { box: Box; align: string; children: React.ReactNode }) {
  const alignItems = align === 'left' ? 'flex-start' : 'center';
  return (
    <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems, textAlign: align === 'left' ? 'left' : 'center' }}>
      {children}
    </div>
  );
}

function Scene({ name, children }: { name: SceneName; children: (s: { opacity: number; y: number }) => React.ReactNode }) {
  const state = useEntrance(SCENES[name].from, SCENES[name].to);
  if (state.opacity <= 0) return null;
  return <>{children(state)}</>;
}

function Fact({ text, index, size }: { text: string; index: number; size: number }) {
  const { opacity, y } = useEntrance(SCENES.facts.from, SCENES.facts.to, index * FACT_STAGGER);
  return (
    <div style={{ opacity, transform: `translateY(${y}px)`, display: 'flex', alignItems: 'center', gap: size * 0.5, paddingLeft: 4, fontFamily: FONT.text, fontSize: size, fontWeight: 400, color: COLOR.ink, letterSpacing: '0.01em', lineHeight: 1.55 }}>
      <span style={{ width: size * 0.2, height: size * 0.2, background: COLOR.gold, transform: 'rotate(45deg)', flex: 'none' }} />
      {text}
    </div>
  );
}

export function Reel({ canvas, locale, guides, isSilent = false }: ReelProps) {
  useFonts();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const layout = CANVASES[canvas];
  const copy = strings.locales[locale];
  const { type } = layout;
  const haloRadius = layout.dusk.r * HALO_SCALE;
  const drift = interpolate(frame, [0, durationInFrames], [0, 90], CLAMP);
  const wordmark = interpolate(frame, [0, 20], [0.86, 1], { ...CLAMP, easing: EASE_OUT });
  const hairline = interpolate(frame, [frames(SCENES.name.from), frames(SCENES.name.from) + 30], [0, 1], { ...CLAMP, easing: EASE_OUT });

  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.night, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${layout.ring.x + layout.ring.w / 2}px ${layout.ring.y + layout.ring.h / 2}px, ${COLOR.nightLift} 0, ${COLOR.night} ${layout.ring.w * 1.3}px)` }} />
      <div
        style={{
          position: 'absolute', left: layout.dusk.cx - haloRadius, top: layout.dusk.cy - haloRadius + drift, width: haloRadius * 2, height: haloRadius * 2, borderRadius: '50%',
          background: `radial-gradient(circle closest-side, ${COLOR.emberGlow} ${100 / HALO_SCALE}%, transparent 100%)`,
        }}
      />
      <div
        style={{
          position: 'absolute', left: layout.dusk.cx - layout.dusk.r, top: layout.dusk.cy - layout.dusk.r + drift, width: layout.dusk.r * 2, height: layout.dusk.r * 2, borderRadius: '50%',
          background: `radial-gradient(circle at 50% 30%, ${COLOR.amber} 0, ${COLOR.ember} 46%, ${COLOR.night} 74%)`, opacity: 0.9,
        }}
      />

      <Block box={layout.wordmark} align={layout.align}>
        <div style={{ fontFamily: FONT.text, fontWeight: 500, fontSize: type.wordmark, letterSpacing: '0.42em', color: COLOR.gold, opacity: wordmark, paddingLeft: layout.align === 'left' ? 0 : '0.42em' }}>{strings.brand}</div>
      </Block>

      <div style={{ position: 'absolute', left: layout.ring.x, top: layout.ring.y, width: layout.ring.w, height: layout.ring.h }}>
        <Ring drawStart={4} />
      </div>

      <Block box={layout.title} align={layout.align}>
        <Scene name="name">
          {({ opacity, y }) => (
            <div style={{ opacity, transform: `translateY(${y}px)` }}>
              <div style={{ fontFamily: FONT.display, fontStyle: 'italic', fontWeight: 500, fontSize: type.name, lineHeight: 1.1, color: COLOR.ink, letterSpacing: '-0.01em' }}>{strings.name}</div>
              <div style={{ height: 1, width: `${hairline * 100}%`, maxWidth: type.name * 2.2, background: COLOR.gold, margin: layout.align === 'left' ? `${type.sub * 0.7}px 0` : `${type.sub * 0.7}px auto` }} />
              <div style={{ fontFamily: FONT.text, fontWeight: 400, fontSize: type.sub, color: COLOR.dim, letterSpacing: '0.08em' }}>{copy.sub}</div>
            </div>
          )}
        </Scene>
        <Scene name="facts">
          {() => (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              {copy.facts.map((fact, i) => <Fact key={fact} text={fact} index={i} size={type.fact} />)}
            </div>
          )}
        </Scene>
        <Scene name="end">
          {({ opacity, y }) => (
            <div style={{ opacity, transform: `translateY(${y}px)` }}>
              <div style={{ fontFamily: FONT.display, fontWeight: 400, fontSize: type.name * 0.5, lineHeight: 1.1, color: COLOR.ink }}>{copy.end}</div>
              <div style={{ fontFamily: FONT.text, fontWeight: 400, fontSize: type.small, color: COLOR.gold, letterSpacing: '0.16em', marginTop: type.small * 0.9 }}>{copy.url}</div>
            </div>
          )}
        </Scene>
      </Block>

      <Captions cues={CUES[locale]} box={layout.captions} size={type.caption} align={layout.align} />
      {guides ? <Guides canvas={canvas} /> : null}
      {isSilent ? null : <Html5Audio src={staticFile(VOICE[locale])} />}
    </AbsoluteFill>
  );
}
