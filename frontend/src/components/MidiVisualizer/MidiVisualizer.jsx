import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import './MidiVisualizer.scss';
import { useInView } from '../../utils/useInView';
import { loadMidiSources, prepareGroups, applyStyling, computeRange } from '../../lib/midi/song';
import { renderFrame } from '../../lib/midi/renderFrame';
import { renderIris } from '../../lib/midi/renderIris';
import { renderSnow } from '../../lib/midi/renderSnow';
import { renderFlute } from '../../lib/midi/renderFlute';
import { renderPebbles } from '../../lib/midi/renderPebbles';
import { renderMountain } from '../../lib/midi/renderMountain';
import { renderConstellation } from '../../lib/midi/renderConstellation';
import { renderGemstones } from '../../lib/midi/renderGemstones';
import { syncVideo } from '../../lib/midi/backgroundVideo';
import { paintBase } from '../../lib/midi/backdrop';
import { loadCustomShapeImages } from '../../lib/midi/customSprite';

// Composant public minimal : aucune UI de réglage, aucun export. Se synchronise uniquement sur
// `audioRef.current.currentTime` (pas de synthé). Tous les réglages viennent des props.
// `midiSrc` accepte une URL, ou un tableau d'URLs / { src, label } pour combiner plusieurs .mid.
const MidiVisualizer = forwardRef(function MidiVisualizer(
  {
    midiSrc,
    audioRef,
    offset = 0,
    rate = 1,
    format = 'portrait',
    shape = 'circles',
    customShapeSrcs,
    palette = 'aube',
    tracks,
    secondsVisible = 6,
    headPosition = 0.45,
    noteSize = 1,
    spread = 0.5,
    lines = true,
    steps = false,
    glow = true,
    trail = false,
    whiteLine = false,
    playheadLine = false,
    spinSpeed = 0,
    mode = 'notes',
    iris,
    snow,
    flute,
    pebbles,
    bunch,
    constellation,
    gemstones,
    backdrop, // fond commun : { image, photoFit, photoZoom, photoX, photoY, photoLight }
    tint = 0.35,
    ariaLabel,
    className,
    onReady,
  },
  forwardedRef
) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const songRef = useRef(null);
  const spriteCacheRef = useRef([]);
  const irisCacheRef = useRef({});
  const snowCacheRef = useRef({});
  const fluteCacheRef = useRef({});
  const pebblesCacheRef = useRef({});
  const bunchCacheRef = useRef({});
  const gemstonesCacheRef = useRef({});
  const customImagesRef = useRef([]);
  const onReadyRef = useRef(onReady);
  const [songVersion, setSongVersion] = useState(0);
  const [customImageVersion, setCustomImageVersion] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pageVisible, setPageVisible] = useState(
    typeof document === 'undefined' ? true : !document.hidden
  );
  const { ref: inViewRef, inView } = useInView({ once: false, threshold: 0, rootMargin: '0px' });

  useImperativeHandle(forwardedRef, () => canvasRef.current, []);

  const setContainerRef = useCallback((node) => {
    containerRef.current = node;
    inViewRef.current = node;
  }, [inViewRef]);

  useEffect(() => { onReadyRef.current = onReady; }, [onReady]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const onVis = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Clé stable pour dédupliquer les refetch : `midiSrc` peut être une URL, ou un tableau (potentiellement
  // recréé à chaque rendu par le parent) d'URLs / { src, label } à fusionner.
  const midiSrcKey = useMemo(() => {
    const list = Array.isArray(midiSrc) ? midiSrc : (midiSrc ? [midiSrc] : []);
    return list.map(s => (typeof s === 'string' ? s : `${s.src}::${s.label || ''}`)).join('\n');
  }, [midiSrc]);

  // Chargement + parsing du/des .mid : seul `midiSrcKey` doit déclencher un nouveau fetch.
  useEffect(() => {
    let cancelled = false;
    songRef.current = null;
    spriteCacheRef.current = [];
    if (!midiSrcKey) { setSongVersion(v => v + 1); return; }
    loadMidiSources(midiSrc)
      .then(({ groups: rawGroups, bpm }) => {
        if (cancelled) return;
        const prepared = prepareGroups(rawGroups);
        songRef.current = prepared;
        if (onReadyRef.current) {
          onReadyRef.current({
            duration: prepared.duration,
            bpm,
            groups: prepared.groups.map(g => ({ name: g.name, drums: g.drums, noteCount: g.notes.length, pitches: [...new Set(g.notes.map(n => n.pitch))] })),
            // Notes distinctes hors percussions : c'est le nombre de trous de la flûte.
            pitchCount: new Set(prepared.groups.filter(g => !g.drums).flatMap(g => g.notes.map(n => n.pitch))).size,
            soundCount: new Set(prepared.notes.map(n => n.pitch)).size, // percussions comprises (Mountain)
          });
        }
        setSongVersion(v => v + 1);
      })
      .catch(() => { songRef.current = null; setSongVersion(v => v + 1); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [midiSrcKey]);

  // Chargement des formes personnalisées (SVG) : rechargées seulement quand la liste des sources change.
  const customKey = (customShapeSrcs || []).join('\n');
  useEffect(() => {
    let cancelled = false;
    customImagesRef.current = [];
    if (!customKey) { setCustomImageVersion(v => v + 1); return; }
    loadCustomShapeImages(customKey.split('\n'))
      .then(imgs => { if (!cancelled) { customImagesRef.current = imgs; setCustomImageVersion(v => v + 1); } });
    return () => { cancelled = true; };
  }, [customKey]);

  const renderNow = useCallback(() => {
    const song = songRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const audio = audioRef && audioRef.current;
    // `rate` étire la ligne de temps du visuel sur celle de l'audio : corrige une dérive de tempo
    // progressive (ex. un .mid exporté à un tempo légèrement différent du rendu audio final), ce
    // qu'un simple décalage constant (`offset`) ne peut pas faire.
    const t = audio ? Math.max(0, (audio.currentTime - offset) * rate) : 0;
    // Un fond vidéo défile en temps réel : la correction de tempo (`rate`) ne le concerne pas.
    syncVideo(backdrop?.image, audio ? Math.max(0, audio.currentTime - offset) : 0);
    // Sans MIDI, on montre déjà le fond choisi.
    if (!song) {
      if (backdrop) paintBase(ctx, canvas.width, canvas.height, backdrop);
      return;
    }
    if (mode === 'iris') {
      renderIris(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi, head: headPosition, ...iris, ...backdrop,
      }, irisCacheRef.current);
      return;
    }
    if (mode === 'flute') {
      renderFlute(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi, ...flute, ...backdrop,
      }, fluteCacheRef.current);
      return;
    }
    if (mode === 'pebbles') {
      renderPebbles(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, ...pebbles, ...backdrop,
      }, pebblesCacheRef.current);
      return;
    }
    if (mode === 'bunch') {
      renderMountain(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, ...bunch, ...backdrop,
      }, bunchCacheRef.current);
      return;
    }
    if (mode === 'constellation') {
      renderConstellation(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, ...constellation, ...backdrop,
      });
      return;
    }
    if (mode === 'gemstones') {
      renderGemstones(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, ...gemstones, ...backdrop,
      }, gemstonesCacheRef.current);
      return;
    }
    if (mode === 'snow') {
      renderSnow(ctx, canvas.width, canvas.height, {
        groups: song.groups, notes: song.notes, t, lo: song.lo, hi: song.hi, ...snow, ...backdrop,
      }, snowCacheRef.current);
      return;
    }
    renderFrame(ctx, canvas.width, canvas.height, {
      groups: song.groups, notes: song.notes, t,
      lo: song.lo, hi: song.hi, secs: secondsVisible, head: headPosition,
      size: noteSize, spread, lines, steps, glow, trail, whiteLine, playheadLine, shape, tint, customImages: customImagesRef.current, spin: spinSpeed * Math.PI / 180, ...backdrop,
    }, spriteCacheRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioRef, offset, rate, secondsVisible, headPosition, noteSize, spread, lines, steps, glow, trail, whiteLine, playheadLine, spinSpeed, shape, tint, customImageVersion, mode, iris, snow, flute, pebbles, bunch, constellation, gemstones, backdrop]);

  // Couleurs/visibilité par piste : recalculées sans reparser le fichier.
  useEffect(() => {
    const song = songRef.current;
    if (!song) return;
    applyStyling(song.groups, palette, tracks);
    const range = computeRange(song.groups);
    song.lo = range.lo; song.hi = range.hi;
    renderNow();
  }, [songVersion, palette, tracks, renderNow]);

  // Résolution du canvas asservie à sa taille CSS réelle (DPR plafonné pour la performance).
  useEffect(() => {
    const wrap = containerRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let raf = null;
    const resize = () => {
      const { width, height } = wrap.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      renderNow();
    };
    resize();
    // Le travail (redraw complet) est reporté au frame suivant plutôt qu'exécuté directement dans
    // le callback : sinon, sur des redimensionnements rapides/répétés, ResizeObserver peut ne pas
    // réussir à livrer toutes ses notifications dans le budget d'une frame et le navigateur émet
    // l'avertissement "ResizeObserver loop completed with undelivered notifications" (inoffensif,
    // mais que certains outils comme l'overlay d'erreurs de CRA affichent à tort comme une erreur).
    const ro = new ResizeObserver(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(resize);
    });
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [renderNow]);

  // Boucle de rendu : active seulement à l'écran, onglet visible, et si le mouvement n'est pas réduit.
  useEffect(() => {
    if (!inView || !pageVisible) return;
    if (reducedMotion) { renderNow(); return; }
    let raf = requestAnimationFrame(function loop() {
      renderNow();
      raf = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(raf);
  }, [inView, pageVisible, reducedMotion, renderNow, songVersion, customImageVersion]);

  return (
    <div
      ref={setContainerRef}
      className={`midiVisualizer midiVisualizer--${format}${className ? ' ' + className : ''}`}
    >
      <canvas
        ref={canvasRef}
        className="midiVisualizer_canvas"
        role="img"
        aria-label={ariaLabel || 'Visualisation animée des notes MIDI'}
      />
    </div>
  );
});

export default MidiVisualizer;
