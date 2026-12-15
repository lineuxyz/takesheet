import React from 'react';
import { Composition } from 'remotion';
import { FILM, FILMS, FILM_FRAMES, Film } from './Film';
import type { FilmProps } from './Film';
import { LONG_FILM, LONG_FILM_FRAMES, LONG_FILM_SIZE, LongFilm } from './LongFilm';
import { PREVIEW, Preview } from './Preview';
import type { PreviewProps } from './Preview';
import { Reel } from './Reel';
import type { ReelProps } from './Reel';
import { SHOWREEL, SHOWREEL_FRAMES, Showreel } from './Showreel';
import type { ShowreelProps } from './Showreel';
import { CANVASES, DURATION_FRAMES, FPS } from './layout.mjs';

const IDS = Object.keys(CANVASES) as Array<keyof typeof CANVASES>;
const PREVIEW_DEFAULTS: PreviewProps = { locale: 'en', guides: false };
const SHOWREEL_FULL: ShowreelProps = { variant: 'full' };
const SHOWREEL_SHORT: ShowreelProps = { variant: 'short' };

/**
 * One composition per canvas, plus `Preview`, which plays the three side by side.
 * Locale and guides are props: `--props='{"locale":"pt-BR"}'`.
 */
export function Root() {
  return (
    <>
      {IDS.map((id) => {
        const defaults: ReelProps = { canvas: id, locale: 'en', guides: false };
        return <Composition key={id} id={id} component={Reel} width={CANVASES[id].width} height={CANVASES[id].height} fps={FPS} durationInFrames={DURATION_FRAMES} defaultProps={defaults} />;
      })}
      {Object.entries(FILMS).map(([key, film]) => {
        const defaults: FilmProps = { film: key };
        return <Composition key={film.id} id={film.id} component={Film} width={FILM.width} height={FILM.height} fps={FPS} durationInFrames={FILM_FRAMES} defaultProps={defaults} />;
      })}
      <Composition id={LONG_FILM.id} component={LongFilm} width={LONG_FILM_SIZE.width} height={LONG_FILM_SIZE.height} fps={FPS} durationInFrames={LONG_FILM_FRAMES} />
      <Composition id="Showreel" component={Showreel} width={SHOWREEL.width} height={SHOWREEL.height} fps={FPS} durationInFrames={SHOWREEL_FRAMES.full} defaultProps={SHOWREEL_FULL} />
      <Composition id="Showreel-short" component={Showreel} width={SHOWREEL.width} height={SHOWREEL.height} fps={FPS} durationInFrames={SHOWREEL_FRAMES.short} defaultProps={SHOWREEL_SHORT} />
      <Composition id="Preview"component={Preview} width={PREVIEW.width} height={PREVIEW.height} fps={FPS} durationInFrames={DURATION_FRAMES} defaultProps={PREVIEW_DEFAULTS} />
    </>
  );
}
