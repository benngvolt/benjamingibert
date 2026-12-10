import './SalarPrivate.scss';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import SalarMenu from './SalarMenu';
import LyricsEditor from './LyricsEditor';
import { listLyrics } from '../../lib/salarApi';

const pad = (n) => String(Math.round(n)).padStart(2, '0');

// /34L4R/lyrics : les morceaux à gauche, les paroles à droite, les commentaires dessous.
export default function SalarLyrics() {
  const navigate = useNavigate();
  const [lyrics, setLyrics] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const sheetRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const list = await listLyrics();
      setLyrics(list);
      setSelected((id) => (list.some((l) => l._id === id) ? id : list[0]?._id ?? null));
      setError('');
    } catch (err) {
      if (err.expired) navigate('/34L4R', { replace: true });
      else setError(err.message);
    }
  }, [navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [load]);

  const pick = (id) => {
    setSelected(id);
    // Sur téléphone, la liste est au-dessus des paroles : on descend les lire.
    if (window.matchMedia('(max-width: 768px)').matches) sheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const lyric = lyrics?.find((l) => l._id === selected);

  return (
    <main className="salarPrivate">
      <Helmet>
        <title>Lyrics — Salar — Benjamin Gibert</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <header className="salarPrivate_head">
        <h1 className="salarPrivate_title salarPrivate_title--small">lyrics</h1>
        <SalarMenu variant="bar" current="/34L4R/lyrics" onEdit={() => setEditing(true)} onLock={() => navigate('/34L4R')} />
      </header>

      {error && <p className="salarPrivate_error" role="alert">{error}</p>}
      {lyrics && !lyrics.length && <p className="salarPrivate_empty">Aucun morceau pour l’instant : ajoutes-en avec EDIT.</p>}

      {lyrics?.length > 0 && (
        <div className="salarLyrics">
          <ol className="salarLyrics_list">
            {lyrics.map((l) => (
              <li key={l._id}>
                <button
                  type="button"
                  className={`salarLyrics_track${l._id === selected ? ' salarLyrics_track--current' : ''}${l.text ? '' : ' salarLyrics_track--empty'}`}
                  aria-current={l._id === selected}
                  onClick={() => pick(l._id)}
                >
                  <span>{pad(l.order)}</span>
                  {l.title}
                </button>
              </li>
            ))}
          </ol>

          {lyric && (
            <article className="salarLyrics_sheet" ref={sheetRef} key={lyric._id}>
              <h2 className="salarLyrics_name">{lyric.title}</h2>
              {lyric.text
                ? <p className="salarLyrics_text">{lyric.text.replace(/^[ \t]+/gm, '')}</p>
                : <p className="salarLyrics_none">Pas de paroles</p>}
              {lyric.comments && (
                <div className="salarLyrics_comments">
                  <h3>Commentaires</h3>
                  <p>{lyric.comments}</p>
                </div>
              )}
            </article>
          )}
        </div>
      )}

      {editing && <LyricsEditor onClose={() => setEditing(false)} onChange={load} />}
    </main>
  );
}
