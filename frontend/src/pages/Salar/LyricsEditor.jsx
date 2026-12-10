import { useCallback, useEffect, useRef, useState } from 'react';
import { createLyric, deleteLyric, isAdmin, listLyrics, updateLyric } from '../../lib/salarApi';
import { logIn } from '../../lib/midigenApi';

const BLANK = { order: '', title: '', text: '', comments: '' };
const toForm = (l) => ({ order: String(l.order), title: l.title, text: l.text, comments: l.comments });

// La modale d'édition : ajouter, modifier, supprimer les paroles (titre, texte, commentaires).
// Modifier demande le compte administrateur : la connexion est proposée ici si besoin.
export default function LyricsEditor({ onClose, onChange }) {
  const dialogRef = useRef(null);
  const [admin, setAdmin] = useState(isAdmin);
  const [lyrics, setLyrics] = useState([]);
  const [selected, setSelected] = useState(null); // un identifiant, ou 'new'
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    // Fermée avec le composant : pas de close() ici (il déclencherait un « close » qui refermerait la modale au rechargement à chaud).
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  const fail = useCallback((err) => {
    if (err.expired) setAdmin(false);
    setMessage(err.message);
  }, []);

  const open = useCallback((list, id) => {
    const lyric = list.find((l) => l._id === id);
    setSelected(lyric ? id : null);
    setForm(lyric ? toForm(lyric) : BLANK);
  }, []);

  const reload = useCallback(async (id) => {
    const list = await listLyrics();
    setLyrics(list);
    open(list, id ?? list[0]?._id);
    return list;
  }, [open]);

  useEffect(() => {
    if (admin) reload().catch(fail);
  }, [admin, reload, fail]);

  // Des modifications non enregistrées : le formulaire diffère du morceau tel qu'il est enregistré. Calculé à chaque
  // affichage, il ne peut pas rester « bloqué » après un enregistrement.
  const stored = lyrics.find((l) => l._id === selected);
  const dirty = selected === 'new'
    ? Boolean(form.title || form.text || form.comments)
    : Boolean(stored) && ['order', 'title', 'text', 'comments'].some((field) => form[field] !== toForm(stored)[field]);

  const leave = () => !dirty || window.confirm('Ce morceau a des modifications non enregistrées : elles seront perdues si tu continues. Continuer quand même ?');

  const choose = (id) => {
    if (!leave()) return;
    setMessage('');
    open(lyrics, id);
  };

  const startNew = () => {
    if (!leave()) return;
    const last = lyrics.reduce((max, l) => Math.max(max, l.order), 0);
    setMessage('');
    setSelected('new');
    setForm({ ...BLANK, order: String(Math.floor(last) + 1) });
  };

  const change = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
  };

  const run = async (task) => {
    setBusy(true);
    setMessage('');
    try {
      await task();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = { title: form.title.trim(), text: form.text, comments: form.comments };
      if (form.order !== '') body.order = Number(form.order);
      const saved = selected === 'new' ? await createLyric(body) : await updateLyric(selected, body);
      await reload(saved._id);
      setMessage('Enregistré.');
      onChange?.();
    });
  };

  const remove = () => {
    const title = lyrics.find((l) => l._id === selected)?.title;
    if (!window.confirm(`Supprimer « ${title} » ? Les paroles et les commentaires seront perdus.`)) return;
    run(async () => {
      await deleteLyric(selected);
      await reload();
      setMessage('Supprimé.');
      onChange?.();
    });
  };

  const close = () => { if (leave()) onClose(); };

  const connect = (e) => {
    e.preventDefault();
    const { username, password } = e.target.elements;
    run(async () => { await logIn(username.value.trim(), password.value); setAdmin(true); });
  };

  return (
    <dialog
      ref={dialogRef}
      className="salarEditor"
      aria-label="Éditer les paroles"
      onCancel={(e) => { e.preventDefault(); close(); }}
    >
      <header className="salarEditor_head">
        <h2>EDIT</h2>
        <button type="button" onClick={close}>Fermer</button>
      </header>

      {!admin ? (
        <form className="salarEditor_login" onSubmit={connect}>
          <p>Pour modifier les paroles, connecte-toi avec ton compte.</p>
          <label>Identifiant<input name="username" type="text" autoComplete="username" required /></label>
          <label>Mot de passe<input name="password" type="password" autoComplete="current-password" required /></label>
          <button type="submit" disabled={busy}>Se connecter</button>
          <p className="salarEditor_message" role="alert">{message}</p>
        </form>
      ) : (
        <div className="salarEditor_body">
          <div className="salarEditor_tracks">
            <ol>
              {lyrics.map((l) => (
                <li key={l._id}>
                  <button type="button" aria-current={l._id === selected} onClick={() => choose(l._id)}>
                    <span>{String(Math.round(l.order)).padStart(2, '0')}</span>{l.title}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className="salarEditor_new" onClick={startNew} aria-current={selected === 'new'}>+ Nouveau morceau</button>
          </div>

          {selected ? (
            <form className="salarEditor_form" onSubmit={save}>
              <div className="salarEditor_row">
                <label className="salarEditor_number">N°<input type="number" min="0" step="1" value={form.order} onChange={change('order')} /></label>
                <label className="salarEditor_grow">Titre<input type="text" value={form.title} onChange={change('title')} maxLength={200} required /></label>
              </div>
              <label>Paroles (laisser vide pour un morceau sans paroles)
                <textarea className="salarEditor_text" value={form.text} onChange={change('text')} rows={14} spellCheck={false} />
              </label>
              <label>Commentaires (affichés sous les paroles)
                <textarea value={form.comments} onChange={change('comments')} rows={5} />
              </label>
              <div className="salarEditor_actions">
                <button type="submit" disabled={busy}>Enregistrer</button>
                {selected !== 'new' && <button type="button" className="salarEditor_danger" onClick={remove} disabled={busy}>Supprimer</button>}
                <span className="salarEditor_message" role="status">{message}</span>
              </div>
            </form>
          ) : (
            <p className="salarEditor_message">{message || 'Aucun morceau : ajoutes-en un.'}</p>
          )}
        </div>
      )}
    </dialog>
  );
}
