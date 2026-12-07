import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useSearchParams } from 'react-router-dom';
import './Midigen.scss';
import MidiVisualizer from '../../components/MidiVisualizer/MidiVisualizer';
import { recordCanvas, stopRecording } from '../../components/MidiVisualizer/videoExport';
import { exportVideoOffline, offlineExportSupported } from '../../components/MidiVisualizer/offlineExport';
import { PALETTES } from '../../lib/midi/palettes';
import { loadMidiSources, prepareGroups, applyStyling } from '../../lib/midi/song';
import { pebblesSVG, pebbleKeys, pebbleLabels } from '../../lib/midi/renderPebbles';
import { createSynth } from '../../lib/midi/synth';
import { constellationStars, constellationLinks, frameToSaved } from '../../lib/midi/renderConstellation';
import ConstellationEditor from './ConstellationEditor';
import { compressVideo, openVideo, closeVideo } from '../../lib/midi/backgroundVideo';
import ModelPicker from './ModelPicker';
import Library from './Library';
import { saveAnimation, downloadFile } from '../../lib/midigenApi';
import { MODELS, DEFAULTS, irisProps, snowProps } from './models';
import { FlowSettings, IrisSettings, SnowSettings, FluteSettings, PebblesSettings, MountainSettings, ConstellationSettings, GemstonesSettings, BackdropSettings } from './ModelSettings';
import { Section, Slider, Toggle, FilePick, Chips } from './controls';

const FORMAT_LABELS = { portrait: '3:5', carre: '1:1', paysage: '5:3' };
const FORMAT_RATIOS = { portrait: 3 / 5, carre: 1, paysage: 5 / 3 };
const MIDI_ACCEPT = '.mid,.midi,audio/midi,audio/x-midi';

// Résolution d'export : le petit côté fait toujours 1080px, l'autre suit le ratio du format.
const EXPORT_SHORT_SIDE = 1080;
const exportDimensions = (ratio) => (
  ratio <= 1
    ? { width: EXPORT_SHORT_SIDE, height: Math.round(EXPORT_SHORT_SIDE / ratio) }
    : { width: Math.round(EXPORT_SHORT_SIDE * ratio), height: EXPORT_SHORT_SIDE }
);

const fmt = (s) => {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + String(r).padStart(2, '0');
};

const baseName = (name) => name.replace(/\.[^.]+$/, '');
const newId = () => Date.now() + '-' + Math.random().toString(36).slice(2, 8);
const isMidi = (f) => /\.midi?$/i.test(f.name);
const isSvg = (f) => /\.svg$/i.test(f.name);
const sameFiles = (a, b) => a.length === b.length && a.every((file, i) => file === b[i]);
// Un fichier chargé : son adresse locale pour l'aperçu, et le fichier lui-même pour l'enregistrement.
const fileEntry = (file) => ({ id: newId(), name: file.name, url: URL.createObjectURL(file), file });
const NOTHING_SAVED = { midi: [], shapes: [], audio: null, background: null };
const PHOTO_ACCEPTED = /\.(jpe?g|png|webp)$/i;
const PHOTO_MAX_SIDE = 3000;
const VIDEO_ACCEPTED = /\.(mp4|m4v|mov|webm)$/i;
const megabytes = (bytes) => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0).replace('.', ',') + ' Mo';

// Un fond enregistré : vidéo déjà compressée ou photo.
const readBackground = async (file) => (
  VIDEO_ACCEPTED.test(file.name) ? { id: newId(), name: file.name, file, image: await openVideo(file) } : readPhoto(file)
);

// La photo de fond, réduite une fois pour toutes : une image d'appareil photo serait trop lourde à redessiner.
async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const image = document.createElement('canvas');
    image.width = Math.max(1, Math.round(img.naturalWidth * k));
    image.height = Math.max(1, Math.round(img.naturalHeight * k));
    image.getContext('2d').drawImage(img, 0, 0, image.width, image.height);
    return { id: newId(), name: file.name, file, image };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Un groupe de réglages : [valeurs, set(clé, valeur), remise à zéro, chargement de réglages enregistrés].
function useSettings(defaults) {
  const [values, setValues] = useState(defaults);
  const set = useCallback((key, value) => setValues((v) => ({ ...v, [key]: value })), []);
  const reset = useCallback(() => setValues(defaults), [defaults]);
  const load = useCallback((saved) => setValues({ ...defaults, ...saved }), [defaults]);
  return [values, set, reset, load];
}

