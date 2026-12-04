// Colours and type for the Tessaluz reel. Tessaluz is a brand invented for this showcase.

export const COLOR = {
  night: '#100F0D',
  sheet: '#1C1A17',
  nightLift: '#1B1814',
  ink: '#F1EADD',
  dim: '#978D7B',
  gold: '#C9A45A',
  goldLight: '#EBD49B',
  goldDeep: '#8A6A2E',
  amber: '#D98A3D',
  ember: '#7A3B1D',
  emberGlow: 'rgba(217, 138, 61, 0.22)',
};

// Four champagne tones for the stone's facets, light to dark.
export const STONE = ['#F8EBD2', '#F0D9B1', '#E2BE8A', '#CFA56E'];

export const FONT = {
  display: '"Cormorant Garamond", Georgia, serif',
  text: '"Jost", "Helvetica Neue", Arial, sans-serif',
};

// Strings the fonts must be ready to draw before the first frame is captured.
export const FONT_PROBES = [
  ['500 italic 80px "Cormorant Garamond"', 'Vésper'],
  ['400 40px "Cormorant Garamond"', 'entardecer atardecer'],
  ['400 40px "Jost"', 'TESSALUZ champán ã ñ'],
  ['500 40px "Jost"', 'Evening has a colour'],
];
