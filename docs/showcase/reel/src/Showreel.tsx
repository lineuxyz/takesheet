import React from 'react';
import { AbsoluteFill, Easing, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { useFonts } from './Film';
import { COLOR, FONT } from './theme.mjs';

/**
 * A cut of the eleven photoreal films for a feed post (4:5) and a short silent loop for the README.
 * It plays the takes in public/film/, the same files the films use. No narration, no captions:
 * the name of the invented brand and its trade, and a line saying the footage is generated.
 */
type Clip = { film: string; shot: string; brand: string; trade: string };
type Variant = 'full' | 'short';
export type ShowreelProps = { variant: Variant };

const VESPER = '';
const CLIPS: Clip[] = [
  { film: 'horavela', shot: 's02', brand: 'HORAVELA', trade: 'Relógio de mergulho' },
  { film: 'fogolume', shot: 's02', brand: 'FOGOLUME', trade: 'Restaurante de fogo' },
  { film: 'ondessa', shot: 's03', brand: 'ONDESSA', trade: 'Fone de ouvido' },
  { film: 'nevoalta', shot: 's03', brand: 'NEVOALTA', trade: 'Perfume' },
  { film: 'fornalva', shot: 's03', brand: 'FORNALVA', trade: 'Padaria' },
  { film: 'areialume', shot: 's02', brand: 'AREIALUME', trade: 'Pousada na praia' },
  { film: 'barroluna', shot: 's01', brand: 'BARROLUNA', trade: 'Ateliê de cerâmica' },
  { film: 'torraluz', shot: 's04', brand: 'TORRALUZ', trade: 'Café' },
  { film: 'ventoalto', shot: 's03', brand: 'VENTOALTO', trade: 'Tênis de corrida' },
  { film: 'lumiorva', shot: 's02', brand: 'LUMIORVA', trade: 'Sérum facial' },
  { film: VESPER, shot: 's01', brand: 'TESSALUZ', trade: 'Joalheria' },
  { film: 'horavela', shot: 's04', brand: 'HORAVELA', trade: 'Relógio de mergulho' },
  { film: 'ondessa', shot: 's01', brand: 'ONDESSA', trade: 'Fone de ouvido' },
  { film: 'fornalva', shot: 's01', brand: 'FORNALVA', trade: 'Padaria' },
  { film: 'barroluna', shot: 's04', brand: 'BARROLUNA', trade: 'Ateliê de cerâmica' },
];
const SHORT_CLIPS = 7;
const CLIP_FRAMES: Record<Variant, number> = { full: 60, short: 36 };
const END_FRAMES = 105;
// The takes are 3 seconds long. Skipping the first frames avoids the still each take starts from.
const TRIM_BEFORE_FRAMES = 12;
const LABEL_FADE_FRAMES = 6;
const NOTICE = 'Marcas, produtos e pessoas inventados.';
const TOTALS = '11 filmes · 44 planos gerados · 3 idiomas';
const ADDRESS = 'github.com/lineuxyz/takesheet';
// The films are 9:16 with the subject in the upper half. This keeps that half in a 4:5 frame.
const CROP_ANCHOR = '50% 30%';
const MARGIN = 72;
const SCRIM = 'linear-gradient(to bottom, rgba(0,0,0,0.42) 0, rgba(0,0,0,0) 240px, rgba(0,0,0,0) 980px, rgba(0,0,0,0.62) 1350px)';
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

export const SHOWREEL = { width: 1080, height: 1350 };
export const SHOWREEL_FRAMES: Record<Variant, number> = {
  full: CLIPS.length * CLIP_FRAMES.full + END_FRAMES,
  short: SHORT_CLIPS * CLIP_FRAMES.short,
};

function clipSource(clip: Clip): string {
  return clip.film === VESPER ? `film/${clip.shot}.mp4` : `film/${clip.film}/${clip.shot}.mp4`;
}

function Shot({ clip, withTrade }: { clip: Clip; withTrade: boolean }) {
  const frame = useCurrentFrame();
  const label = interpolate(frame, [0, LABEL_FADE_FRAMES], [0, 1], CLAMP);
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.night }}>
      <OffthreadVideo muted trimBefore={TRIM_BEFORE_FRAMES} src={staticFile(clipSource(clip))} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: CROP_ANCHOR }} />
      <AbsoluteFill style={{ background: SCRIM }} />
      <div style={{ position: 'absolute', top: 76, left: 0, width: '100%', textAlign: 'center', fontFamily: FONT.text, fontWeight: 500, fontSize: 30, letterSpacing: '0.42em', paddingLeft: '0.42em', color: COLOR.ink, opacity: label * 0.92 }}>{clip.brand}</div>
      {withTrade ? <div style={{ position: 'absolute', left: MARGIN, bottom: 116, fontFamily: FONT.display, fontStyle: 'italic', fontWeight: 500, fontSize: 68, lineHeight: 1, color: COLOR.ink, opacity: label }}>{clip.trade}</div> : null}
    </AbsoluteFill>
  );
}

function EndCard() {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [0, 24], [0, 1], { ...CLAMP, easing: EASE_OUT });
  const hairline = interpolate(frame, [8, 40], [0, 1], { ...CLAMP, easing: EASE_OUT });
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.night }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 540px 1340px, ${COLOR.ember} 0, ${COLOR.night} 820px)`, opacity: 0.85 }} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', opacity: enter, transform: `translateY(${(1 - enter) * 22}px)` }}>
        <div style={{ fontFamily: FONT.display, fontStyle: 'italic', fontWeight: 500, fontSize: 150, lineHeight: 1.1, color: COLOR.ink, letterSpacing: '-0.01em' }}>takesheet</div>
        <div style={{ height: 1, width: `${hairline * 320}px`, background: COLOR.gold, margin: '30px auto 34px' }} />
        <div style={{ fontFamily: FONT.text, fontWeight: 400, fontSize: 36, color: COLOR.ink }}>{TOTALS}</div>
        <div style={{ fontFamily: FONT.text, fontWeight: 400, fontSize: 30, color: COLOR.gold, letterSpacing: '0.08em', marginTop: 26 }}>{ADDRESS}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Showreel({ variant }: ShowreelProps) {
  useFonts();
  const isFull = variant === 'full';
  const length = CLIP_FRAMES[variant];
  const clips = isFull ? CLIPS : CLIPS.slice(0, SHORT_CLIPS);
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.night, overflow: 'hidden' }}>
      {clips.map((clip, index) => (
        <Sequence key={`${clip.film}-${clip.shot}`} from={index * length} durationInFrames={length}>
          <Shot clip={clip} withTrade={isFull} />
        </Sequence>
      ))}
      {isFull ? <div style={{ position: 'absolute', left: MARGIN, bottom: 60, fontFamily: FONT.text, fontWeight: 400, fontSize: 25, color: COLOR.ink, opacity: 0.86 }}>{NOTICE}</div> : null}
      {isFull ? <Sequence from={clips.length * length} durationInFrames={END_FRAMES}><EndCard /></Sequence> : null}
    </AbsoluteFill>
  );
}
