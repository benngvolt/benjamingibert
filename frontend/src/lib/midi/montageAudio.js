// Le son d'un montage : chaque clip fait entendre son fichier audio, sinon le synthé de ses notes.
// La même planification sert à l'écoute et à l'export (OfflineAudioContext).
import { buildSynthGraph, scheduleNote } from './synth';
import { clipEnd, clipLevel } from './montage';

const SYNTH_GAIN = 0.7; // le volume du synthé dans les exports de l'atelier

// Les passages d'un clip : un seul, ou autant que la boucle en demande.
function passes(clip, visual, total) {
  const end = clipEnd(clip, visual, total);
  const out = [];
  for (let at = clip.start; at < end; at += visual.duration) {
    out.push([at, Math.min(end, at + visual.duration)]);
    if (clip.end !== 'loop') break;
  }
  return out;
}

// Le volume suit les fondus du clip, à partir de l'instant `from` du montage (posé à `base` sur l'horloge audio).
function shape(param, clip, visual, total, gain, from, base) {
  const end = clipEnd(clip, visual, total);
  const level = (T) => gain * clipLevel({ ...clip, end: 'stay' }, visual, Math.min(T, end), end);
  param.setValueAtTime(level(Math.max(from, clip.start)), base);
  if (clip.start > from) param.setValueAtTime(level(clip.start), base + (clip.start - from)); // le fondu part de là
  [clip.start + clip.fadeIn, end - clip.fadeOut, end]
    .filter((T) => T > from)
    .sort((a, b) => a - b)
    .forEach((T) => param.linearRampToValueAtTime(level(T), base + (T - from)));
}

/*
Planifie tout le montage depuis l'instant `from`, qui correspond à `base` sur l'horloge de `ctx`.
Les fichiers audio sont posés d'un coup ; les notes du synthé au fil de l'eau avec `tick(jusqu'à)`.
*/
export function scheduleMontageAudio(ctx, { clips, visuals, total }, from, base) {
  const nodes = new Set();
  const outputs = [];
  const notes = [];
  const keep = (source) => { nodes.add(source); source.onended = () => nodes.delete(source); };

  for (const clip of clips) {
    const visual = visuals[clip.animation];
    if (!visual || !(clip.volume > 0) || (!visual.audio && !visual.synth)) continue;

    if (visual.audio) {
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      outputs.push(gain);
      shape(gain.gain, clip, visual, total, clip.volume, from, base);
      for (const [start, stop] of passes(clip, visual, total)) {
        const at = Math.max(start, from);
        const read = Math.max(0, visual.offset) + (at - start); // même fenêtre que l'export de l'atelier
        if (stop <= at || read >= visual.audio.duration) continue;
        const source = ctx.createBufferSource();
        source.buffer = visual.audio;
        source.connect(gain);
        source.start(base + (at - from), read, stop - at);
        keep(source);
      }
    } else {
      const master = buildSynthGraph(ctx);
      outputs.push(master);
      shape(master.gain, clip, visual, total, SYNTH_GAIN * clip.volume, from, base);
      for (const [start, stop] of passes(clip, visual, total)) {
        for (const note of visual.song.notes) {
          const group = visual.song.groups[note.g];
          const at = start + note.time / visual.rate;
          if (group.visible && at >= from && at < stop) notes.push({ at, note, master, drum: visual.allDrums || group.drums });
        }
      }
    }
  }
  notes.sort((a, b) => a.at - b.at);

  let next = 0;
  return {
    tick(until) {
      for (; next < notes.length && notes[next].at < until; next++) {
        const { at, note, master, drum } = notes[next];
        scheduleNote(ctx, master, note, Math.max(ctx.currentTime, base + (at - from)), drum).forEach(keep);
      }
    },
    stop() {
      for (const node of nodes) { try { node.stop(); } catch { /* déjà arrêté */ } }
      nodes.clear();
      outputs.forEach((output) => output.disconnect());
    },
  };
}

export const montageHasSound = ({ clips, visuals }) => clips.some((c) => {
  const v = visuals[c.animation];
  return v && c.volume > 0 && (v.audio || (v.synth && v.song.notes.some((n) => v.song.groups[n.g].visible)));
});
