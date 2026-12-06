// Briques de l'interface, communes à tous les modèles.
export const percent = (v) => Math.round(v * 100) + ' %';

export function Section({ title, open = false, children }) {
  return (
    <details className="midigen_section" open={open}>
      <summary>{title}</summary>
      <div className="midigen_fields">{children}</div>
    </details>
  );
}

export function Slider({ label, value, min, max, step, onChange, format = String }) {
  return (
    <label className="midigen_field">
      <span>{label} <b>{format(value)}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

export function Toggle({ label, checked, onChange }) {
  return (
    <label className="midigen_check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

export function Segmented({ label, value, options, onChange }) {
  return (
    <div className="midigen_field">
      {label && <span>{label}</span>}
      <div className="midigen_seg">
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

export function Select({ label, value, options, onChange }) {
  return (
    <label className="midigen_field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

export function ColorField({ label, value, onChange }) {
  return (
    <label className="midigen_color">
      {label}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function FilePick({ accept, multiple = false, onFiles, className = 'midigen_btn', children }) {
  return (
    <label className={className}>
      {children}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        className="midigen_fileInput"
        onChange={(e) => { const files = [...e.target.files]; if (files.length) onFiles(files); e.target.value = ''; }}
      />
    </label>
  );
}

export function Chips({ items, onRemove }) {
  return (
    <ul className="midigen_fileList">
      {items.map((f) => (
        <li key={f.id}>
          <span title={f.name}>{f.name}</span>
          <button type="button" onClick={() => onRemove(f.id)} aria-label={'Retirer ' + f.name}>×</button>
        </li>
      ))}
    </ul>
  );
}