function Midigen() {
  const audioElRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const audioUrlRef = useRef(null);
  const audioFileRef = useRef(null);
  const customShapesRef = useRef([]);
  const recorderRef = useRef(null);
  const cancelExportRef = useRef(false);
  const exportModeRef = useRef(null);
  const midiFilesRef = useRef([]);
  const tracksRef = useRef(null);
  const synthRef = useRef(null);
  if (!synthRef.current) synthRef.current = createSynth();
  // Source de temps silencieuse utilisée quand aucun audio n'est chargé : MidiVisualizer lit juste
  // `audioRef.current.currentTime`, qu'il s'agisse d'un vrai <audio> ou de cet objet simple.
  const clockRef = useRef({ currentTime: 0 });
  const clockRafRef = useRef(null);
  // Analyse séparée des .mid (indépendante de MidiVisualizer) pour la planification du synthé.
  const synthSongRef = useRef(null);

  const [midiFiles, setMidiFiles] = useState([]);
  const [audioUrl, setAudioUrl] = useState(null);
  const [midiDuration, setMidiDuration] = useState(1);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioName, setAudioName] = useState('');
  const [trackMeta, setTrackMeta] = useState(null);
  const [tracks, setTracks] = useState(null);

  const [format, setFormat] = useState('portrait');
  const [stageBoxSize, setStageBoxSize] = useState(null);
  const [headPosition, setHeadPosition] = useState(0.45);
  const [palette, setPalette] = useState('aube');
  const [customShapes, setCustomShapes] = useState([]);
  const [flow, setFlow, resetFlow, loadFlow] = useSettings(DEFAULTS.notes);
  const [irisValues, setIris, resetIris, loadIris] = useSettings(DEFAULTS.iris);
  const [snowValues, setSnow, resetSnow, loadSnow] = useSettings(DEFAULTS.snow);
  const [flute, setFlute, resetFlute, loadFlute] = useSettings(DEFAULTS.flute);
  const [pebbles, setPebbles, resetPebbles, loadPebbles] = useSettings(DEFAULTS.pebbles);
  const [bunch, setBunch, resetBunch, loadBunch] = useSettings(DEFAULTS.bunch);
  const [stars, setStars, resetStars, loadStars] = useSettings(DEFAULTS.constellation);
  const [gemstones, setGemstones, resetGemstones, loadGemstones] = useSettings(DEFAULTS.gemstones);
  const [photo, setPhoto] = useState(null); // le fond : photo ou vidéo
  const [videoQuality, setVideoQuality] = useState('balanced');
  const [compressing, setCompressing] = useState(false);
  const compressionRef = useRef(null); // pour annuler, et ignorer un résultat devenu inutile
  const photoRef = useRef(null);
  const swapPhotoRef = useRef(null);
  const [framing, setFraming, , loadFraming] = useSettings(DEFAULTS.backdrop);
  const backdrop = useMemo(() => ({ ...framing, image: photo?.image || null }), [framing, photo]);
  const constellation = useMemo(() => ({ ...stars, ...backdrop }), [stars, backdrop]);
  const [soundCount, setSoundCount] = useState(0);
  const [pitchCount, setPitchCount] = useState(0);
  const iris = useMemo(() => irisProps(irisValues), [irisValues]);
  const snow = useMemo(() => snowProps(snowValues), [snowValues]);
  const { secondsVisible, noteSize, spread, shape, tint, lines, steps, glow, trail, whiteLine, playheadLine } = flow;
  const spinSpeed = flow.spinMode === 'spin' ? flow.spinDeg : 0;

  // Écran : sans « ?modele= » on est sur le choix du modèle, sinon dans l'atelier (le retour du navigateur fonctionne).
  const [params, setParams] = useSearchParams();
  const picked = MODELS.some((m) => m.id === params.get('modele')) ? params.get('modele') : null;
  const [lastMode, setLastMode] = useState(picked || 'notes');
  if (picked && picked !== lastMode) setLastMode(picked);
  const mode = picked || lastMode;
  const openModel = (id) => setParams({ modele: id }, { replace: Boolean(picked) });
  const [dragging, setDragging] = useState(false);

  // Enregistrement : la fenêtre ouverte (« save » ou « library »), l'animation en cours si elle est enregistrée,
  // et les fichiers que le serveur a déjà pour elle (inutile de les renvoyer).
  const [dialog, setDialog] = useState(null);
  const [current, setCurrent] = useState(null);
  const savedFilesRef = useRef(NOTHING_SAVED);
  const pendingBpmRef = useRef(null); // tempo enregistré, à rétablir une fois le MIDI lu

  // Une piste dont on n'a pas touché la case (`visible: null`) suit le modèle : les percussions ne sont actives que
  // dans Mountain.
  const shownTracks = useMemo(() => (
    tracks && trackMeta
      ? tracks.map((tr, i) => ({ ...tr, visible: tr.visible ?? (mode === 'bunch' || !trackMeta[i]?.drums) }))
      : null
  ), [tracks, trackMeta, mode]);

  // Constellation et Gemstones : un élément par note différente des pistes actives.
  const starPitches = useMemo(() => {
    if (!trackMeta || !shownTracks) return [];
    const set = new Set(trackMeta.flatMap((meta, i) => (shownTracks[i]?.visible ? meta.pitches : [])));
    return [...set].sort((a, b) => a - b);
  }, [trackMeta, shownTracks]);

  const [offset, setOffset] = useState(0);
  const [midiBpm, setMidiBpm] = useState(null);
  const [realBpm, setRealBpm] = useState(null);
  const [volume, setVolume] = useState(0.7);
  const [synthEnabled, setSynthEnabled] = useState(true);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const scrubbingRef = useRef(false);

  const [recording, setRecording] = useState(false);
  const recordingRef = useRef(false);
  const [recInfo, setRecInfo] = useState('');

  const canPlay = midiFiles.length > 0;
  useEffect(() => { tracksRef.current = shownTracks; }, [shownTracks]);

  // Corrige un tempo mal détecté (ou différent de l'audio réel) : le MIDI encode son propre tempo,
  // `realBpm` permet de le corriger (ex. détecté à 120 mais le morceau est en fait à 123). S'applique
  // aussi bien en mode synthé (sans audio) qu'avec un fichier audio.
  const rate = useMemo(() => (
    midiBpm && realBpm ? realBpm / midiBpm : 1
  ), [midiBpm, realBpm]);

  // Le tempo réel par défaut suit le tempo détecté dans le MIDI (donc rate=1) à chaque nouveau
  // chargement, tant que l'utilisateur ne le corrige pas lui-même (ou qu'un tempo enregistré ne le remplace).
  useEffect(() => {
    if (midiBpm && pendingBpmRef.current) {
      setRealBpm(pendingBpmRef.current);
      pendingBpmRef.current = null;
    } else setRealBpm(midiBpm);
  }, [midiBpm]);

  // Quand un audio est chargé, c'est lui qui fait autorité sur la durée réelle : le visuel (piloté
  // par `rate`) doit tenir dans cette fenêtre, pas la déborder. Sans audio, la durée (en secondes
  // réelles) dépend elle aussi de `rate` : à tempo corrigé plus rapide, tout va plus vite.
  const duration = audioUrl && audioDuration
    ? Math.max(0.1, audioDuration - offset)
    : (midiDuration || 1) / (rate || 1);

  const midiSources = useMemo(
    () => midiFiles.map((f) => ({ src: f.url, label: midiFiles.length > 1 ? baseName(f.name) : null })),
    [midiFiles]
  );

  // Calcule la taille exacte (en px) de la zone d'aperçu en JS plutôt qu'en CSS pur (aspect-ratio +
  // auto-sizing en flexbox a des incohérences connues entre navigateurs, notamment sur Safari, où le
  // format sélectionné peut ne pas être respecté visuellement malgré un CSS correct).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const target = FORMAT_RATIOS[format] || 1;
    let raf = null;
    let last = null;
    const compute = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const boxW = Math.floor(w / h > target ? h * target : w);
      const boxH = Math.floor(w / h > target ? h : w / target);
      if (last && last.width === boxW && last.height === boxH) return;
      last = { width: boxW, height: boxH };
      setStageBoxSize(last);
    };
    compute();
    // Le calcul est reporté au frame suivant plutôt qu'exécuté directement dans le callback de
    // ResizeObserver, pour la même raison que dans MidiVisualizer.js (évite tout risque de boucle).
    const ro = new ResizeObserver(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(compute);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [format]);

  useEffect(() => { midiFilesRef.current = midiFiles; }, [midiFiles]);
  useEffect(() => { customShapesRef.current = customShapes; }, [customShapes]);
  const customShapeUrls = useMemo(() => customShapes.map((s) => s.url), [customShapes]);
  // Le loop rAF de l'horloge locale capture ses closures une seule fois : il doit lire ces refs
  // (toujours à jour) plutôt que les états correspondants, qui seraient figés à leur valeur de départ.
  useEffect(() => { recordingRef.current = recording; }, [recording]);
  useEffect(() => { scrubbingRef.current = scrubbing; }, [scrubbing]);

  useEffect(() => () => {
    midiFilesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    customShapesRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    if (clockRafRef.current) cancelAnimationFrame(clockRafRef.current);
    compressionRef.current?.abort();
    closeVideo(photoRef.current?.image);
  }, []);

  useEffect(() => {
    if (audioElRef.current) audioElRef.current.volume = volume;
    synthRef.current.setVolume(volume);
  }, [volume, audioUrl]);

  // Parsing indépendant des .mid chargés, uniquement pour la planification du synthé (le rendu
  // visuel, lui, est parsé et géré en interne par MidiVisualizer).
  useEffect(() => {
    let cancelled = false;
    synthSongRef.current = null;
    if (!midiFiles.length) return;
    loadMidiSources(midiFiles.map((f) => ({ src: f.url, label: midiFiles.length > 1 ? baseName(f.name) : null })))
      .then(({ groups: rawGroups }) => { if (!cancelled) synthSongRef.current = prepareGroups(rawGroups); })
      .catch(() => { synthSongRef.current = null; });
    return () => { cancelled = true; };
  }, [midiFiles]);

  const stopLocalClock = () => {
    if (clockRafRef.current) cancelAnimationFrame(clockRafRef.current);
    clockRafRef.current = null;
    synthRef.current.stopAll();
  };

  // `clockRef.current.currentTime` avance en secondes réelles brutes (non affectées par `rate`) :
  // MidiVisualizer applique déjà `* rate` lui-même pour en tirer le temps "visuel" (comme pour l'audio,
  // voir MidiVisualizer.renderNow). Ici, pour la planification du synthé, on doit donc convertir
  // explicitement entre les deux espaces (temps réel écoulé ↔ temps MIDI/visuel).
  const startLocalClock = () => {
    stopLocalClock();
    let last = performance.now();
    let schedIdx = 0;
    let ctxAnchor = null;
    const song = synthSongRef.current;
    const useSynth = synthEnabled && !audioUrl && song && song.notes.length > 0;
    const allDrums = mode === 'bunch' && bunch.drumSound;
    const r = rate || 1;
    if (useSynth) {
      const ctx = synthRef.current.ensure();
      const ctxStart = ctx.currentTime + 0.05;
      const startVisual = clockRef.current.currentTime * r;
      ctxAnchor = { ctxStart, startVisual };
      schedIdx = song.notes.findIndex((n) => n.time >= startVisual);
      if (schedIdx === -1) schedIdx = song.notes.length;
    }
    const step = (ts) => {
      const dt = (ts - last) / 1000;
      last = ts;
      const next = clockRef.current.currentTime + dt;
      if (next >= duration) {
        clockRef.current.currentTime = duration;
        setCurrentTime(duration);
        handlePlaybackEnd();
        return;
      }
      clockRef.current.currentTime = next;
      if (!scrubbingRef.current) setCurrentTime(next);
      if (useSynth) {
        const horizonVisual = (next + 0.2) * r;
        while (schedIdx < song.notes.length && song.notes[schedIdx].time < horizonVisual) {
          const n = song.notes[schedIdx++];
          const g = song.groups[n.g];
          const override = tracksRef.current && tracksRef.current[n.g];
          const visible = override ? override.visible : !g.drums;
          if (visible) synthRef.current.playNote(n, ctxAnchor.ctxStart + (n.time - ctxAnchor.startVisual) / r, allDrums || g.drums);
        }
      }
      clockRafRef.current = requestAnimationFrame(step);
    };
    clockRafRef.current = requestAnimationFrame(step);
  };

  const handlePlaybackEnd = () => {
    stopLocalClock();
    setPlaying(false);
    if (recordingRef.current) stopRecording(recorderRef.current);
  };

  const resetPlaybackState = () => {
    stopLocalClock();
    clockRef.current.currentTime = 0;
    setPlaying(false);
    setCurrentTime(0);
  };

  const handleMidiFilesAdd = (files) => {
    const additions = files.map(fileEntry);
    pendingBpmRef.current = null;
    resetPlaybackState();
    setTrackMeta(null);
    setTracks(null);
    setMidiBpm(null);
    setRecInfo('');
    setMidiFiles((prev) => [...prev, ...additions]);
  };

  const removeMidiFile = (id) => {
    setMidiFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((f) => f.id !== id);
    });
    resetPlaybackState();
    setTrackMeta(null);
    setTracks(null);
    setMidiBpm(null);
    setPitchCount(0);
  };

  const handleAudioFile = (file) => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    const url = URL.createObjectURL(file);
    audioUrlRef.current = url;
    audioFileRef.current = file;
    resetPlaybackState();
    setAudioDuration(0);
    setAudioName(file.name);
    setAudioUrl(url);
  };

  const removeAudio = () => {
    if (audioElRef.current) audioElRef.current.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    audioFileRef.current = null;
    resetPlaybackState();
    setAudioDuration(0);
    setAudioName('');
    setAudioUrl(null);
  };

  // Chaque note reçoit au hasard (de façon stable) l'une des formes importées.
  const handleCustomShapeFiles = (files) => {
    const additions = files.map(fileEntry);
    setCustomShapes((prev) => [...prev, ...additions]);
    setFlow('shape', 'custom');
  };

  const removeCustomShape = (id) => {
    const target = customShapes.find((s) => s.id === id);
    if (target) URL.revokeObjectURL(target.url);
    const rest = customShapes.filter((s) => s.id !== id);
    setCustomShapes(rest);
    if (!rest.length && shape === 'custom') setFlow('shape', 'circles');
  };

  const frameRatio = FORMAT_RATIOS[format] || 1;

  // Changer ou retirer le fond ne déplace pas les étoiles à l'écran.
  const swapPhoto = (next) => {
    closeVideo(photo?.image);
    const before = { ...stars, ...backdrop };
    const after = { ...before, image: next?.image || null, photoZoom: 1, photoX: 0, photoY: 0 };
    const placed = constellationStars(frameRatio, Object.keys(before.positions).map(Number), before);
    setStars('positions', Object.fromEntries(placed.map((s) => [s.pitch, frameToSaved(frameRatio, s.x, s.y, after)])));
    ['photoZoom', 'photoX', 'photoY'].forEach((key) => setFraming(key, after[key]));
    setPhoto(next);
  };

  // Lecture et compression prennent du temps : on pose le résultat avec les étoiles telles qu'elles sont alors.
  useEffect(() => { swapPhotoRef.current = swapPhoto; photoRef.current = photo; });

  const cancelCompression = () => {
    compressionRef.current?.abort();
    compressionRef.current = null;
    setCompressing(false);
  };

  const handlePhotoFile = async (file) => {
    const isVideo = VIDEO_ACCEPTED.test(file.name);
    if (!isVideo && !PHOTO_ACCEPTED.test(file.name)) {
      setRecInfo('Fond accepté : une photo JPG, PNG ou WebP, ou une vidéo MP4, MOV ou WebM.');
      return;
    }
    if (isVideo && !offlineExportSupported()) {
      setRecInfo('Ce navigateur ne sait pas compresser la vidéo : essaie avec Chrome.');
      return;
    }
    cancelCompression();
    const job = new AbortController();
    compressionRef.current = job;
    try {
      if (!isVideo) {
        const picture = await readPhoto(file);
        if (compressionRef.current !== job) return;
        swapPhotoRef.current(picture);
        setRecInfo('');
        return;
      }
      setCompressing(true);
      setRecInfo('Compression de la vidéo (0 %)…');
      const result = await compressVideo(file, videoQuality, {
        signal: job.signal,
        onProgress: (p) => { if (!job.signal.aborted) setRecInfo(`Compression de la vidéo (${Math.round(p * 100)} %)…`); },
      });
      const image = await openVideo(result.file);
      if (compressionRef.current !== job) { closeVideo(image); return; }
      const note = result.kept
        ? `Vidéo déjà assez légère, gardée telle quelle : ${megabytes(file.size)}.`
        : `Vidéo compressée : ${megabytes(file.size)} → ${megabytes(result.file.size)}.`;
      swapPhotoRef.current({ id: newId(), name: result.file.name, file: result.file, image, note });
      setRecInfo(note);
    } catch {
      if (job.signal.aborted) setRecInfo('Compression annulée.');
      else setRecInfo(isVideo ? 'Impossible de lire cette vidéo : essaie un MP4 (H.264).' : 'Impossible de lire cette image.');
    } finally {
      if (compressionRef.current === job || job.signal.aborted) setCompressing(false);
    }
  };

  const moveStar = (pitch, position) => setStars('positions', { ...stars.positions, [pitch]: position });

  const toggleLink = (a, b) => {
    const same = ([x, y]) => (x === a && y === b) || (x === b && y === a);
    setStars('links', stars.links.some(same) ? stars.links.filter((l) => !same(l)) : [...stars.links, [a, b]]);
  };

  // Passer « à la main » part des liaisons affichées, pour n'avoir qu'à les retoucher.
  const setStarSetting = (key, value) => {
    if (key === 'linkMode' && value === 'manual' && !stars.links.length && starPitches.length && synthSongRef.current) {
      const song = synthSongRef.current;
      applyStyling(song.groups, palette, shownTracks);
      setStars('links', constellationLinks(frameRatio, constellationStars(frameRatio, starPitches, constellation), song.groups, constellation));
    }
    setStars(key, value);
  };

  const keepPlacement = () => Object.keys(stars.positions).length > 0
    && !window.confirm('Les étoiles que tu as placées vont être redisposées. Continuer ?');

  const scatterStars = () => {
    if (keepPlacement()) return;
    setStars('positions', {});
    setStars('seed', stars.seed + 1);
  };

  // Glisser-déposer : on trie les fichiers par type, quel que soit l'endroit où ils tombent.
  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (recording || dialog) return;
    const files = [...e.dataTransfer.files];
    const midis = files.filter(isMidi);
    const svgs = files.filter(isSvg);
    const audio = files.find((f) => f.type.startsWith('audio/') && !isMidi(f));
    if (midis.length) handleMidiFilesAdd(midis);
    if (audio) handleAudioFile(audio);
    if (svgs.length) handleCustomShapeFiles(svgs);
    const picture = files.find((f) => PHOTO_ACCEPTED.test(f.name) || VIDEO_ACCEPTED.test(f.name));
    if (picture) handlePhotoFile(picture);
  };

  const handleReady = useCallback(({ duration: d, bpm, groups, pitchCount: pc, soundCount: sc }) => {
    setSoundCount(sc || 0);
    setMidiDuration(d);
    setPitchCount(pc || 0);
    setMidiBpm(bpm);
    setTrackMeta(groups);
    setTracks((prev) => {
      const pal = PALETTES[palette] || PALETTES.aube;
      return groups.map((g, i) => ({
        visible: prev && prev[i] ? prev[i].visible : null,
        color: prev && prev[i] ? prev[i].color : pal[i % pal.length],
      }));
    });
  }, [palette]);

  const handlePaletteChange = (next) => {
    setPalette(next);
    setTracks((prev) => {
      if (!prev) return prev;
      const pal = PALETTES[next] || PALETTES.aube;
      return prev.map((t, i) => ({ ...t, color: pal[i % pal.length] }));
    });
  };

  const toggleTrackVisible = (i) => setTracks((prev) => prev.map((t, idx) => (idx === i ? { ...t, visible: !shownTracks[i].visible } : t)));
  const setTrackColor = (i, color) => setTracks((prev) => prev.map((t, idx) => (idx === i ? { ...t, color } : t)));

  const togglePlay = () => {
    if (!canPlay) return;
    if (playing) {
      if (audioUrl) audioElRef.current.pause();
      else { stopLocalClock(); setPlaying(false); }
    } else if (audioUrl) {
      audioElRef.current.play().catch(() => {});
    } else {
      if (currentTime >= duration) { clockRef.current.currentTime = 0; setCurrentTime(0); }
      setPlaying(true);
      startLocalClock();
    }
  };

  const handleTimeUpdate = () => {
    if (scrubbing) return;
    const audio = audioElRef.current;
    if (!audio) return;
    setCurrentTime(Math.max(0, audio.currentTime - offset));
  };

  const handleScrubInput = (e) => {
    const t = parseFloat(e.target.value);
    setCurrentTime(t);
    if (audioUrl) {
      const audio = audioElRef.current;
      if (audio) audio.currentTime = Math.max(0, t + offset);
    } else {
      clockRef.current.currentTime = t;
      synthRef.current.stopAll();
      if (playing) startLocalClock();
    }
  };

  // Ancien chemin, en secours pour les navigateurs sans WebCodecs (voir offlineExportSupported) :
  // capture temps réel du canvas (canvas.captureStream + MediaRecorder). Produit un frame rate variable
  // (voir offlineExport.js), donc à éviter dès que le nouveau chemin est disponible.
  const startRealtimeRecordingNow = () => {
    const canvas = canvasRef.current;
    if (!canvas || !canPlay) return;
    stopLocalClock();
    setCurrentTime(0);
    let extraAudioStream = null;
    if (audioUrl) {
      const audio = audioElRef.current;
      audio.pause();
      audio.currentTime = Math.max(0, offset);
    } else {
      clockRef.current.currentTime = 0;
      if (synthEnabled) {
        const ctx = synthRef.current.ensure();
        const dest = ctx.createMediaStreamDestination();
        synthRef.current.connectTap(dest);
        extraAudioStream = dest.stream;
      }
    }
    const recorder = recordCanvas(canvas, audioUrl ? audioElRef.current : null, {
      format,
      extraAudioStream,
      onStart: () => {
        setRecording(true);
        setPlaying(true);
        setRecInfo('Enregistrement en cours. Il s’arrête tout seul à la fin.');
        if (!audioUrl) startLocalClock();
      },
      onStop: ({ ext }) => {
        setRecording(false);
        setRecInfo(ext === 'webm'
          ? 'Vidéo prête (WEBM). Attention : After Effects lit mal le WebM (souvent sans le son) — convertis-la en MP4 avant import (ex. avec HandBrake) si besoin.'
          : 'Vidéo prête (MP4).');
      },
      onError: (msg) => { setRecording(false); setRecInfo(msg); },
    });
    recorderRef.current = recorder;
    if (recorder && audioUrl) audioElRef.current.play().catch(() => {});
  };

  // Export hors-ligne (image par image, pas de lecture en temps réel) : frame rate réellement
  // constant, lisible tel quel dans un logiciel de montage. Ne touche pas à l'aperçu en direct, qui
  // reste utilisable normalement pendant l'export.
  const startOfflineExportNow = () => {
    exportModeRef.current = 'offline';
    cancelExportRef.current = false;
    setRecording(true);
    // Rappel du tempo réellement appliqué : un facteur ×1.0000 alors qu'on croyait avoir corrigé le BPM se voit tout de suite.
    const tempoNote = midiBpm
      ? (Math.abs(rate - 1) < 1e-6 ? `tempo du MIDI non corrigé (${midiBpm.toFixed(0)} BPM)` : `tempo ${realBpm} BPM (×${rate.toFixed(4)})`)
      : '';
    setRecInfo(`Export en cours (0 %)${tempoNote ? ' — ' + tempoNote : ''}…`);
    const dims = exportDimensions(FORMAT_RATIOS[format] || 1);
    exportVideoOffline({
      midiSources,
      palette,
      tracks: shownTracks,
      format,
      width: dims.width,
      height: dims.height,
      fps: 30,
      shape,
      customShapeSrcs: customShapeUrls,
      tint,
      secondsVisible,
      headPosition,
      noteSize,
      spread,
      lines,
      steps,
      glow,
      trail,
      whiteLine,
      playheadLine,
      spinSpeed,
      mode,
      iris,
      snow,
      flute,
      pebbles,
      bunch,
      constellation,
      gemstones,
      backdrop,
      rate,
      duration,
      offset: audioUrl ? offset : 0,
      audioFile: audioUrl ? audioFileRef.current : null,
      synthEnabled,
      cancelRef: cancelExportRef,
      onProgress: (p) => setRecInfo(`Export en cours (${Math.round(p * 100)} %)${tempoNote ? ' — ' + tempoNote : ''}…`),
      onDone: ({ cancelled }) => {
        setRecording(false);
        setRecInfo(cancelled ? 'Export annulé.' : `Vidéo prête (MP4, frame rate constant${tempoNote ? ' ; ' + tempoNote : ''}).`);
      },
      onError: (msg) => { setRecording(false); setRecInfo(msg); },
    });
  };

  const startRecordingNow = () => {
    if (!canPlay) return;
    if (offlineExportSupported()) startOfflineExportNow();
    else { exportModeRef.current = 'realtime'; startRealtimeRecordingNow(); }
  };

  const handleRecordClick = () => {
    if (!recording) return startRecordingNow();
    if (exportModeRef.current === 'offline') cancelExportRef.current = true;
    else stopRecording(recorderRef.current);
  };

  const pause = () => {
    if (audioUrl) audioElRef.current.pause();
    else { stopLocalClock(); setPlaying(false); }
  };

  // Retour au choix du modèle : la lecture s'arrête.
  useEffect(() => {
    if (!picked && playing && !recording) pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  // Barre d'espace : lecture / pause (sauf quand le focus est sur une commande, qui l'utilise déjà).
  const togglePlayRef = useRef(togglePlay);
  useEffect(() => { togglePlayRef.current = togglePlay; });
  useEffect(() => {
    if (!picked) return undefined;
    const onKey = (e) => {
      if (e.code !== 'Space' || e.repeat || recordingRef.current) return;
      if (e.target.closest('input, select, textarea, button:not([data-star]), summary, dialog')) return;
      e.preventDefault();
      togglePlayRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked]);

  const resetModel = () => {
    if (mode === 'notes') { resetFlow(); setHeadPosition(0.45); handlePaletteChange('aube'); }
    else if (mode === 'iris') { resetIris(); setHeadPosition(0.45); }
    else if (mode === 'snow') resetSnow();
    else if (mode === 'flute') resetFlute();
    else if (mode === 'pebbles') resetPebbles();
    else if (mode === 'constellation') { if (!keepPlacement()) resetStars(); }
    else if (mode === 'gemstones') resetGemstones();
    else resetBunch();
  };

  // Le xylophone au repos, aux dimensions du format choisi, en fichier vectoriel.
  const downloadPebblesSVG = () => {
    const song = synthSongRef.current || { groups: [], notes: [] }; // le clavier entier se dessine sans MIDI
    applyStyling(song.groups, palette, shownTracks);
    const layout = pebbleKeys(song.groups, song.notes, pebbles);
    if (!layout.holes) return;
    const { width, height } = exportDimensions(FORMAT_RATIOS[format] || 1);
    const url = URL.createObjectURL(new Blob([pebblesSVG(width, height, layout.holes, pebbles, pebbleLabels(layout))], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `pebbles-${format}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openDialog = (view) => {
    if (playing) pause();
    setDialog(view);
  };

  // L'image affichée, réduite, sert de vignette dans la bibliothèque.
  const makeThumbnail = () => new Promise((resolve) => {
    const source = canvasRef.current;
    const k = Math.min(1, 480 / Math.max(source.width, source.height));
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(source.width * k));
    small.height = Math.max(1, Math.round(source.height * k));
    const ctx = small.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, small.width, small.height);
    ctx.drawImage(source, 0, 0, small.width, small.height);
    small.toBlob(resolve, 'image/jpeg', 0.86);
  });

  const handleSave = async ({ title, asNew }) => {
    const id = asNew ? null : current?.id;
    const previous = id ? savedFilesRef.current : NOTHING_SAVED;
    const files = {
      midi: midiFiles.map((f) => f.file),
      shapes: customShapes.map((s) => s.file),
      audio: audioUrl ? audioFileRef.current : null,
      background: photo ? photo.file : null,
    };
    const data = {
      title,
      model: mode,
      format,
      // Le cadrage du fond s'enregistre avec les réglages du modèle (voir handleOpen).
      settings: {
        ...{ notes: flow, iris: irisValues, snow: snowValues, flute, pebbles, bunch, constellation: stars, gemstones }[mode],
        ...(photo ? framing : {}),
      },
      playback: {
        palette, headPosition, offset, volume, synthEnabled,
        realBpm: midiBpm && realBpm && Math.abs(realBpm - midiBpm) > 1e-6 ? realBpm : null,
      },
      tracks: tracks || [],
      duration,
      remove: [],
    };

    // Seuls les fichiers nouveaux ou changés sont envoyés.
    const body = new FormData();
    ['midi', 'shapes'].forEach((field) => {
      if (sameFiles(files[field], previous[field])) return;
      if (!files[field].length) data.remove.push(field);
      files[field].forEach((file) => body.append(field, file, file.name));
    });
    ['audio', 'background'].forEach((field) => {
      if (files[field] === previous[field]) return;
      if (files[field]) body.append(field, files[field], files[field].name);
      else data.remove.push(field);
    });
    const thumbnail = await makeThumbnail();
    if (thumbnail) body.append('thumbnail', thumbnail, 'vignette.jpg');
    body.append('data', JSON.stringify(data));

    const saved = await saveAnimation(id, body);
    savedFilesRef.current = files;
    setCurrent({ id: saved._id, title: saved.title });
    setRecInfo(`« ${saved.title} » enregistré.`);
  };

  // Remplace tout l'atelier par une animation enregistrée. Renvoie false si on a renoncé.
  const handleOpen = async (saved) => {
    if (canPlay && !window.confirm('Remplacer le visuel en cours ? Ce qui n’est pas enregistré sera perdu.')) return false;
    const [midi, shapes, audio, background] = await Promise.all([
      Promise.all(saved.midi.map(downloadFile)),
      Promise.all(saved.shapes.map(downloadFile)),
      saved.audio ? downloadFile(saved.audio) : null,
      saved.background ? downloadFile(saved.background) : null,
    ]);
    const picture = background ? await readBackground(background) : null;
    cancelCompression();
    closeVideo(photoRef.current?.image);

    midiFilesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    customShapesRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    if (audio) handleAudioFile(audio);
    else removeAudio();

    const playback = saved.playback || {};
    pendingBpmRef.current = playback.realBpm;
    setTrackMeta(null);
    // Posées avant la lecture du MIDI : handleReady garde ces cases et ces couleurs.
    setTracks(saved.tracks.length ? saved.tracks.map(({ visible, color }) => ({ visible, color })) : null);
    setMidiBpm(null);
    setPitchCount(0);
    setMidiFiles(midi.map(fileEntry));
    setCustomShapes(shapes.map(fileEntry));
    setPhoto(picture);

    setFormat(saved.format);
    setPalette(playback.palette);
    setHeadPosition(playback.headPosition);
    setOffset(playback.offset);
    setVolume(playback.volume);
    setSynthEnabled(playback.synthEnabled);
    const load = { notes: loadFlow, iris: loadIris, snow: loadSnow, flute: loadFlute, pebbles: loadPebbles, bunch: loadBunch, constellation: loadStars, gemstones: loadGemstones };
    const entries = Object.entries(saved.settings || {});
    loadFraming(Object.fromEntries(entries.filter(([key]) => key in DEFAULTS.backdrop)));
    load[saved.model](Object.fromEntries(entries.filter(([key]) => !(key in DEFAULTS.backdrop))));
    openModel(saved.model);

    savedFilesRef.current = { midi, shapes, audio, background };
    setCurrent({ id: saved._id, title: saved.title });
    setRecInfo('');
    return true;
  };

  const handleDeleted = (id) => {
    if (current?.id === id) setCurrent(null);
  };

  const model = MODELS.find((m) => m.id === mode);
  const backdropSettings = (
    <BackdropSettings
      v={framing} set={setFraming} open={mode === 'constellation' || Boolean(photo)}
      photo={photo} onPhoto={handlePhotoFile} onRemovePhoto={() => swapPhoto(null)}
      videoQuality={videoQuality} setVideoQuality={setVideoQuality}
      compressing={compressing} onCancelCompression={() => { cancelCompression(); setRecInfo('Compression annulée.'); }}
    />
  );
  const noteTotal = trackMeta ? trackMeta.reduce((a, g) => a + g.noteCount, 0) : 0;
  const recordLabel = !recording ? 'Exporter la vidéo' : (exportModeRef.current === 'offline' ? 'Annuler l’export' : 'Arrêter');

  return (
    <main
      className={`midigen${picked ? ' midigen--work' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
      onDrop={handleDrop}
    >
      <Helmet>
        <title>{picked ? `${model.name} — Midigen` : 'Midigen — Benjamin Gibert'}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      {!picked && <ModelPicker onPick={openModel} onLibrary={() => openDialog('library')} fileCount={midiFiles.length} />}

      {/* L'atelier reste monté quand on revient au choix : rien n'est rechargé ni perdu. */}
      <div className="midigen_workspace" hidden={!picked}>
        <header className="midigen_bar">
          <button type="button" className="midigen_btn midigen_btn--ghost" onClick={() => setParams({})} disabled={recording}>
            ← Modèles
          </button>
          <nav className="midigen_seg midigen_tabs" aria-label="Modèle">
            {MODELS.map((m) => (
              <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => openModel(m.id)} disabled={recording}>
                {m.name}
              </button>
            ))}
          </nav>
          <div className="midigen_actions">
            <button type="button" className="midigen_btn midigen_btn--ghost" onClick={() => openDialog('library')} disabled={recording}>
              Mes visuels
            </button>
            <button type="button" className="midigen_btn" onClick={() => openDialog('save')} disabled={!canPlay || !trackMeta || recording || compressing}>
              Enregistrer
            </button>
            <FilePick accept={MIDI_ACCEPT} multiple onFiles={handleMidiFilesAdd}>+ MIDI</FilePick>
            <FilePick accept="audio/*" onFiles={(files) => handleAudioFile(files[0])}>+ Audio</FilePick>
            <button
              type="button"
              className={`midigen_btn midigen_btn--primary${recording ? ' midigen_btn--recOn' : ''}`}
              onClick={handleRecordClick}
              disabled={!canPlay}
              title={offlineExportSupported()
                ? 'Calculé image par image : plus long que le morceau, mais à frame rate constant.'
                : 'Enregistrement en temps réel, du début à la fin du morceau.'}
            >
              {recordLabel}
            </button>
          </div>
        </header>

        <div className="midigen_view">
          <div className="midigen_stage" ref={stageRef}>
            <div
              className="midigen_stageBox"
              style={stageBoxSize ? { width: stageBoxSize.width, height: stageBoxSize.height } : undefined}
            >
              <MidiVisualizer
                ref={canvasRef}
                midiSrc={midiSources}
                audioRef={audioUrl ? audioElRef : clockRef}
                offset={audioUrl ? offset : 0}
                rate={rate}
                format={format}
                shape={shape}
                customShapeSrcs={customShapeUrls}
                palette={palette}
                tracks={shownTracks}
                secondsVisible={secondsVisible}
                headPosition={headPosition}
                noteSize={noteSize}
                spread={spread}
                lines={lines}
                steps={steps}
                glow={glow}
                trail={trail}
                whiteLine={whiteLine}
                playheadLine={playheadLine}
                spinSpeed={spinSpeed}
                mode={mode}
                iris={iris}
                snow={snow}
                flute={flute}
                pebbles={pebbles}
                bunch={bunch}
                constellation={constellation}
                gemstones={gemstones}
                backdrop={backdrop}
                tint={tint}
                onReady={handleReady}
                ariaLabel="Aperçu du visuel MIDI"
              />
              {mode === 'constellation' && canPlay && (
                <ConstellationEditor
                  ratio={frameRatio}
                  pitches={starPitches}
                  params={constellation}
                  onMove={moveStar}
                  onLink={toggleLink}
                />
              )}
              {!canPlay && (
                <div className="midigen_empty">
                  <p>Glisse un fichier .mid ici</p>
                  <FilePick accept={MIDI_ACCEPT} multiple onFiles={handleMidiFilesAdd} className="midigen_btn midigen_btn--primary">
                    Choisir un MIDI
                  </FilePick>
                </div>
              )}
            </div>
            {recording && <div className="midigen_recbadge">Enregistrement</div>}
          </div>

          {recInfo && <p className="midigen_status" role="status">{recInfo}</p>}

          <div className="midigen_transport">
            <button type="button" className="midigen_play" onClick={togglePlay} disabled={!canPlay} aria-label={playing ? 'Pause' : 'Lecture'} title="Lecture / pause (espace)">
              {playing ? (
                <svg viewBox="0 0 20 20"><path d="M4 3h4v14H4zM12 3h4v14h-4z" fill="currentColor" /></svg>
              ) : (
                <svg viewBox="0 0 20 20"><path d="M5 3l12 7-12 7z" fill="currentColor" /></svg>
              )}
            </button>
            <input
              type="range"
              className="midigen_scrub"
              min="0"
              max={duration.toFixed(2)}
              step="0.01"
              value={currentTime}
              disabled={!canPlay}
              aria-label="Position"
              onPointerDown={() => setScrubbing(true)}
              onPointerUp={() => setScrubbing(false)}
              onChange={handleScrubInput}
            />
            <span className="midigen_time">{fmt(currentTime)} / {fmt(duration)}</span>
            <div className="midigen_seg midigen_formats" role="group" aria-label="Format">
              {Object.keys(FORMAT_LABELS).map((f) => (
                <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} disabled={recording}>
                  {FORMAT_LABELS[f]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="midigen_panel" data-mode={mode}>
          <div className="midigen_intro">
            <h2>{model.name}</h2>
            <p className="midigen_info">{model.text}</p>
            {current && <p className="midigen_current">Visuel ouvert : {current.title}</p>}
          </div>

          {(canPlay || audioUrl) && (
            <div className="midigen_files">
              {canPlay && <Chips items={midiFiles} onRemove={removeMidiFile} />}
              {audioUrl && <Chips items={[{ id: 'audio', name: audioName }]} onRemove={removeAudio} />}
              {trackMeta && <p className="midigen_info">{noteTotal} notes, {trackMeta.length} piste{trackMeta.length > 1 ? 's' : ''}</p>}
            </div>
          )}

          <div key={mode}>
            {/* Le fond est commun à tous les modèles : en tête pour Constellation, sous les réglages pour les autres. */}
            {mode === 'constellation' && backdropSettings}
            {mode === 'notes' && (
              <FlowSettings
                v={flow} set={setFlow} head={headPosition} setHead={setHeadPosition}
                palette={palette} setPalette={handlePaletteChange}
                customShapes={customShapes} onAddShapes={handleCustomShapeFiles} onRemoveShape={removeCustomShape}
              />
            )}
            {mode === 'iris' && <IrisSettings v={irisValues} set={setIris} head={headPosition} setHead={setHeadPosition} />}
            {mode === 'snow' && <SnowSettings v={snowValues} set={setSnow} />}
            {mode === 'flute' && <FluteSettings v={flute} set={setFlute} pitchCount={pitchCount} />}
            {mode === 'pebbles' && <PebblesSettings v={pebbles} set={setPebbles} pitchCount={pitchCount} onDownload={downloadPebblesSVG} />}
            {mode === 'bunch' && <MountainSettings v={bunch} set={setBunch} soundCount={soundCount} />}
            {mode === 'constellation' && (
              <ConstellationSettings
                v={stars} set={setStarSetting} pitchCount={starPitches.length}
                onScatter={scatterStars} onClearLinks={() => setStars('links', [])}
              />
            )}
            {mode === 'gemstones' && <GemstonesSettings v={gemstones} set={setGemstones} pitchCount={starPitches.length} />}
            {mode !== 'constellation' && backdropSettings}
          </div>

          <Section title="Pistes">
            {trackMeta && tracks && shownTracks ? (
              <ul className="midigen_tracks">
                {trackMeta.map((meta, i) => (
                  <li key={i} className="midigen_tracks_item">
                    <input type="checkbox" checked={shownTracks[i].visible} aria-label={'Afficher ' + meta.name} onChange={() => toggleTrackVisible(i)} />
                    <input type="color" value={tracks[i].color} aria-label={'Couleur de ' + meta.name} onChange={(e) => setTrackColor(i, e.target.value)} />
                    <span>{meta.name} <small>{meta.noteCount} notes{meta.drums ? ', percussions' : ''}</small></span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="midigen_info">Aucun fichier MIDI chargé.</p>
            )}
          </Section>

          <Section title="Son et tempo">
            {!audioUrl && <Toggle label="Prévisualiser le son (synthé)" checked={synthEnabled} onChange={setSynthEnabled} />}
            <Slider label="Volume" value={volume} min={0} max={1} step={0.01} onChange={setVolume} format={(x) => Math.round(x * 100) + ' %'} />
            {audioUrl && <Slider label="Décalage audio" value={offset} min={-5} max={5} step={0.01} onChange={setOffset} format={(x) => x.toFixed(2) + ' s'} />}
            {midiBpm && (
              <label className="midigen_field">
                <span>Tempo réel (BPM) <b>×{rate.toFixed(4)}</b></span>
                <input type="number" min="20" max="400" step="0.01" value={realBpm ?? ''} onChange={(e) => setRealBpm(parseFloat(e.target.value) || midiBpm)} />
                <small>Détecté dans le MIDI : {midiBpm.toFixed(2)}</small>
              </label>
            )}
          </Section>

          <button type="button" className="midigen_btn midigen_btn--ghost midigen_reset" onClick={resetModel}>
            Réinitialiser {model.name}
          </button>
        </aside>
      </div>

      {dialog && (
        <Library
          view={dialog}
          current={current}
          defaultTitle={midiFiles.length ? baseName(midiFiles[0].name) : ''}
          onSave={handleSave}
          onOpen={handleOpen}
          onDeleted={handleDeleted}
          onClose={() => setDialog(null)}
        />
      )}

      {dragging && <div className="midigen_drop">Dépose tes fichiers : MIDI, audio, SVG, photo ou vidéo</div>}

      <audio
        ref={audioElRef}
        src={audioUrl || undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={() => setAudioDuration(audioElRef.current.duration)}
        onEnded={handlePlaybackEnd}
        hidden
      />
    </main>
  );
}

export default Midigen;
