import './SalarPrivate.scss';
import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import SalarMenu from './SalarMenu';
import LyricsEditor from './LyricsEditor';
import { isUnlocked, unlock } from '../../lib/salarApi';

// /34L4R : le code confidentiel, puis le menu.
export default function SalarAccess() {
  const [unlocked, setUnlocked] = useState(isUnlocked);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const code = e.target.elements.code.value;
    setBusy(true);
    setError('');
    try {
      await unlock(code);
      setUnlocked(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="salarPrivate salarPrivate--center">
      <Helmet>
        <title>Salar — Benjamin Gibert</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <h1 className="salarPrivate_title">salar</h1>

      {unlocked ? (
        <>
          <SalarMenu onEdit={() => setEditing(true)} onLock={() => setUnlocked(false)} />
          {editing && <LyricsEditor onClose={() => setEditing(false)} />}
        </>
      ) : (
        <form className="salarPrivate_code" onSubmit={submit}>
          <label htmlFor="salar_code">Code confidentiel</label>
          <input
            id="salar_code"
            name="code"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
          />
          <button type="submit" disabled={busy}>Entrer</button>
          <p className="salarPrivate_error" role="alert">{error}</p>
        </form>
      )}
    </main>
  );
}
