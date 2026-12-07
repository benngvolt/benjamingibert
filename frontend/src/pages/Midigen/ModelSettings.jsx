// Les réglages propres à chaque modèle, rangés par sections. `v` = valeurs, `set(clé, valeur)`.
import { IRIS_MAX_COLORS } from './models';
import { noteName } from '../../lib/midi/renderPebbles';
import { VIDEO_QUALITIES } from '../../lib/midi/backgroundVideo';
import { Section, Slider, Toggle, Segmented, Select, ColorField, FilePick, Chips, percent } from './controls';

const seconds = (v) => v.toFixed(1) + ' s';
const decimal = (v) => v.toFixed(2);

export function FlowSettings({ v, set, head, setHead, palette, setPalette, customShapes, onAddShapes, onRemoveShape }) {
  const shapes = [['circles', 'Cercles'], ['cones', 'Pommes de pin']];
  if (customShapes.length === 1) shapes.push(['custom', `Importée (${customShapes[0].name})`]);
  if (customShapes.length > 1) shapes.push(['custom', `Importées (${customShapes.length}, au hasard)`]);
  return (<>
    <Section title="Disposition" open>
      <Slider label="Secondes visibles" value={v.secondsVisible} min={2} max={24} step={0.5} onChange={(x) => set('secondsVisible', x)} format={(x) => x + ' s'} />
      <Slider label="Tête de lecture" value={head} min={0.15} max={0.85} step={0.01} onChange={setHead} format={percent} />
      <Slider label="Taille des notes" value={v.noteSize} min={0.3} max={2.5} step={0.05} onChange={(x) => set('noteSize', x)} format={percent} />
      <Slider label="Étalement vertical" value={v.spread} min={0.15} max={0.95} step={0.01} onChange={(x) => set('spread', x)} format={percent} />
    </Section>
    <Section title="Formes et couleurs" open>
      <Select label="Forme des notes" value={v.shape} options={shapes} onChange={(x) => set('shape', x)} />
      <FilePick accept="image/svg+xml,.svg" multiple onFiles={onAddShapes}>Importer des SVG</FilePick>
      {customShapes.length > 0 && <Chips items={customShapes} onRemove={onRemoveShape} />}
      {v.shape === 'cones' && <Slider label="Teinte de la piste" value={v.tint} min={0} max={1} step={0.05} onChange={(x) => set('tint', x)} format={percent} />}
      <Segmented label="Mouvement" value={v.spinMode} options={[['fixed', 'Fixes'], ['spin', 'Rotation']]} onChange={(x) => set('spinMode', x)} />
      {v.spinMode === 'spin' && <Slider label="Vitesse" value={v.spinDeg} min={2} max={45} step={1} onChange={(x) => set('spinDeg', x)} format={(x) => x + ' °/s'} />}
      {v.spinMode === 'spin' && v.shape === 'circles' && <p className="midigen_info">La rotation ne se voit pas sur des cercles.</p>}
      <Select label="Palette" value={palette} options={[['aube', 'Aube'], ['glacier', 'Glacier'], ['braise', 'Braise'], ['craie', 'Craie']]} onChange={setPalette} />
    </Section>
    <Section title="Effets">
      <Toggle label="Lignes entre les notes" checked={v.lines} onChange={(x) => set('lines', x)} />
      <Toggle label="Lignes en escalier" checked={v.steps} onChange={(x) => set('steps', x)} />
      <Toggle label="Halo sur les notes jouées" checked={v.glow} onChange={(x) => set('glow', x)} />
      <Toggle label="Traînée lumineuse" checked={v.trail} onChange={(x) => set('trail', x)} />
      <Toggle label="Ligne horizontale sur la note jouée" checked={v.whiteLine} onChange={(x) => set('whiteLine', x)} />
      <Toggle label="Ligne verticale fixe" checked={v.playheadLine} onChange={(x) => set('playheadLine', x)} />
    </Section>
  </>);
}

