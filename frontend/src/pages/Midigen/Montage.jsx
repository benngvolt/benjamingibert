import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Library from './Library';
import MontageHandles from './MontageHandles';
import { LayerList, ClipSettings } from './MontageSettings';
import { BackdropSettings } from './ModelSettings';
import { Section } from './controls';
import { useStageBox } from './useStageBox';
import { useBackdropFile } from './useBackdropFile';
import { loadSavedVisual } from './loadSavedVisual';
import { DEFAULTS, FORMAT_LABELS, FORMAT_RATIOS, exportDimensions } from './models';
import { NEW_CLIP, drawMontage, montageDuration } from '../../lib/midi/montage';
import { scheduleMontageAudio } from '../../lib/midi/montageAudio';
import { exportMontage } from '../../lib/midi/montageExport';
import { syncVideo, closeVideo } from '../../lib/midi/backgroundVideo';
import { PHOTO_ACCEPTED, VIDEO_ACCEPTED } from '../../lib/midi/readBackground';
import { offlineExportSupported } from '../../components/MidiVisualizer/offlineExport';
import { getAssembly, saveAssembly } from '../../lib/midigenApi';

const newKey = () => Math.random().toString(36).slice(2, 10);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const LOOKAHEAD = 1.5; // secondes de notes du synthé planifiées d'avance

// Rangement automatique : renvoie les places des clips dans un cadre de ratio donné.
function arrange(kind, clips, visuals, ratio) {
  const n = clips.length;
  const ratioOf = (clip) => FORMAT_RATIOS[clip.format || visuals[clip.animation].format];
  const heightIn = (clip, cols, rows) => Math.min(1 / rows, ratio / cols / ratioOf(clip));
  let cols = 1;
  if (kind === 'columns') cols = n;
  if (kind === 'grid') {
    // La grille qui laisse les visuels les plus grands.
    let best = 0;
    for (let c = 1; c <= n; c++) {
      const area = clips.reduce((sum, clip) => sum + heightIn(clip, c, Math.ceil(n / c)) ** 2 * ratioOf(clip), 0);
      if (area > best) { best = area; cols = c; }
    }
  }
  const rows = Math.ceil(n / cols);
  return clips.map((clip, i) => {
    if (kind === 'stack') return { ...clip, x: 0.5, y: 0.5, size: 1 };
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - cols * (rows - 1) : cols; // la dernière rangée est centrée
    return {
      ...clip,
      x: 0.5 + ((i % cols) - (inRow - 1) / 2) / cols,
      y: (row + 0.5) / rows,
      size: heightIn(clip, cols, rows) / Math.min(1, ratio / ratioOf(clip)),
    };
  });
}

