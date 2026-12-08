import { Section, Slider, Segmented, percent } from './controls';
import { SIZE_MIN, SIZE_MAX } from './MontageHandles';
import { MODELS } from './models';

const seconds = (v) => v.toFixed(1).replace('.', ',') + ' s';

// La liste des visuels du montage, celui de devant en premier.
export function LayerList({ clips, visuals, selected, onSelect, onOrder, onRemove }) {
  return (
    <ul className="midigen_layerList">
      {[...clips].reverse().map((clip, i) => {
        const visual = visuals[clip.animation];
        const name = visual?.title || '…';
        return (
          <li key={clip.key}>
            <button type="button" className="midigen_layerList_name" aria-pressed={selected === clip.key} onClick={() => onSelect(clip.key)}>
              {name} <small>{MODELS.find((m) => m.id === visual?.mode)?.name}</small>
            </button>
            <button type="button" onClick={() => onOrder(clip.key, 1)} disabled={i === 0} aria-label={`Avancer ${name}`} title="Vers l’avant">↑</button>
            <button type="button" onClick={() => onOrder(clip.key, -1)} disabled={i === clips.length - 1} aria-label={`Reculer ${name}`} title="Vers l’arrière">↓</button>
            <button type="button" onClick={() => onRemove(clip.key)} aria-label={`Retirer ${name}`} title="Retirer">×</button>
          </li>
        );
      })}
    </ul>
  );
}

export function ClipSettings({ clip, visual, onChange, onDuplicate }) {
  const set = (key) => (value) => onChange(clip.key, { [key]: value });
  const silent = !visual.audio && !visual.synth;
  return (<>
    <Section title="Place" open>
      <Slider label="Taille" value={clip.size} min={SIZE_MIN} max={SIZE_MAX} step={0.01} onChange={set('size')} format={percent} />
      <Segmented label="Cadre du visuel" value={clip.format} options={[[null, 'Origine'], ['portrait', '3:5'], ['carre', '1:1'], ['paysage', '5:3']]} onChange={set('format')} />
      <Segmented label="Fusion" value={clip.blend} options={[['screen', 'Lumière'], ['normal', 'Opaque']]} onChange={set('blend')} />
      <p className="midigen_info">{clip.blend === 'screen' ? 'Le noir du visuel est transparent : on voit ce qui est derrière.' : 'Le visuel cache ce qui est derrière lui.'}</p>
      <Slider label="Opacité" value={clip.opacity} min={0} max={1} step={0.01} onChange={set('opacity')} format={percent} />
      <button type="button" className="midigen_btn" onClick={() => onChange(clip.key, { x: 0.5, y: 0.5 })}>Centrer</button>
      <button type="button" className="midigen_btn" onClick={() => onDuplicate(clip.key)}>Dupliquer</button>
    </Section>
    <Section title="Moment et son" open>
      <label className="midigen_field">
        <span>Départ (secondes)</span>
        <input type="number" min="0" max="3600" step="0.1" value={clip.start} onChange={(e) => set('start')(Math.max(0, parseFloat(e.target.value) || 0))} />
      </label>
      <Slider label="Fondu d’entrée" value={clip.fadeIn} min={0} max={8} step={0.1} onChange={set('fadeIn')} format={seconds} />
      <Slider label="Fondu de sortie" value={clip.fadeOut} min={0} max={8} step={0.1} onChange={set('fadeOut')} format={seconds} />
      <Segmented label="Quand il a fini" value={clip.end} options={[['stay', 'Reste'], ['hide', 'Disparaît'], ['loop', 'Boucle']]} onChange={set('end')} />
      {silent
        ? <p className="midigen_info">Ce visuel a été enregistré sans son.</p>
        : <Slider label={visual.audio ? 'Volume de son audio' : 'Volume du synthé'} value={clip.volume} min={0} max={1} step={0.01} onChange={set('volume')} format={percent} />}
    </Section>
  </>);
}
