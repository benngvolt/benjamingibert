import { useRef, useState } from 'react';
import { constellationStars, frameToSaved } from '../../lib/midi/renderConstellation';
import { noteName } from '../../lib/midi/renderPebbles';

const clamp = (v) => Math.min(0.99, Math.max(0.01, v));

/*
Poignées posées par-dessus l'aperçu, une par étoile : on les glisse à la souris (ou au doigt), les flèches du clavier
ajustent finement. En liaisons « à la main », un clic sur une étoile puis sur une autre les relie ou les sépare.
Rien de tout cela n'est dessiné dans la vidéo.
*/
export default function ConstellationEditor({ ratio, pitches, params, onMove, onLink }) {
  const rootRef = useRef(null);
  const dragRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [dragged, setDragged] = useState(null);
  const manual = params.linkMode === 'manual';
  const active = manual && pitches.includes(selected) ? selected : null;

  const move = (pitch, x, y) => onMove(pitch, frameToSaved(ratio, clamp(x), clamp(y), params));

  const choose = (pitch) => {
    if (!manual) return;
    if (active === null) setSelected(pitch);
    else {
      if (active !== pitch) onLink(active, pitch);
      // On enchaîne depuis l'étoile d'arrivée ; recliquer la même termine le tracé.
      setSelected(active === pitch ? null : pitch);
    }
  };

  const handlePointerDown = (e, star) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = rootRef.current.getBoundingClientRect();
    // On garde l'écart entre le pointeur et le centre : l'étoile ne saute pas quand on l'attrape.
    dragRef.current = {
      pitch: star.pitch, box, moved: false, fromX: e.clientX, fromY: e.clientY,
      dx: box.left + star.x * box.width - e.clientX,
      dy: box.top + star.y * box.height - e.clientY,
    };
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.fromX, e.clientY - drag.fromY) < 4) return;
    if (!drag.moved) setDragged(drag.pitch);
    drag.moved = true;
    move(drag.pitch, (e.clientX + drag.dx - drag.box.left) / drag.box.width, (e.clientY + drag.dy - drag.box.top) / drag.box.height);
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragged(null);
    if (drag && !drag.moved) choose(drag.pitch);
  };

  const handleKeyDown = (e, star) => {
    const step = e.shiftKey ? 0.025 : 0.004;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (delta) {
      e.preventDefault();
      move(star.pitch, star.x + delta[0], star.y + delta[1]);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(star.pitch);
    } else if (e.key === 'Escape') setSelected(null);
  };

  return (
    <div ref={rootRef} className={`midigen_stars${params.showNames ? ' midigen_stars--names' : ''}`}>
      {constellationStars(ratio, pitches, params).map((star) => (
        <button
          key={star.pitch}
          type="button"
          data-star
          className={`midigen_star${active === star.pitch ? ' midigen_star--selected' : ''}${dragged === star.pitch ? ' midigen_star--dragged' : ''}`}
          style={{ left: `${star.x * 100}%`, top: `${star.y * 100}%` }}
          aria-label={`Étoile ${noteName(star.pitch)}`}
          aria-pressed={manual ? active === star.pitch : undefined}
          onPointerDown={(e) => handlePointerDown(e, star)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={(e) => handleKeyDown(e, star)}
        >
          <span>{noteName(star.pitch)}</span>
        </button>
      ))}
    </div>
  );
}