export default function Montage({ active, onHome, lastSaved }) {
  const [format, setFormat] = useState('portrait');
  const [clips, setClips] = useState([]); // du fond vers l'avant
  const [visuals, setVisuals] = useState({}); // les visuels chargés, par identifiant
  const [selected, setSelected] = useState(null);
  const [framing, setFraming] = useState(DEFAULTS.backdrop);
  const [photo, setPhoto] = useState(null);
  const [info, setInfo] = useState('');
  const [dialog, setDialog] = useState(null);
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const cacheRef = useRef({});
  const timeRef = useRef(0);
  const audioRef = useRef(null);
  const playerRef = useRef(null);
  const resizingRef = useRef(null);
  const visualsRef = useRef(visuals);
  const sceneRef = useRef(null);
  const cancelRef = useRef(false);

  const ratio = FORMAT_RATIOS[format];
  const box = useStageBox(stageRef, ratio);
  const total = montageDuration(clips, visuals);
  const backdrop = useMemo(() => ({ ...framing, image: photo?.image || null }), [framing, photo]);
  const scene = useMemo(() => ({ clips, visuals, total, backdrop, ratios: FORMAT_RATIOS }), [clips, visuals, total, backdrop]);
  const clip = clips.find((c) => c.key === selected);
  const ready = clips.some((c) => visuals[c.animation]);

  useEffect(() => { sceneRef.current = scene; visualsRef.current = visuals; });

  const keepVisual = useCallback((visual) => {
    visualsRef.current = { ...visualsRef.current, [visual.id]: visual };
    setVisuals(visualsRef.current);
  }, []);

  // ---------- Lecture ----------

  const silence = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    clearInterval(player.timer);
    player.audio.stop();
    playerRef.current = null;
  }, []);

  const pause = useCallback(() => { silence(); setPlaying(false); }, [silence]);

  const playFrom = useCallback((from) => {
    silence();
    const ctx = audioRef.current || (audioRef.current = new (window.AudioContext || window.webkitAudioContext)());
    ctx.resume();
    const base = ctx.currentTime + 0.08;
    const audio = scheduleMontageAudio(ctx, sceneRef.current, from, base);
    audio.tick(from + LOOKAHEAD);
    const timer = setInterval(() => audio.tick(from + ctx.currentTime - base + LOOKAHEAD), 100);
    playerRef.current = { audio, timer, from, base };
    setPlaying(true);
  }, [silence]);

  const seek = (T) => {
    timeRef.current = T;
    setTime(T);
    if (playing) playFrom(T);
  };

  const togglePlay = () => {
    if (!ready || exporting) return;
    if (playing) pause();
    else playFrom(timeRef.current >= total - 0.05 ? 0 : timeRef.current);
  };

  // Un changement qui s'entend pendant la lecture la fait repartir de l'instant courant.
  const heard = clips.map((c) => [c.key, c.start, c.fadeIn, c.fadeOut, c.end, c.volume].join(':')).join('|');
  useEffect(() => {
    if (playerRef.current) playFrom(timeRef.current);
  }, [heard, playFrom]);

  useEffect(() => { if (!active) pause(); }, [active, pause]);

  // Le dessin suit la lecture ; à l'arrêt, on ne redessine que si quelque chose a changé.
  useEffect(() => {
    if (!active) return undefined;
    let drawn = [];
    let raf = requestAnimationFrame(function frame() {
      raf = requestAnimationFrame(frame);
      const canvas = canvasRef.current;
      const now = sceneRef.current;
      const player = playerRef.current;
      if (player) {
        let T = player.from + Math.max(0, audioRef.current.currentTime - player.base);
        if (T >= now.total) { T = now.total; pause(); }
        timeRef.current = T;
        setTime(T);
      }
      const T = Math.min(timeRef.current, now.total);
      syncVideo(now.backdrop.image, T);
      const state = [now, T, canvas.width, canvas.height, resizingRef.current];
      if (!player && !now.backdrop.image?.live && state.every((value, i) => value === drawn[i])) return;
      drawn = state;
      drawMontage(canvas.getContext('2d'), canvas.width, canvas.height, { ...now, T, frozen: resizingRef.current }, cacheRef.current);
    });
    return () => cancelAnimationFrame(raf);
  }, [active, pause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!box) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
  }, [box]);

  const photoRef = useRef(null);
  useEffect(() => { photoRef.current = photo; }, [photo]);
  useEffect(() => () => {
    silence();
    audioRef.current?.close();
    closeVideo(photoRef.current?.image);
  }, [silence]);

  // Un visuel réenregistré dans son atelier se met à jour ici.
  useEffect(() => {
    if (!lastSaved || !visualsRef.current[lastSaved._id]) return;
    loadSavedVisual(lastSaved).then(keepVisual).catch((e) => setInfo(e.message));
  }, [lastSaved, keepVisual]);

  // ---------- Les visuels ----------

  const changeClip = useCallback((key, patch) => setClips((list) => list.map((c) => (c.key === key ? { ...c, ...patch } : c))), []);

  const removeClip = (key) => {
    delete cacheRef.current[key];
    setClips((list) => list.filter((c) => c.key !== key));
    if (selected === key) setSelected(null);
  };

  const orderClip = (key, step) => setClips((list) => {
    const from = list.findIndex((c) => c.key === key);
    const to = from + step;
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
  });

  // La copie est muette : deux fois le même son ne ferait que doubler le volume.
  const duplicateClip = (key) => {
    const copy = newKey();
    setClips((list) => {
      const source = list.find((c) => c.key === key);
      return [...list, { ...source, key: copy, x: Math.min(1, source.x + 0.06), y: Math.min(1, source.y + 0.04), volume: 0 }];
    });
    setSelected(copy);
  };

  const addVisual = async (item) => {
    const visual = visualsRef.current[item._id] || await loadSavedVisual(item);
    keepVisual(visual);
    const key = newKey();
    const doubled = sceneRef.current.clips.some((c) => c.volume > 0 && visualsRef.current[c.animation]?.audioKey === visual.audioKey);
    const first = !sceneRef.current.clips.length;
    if (first) setFormat(visual.format);
    setClips((list) => [...list, { ...NEW_CLIP, key, animation: item._id, size: list.length ? 0.6 : 1, volume: doubled ? 0 : 1 }]);
    setSelected(key);
    setInfo(doubled && visual.audio ? `« ${visual.title} » a le même son qu’un visuel déjà là : son volume est à zéro.` : '');
    return true;
  };

  // ---------- Fond (jamais enregistré) ----------

  const swapPhoto = (next) => { closeVideo(photo?.image); setPhoto(next); };
  const background = useBackdropFile({ onPicked: swapPhoto, onStatus: setInfo });

  // ---------- Enregistrement ----------

  const thumbnail = () => new Promise((resolve) => {
    const k = 480 / Math.max(ratio, 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(ratio * k);
    canvas.height = Math.round(k);
    drawMontage(canvas.getContext('2d'), canvas.width, canvas.height, { ...scene, backdrop: null, T: timeRef.current }, {});
    canvas.toBlob(resolve, 'image/jpeg', 0.86);
  });

  const handleSave = async ({ title, asNew }) => {
    const data = { title, format, clips: clips.map(({ key, ...rest }, layer) => ({ ...rest, layer })), remove: [] };
    const body = new FormData();
    const image = await thumbnail();
    if (image) body.append('thumbnail', image, 'vignette.jpg');
    body.append('data', JSON.stringify(data));
    const saved = await saveAssembly(asNew ? null : current?.id, body);
    setCurrent({ id: saved._id, title: saved.title });
    setInfo(`Montage « ${saved.title} » enregistré.`);
  };

  const handleOpen = async (item) => {
    if (clips.length && !window.confirm('Remplacer le montage en cours ? Ce qui n’est pas enregistré sera perdu.')) return false;
    const assembly = await getAssembly(item._id);
    const placed = assembly.clips.filter((c) => c.animation).sort((a, b) => a.layer - b.layer);
    const docs = [...new Map(placed.map((c) => [c.animation._id, c.animation])).values()];
    const loaded = await Promise.all(docs.map(loadSavedVisual));
    pause();
    timeRef.current = 0;
    setTime(0);
    cacheRef.current = {};
    visualsRef.current = Object.fromEntries(loaded.map((v) => [v.id, v]));
    setVisuals(visualsRef.current);
    setClips(placed.map((c) => ({
      ...Object.fromEntries(Object.keys(NEW_CLIP).map((k) => [k, c[k] === undefined ? NEW_CLIP[k] : c[k]])),
      key: newKey(),
      animation: c.animation._id,
    })));
    setFormat(assembly.format);
    setSelected(null);
    setCurrent({ id: assembly._id, title: assembly.title });
    setInfo('');
    return true;
  };

  const startNew = () => {
    if (!window.confirm('Vider le montage ? Ce qui n’est pas enregistré sera perdu.')) return;
    pause();
    timeRef.current = 0;
    setTime(0);
    cacheRef.current = {};
    setClips([]);
    setSelected(null);
    setCurrent(null);
    setInfo('');
  };

  // ---------- Export ----------

  const handleExport = async () => {
    if (exporting) { cancelRef.current = true; return; }
    if (!offlineExportSupported()) { setInfo('Ce navigateur ne sait pas exporter la vidéo : essaie avec Chrome.'); return; }
    pause();
    cancelRef.current = false;
    setExporting(true);
    setInfo('Export en cours (0 %)…');
    try {
      const blob = await exportMontage(scene, {
        ...exportDimensions(ratio),
        cancelRef,
        onProgress: (p) => setInfo(`Export en cours (${Math.round(p * 100)} %)…`),
      });
      if (!blob) { setInfo('Export annulé.'); return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `montage-${format}.mp4`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      setInfo('Vidéo prête (MP4).');
    } catch (e) {
      setInfo(`Échec de l’export : ${e.message || e}`);
    } finally {
      setExporting(false);
    }
  };

  // Barre d'espace : lecture / pause.
  const toggleRef = useRef(togglePlay);
  useEffect(() => { toggleRef.current = togglePlay; });
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (e.target.closest('input, select, textarea, button:not([data-layer]), summary, dialog')) return;
      e.preventDefault();
      toggleRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const openDialog = (view) => { pause(); setDialog(view); };

  return (
    <div
      className="midigen_workspace midigen_workspace--montage"
      hidden={!active}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);
        const file = [...e.dataTransfer.files].find((f) => PHOTO_ACCEPTED.test(f.name) || VIDEO_ACCEPTED.test(f.name));
        if (file && !dialog) background.pick(file);
      }}
    >
      <header className="midigen_bar">
        <button type="button" className="midigen_btn midigen_btn--ghost" onClick={onHome} disabled={exporting}>← Modèles</button>
        <h1 className="midigen_bar_title">Montage</h1>
        <div className="midigen_actions">
          <button type="button" className="midigen_btn midigen_btn--ghost" onClick={() => openDialog('montages')} disabled={exporting}>Mes montages</button>
          <button type="button" className="midigen_btn" onClick={() => openDialog('save')} disabled={!ready || exporting}>Enregistrer</button>
          <button type="button" className="midigen_btn" onClick={() => openDialog('add')} disabled={exporting}>+ Visuel</button>
          <button
            type="button"
            className={`midigen_btn midigen_btn--primary${exporting ? ' midigen_btn--recOn' : ''}`}
            onClick={handleExport}
            disabled={!ready}
          >
            {exporting ? 'Annuler l’export' : 'Exporter la vidéo'}
          </button>
        </div>
      </header>

      <div className="midigen_view">
        <div className="midigen_stage" ref={stageRef}>
          <div className="midigen_stageBox" style={box ? { width: box.width, height: box.height } : undefined}>
            <canvas ref={canvasRef} className="midigen_montageCanvas" role="img" aria-label="Aperçu du montage" />
            {!exporting && (
              <MontageHandles
                ratio={ratio} clips={clips} visuals={visuals} selected={selected}
                layersRef={cacheRef} time={Math.min(time, total)} total={total}
                onSelect={setSelected} onChange={changeClip} onRemove={removeClip}
                onResizing={(key) => { resizingRef.current = key; }}
              />
            )}
            {!clips.length && (
              <div className="midigen_empty">
                <p>Assemble tes visuels enregistrés</p>
                <button type="button" className="midigen_btn midigen_btn--primary" onClick={() => openDialog('add')}>Ajouter un visuel</button>
              </div>
            )}
          </div>
        </div>

        {info && <p className="midigen_status" role="status">{info}</p>}

        <div className="midigen_transport">
          <button type="button" className="midigen_play" onClick={togglePlay} disabled={!ready || exporting} aria-label={playing ? 'Pause' : 'Lecture'} title="Lecture / pause (espace)">
            {playing ? (
              <svg viewBox="0 0 20 20"><path d="M4 3h4v14H4zM12 3h4v14h-4z" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 20 20"><path d="M5 3l12 7-12 7z" fill="currentColor" /></svg>
            )}
          </button>
          <input
            type="range" className="midigen_scrub" min="0" max={total.toFixed(2)} step="0.01" value={Math.min(time, total)}
            disabled={!ready} aria-label="Position" onChange={(e) => seek(parseFloat(e.target.value))}
          />
          <span className="midigen_time">{fmt(Math.min(time, total))} / {fmt(total)}</span>
          <div className="midigen_seg midigen_formats" role="group" aria-label="Format">
            {Object.keys(FORMAT_LABELS).map((f) => (
              <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} disabled={exporting}>{FORMAT_LABELS[f]}</button>
            ))}
          </div>
        </div>
      </div>

      <aside className="midigen_panel">
        <div className="midigen_intro">
          <h2>Montage</h2>
          <p className="midigen_info">Attrape un visuel là où tu le vois pour le déplacer, tire le coin blanc pour l’agrandir. Ils peuvent se superposer.</p>
          {current && <p className="midigen_current">Montage ouvert : {current.title}</p>}
        </div>

        <Section title="Visuels" open>
          {clips.length
            ? <LayerList clips={clips} visuals={visuals} selected={selected} onSelect={setSelected} onOrder={orderClip} onRemove={removeClip} />
            : <p className="midigen_info">Aucun visuel pour l’instant.</p>}
          <button type="button" className="midigen_btn" onClick={() => openDialog('add')}>+ Visuel</button>
        </Section>

        {clips.length > 1 && (
          <Section title="Disposition" open>
            <div className="midigen_seg">
              {[['stack', 'Superposés'], ['columns', 'Colonnes'], ['rows', 'Rangées'], ['grid', 'Grille']].map(([kind, label]) => (
                <button key={kind} type="button" onClick={() => setClips((list) => arrange(kind, list, visuals, ratio))}>{label}</button>
              ))}
            </div>
          </Section>
        )}

        {clip && visuals[clip.animation] && (
          <div key={clip.key}>
            <ClipSettings clip={clip} visual={visuals[clip.animation]} onChange={changeClip} onDuplicate={duplicateClip} />
          </div>
        )}

        <BackdropSettings
          v={framing} set={(k, v) => setFraming((f) => ({ ...f, [k]: v }))} open={Boolean(photo)}
          photo={photo} onPhoto={background.pick} onRemovePhoto={() => swapPhoto(null)}
          videoQuality={background.videoQuality} setVideoQuality={background.setVideoQuality}
          compressing={background.compressing} onCancelCompression={() => { background.cancel(); setInfo('Compression annulée.'); }}
        />

        {clips.length > 0 && (
          <button type="button" className="midigen_btn midigen_btn--ghost midigen_reset" onClick={startNew} disabled={exporting}>Nouveau montage</button>
        )}
      </aside>

      {dialog && (
        <Library
          view={dialog}
          current={current}
          defaultTitle=""
          onSave={handleSave}
          onOpen={dialog === 'add' ? addVisual : handleOpen}
          onDeleted={(id) => { if (current?.id === id) setCurrent(null); }}
          onClose={() => setDialog(null)}
        />
      )}

      {dragging && <div className="midigen_drop">Dépose une photo ou une vidéo de fond</div>}
    </div>
  );
}
