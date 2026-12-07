import { useCallback, useEffect, useRef, useState } from 'react';
import { MODELS } from './models';
import { hasToken, logIn, logOut, listAnimations, deleteAnimation, fileUrl } from '../../lib/midigenApi';

// Fenêtre d'enregistrement (view « save ») et bibliothèque (view « library »). Connexion demandée au besoin.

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
        <small>La vignette est l’image affichée en ce moment.</small>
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

function List({ busy, run, onOpen, onDeleted, onClose }) {
  const [items, setItems] = useState(null);

  useEffect(() => {
    run(async () => setItems(await listAnimations()));
  }, [run]);

  const open = (item) => run(async () => { if (await onOpen(item)) onClose(); }, 'Chargement…');

  const remove = (item) => {
    if (!window.confirm(`Supprimer définitivement « ${item.title} » et ses fichiers ?`)) return;
    run(async () => {
      await deleteAnimation(item._id);
      setItems((list) => list.filter((a) => a._id !== item._id));
      onDeleted(item._id);
    });
  };

  if (!items) return null;
  if (!items.length) return <p className="midigen_info">Aucun visuel enregistré pour l’instant.</p>;

  return (
    <ul className="midigen_library">
      {items.map((item) => (
        <li key={item._id}>
          <button type="button" className="midigen_library_thumb" disabled={busy} onClick={() => open(item)} aria-label={`Ouvrir ${item.title}`}>
            {item.thumbnail && <img src={fileUrl(item.thumbnail)} alt="" loading="lazy" />}
          </button>
          <strong>{item.title}</strong>
          <span>{MODELS.find((m) => m.id === item.model)?.name} · {formatDate(item.updatedAt)}{item.audio ? ' · audio' : ''}</span>
          <div>
            <button type="button" className="midigen_btn" disabled={busy} onClick={() => open(item)}>Ouvrir</button>
            <button type="button" className="midigen_btn midigen_btn--ghost" disabled={busy} onClick={() => remove(item)}>Supprimer</button>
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
      className={`midigen_dialog${logged && view === 'library' ? ' midigen_dialog--wide' : ''}`}
      aria-label={view === 'save' ? 'Enregistrer le visuel' : 'Mes visuels'}
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
    >
      <header>
        <h2>{!logged ? 'Connexion' : view === 'save' ? 'Enregistrer' : 'Mes visuels'}</h2>
        {logged && view === 'library' && (
          <button type="button" className="midigen_btn midigen_btn--ghost" onClick={() => { logOut(); setLogged(false); }}>Se déconnecter</button>
        )}
        <button type="button" className="midigen_btn midigen_btn--ghost" onClick={onClose} disabled={Boolean(busy)}>Fermer</button>
      </header>

      {!logged && <LoginForm {...props} onLogged={() => setLogged(true)} />}
      {logged && view === 'save' && <SaveForm {...props} current={current} defaultTitle={defaultTitle} onSave={onSave} />}
      {logged && view === 'library' && <List {...props} onOpen={onOpen} onDeleted={onDeleted} />}

      {busy && <p className="midigen_info" role="status">{view === 'save' && logged ? 'Envoi en cours…' : busy}</p>}
      {error && <p className="midigen_error" role="alert">{error}</p>}
    </dialog>
  );
}
