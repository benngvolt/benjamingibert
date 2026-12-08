import { useRef, useState } from 'react';
import { clipBox, clipLevel } from '../../lib/midi/montage';
import { FORMAT_RATIOS } from './models';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v) => (Math.abs(v - 0.5) < 0.012 ? 0.5 : v); // aimanté au milieu
export const SIZE_MIN = 0.1;
export const SIZE_MAX = 3;
const GRAB = 9; // rayon de saisie autour du pointeur, en px
const PROBE = 12;

/*
Les visuels se prennent à la main dans l'aperçu. Superposés, on attrape ce qu'on voit : le dessin le plus en avant
sous le pointeur, pas le cadre vide qui le recouvre. Le coin du visuel choisi l'agrandit. Au clavier : flèches pour
déplacer, + et − pour la taille, Suppr pour retirer. Rien de tout cela n'est dans la vidéo.
*/
export default function MontageHandles({ ratio, clips, visuals, layersRef, time, total, selected, onSelect, onChange, onRemove, onResizing }) {
  const rootRef = useRef(null);
  const dragRef = useRef(null);
  const probeRef = useRef(null);
  const [dragged, setDragged] = useState(null);
  const [hovered, setHovered] = useState(null);

  // Les cadres, en fractions de l'aperçu (de 0 à 1), du fond vers l'avant.
  const placed = clips.filter((clip) => visuals[clip.animation]).map((clip) => {
    const box = clipBox(clip, visuals[clip.animation], ratio, 1, FORMAT_RATIOS);
    return { clip, x: box.x / ratio, y: box.y, w: box.w / ratio, h: box.h };
  });

  // Y a-t-il du dessin autour de ce point du cadre ? (lu sur le calque du visuel, via une petite sonde)
  const inked = ({ clip, x, y, w, h }, px, py, frame) => {
    if (clipLevel(clip, visuals[clip.animation], time, total) * clip.opacity < 0.05) return false;
    if (clip.blend === 'normal') return true; // opaque : tout son cadre cache le reste
    const source = layersRef.current[clip.key]?.canvas;
    if (!source) return false;
    if (!probeRef.current) {
      probeRef.current = document.createElement('canvas');
      probeRef.current.width = probeRef.current.height = PROBE;
    }
    const probe = probeRef.current.getContext('2d', { willReadFrequently: true });
    const sw = (GRAB * 2 / (w * frame.width)) * source.width;
    const sh = (GRAB * 2 / (h * frame.height)) * source.height;
    probe.fillStyle = '#000';
    probe.fillRect(0, 0, PROBE, PROBE);
    probe.drawImage(source, ((px - x) / w) * source.width - sw / 2, ((py - y) / h) * source.height - sh / 2, sw, sh, 0, 0, PROBE, PROBE);
    const { data } = probe.getImageData(0, 0, PROBE, PROBE);
    for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > 36) return true;
    return false;
  };

  // Le visuel qu'on vise : le dessin le plus en avant ; dans le vide, celui déjà choisi, sinon le cadre du dessus.
  const pick = (e) => {
    const frame = rootRef.current.getBoundingClientRect();
    const px = (e.clientX - frame.left) / frame.width;
    const py = (e.clientY - frame.top) / frame.height;
    const under = placed.filter((p) => px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h).reverse();
    const found = under.find((p) => inked(p, px, py, frame)) || under.find((p) => p.clip.key === selected) || under[0];
    return { found, frame };
  };

  const grab = (e, clip, frame, resize) => {
    e.preventDefault();
    rootRef.current.setPointerCapture(e.pointerId);
    const cx = frame.left + clip.x * frame.width, cy = frame.top + clip.y * frame.height;
    dragRef.current = { clip, frame, resize, cx, cy, fromX: e.clientX, fromY: e.clientY, reach: Math.hypot(e.clientX - cx, e.clientY - cy) || 1 };
    setDragged(clip.key);
    if (resize) onResizing(clip.key);
  };

  const down = (e) => {
    if (e.button !== 0) return;
    const { found, frame } = pick(e);
    if (!found) { onSelect(null); return; }
    const { key } = found.clip;
    rootRef.current.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
    onSelect(key);
    grab(e, found.clip, frame, false);
  };

  const move = (e) => {
    const drag = dragRef.current;
    if (!drag) {
      if (e.pointerType === 'mouse') setHovered(pick(e).found?.clip.key || null);
      return;
    }
    const { clip, frame } = drag;
    if (drag.resize) {
      const reach = Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy);
      onChange(clip.key, { size: clamp(clip.size * (reach / drag.reach), SIZE_MIN, SIZE_MAX) });
    } else {
      onChange(clip.key, {
        x: snap(clamp(clip.x + (e.clientX - drag.fromX) / frame.width, 0, 1)),
        y: snap(clamp(clip.y + (e.clientY - drag.fromY) / frame.height, 0, 1)),
      });
    }
  };

  const stop = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragged(null);
    onResizing(null);
  };

  const key = (e, clip) => {
    const step = e.shiftKey ? 0.03 : 0.005;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (delta) onChange(clip.key, { x: clamp(clip.x + delta[0], 0, 1), y: clamp(clip.y + delta[1], 0, 1) });
    else if (e.key === '+' || e.key === '=') onChange(clip.key, { size: clamp(clip.size * 1.04, SIZE_MIN, SIZE_MAX) });
    else if (e.key === '-') onChange(clip.key, { size: clamp(clip.size / 1.04, SIZE_MIN, SIZE_MAX) });
    else if (e.key === 'Delete' || e.key === 'Backspace') onRemove(clip.key);
    else return;
    e.preventDefault();
  };

  const chosen = placed.find((p) => p.clip.key === selected);

  return (
    <div
      ref={rootRef}
      className={`midigen_layers${dragged ? ' midigen_layers--dragged' : hovered ? ' midigen_layers--over' : ''}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={() => setHovered(null)}
    >
      {placed.map(({ clip, x, y, w, h }) => (
        <button
          key={clip.key}
          type="button"
          data-layer
          data-key={clip.key}
          className={`midigen_layer${selected === clip.key ? ' midigen_layer--selected' : ''}${hovered === clip.key ? ' midigen_layer--over' : ''}`}
          style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
          aria-label={`Visuel ${visuals[clip.animation].title}`}
          aria-pressed={selected === clip.key}
          onFocus={() => onSelect(clip.key)}
          onKeyDown={(e) => key(e, clip)}
        />
      ))}
      {chosen && (
        // La poignée reste dans le cadre, même quand le visuel en déborde.
        <span
          className="midigen_layerGrip"
          aria-hidden="true"
          style={{ left: `${clamp(chosen.x + chosen.w, 0, 1) * 100}%`, top: `${clamp(chosen.y + chosen.h, 0, 1) * 100}%` }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            grab(e, chosen.clip, rootRef.current.getBoundingClientRect(), true);
          }}
        />
      )}
    </div>
  );
}