export function IrisSettings({ v, set, head, setHead }) {
  return (<>
    <Section title="Onde" open>
      <Slider label="Étendue" value={v.spread} min={0.2} max={2.5} step={0.01} onChange={(x) => set('spread', x)} format={percent} />
      <Slider label="Épaisseur" value={v.size} min={0.4} max={3} step={0.05} onChange={(x) => set('size', x)} format={percent} />
      <Slider label="Persistance" value={v.life} min={1} max={8} step={0.1} onChange={(x) => set('life', x)} format={seconds} />
      <Slider label="Intensité" value={v.gain} min={0.4} max={2.5} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Slider label="Turbulence" value={v.turbulence} min={0} max={1.5} step={0.05} onChange={(x) => set('turbulence', x)} format={decimal} />
    </Section>
    <Section title="Couleurs" open>
      <Segmented value={v.palette} options={[['iridescent', 'Irisées'], ['custom', 'Jeu perso']]} onChange={(x) => set('palette', x)} />
      {v.palette === 'iridescent' ? (
        <Slider label="Teinte" value={v.hue} min={0} max={1} step={0.01} onChange={(x) => set('hue', x)} format={(x) => Math.round(x * 360) + '°'} />
      ) : (<>
        <Slider label="Nombre de couleurs" value={v.colorCount} min={1} max={IRIS_MAX_COLORS} step={1} onChange={(x) => set('colorCount', x)} />
        <div className="midigen_palette">
          {v.swatches.slice(0, v.colorCount).map((c, i) => (
            <input
              key={i}
              type="color"
              value={c}
              aria-label={'Couleur ' + (i + 1)}
              onChange={(e) => set('swatches', v.swatches.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
        </div>
      </>)}
    </Section>
    <Section title="Barre">
      <Toggle label="Afficher la barre verticale" checked={v.line} onChange={(x) => set('line', x)} />
      <Slider label="Position" value={head} min={0.15} max={0.85} step={0.01} onChange={setHead} format={percent} />
    </Section>
  </>);
}

export function SnowSettings({ v, set }) {
  const crystal = v.shape !== 'line';
  const levels = ['Tronc', 'Branches', 'Sous-branches'].slice(0, v.sub ? 3 : 2);
  return (<>
    <Section title="Forme" open>
      <Slider label="Branches" value={v.arms} min={3} max={12} step={1} onChange={(x) => set('arms', x)} />
      <Select
        label="Dessin des branches"
        value={v.shape}
        options={[['line', 'Fines lignes'], ['hexagon', 'Hexagones allongés'], ['hexagon-acute', 'Hexagones à pointe aiguë'], ['hexagon-obtuse', 'Hexagones à pointe obtuse']]}
        onChange={(x) => set('shape', x)}
      />
      <Slider label="Taille du flocon" value={v.size} min={0.4} max={1.3} step={0.01} onChange={(x) => set('size', x)} format={percent} />
      <Slider label="Épaisseur du trait" value={v.thickness} min={0.5} max={3} step={0.05} onChange={(x) => set('thickness', x)} format={percent} />
      <Slider label="Organicité" value={v.organic} min={0} max={1} step={0.01} onChange={(x) => set('organic', x)} format={percent} />
      {v.organic > 0 && <button type="button" className="midigen_btn" onClick={() => set('seed', v.seed + 1)}>Nouveau tirage</button>}
    </Section>
    {crystal && (
      <Section title="Hexagones" open>
        {levels.map((label, lvl) => (
          <Slider
            key={label}
            label={'Épaisseur · ' + label}
            value={v.crystal[lvl]}
            min={0.3}
            max={2}
            step={0.05}
            onChange={(x) => set('crystal', v.crystal.map((c, i) => (i === lvl ? x : c)))}
            format={percent}
          />
        ))}
        <Toggle label="Tout fusionner" checked={v.fuseAll} onChange={(x) => set('fuseAll', x)} />
        <Toggle label="Remplir l’intérieur" checked={v.fill} onChange={(x) => set('fill', x)} />
      </Section>
    )}
    <Section title="Ramifications">
      <Slider label="Par branche" value={v.branches} min={1} max={6} step={1} onChange={(x) => set('branches', x)} />
      <Slider label="Angle" value={v.angle} min={25} max={85} step={1} onChange={(x) => set('angle', x)} format={(x) => x + '°'} />
      <Slider label="Longueur" value={v.length} min={0.4} max={1.5} step={0.05} onChange={(x) => set('length', x)} format={percent} />
      <Slider label="Taille à la base" value={v.base} min={0.4} max={1.5} step={0.05} onChange={(x) => set('base', x)} format={percent} />
      <Slider label="Anneaux" value={v.rings} min={0} max={3} step={1} onChange={(x) => set('rings', x)} />
      <Toggle label="Sous-branches" checked={v.sub} onChange={(x) => set('sub', x)} />
    </Section>
    <Section title="Réaction aux notes">
      <Segmented label="Chaque note touche" value={v.perArm} options={[[false, 'Tout'], [true, 'Une branche']]} onChange={(x) => set('perArm', x)} />
      <Slider label="Zone touchée" value={v.band} min={0.03} max={0.3} step={0.005} onChange={(x) => set('band', x)} format={percent} />
      <Slider label="Persistance" value={v.decay} min={0.2} max={3} step={0.1} onChange={(x) => set('decay', x)} format={seconds} />
      <Slider label="Vibration" value={v.vibration} min={0} max={2.5} step={0.05} onChange={(x) => set('vibration', x)} format={decimal} />
      <Slider label="Intensité" value={v.gain} min={0.5} max={3} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Slider label="Rotation lente" value={v.spin} min={-20} max={20} step={1} onChange={(x) => set('spin', x)} format={(x) => (x === 0 ? 'fixe' : x + ' °/s')} />
    </Section>
    <Section title="Couleur" open>
      <Toggle label="Couleurs des pistes" checked={v.trackColors} onChange={(x) => set('trackColors', x)} />
      {!v.trackColors && <ColorField label="Couleur du flocon" value={v.color} onChange={(x) => set('color', x)} />}
    </Section>
  </>);
}

export function FluteSettings({ v, set, pitchCount }) {
  const holes = Math.min(pitchCount, v.maxHoles);
  return (<>
    <Section title="Trous" open>
      {pitchCount > 0 && (
        <p className="midigen_info">
          {pitchCount} note{pitchCount > 1 ? 's' : ''} différente{pitchCount > 1 ? 's' : ''} → {holes} trou{holes > 1 ? 's' : ''}
          {pitchCount > v.maxHoles && ' (des notes voisines se partagent un trou)'}.
        </p>
      )}
      <Slider label="Nombre maximum" value={v.maxHoles} min={4} max={48} step={1} onChange={(x) => set('maxHoles', x)} />
      <Segmented label="Côté" value={v.layout} options={[['random', 'Au hasard'], ['alternate', 'Alternés']]} onChange={(x) => set('layout', x)} />
      <Slider label="Écart au milieu · min" value={v.offMin} min={0} max={1} step={0.05} onChange={(x) => set('offMin', x)} format={percent} />
      <Slider label="Écart au milieu · max" value={v.offMax} min={0} max={1} step={0.05} onChange={(x) => set('offMax', x)} format={percent} />
      <button type="button" className="midigen_btn" onClick={() => set('seed', v.seed + 1)}>Nouveau tirage</button>
    </Section>
    <Section title="Tubes">
      <Slider label="Grosseur · min" value={v.minSize} min={0.2} max={1} step={0.05} onChange={(x) => set('minSize', x)} format={percent} />
      <Slider label="Grosseur · max" value={v.holeSize} min={0.4} max={2} step={0.05} onChange={(x) => set('holeSize', x)} format={percent} />
      <Slider label="Longueur · min" value={v.minLen} min={0.2} max={1} step={0.05} onChange={(x) => set('minLen', x)} format={percent} />
      <Slider label="Longueur · max" value={v.stub} min={0.2} max={2.5} step={0.05} onChange={(x) => set('stub', x)} format={percent} />
    </Section>
    <Section title="Flûte">
      <Slider label="Longueur" value={v.length} min={0.4} max={0.98} step={0.01} onChange={(x) => set('length', x)} format={percent} />
      <Slider label="Diamètre" value={v.width} min={0.03} max={0.16} step={0.005} onChange={(x) => set('width', x)} format={percent} />
      <Slider label="Épaisseur du trait" value={v.thickness} min={0.5} max={3} step={0.05} onChange={(x) => set('thickness', x)} format={percent} />
    </Section>
    <Section title="Lumière" open>
      <Slider label="Longueur de la traînée" value={v.trail} min={0.15} max={1.2} step={0.01} onChange={(x) => set('trail', x)} format={percent} />
      <Slider label="Diffusion du souffle" value={v.diffuse} min={0} max={1} step={0.05} onChange={(x) => set('diffuse', x)} format={percent} />
      <Slider label="Persistance" value={v.life} min={0.3} max={4} step={0.1} onChange={(x) => set('life', x)} format={seconds} />
      <Slider label="Intensité" value={v.gain} min={0.4} max={3} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Toggle label="Couleurs des pistes" checked={v.trackColors} onChange={(x) => set('trackColors', x)} />
      {!v.trackColors && <ColorField label="Couleur de la lumière" value={v.color} onChange={(x) => set('color', x)} />}
    </Section>
  </>);
}

export function PebblesSettings({ v, set, pitchCount, onDownload }) {
  const stones = Math.min(pitchCount, v.maxStones);
  const keyboard = v.range === 'keyboard';
  return (<>
    <Section title="Dessin" open>
      <Segmented label="Alignement" value={v.align} options={[['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']]} onChange={(x) => set('align', x)} />
      <Slider label="Courbes de niveau" value={v.contours} min={0} max={5} step={1} onChange={(x) => set('contours', x)} />
      <Slider label="Épaisseur du trait" value={v.line} min={0.5} max={3} step={0.05} onChange={(x) => set('line', x)} format={percent} />
      <Toggle label="Cotes et noms de notes" checked={v.labels} onChange={(x) => set('labels', x)} />
      <button type="button" className="midigen_btn" onClick={onDownload} disabled={!pitchCount && !keyboard}>Télécharger en SVG</button>
    </Section>
    <Section title="Pierres" open>
      <Segmented label="Notes" value={v.range} options={[['played', 'Jouées'], ['keyboard', 'Clavier entier']]} onChange={(x) => set('range', x)} />
      {keyboard ? (<>
        <p className="midigen_info">{Math.abs(v.keyHigh - v.keyLow) + 1} pierres. Les notes hors de cette étendue ne s’allument pas.</p>
        <Slider label="De" value={v.keyLow} min={21} max={108} step={1} onChange={(x) => set('keyLow', x)} format={noteName} />
        <Slider label="À" value={v.keyHigh} min={21} max={108} step={1} onChange={(x) => set('keyHigh', x)} format={noteName} />
      </>) : (<>
        {pitchCount > 0 && (
          <p className="midigen_info">
            {pitchCount} note{pitchCount > 1 ? 's' : ''} différente{pitchCount > 1 ? 's' : ''} → {stones} pierre{stones > 1 ? 's' : ''}
            {pitchCount > v.maxStones && ' (des notes voisines se partagent une pierre)'}.
          </p>
        )}
        <Slider label="Nombre maximum" value={v.maxStones} min={4} max={36} step={1} onChange={(x) => set('maxStones', x)} />
      </>)}
      <button type="button" className="midigen_btn" onClick={() => set('seed', v.seed + 1)}>Nouveau tirage</button>
    </Section>
    <Section title="Proportions">
      <Slider label="Longueur de la plus grave" value={v.lowLength} min={0.4} max={1.1} step={0.01} onChange={(x) => set('lowLength', x)} format={percent} />
      <Slider label="La plus aiguë, en proportion" value={v.highRatio} min={0.08} max={0.9} step={0.01} onChange={(x) => set('highRatio', x)} format={percent} />
      <Slider label="Épaisseur" value={v.thickness} min={0.4} max={1.5} step={0.05} onChange={(x) => set('thickness', x)} format={percent} />
      <Slider label="Espacement" value={v.spacing} min={0} max={1} step={0.05} onChange={(x) => set('spacing', x)} format={percent} />
      {v.align === 'center' && <Slider label="Décalage latéral" value={v.sway} min={0} max={1} step={0.05} onChange={(x) => set('sway', x)} format={percent} />}
    </Section>
    <Section title="Résonance" open>
      <Slider label="Vibration" value={v.vibration} min={0} max={2.5} step={0.05} onChange={(x) => set('vibration', x)} format={percent} />
      <Slider label="Persistance" value={v.life} min={0.3} max={4} step={0.1} onChange={(x) => set('life', x)} format={seconds} />
      <Slider label="Intensité de la lueur" value={v.gain} min={0.2} max={3} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Slider label="Ondes autour de la pierre" value={v.ripple} min={0} max={1} step={0.05} onChange={(x) => set('ripple', x)} format={percent} />
      <Toggle label="Couleurs des pistes" checked={v.trackColors} onChange={(x) => set('trackColors', x)} />
      {!v.trackColors && <ColorField label="Couleur de la lueur" value={v.color} onChange={(x) => set('color', x)} />}
    </Section>
  </>);
}

export function MountainSettings({ v, set, soundCount }) {
  return (<>
    <Section title="Montagne" open>
      <Segmented label="Style" value={v.style === 'wire' ? 'wire' : 'line'} options={[['line', 'Trait'], ['wire', 'Filaire']]} onChange={(x) => set('style', x)} />
      <Slider label="Courbes de niveau" value={v.rings} min={6} max={32} step={1} onChange={(x) => set('rings', x)} />
      <Slider label="Accidents" value={v.rough} min={0} max={1} step={0.05} onChange={(x) => set('rough', x)} format={percent} />
      <Slider label="Hauteur" value={v.relief} min={0.1} max={1.5} step={0.05} onChange={(x) => set('relief', x)} format={percent} />
      <Slider label="Profondeur du dessous" value={v.under} min={0} max={1.2} step={0.05} onChange={(x) => set('under', x)} format={percent} />
      <Slider label="Épaisseur du trait" value={v.line} min={0.5} max={3} step={0.05} onChange={(x) => set('line', x)} format={percent} />
      <button type="button" className="midigen_btn" onClick={() => set('seed', v.seed + 1)}>Nouveau tirage</button>
    </Section>
    <Section title="Vue" open>
      <Slider label="Rotation" value={v.spin} min={-30} max={30} step={1} onChange={(x) => set('spin', x)} format={(x) => (x === 0 ? 'fixe' : x + ' °/s')} />
      <Slider label="Inclinaison" value={v.tilt} min={0} max={90} step={1} onChange={(x) => set('tilt', x)} format={(x) => (x === 90 ? 'dessus' : x + '°')} />
      <Slider label="Taille" value={v.size} min={0.5} max={1.4} step={0.01} onChange={(x) => set('size', x)} format={percent} />
    </Section>
    <Section title="Réaction aux frappes" open>
      {soundCount > 0 && (
        <p className="midigen_info">{soundCount} son{soundCount > 1 ? 's' : ''} différent{soundCount > 1 ? 's' : ''}, du sommet (grave) à la base (aigu).</p>
      )}
      <Slider label="Vibration" value={v.vibration} min={0} max={2.5} step={0.05} onChange={(x) => set('vibration', x)} format={percent} />
      <Slider label="Persistance" value={v.decay} min={0.1} max={2} step={0.05} onChange={(x) => set('decay', x)} format={(x) => x.toFixed(2) + ' s'} />
      <Slider label="Courbes touchées" value={v.band} min={0.02} max={0.25} step={0.005} onChange={(x) => set('band', x)} format={percent} />
      <Slider label="Intensité de la lueur" value={v.gain} min={0.2} max={3} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Toggle label="Couleurs des pistes" checked={v.trackColors} onChange={(x) => set('trackColors', x)} />
      {!v.trackColors && <ColorField label="Couleur de la lueur" value={v.color} onChange={(x) => set('color', x)} />}
      <Toggle label="Aperçu avec des sons de batterie" checked={v.drumSound} onChange={(x) => set('drumSound', x)} />
    </Section>
  </>);
}

export function BackdropSettings({
  v, set, open, photo, onPhoto, onRemovePhoto, videoQuality, setVideoQuality, compressing, onCancelCompression,
}) {
  return (
    <Section title="Fond : photo ou vidéo" open={open}>
      {compressing ? (
        <button type="button" className="midigen_btn" onClick={onCancelCompression}>Annuler la compression</button>
      ) : (
        <FilePick accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.m4v" onFiles={(files) => onPhoto(files[0])}>
          {photo ? 'Changer de fond' : 'Choisir un fichier'}
        </FilePick>
      )}
      <Segmented label="Compression des vidéos" value={videoQuality} options={[['light', 'Légère'], ['balanced', 'Équilibrée'], ['high', 'Haute']]} onChange={setVideoQuality} />
      <p className="midigen_info">
        {VIDEO_QUALITIES[videoQuality].side}p, environ {VIDEO_QUALITIES[videoQuality].perMinute} Mo par minute au plus, sans le son. À choisir avant d’importer.
      </p>
      {photo && (<>
        <Chips items={[photo]} onRemove={onRemovePhoto} />
        {photo.note && <p className="midigen_info">{photo.note}</p>}
        {photo.image.live && <p className="midigen_info">La vidéo suit la lecture et boucle si le morceau est plus long. Pour le son, utilise « + Audio ».</p>}
        <Slider label="Luminosité" value={v.photoLight} min={0.05} max={1} step={0.05} onChange={(x) => set('photoLight', x)} format={percent} />
        <Slider label="Flou" value={v.photoBlur} min={0} max={1} step={0.02} onChange={(x) => set('photoBlur', x)} format={percent} />
        <Segmented label="Cadrage" value={v.photoFit} options={[['cover', 'Remplir'], ['contain', 'Entière']]} onChange={(x) => set('photoFit', x)} />
        <Slider label="Zoom" value={v.photoZoom} min={1} max={3} step={0.01} onChange={(x) => set('photoZoom', x)} format={percent} />
        <Slider label="Décalage horizontal" value={v.photoX} min={-1} max={1} step={0.01} onChange={(x) => set('photoX', x)} format={percent} />
        <Slider label="Décalage vertical" value={v.photoY} min={-1} max={1} step={0.01} onChange={(x) => set('photoY', x)} format={percent} />
      </>)}
    </Section>
  );
}

export function ConstellationSettings({ v, set, pitchCount, onScatter, onClearLinks }) {
  return (<>
    <Section title="Étoiles" open>
      <p className="midigen_info">
        {pitchCount > 0
          ? `${pitchCount} note${pitchCount > 1 ? 's' : ''} différente${pitchCount > 1 ? 's' : ''} → ${pitchCount} étoile${pitchCount > 1 ? 's' : ''}. Glisse-les directement sur l’image.`
          : 'Charge un MIDI : une étoile par note différente.'}
      </p>
      <Slider label="Taille" value={v.size} min={0.3} max={3} step={0.05} onChange={(x) => set('size', x)} format={percent} />
      <Slider label="Finesse des branches" value={v.thin} min={0} max={1} step={0.05} onChange={(x) => set('thin', x)} format={percent} />
      <Slider label="Scintillement" value={v.twinkle} min={0} max={1} step={0.05} onChange={(x) => set('twinkle', x)} format={percent} />
      <Toggle label="Noms des notes (pas dans la vidéo)" checked={v.showNames} onChange={(x) => set('showNames', x)} />
      <button type="button" className="midigen_btn" onClick={onScatter} disabled={!pitchCount}>Redisposer au hasard</button>
    </Section>
    <Section title="Liaisons" open>
      <Segmented value={v.linkMode} options={[['near', 'Proches'], ['melody', 'Mélodie'], ['manual', 'À la main']]} onChange={(x) => set('linkMode', x)} />
      {v.linkMode === 'manual' && (<>
        <p className="midigen_info">Clique une étoile puis une autre pour les relier (ou les séparer). Reclique la dernière pour lever le crayon.</p>
        <button type="button" className="midigen_btn" onClick={onClearLinks} disabled={!v.links.length}>Effacer les liaisons</button>
      </>)}
      <Slider label="Visibilité" value={v.lineOpacity} min={0} max={1} step={0.05} onChange={(x) => set('lineOpacity', x)} format={percent} />
      <Slider label="Épaisseur" value={v.lineWidth} min={0.5} max={3} step={0.05} onChange={(x) => set('lineWidth', x)} format={percent} />
    </Section>
    <Section title="Lumière" open>
      <Slider label="Persistance" value={v.life} min={0.3} max={4} step={0.1} onChange={(x) => set('life', x)} format={seconds} />
      <Slider label="Intensité" value={v.gain} min={0.4} max={3} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Toggle label="Couleurs des pistes" checked={v.trackColors} onChange={(x) => set('trackColors', x)} />
      {!v.trackColors && <ColorField label="Couleur de la lumière" value={v.color} onChange={(x) => set('color', x)} />}
    </Section>
  </>);
}

export function GemstonesSettings({ v, set, pitchCount }) {
  return (<>
    <Section title="Pierres" open>
      <p className="midigen_info">
        {pitchCount > 0
          ? `${pitchCount} note${pitchCount > 1 ? 's' : ''} différente${pitchCount > 1 ? 's' : ''} → ${pitchCount} pierre${pitchCount > 1 ? 's' : ''}, les plus grosses pour les plus graves.`
          : 'Charge un MIDI : une pierre par note différente.'}
      </p>
      <Slider label="Espacement" value={v.gap} min={0} max={0.45} step={0.01} onChange={(x) => set('gap', x)} format={percent} />
      <Slider label="Tranche en relief" value={v.relief} min={0} max={2} step={0.05} onChange={(x) => set('relief', x)} format={percent} />
      <Slider label="Intérieur noir (sur photo ou vidéo)" value={v.shade} min={0} max={1} step={0.05} onChange={(x) => set('shade', x)} format={percent} />
      <ColorField label="Couleur du trait" value={v.stroke} onChange={(x) => set('stroke', x)} />
      <button type="button" className="midigen_btn" onClick={() => set('seed', v.seed + 1)}>Nouveau tirage</button>
    </Section>
    <Section title="Mouvement et lueur" open>
      <Slider label="Amplitude du mouvement" value={v.motion} min={0} max={2.5} step={0.05} onChange={(x) => set('motion', x)} format={percent} />
      <Slider label="Persistance" value={v.life} min={0.3} max={4} step={0.1} onChange={(x) => set('life', x)} format={seconds} />
      <Slider label="Intensité de la lueur" value={v.gain} min={0} max={2} step={0.05} onChange={(x) => set('gain', x)} format={decimal} />
      <Toggle label="Couleurs des pistes" checked={v.trackColors} onChange={(x) => set('trackColors', x)} />
      {!v.trackColors && <ColorField label="Couleur de la lueur" value={v.color} onChange={(x) => set('color', x)} />}
    </Section>
  </>);
}
