// Les modèles proposés à l'entrée, et les réglages de départ de chacun.
// Les clés des réglages sont celles qu'attendent les moteurs de rendu (lib/midi/render*.js).
export const MODELS = [
  { id: 'notes', name: 'Flow', text: 'Chaque note devient une forme, les lignes suivent les voix.' },
  { id: 'iris', name: 'Irisation', text: 'Chaque note libère une onde colorée depuis la barre.' },
  { id: 'snow', name: 'Snowflake', text: 'Un flocon vibre : graves au centre, aigus à la pointe.' },
  { id: 'flute', name: 'Flûte', text: 'Chaque note allume son trou : graves en bas, aigus en haut.' },
  { id: 'pebbles', name: 'Pebbles', text: 'Un xylophone de cailloux qui vibrent et s’éclairent.' },
  { id: 'bunch', name: 'Bunch', text: 'Pour les batteries : une roche tourne, graves au centre, aigus au bord.' },
];

export const IRIS_MAX_COLORS = 6;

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
    stumps: false, stumpMin: 2, stumpGroup: 5, stumpThick: 0.8, stumpRandom: true, stumpBare: 0.25,
    life: 1.2, gain: 1.2, thickness: 1, trackColors: false, color: '#ffd39a',
  },
  bunch: {
    style: 'line', rings: 18, rough: 0.65, relief: 0.8, under: 0.45, seed: 1, size: 1, tilt: 52, spin: 8,
    line: 1, band: 0.07, vibration: 1, decay: 0.5, gain: 1.2, trackColors: false, color: '#ffd39a', drumSound: true,
  },
  pebbles: {
    range: 'played', keyLow: 21, keyHigh: 108, maxStones: 20, irregular: 0.75, seed: 1, lowLength: 0.74, highRatio: 0.36, thickness: 1, spacing: 0.2, sway: 0.3,
    style: 'line', align: 'center', contours: 2, labels: true, strings: true, grain: true, line: 1, vibration: 1, life: 1.4, gain: 1.2, ripple: 0.5, trackColors: false, color: '#ffd39a',
  },
};

export const irisProps = ({ palette, colorCount, swatches, ...rest }) => ({
  ...rest,
  colors: palette === 'custom' ? swatches.slice(0, colorCount) : null,
});

export const snowProps = (s) => ({ ...s, spin: s.spin * Math.PI / 180 });
