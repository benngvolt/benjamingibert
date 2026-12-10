// Accès à l'API Midigen (dossier backend/) : connexion, animations enregistrées et leurs fichiers.
// VITE_API_URL permet de viser une autre adresse ; sinon le serveur en ligne, ou celui lancé en local.
export const API_URL = import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? 'http://localhost:3009' : 'https://api111085.benjamingibert.com');

export const TOKEN_KEY = 'midigen_token';

export const hasToken = () => Boolean(localStorage.getItem(TOKEN_KEY));
export const logOut = () => localStorage.removeItem(TOKEN_KEY);

async function request(path, { method = 'GET', body, json } = {}) {
  const headers = {};
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(API_URL + path, { method, headers, body: json ? JSON.stringify(json) : body });
  } catch {
    throw new Error('Le serveur ne répond pas (ou il refuse un envoi trop lourd).');
  }
  const data = await response.json().catch(() => null);

  if (response.status === 401 && path !== '/api/users') {
    logOut();
    const error = new Error('Session expirée : reconnecte-toi.');
    error.expired = true;
    throw error;
  }
  if (!response.ok) throw new Error(data?.error || `Erreur ${response.status}`);
  return data;
}

export async function logIn(username, password) {
  const { token } = await request('/api/users', { method: 'POST', json: { username, password } });
  localStorage.setItem(TOKEN_KEY, token);
}

export const listAnimations = () => request('/api/animations');
export const deleteAnimation = (id) => request(`/api/animations/${id}`, { method: 'DELETE' });

// Sans identifiant : nouvelle animation. `body` est un FormData (champ « data » en JSON, puis les fichiers).
export const saveAnimation = (id, body) => request(id ? `/api/animations/${id}` : '/api/animations', { method: id ? 'PUT' : 'POST', body });

// Les montages : plusieurs animations dans un même cadre.
export const listAssemblies = () => request('/api/assemblies');
export const getAssembly = (id) => request(`/api/assemblies/${id}`); // avec ses animations complètes
export const deleteAssembly = (id) => request(`/api/assemblies/${id}`, { method: 'DELETE' });
export const saveAssembly = (id, body) => request(id ? `/api/assemblies/${id}` : '/api/assemblies', { method: id ? 'PUT' : 'POST', body });

export const fileUrl = (file) => API_URL + file.url;

// Rapatrie un fichier enregistré : il est ensuite traité comme un fichier choisi sur l'ordinateur.
export async function downloadFile(file) {
  const response = await fetch(fileUrl(file)).catch(() => null);
  if (!response?.ok) throw new Error(`Fichier introuvable : ${file.name}`);
  const blob = await response.blob();
  return new File([blob], file.name, { type: blob.type });
}
