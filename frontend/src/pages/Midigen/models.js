// Les modèles proposés à l'entrée, et les réglages de départ de chacun.
// Les clés des réglages sont celles qu'attendent les moteurs de rendu (lib/midi/render*.js).
export const MODELS = [
  { id: 'notes', name: 'Flow', text: 'Chaque note devient une forme, les lignes suivent les voix.' },
  { id: 'iris', name: 'Irisation', text: 'Chaque note libère une onde colorée depuis la barre.' },
  { id: 'snow', name: 'Snowflake', text: 'Un flocon vibre : graves au centre, aigus à la pointe.' },
  { id: 'flute', name: 'Flûte', text: 'Chaque note allume son trou : graves en bas, aigus en haut.' },
  { id: 'pebbles', name: 'Pebbles', text: 'Un xylophone de cailloux qui vibrent et s’éclairent.' },
  { id: 'bunch', name: 'Mountain', text: 'Pour les batteries : une montagne tourne, graves au sommet, aigus à la base.' },
  { id: 'constellation', name: 'Constellation', text: 'Une étoile par note, à placer toi-même sur une photo ou une vidéo.' },
  { id: 'gemstones', name: 'Gemstones', text: 'Une pierre veinée par note, qui s’agite et s’éclaire quand elle joue.' },
];

export const IRIS_MAX_COLORS = 6;

export const FORMAT_LABELS = { portrait: '3:5', carre: '1:1', paysage: '5:3' };
export const FORMAT_RATIOS = { portrait: 3 / 5, carre: 1, paysage: 5 / 3 };

// Résolution d'export : le petit côté fait toujours 1080px, l'autre suit le ratio du format.
const EXPORT_SHORT_SIDE = 1080;
export const exportDimensions = (ratio) => (
  ratio <= 1
    ? { width: EXPORT_SHORT_SIDE, height: Math.round(EXPORT_SHORT_SIDE / ratio) }
    : { width: Math.round(EXPORT_SHORT_SIDE * ratio), height: EXPORT_SHORT_SIDE }
);

// Les réglages enregistrés d'un modèle, sous la forme qu'attend son moteur de rendu.
export function renderSettings(mode, saved) {
  const values = { ...DEFAULTS[mode], ...saved };
  if (mode === 'iris') return irisProps(values);
  if (mode === 'snow') return snowProps(values);
  if (mode === 'notes') return { ...values, spinSpeed: values.spinMode === 'spin' ? values.spinDeg : 0 };
  return values;
}

export const DEFAULTS = {
  notes: {
    secondsVisible: 6, noteSize: 1, spread: 0.5, shape: 'circles', tint: 0.35,
    lines: true, steps: false, glow: true, trail: false, whiteLine: false, playheadLine: false,
    spinMode: 'fixed', spinDeg: 10,
  },
  iris: {
    spread: 0.85, life: 3, gain: 1.3, turbulence: 0.7, hue: 0, line: true, size: 1,
    palette: 'iridescent', colorCount: 3,
    swatches: ['#ff4d6d', '#ffd166', '#4cc9f0', '#9b5de5', '#06d6a0', '#ffffff'],
  },
  // `spin` est en degrés par seconde ici (converti en radians avant le rendu).
  snow: {
    arms: 6, branches: 4, angle: 60, length: 0.8, shape: 'line', crystal: [1, 1, 1], organic: 0, seed: 1,
    base: 1, fuseAll: false, fill: true, sub: true, rings: 1, size: 0.8, band: 0.07, decay: 0.7,
    vibration: 1, gain: 1.1, thickness: 1, spin: 0, perArm: false, trackColors: false, color: '#bfe8ff',
  },
  flute: {
    length: 0.86, width: 0.09, holeSize: 1, stub: 1.5, minSize: 0.55, minLen: 0.55, offMin: 0.15, offMax: 1,
    maxHoles: 24, layout: 'random', seed: 1, trail: 0.6, diffuse: 0.7,
    life: 1.2, gain: 1.2, thickness: 1, trackColors: false, color: '#ffd39a',
  },
  // « bunch » : identifiant du modèle Mountain
  bunch: {
    style: 'line', rings: 22, rough: 0.85, relief: 1, under: 0.7, seed: 1, size: 1, tilt: 11, spin: 8,
    line: 1, band: 0.07, vibration: 1, decay: 0.5, gain: 1.2, trackColors: false, color: '#ffd39a', drumSound: true,
  },
  // `positions` : les étoiles déplacées à la main, { note: [x, y] } ; `links` : les liaisons tracées à la main.
  constellation: {
    positions: {}, links: [], linkMode: 'near', seed: 1, showNames: false,
    size: 1, thin: 0.7, twinkle: 0.4, lineOpacity: 0.45, lineWidth: 1,
    life: 1.4, gain: 1.2, trackColors: false, color: '#ffd39a',
  },
  gemstones: {
    seed: 1, gap: 0.04, relief: 1, stroke: '#ffffff', shade: 0,
    motion: 1, life: 0.9, gain: 1.2, color: '#ffd39a', trackColors: false,
  },
  // Cadrage du fond (photo ou vidéo), commun à tous les modèles.
  backdrop: { photoFit: 'cover', photoZoom: 1, photoX: 0, photoY: 0, photoLight: 0.55, photoBlur: 0 },
  pebbles: {
    range: 'played', keyLow: 21, keyHigh: 108, maxStones: 20, seed: 1, lowLength: 0.74, highRatio: 0.18, thickness: 1, spacing: 0.2, sway: 0.3,
    align: 'center', contours: 2, labels: true, line: 1, vibration: 1, life: 1.4, gain: 1.2, ripple: 0.5, trackColors: false, color: '#ffd39a',
  },
};

export const irisProps = ({ palette, colorCount, swatches, ...rest }) => ({
  ...rest,
  colors: palette === 'custom' ? swatches.slice(0, colorCount) : null,
});

export const snowProps = (s) => ({ ...s, spin: s.spin * Math.PI / 180 });
