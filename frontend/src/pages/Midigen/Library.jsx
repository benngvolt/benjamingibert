import { useCallback, useEffect, useRef, useState } from 'react';
import { MODELS } from './models';
import { hasToken, logIn, logOut, listAnimations, deleteAnimation, listAssemblies, deleteAssembly, fileUrl } from '../../lib/midigenApi';

// Fenêtre d'enregistrement (view « save ») et bibliothèques : visuels (« library »), visuels à ajouter à un montage
// (« add »), montages (« montages »). Connexion demandée au besoin.

const formatDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

// Le mot de passe, avec un œil pour le relire.
function PasswordField() {
  const [shown, setShown] = useState(false);
  const toggle = shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe';
  return (
    <div className="midigen_field">
      <span><label htmlFor="midigen_password">Mot de passe</label></span>
      <div className="midigen_password">
        <input
          id="midigen_password"
          type={shown ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <button type="button" onClick={() => setShown(!shown)} aria-label={toggle} title={toggle}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
            <circle cx="12" cy="12" r="2.8" />
            {shown && <path d="M4 20L20 4" />}
          </svg>
        </button>
      </div>
    </div>
  );
}

function LoginForm({ busy, run, onLogged }) {
  const submit = (e) => {
    e.preventDefault();
    const { username, password } = e.target.elements;
    run(async () => { await logIn(username.value.trim(), password.value); onLogged(); });
  };
  return (
    <form className="midigen_form" onSubmit={submit}>
      <label className="midigen_field">
        <span>Identifiant</span>
        <input type="text" name="username" autoComplete="username" required />
      </label>
      <PasswordField />
      <button type="submit" className="midigen_btn midigen_btn--primary" disabled={busy}>Se connecter</button>
    </form>
  );
}

function SaveForm({ busy, run, current, defaultTitle, onSave, onClose }) {
  const [title, setTitle] = useState(current?.title || defaultTitle);
  const save = (asNew) => run(async () => { await onSave({ title: title.trim(), asNew }); onClose(); });
  const submit = (e) => { e.preventDefault(); save(!current); };
  return (
    <form className="midigen_form" onSubmit={submit}>
      <label className="midigen_field">
        <span>Titre</span>
        <input type="text" value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} />
        <small>La vignette est l’image affichée en ce moment. Le fond photo ou vidéo n’est pas enregistré.</small>
      </label>
      <button type="submit" className="midigen_btn midigen_btn--primary" disabled={busy || !title.trim()}>
        {current ? 'Mettre à jour' : 'Enregistrer'}
      </button>
      {current && (
        <button type="button" className="midigen_btn" disabled={busy || !title.trim()} onClick={() => save(true)}>
          Enregistrer comme nouveau
        </button>
      )}
    </form>
  );
}

const modelName = (item) => MODELS.find((m) => m.id === item.model)?.name;
const clipCount = (item) => `${item.clips.length} visuel${item.clips.length > 1 ? 's' : ''}`;

// Ce que montre chaque bibliothèque, et ce qu'on peut y faire.
const VIEWS = {
  library: {
    title: 'Mes visuels', list: listAnimations, remove: deleteAnimation, action: 'Ouvrir',
    detail: (item) => `${modelName(item)} · ${formatDate(item.updatedAt)}${item.audio ? ' · audio' : ''}`,
    empty: 'Aucun visuel enregistré pour l’instant.',
    warning: (item) => `Supprimer définitivement « ${item.title} » et ses fichiers ?`,
  },
  add: {
    title: 'Ajouter un visuel', list: listAnimations, action: 'Ajouter', stays: true,
    detail: (item) => `${modelName(item)} · ${formatDate(item.updatedAt)}${item.audio ? ' · audio' : ''}`,
    empty: 'Aucun visuel enregistré. Fabrique-en un dans un modèle puis « Enregistrer » : il apparaîtra ici.',
  },
  montages: {
    title: 'Mes montages', list: listAssemblies, remove: deleteAssembly, action: 'Ouvrir',
    detail: (item) => `${clipCount(item)} · ${formatDate(item.updatedAt)}`,
    empty: 'Aucun montage enregistré pour l’instant.',
    warning: (item) => `Supprimer définitivement le montage « ${item.title} » ? Les visuels qu’il assemble sont gardés.`,
  },
};

