// Synthé minimal (oscillateur Web Audio) pour prévisualiser le son des notes sans fichier audio.
// Utilisé uniquement par l'outil privé /midigen — jamais par MidiVisualizer.

// Construit le graphe sur n'importe quel BaseAudioContext, réel ou OfflineAudioContext — pour que l'export
// hors-ligne (voir offlineExport.js) produise exactement le même son que l'aperçu en direct.
// Renvoie la sortie (volume) ; `.tone` est l'entrée filtrée des notes mélodiques, les percussions contournent le filtre.
export function buildSynthGraph(ctx) {
  const master = ctx.createGain(); master.gain.value = 0.7;
  const tone = ctx.createGain();
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  tone.connect(lp); lp.connect(master); master.connect(ctx.destination);
  master.tone = tone;
  return master;
}

const noises = new WeakMap();
function noiseBuffer(ctx) {
  let buf = noises.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0, x = 1; i < data.length; i++) { x = (x * 16807) % 2147483647; data[i] = x / 1073741824 - 1; }
    noises.set(ctx, buf);
  }
  return buf;
}

// Une frappe : source -> (filtre) -> enveloppe qui retombe en `decay` secondes.
function hit(ctx, out, source, when, peak, decay, filter) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(peak, when + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
  if (filter) {
    const fl = ctx.createBiquadFilter(); fl.type = filter[0]; fl.frequency.value = filter[1];
    source.connect(fl); fl.connect(gain);
  } else source.connect(gain);
  gain.connect(out);
  source.start(when); source.stop(when + decay + 0.02);
  return source;
}

const drop = (ctx, when, from, to, time) => {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(from, when);
  o.frequency.exponentialRampToValueAtTime(to, when + time);
  return o;
};
const noise = (ctx) => { const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); return src; };

// Percussions approximatives, d'après le plan General MIDI : de quoi suivre le rythme à l'oreille.
function scheduleDrum(ctx, out, note, when) {
  const p = note.pitch, v = 0.25 + 0.75 * (note.vel / 127);
  if (p <= 36) return [hit(ctx, out, drop(ctx, when, 150, 45, 0.12), when, 0.7 * v, 0.38)];
  if (p <= 40) {
    return [
      hit(ctx, out, noise(ctx), when, 0.3 * v, 0.17, ['bandpass', 2200]),
      hit(ctx, out, drop(ctx, when, 220, 160, 0.06), when, 0.2 * v, 0.1),
    ];
  }
  if (p === 42 || p === 44) return [hit(ctx, out, noise(ctx), when, 0.2 * v, 0.05, ['highpass', 7500])];
  if (p === 46) return [hit(ctx, out, noise(ctx), when, 0.18 * v, 0.3, ['highpass', 7000])];
  if ([41, 43, 45, 47, 48, 50].includes(p)) {
    const f = 80 * Math.pow(2, (p - 41) / 9);
    return [hit(ctx, out, drop(ctx, when, f * 1.6, f, 0.1), when, 0.45 * v, 0.3)];
  }
  if ([49, 51, 52, 53, 55, 57, 59].includes(p)) return [hit(ctx, out, noise(ctx), when, 0.13 * v, 0.8, ['highpass', 5000])];
  return [hit(ctx, out, noise(ctx), when, 0.18 * v, 0.09, ['bandpass', 400 * Math.pow(2, (p % 36) / 8)])];
}

// Planifie une note sur `ctx` (réel ou offline) à l'instant `when` (secondes, horloge de `ctx`).
// Renvoie les sources créées, pour pouvoir les couper.
export function scheduleNote(ctx, master, note, when, drum = false) {
  if (drum) return scheduleDrum(ctx, master, note, when);
  const o = ctx.createOscillator(); o.type = 'triangle';
  o.frequency.value = 440 * Math.pow(2, (note.pitch - 69) / 12);
  const gn = ctx.createGain();
  const peak = 0.02 + 0.13 * (note.vel / 127);
  const dur = Math.max(0.08, note.dur);
  gn.gain.setValueAtTime(0, when);
  gn.gain.linearRampToValueAtTime(peak, when + 0.008);
  gn.gain.setTargetAtTime(peak * 0.35, when + 0.01, 0.25);
  gn.gain.setTargetAtTime(0, when + dur, 0.08);
  o.connect(gn); gn.connect(master.tone);
  o.start(when); o.stop(when + dur + 0.6);
  return [o];
}

export function createSynth() {
  let ctx = null, master = null;
  const live = new Set();

  const ensure = () => {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = buildSynthGraph(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  const playNote = (note, when, drum) => {
    const c = ensure();
    for (const o of scheduleNote(c, master, note, when, drum)) { live.add(o); o.onended = () => live.delete(o); }
  };

  const stopAll = () => { for (const o of live) { try { o.stop(); } catch (e) { /* déjà arrêté */ } } live.clear(); };
  const setVolume = (v) => { if (master) master.gain.value = v; };
  // Tape la sortie du synthé vers une destination additionnelle (ex. MediaStreamDestination pour l'export vidéo).
  const connectTap = (destNode) => { ensure(); master.connect(destNode); };

  return { ensure, playNote, stopAll, setVolume, connectTap };
}
