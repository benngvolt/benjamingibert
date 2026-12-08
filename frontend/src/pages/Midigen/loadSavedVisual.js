// Prépare un visuel enregistré pour le montage : tout ce qu'il faut pour le dessiner et le faire entendre.
// Son fond éventuel (anciens enregistrements) n'est pas repris : le montage a le sien.
import { downloadFile } from '../../lib/midigenApi';
import { loadMidiSources, prepareGroups, applyStyling, computeRange } from '../../lib/midi/song';
import { loadCustomShapeImages } from '../../lib/midi/customSprite';
import { constellationPitches, constellationStars } from '../../lib/midi/renderConstellation';
import { readBackground } from '../../lib/midi/readBackground';
import { closeVideo } from '../../lib/midi/backgroundVideo';
import { visualTail } from '../../lib/midi/renderVisual';
import { DEFAULTS, FORMAT_RATIOS, renderSettings } from './models';

const withUrls = async (files, read) => {
  const urls = files.map((file) => URL.createObjectURL(file));
  try {
    return await read(urls);
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
};

async function decodeAudio(file) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    ctx.close();
  }
}

/*
Les anciens visuels Constellation enregistrés avec leur photo repèrent les étoiles par rapport à elle : on les
replace dans le cadre avant de l'abandonner.
*/
async function starsWithoutPhoto(saved, settings, song) {
  const picture = await readBackground(await downloadFile(saved.background));
  const ratio = FORMAT_RATIOS[saved.format];
  const stars = constellationStars(ratio, constellationPitches(song.groups, song.notes), { ...settings, image: picture.image });
  closeVideo(picture.image);
  return { ...settings, positions: Object.fromEntries(stars.map((s) => [s.pitch, [s.x, s.y]])) };
}

export async function loadSavedVisual(saved) {
  const mode = saved.model;
  const playback = saved.playback || {};
  const [midi, shapes, audioFile] = await Promise.all([
    Promise.all(saved.midi.map(downloadFile)),
    Promise.all(saved.shapes.map(downloadFile)),
    saved.audio ? downloadFile(saved.audio) : null,
  ]);

  const { groups, bpm } = await withUrls(midi, (urls) => loadMidiSources(
    urls.map((src, i) => ({ src, label: urls.length > 1 ? midi[i].name.replace(/\.[^.]+$/, '') : null })),
  ));
  const prepared = prepareGroups(groups);
  const tracks = prepared.groups.map((g, i) => ({
    ...saved.tracks[i],
    visible: saved.tracks[i]?.visible ?? (mode === 'bunch' || !g.drums),
  }));
  applyStyling(prepared.groups, playback.palette, tracks);
  const song = { groups: prepared.groups, notes: prepared.notes, ...computeRange(prepared.groups) };

  const own = Object.fromEntries(Object.entries(saved.settings || {}).filter(([key]) => !(key in DEFAULTS.backdrop)));
  let settings = renderSettings(mode, own);
  if (mode === 'constellation' && saved.background) settings = await starsWithoutPhoto(saved, settings, song);

  const audio = audioFile ? await decodeAudio(audioFile) : null;
  const rate = playback.realBpm && bpm ? playback.realBpm / bpm : 1;
  const offset = audio ? playback.offset || 0 : 0;
  const duration = audio ? Math.max(0.1, audio.duration - offset) : prepared.duration / rate;

  return {
    id: saved._id,
    title: saved.title,
    mode,
    format: saved.format,
    song,
    settings,
    head: playback.headPosition,
    customImages: shapes.length ? await withUrls(shapes, loadCustomShapeImages) : [],
    rate,
    offset,
    duration,
    tail: visualTail(mode, song, settings, rate, duration),
    audio,
    audioKey: saved.audio ? `${saved.audio.name}:${saved.audio.size}` : `synth:${saved._id}`,
    synth: !audio && playback.synthEnabled !== false,
    allDrums: mode === 'bunch' && Boolean(settings.drumSound),
  };
}
