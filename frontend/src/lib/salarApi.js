// Accès à la partie privée /34L4R : le code confidentiel, puis les paroles de l'album (API du dossier backend/).
// Lire demande le code ; écrire demande le compte administrateur (le même que Midigen).
import { API_URL, TOKEN_KEY, logOut as logOutAdmin } from './midigenApi';

const ACCESS_KEY = 'salar_access';

// Un jeton est-il encore dans sa durée de validité ? (lecture de sa date, sans le vérifier : le serveur le fait)
function alive(token) {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

const stored = (key) => {
  const token = localStorage.getItem(key);
  return token && alive(token) ? token : null;
};

// Ouvert : le code a été saisi, ou l'administrateur est connecté.
export const isUnlocked = () => Boolean(stored(ACCESS_KEY) || stored(TOKEN_KEY));
export const isAdmin = () => Boolean(stored(TOKEN_KEY));
export const lock = () => localStorage.removeItem(ACCESS_KEY);

async function request(path, { method = 'GET', json, admin = false } = {}) {
  const token = admin ? stored(TOKEN_KEY) : stored(ACCESS_KEY) || stored(TOKEN_KEY);
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(API_URL + path, { method, headers, body: json ? JSON.stringify(json) : undefined });
  } catch {
    throw new Error('Le serveur ne répond pas.');
  }
  const data = await response.json().catch(() => null);

  if (response.status === 401 && path !== '/api/lyrics/access') {
    if (admin) logOutAdmin(); else lock();
    const error = new Error(admin ? 'Session expirée : reconnecte-toi.' : 'Code requis.');
    error.expired = true;
    throw error;
  }
  if (!response.ok) throw new Error(data?.error || `Erreur ${response.status}`);
  return data;
}

export async function unlock(code) {
  const { token } = await request('/api/lyrics/access', { method: 'POST', json: { code } });
  localStorage.setItem(ACCESS_KEY, token);
}

export const listLyrics = () => request('/api/lyrics');
export const createLyric = (lyric) => request('/api/lyrics', { method: 'POST', json: lyric, admin: true });
export const updateLyric = (id, lyric) => request(`/api/lyrics/${id}`, { method: 'PUT', json: lyric, admin: true });
export const deleteLyric = (id) => request(`/api/lyrics/${id}`, { method: 'DELETE', admin: true });
