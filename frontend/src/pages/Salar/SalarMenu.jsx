import { Link } from 'react-router-dom';
import { lock } from '../../lib/salarApi';

// Le menu de la partie privée : la page EPK, les paroles, l'éditeur de paroles.
// « page » : grand, au centre de /34L4R. « bar » : discret, en haut des autres pages.
export default function SalarMenu({ variant = 'page', current, onEdit, onLock }) {
  const item = (to, label) => (current === to
    ? <span className="salarMenu_item salarMenu_item--current" aria-current="page">{label}</span>
    : <Link className="salarMenu_item" to={to}>{label}</Link>);

  return (
    <nav className={`salarMenu salarMenu--${variant}`} aria-label="Salar">
      {item('/34L4R/epk', 'SALAR EPK')}
      {item('/34L4R/lyrics', 'LYRICS')}
      <button type="button" className="salarMenu_item" onClick={onEdit}>EDIT</button>
      {variant === 'bar' && <Link className="salarMenu_item salarMenu_item--quiet" to="/34L4R">MENU</Link>}
      {onLock && (
        <button type="button" className="salarMenu_item salarMenu_item--quiet" onClick={() => { lock(); onLock(); }}>
          VERROUILLER
        </button>
      )}
    </nav>
  );
}
