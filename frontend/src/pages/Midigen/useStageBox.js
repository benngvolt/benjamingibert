import { useEffect, useState } from 'react';

/*
La taille exacte (en px) de la zone d'aperçu, calculée en JS plutôt qu'en CSS pur (aspect-ratio + auto-sizing en
flexbox a des incohérences connues entre navigateurs, notamment sur Safari, où le format choisi peut ne pas être
respecté malgré un CSS correct).
*/
export function useStageBox(stageRef, ratio) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    let raf = null;
    const compute = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const width = Math.floor(w / h > ratio ? h * ratio : w);
      const height = Math.floor(w / h > ratio ? h : w / ratio);
      setSize((last) => (last && last.width === width && last.height === height ? last : { width, height }));
    };
    compute();
    // Reporté au frame suivant : évite une boucle avec ResizeObserver (voir MidiVisualizer).
    const ro = new ResizeObserver(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(compute);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [stageRef, ratio]);
  return size;
}
