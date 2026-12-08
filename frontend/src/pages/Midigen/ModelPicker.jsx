import { useEffect, useRef } from 'react';
import { MODELS, DEFAULTS, irisProps, snowProps } from './models';
import { prepareGroups, applyStyling, computeRange } from '../../lib/midi/song';
import { renderFrame } from '../../lib/midi/renderFrame';
import { renderIris } from '../../lib/midi/renderIris';
import { renderSnow } from '../../lib/midi/renderSnow';
import { renderFlute } from '../../lib/midi/renderFlute';
import { renderPebbles } from '../../lib/midi/renderPebbles';
import { renderMountain } from '../../lib/midi/renderMountain';
import { renderConstellation } from '../../lib/midi/renderConstellation';
import { renderGemstones } from '../../lib/midi/renderGemstones';

// Petit morceau inventé, uniquement pour dessiner les aperçus des modèles.
const LOOP = 6;
function demoSong() {
  const track = (name, pitches, step, hold, from = 0) => ({
    name,
    drums: false,
    notes: Array.from({ length: Math.ceil((LOOP + 4) / step) }, (_, i) => {
      const time = from + i * step;
      return { time, end: time + hold, dur: hold, pitch: pitches[i % pitches.length], vel: 100 };
    }),
  });
  const song = prepareGroups([
    track('Mélodie', [72, 76, 79, 74, 83, 81, 76, 71, 79], 0.42, 0.55),
    track('Voix', [64, 67, 69, 62, 65], 0.8, 0.9, 0.2),
    track('Basse', [48, 55, 52, 57], 1.2, 1.1),
  ]);
  applyStyling(song.groups, 'aube');
  return { ...song, ...computeRange(song.groups) };
}

function draw(mode, ctx, W, H, song, t, cache) {
  const base = { groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi };
  if (mode === 'iris') renderIris(ctx, W, H, { ...base, head: 0.45, ...irisProps(DEFAULTS.iris) }, cache);
  else if (mode === 'snow') renderSnow(ctx, W, H, { ...base, ...snowProps(DEFAULTS.snow), size: 0.95, thickness: 1.6 }, cache);
  else if (mode === 'flute') renderFlute(ctx, W, H, { ...base, ...DEFAULTS.flute, width: 0.12 }, cache);
  else if (mode === 'bunch') renderMountain(ctx, W, H, { ...base, ...DEFAULTS.bunch, size: 1.05, rings: 16, line: 1.5 }, cache);
  else if (mode === 'pebbles') renderPebbles(ctx, W, H, { ...base, ...DEFAULTS.pebbles, maxStones: 9, lowLength: 0.98, line: 1.6, labels: false }, cache);
  else if (mode === 'constellation') renderConstellation(ctx, W, H, { ...base, ...DEFAULTS.constellation, size: 1.9, lineWidth: 2.2, seed: 4 });
  else if (mode === 'gemstones') renderGemstones(ctx, W, H, { ...base, ...DEFAULTS.gemstones, seed: 3 }, cache);
  else {
    const n = DEFAULTS.notes;
    cache.sprites = cache.sprites || [];
    renderFrame(ctx, W, H, {
      ...base, secs: 4, head: 0.45, size: 2.2, spread: 0.6, lines: n.lines, steps: n.steps, glow: n.glow,
      trail: n.trail, whiteLine: n.whiteLine, playheadLine: n.playheadLine, shape: n.shape, tint: n.tint, customImages: [], spin: 0,
    }, cache.sprites);
  }
}

// Image fixe au repos ; l'aperçu s'anime au survol ou au focus clavier.
function Card({ model, onPick }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const rafRef = useRef(null);
  const STILL = 3.1;

  const paint = (t) => {
    const canvas = canvasRef.current;
    const { song, cache } = stateRef.current;
    draw(model.id, canvas.getContext('2d'), canvas.width, canvas.height, song, t, cache);
  };

  const stop = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  const play = () => {
    stop();
    const start = performance.now();
    const step = (now) => {
      paint((STILL + (now - start) / 1000) % LOOP);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const rest = () => { stop(); paint(STILL); };

  useEffect(() => {
    stateRef.current = { song: demoSong(), cache: {} };
    paint(STILL);
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      type="button"
      className="midigen_card"
      onClick={() => { rest(); onPick(model.id); }}
      onPointerEnter={play}
      onPointerLeave={rest}
      onFocus={play}
      onBlur={rest}
    >
      <canvas ref={canvasRef} width="450" height="600" aria-hidden="true" />
      <strong>{model.name}</strong>
      <span>{model.text}</span>
    </button>
  );
}

export default function ModelPicker({ onPick, onMontage, onLibrary, fileCount }) {
  return (
    <div className="midigen_picker">
      <header>
        <h1>Midigen</h1>
        <p>Choisis un modèle pour commencer.{fileCount > 0 && ' Tes fichiers restent chargés.'}</p>
      </header>
      <div className="midigen_cards">
        {MODELS.map((m) => <Card key={m.id} model={m} onPick={onPick} />)}
      </div>
      <button type="button" className="midigen_btn midigen_picker_library" onClick={onLibrary}>Mes visuels enregistrés</button>
      {/* Un autre espace de travail, qui part des visuels enregistrés : ce n'est pas un modèle de plus. */}
      <button type="button" className="midigen_space" onClick={onMontage}>
        <strong>Montage</strong>
        <span>Assemble et superpose tes visuels enregistrés sur une même surface.</span>
      </button>
    </div>
  );
}