function List({ view, busy, run, onOpen, onDeleted, onClose }) {
  const [items, setItems] = useState(null);
  const [added, setAdded] = useState({}); // combien de fois chaque visuel a été ajouté
  const { list, remove: destroy, action, detail, empty, warning, stays } = VIEWS[view];

  useEffect(() => {
    run(async () => setItems(await list()));
  }, [run, list]);

  const open = (item) => run(async () => {
    if (await onOpen(item) === false) return;
    if (stays) setAdded((n) => ({ ...n, [item._id]: (n[item._id] || 0) + 1 }));
    else onClose();
  }, 'Chargement…');

  const remove = (item) => {
    if (!window.confirm(warning(item))) return;
    run(async () => {
      await destroy(item._id);
      setItems((all) => all.filter((a) => a._id !== item._id));
      onDeleted?.(item._id);
    });
  };

  if (!items) return null;
  if (!items.length) return <p className="midigen_info">{empty}</p>;

  return (
    <ul className="midigen_library">
      {items.map((item) => (
        <li key={item._id}>
          <button type="button" className="midigen_library_thumb" disabled={busy} onClick={() => open(item)} aria-label={`${action} ${item.title}`}>
            {item.thumbnail && <img src={fileUrl(item.thumbnail)} alt="" loading="lazy" />}
          </button>
          <strong>{item.title}</strong>
          <span>{detail(item)}</span>
          <div>
            <button type="button" className="midigen_btn" disabled={busy} onClick={() => open(item)}>
              {added[item._id] ? `Ajouter (${added[item._id]})` : action}
            </button>
            {destroy && <button type="button" className="midigen_btn midigen_btn--ghost" disabled={busy} onClick={() => remove(item)}>Supprimer</button>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Library({ view, current, defaultTitle, onSave, onOpen, onDeleted, onClose }) {
  const dialogRef = useRef(null);
  const [logged, setLogged] = useState(hasToken);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // showModal place le curseur sur le premier bouton : on le met plutôt dans le premier champ.
  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
    dialogRef.current.querySelector('input')?.focus();
  }, [logged]);

  // Une action à la fois, avec son message d'attente et son erreur éventuelle.
  const run = useCallback(async (action, label = 'Un instant…') => {
    setBusy(label);
    setError('');
    try {
      await action();
    } catch (e) {
      if (e.expired) setLogged(false);
      setError(e.message);
    } finally {
      setBusy('');
    }
  }, []);

  const props = { busy: Boolean(busy), run, onClose };

  return (
    <dialog
      ref={dialogRef}
      className={`midigen_dialog${logged && view !== 'save' ? ' midigen_dialog--wide' : ''}`}
      aria-label={view === 'save' ? 'Enregistrer' : VIEWS[view].title}
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
    >
      <header>
        <h2>{!logged ? 'Connexion' : view === 'save' ? 'Enregistrer' : VIEWS[view].title}</h2>
        {logged && view !== 'save' && (
          <button type="button" className="midigen_btn midigen_btn--ghost" onClick={() => { logOut(); setLogged(false); }}>Se déconnecter</button>
        )}
        <button type="button" className="midigen_btn midigen_btn--ghost" onClick={onClose} disabled={Boolean(busy)}>Fermer</button>
      </header>

      {!logged && <LoginForm {...props} onLogged={() => setLogged(true)} />}
      {logged && view === 'save' && <SaveForm {...props} current={current} defaultTitle={defaultTitle} onSave={onSave} />}
      {logged && view !== 'save' && <List key={view} view={view} {...props} onOpen={onOpen} onDeleted={onDeleted} />}

      {busy && <p className="midigen_info" role="status">{view === 'save' && logged ? 'Envoi en cours…' : busy}</p>}
      {error && <p className="midigen_error" role="alert">{error}</p>}
    </dialog>
  );
}
