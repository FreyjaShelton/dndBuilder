// Google Drive access: Google Identity Services for sign-in and the Drive REST API for files. Same approach as
// the budget app: the OAuth Client ID is baked in at build time (REACT_APP_GOOGLE_CLIENT_ID in .env), and files
// live in the hidden per-app folder (drive.appdata scope), so the app can't see or touch anything else in the
// user's Drive. Sign-in uses the code flow: the Worker (worker/auth.mjs) keeps the long-lived refresh token in
// an HttpOnly cookie and hands out one-hour access tokens, which are only held in memory here. Drive requests
// go straight from the browser to Google, and nothing is stored on a server.
//
// Each character is one file, "<name> (dndBuilder).json". The character's id is kept in the file's
// appProperties so a rename on one device updates the same file instead of making a copy.

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const OLD_TOKEN_KEY = 'dndBuilder.gdriveToken'; // earlier versions kept the access token in storage
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
export const FILE_SUFFIX = ' (dndBuilder).json';

export const getClientId = () => process.env.REACT_APP_GOOGLE_CLIENT_ID || '';

export class AuthError extends Error {}

let gisPromise = null;

// Load Google's sign-in script ahead of time so the sign-in popup opens straight from a click.
export function preloadGoogle() {
	if (window.google?.accounts?.oauth2) return Promise.resolve();
	if (!gisPromise) {
		gisPromise = new Promise((resolve, reject) => {
			const script = document.createElement('script');
			script.src = GIS_SRC;
			script.async = true;
			script.onload = () => resolve();
			script.onerror = () => { gisPromise = null; reject(new Error("Couldn't load Google sign-in. Check your connection.")); };
			document.head.appendChild(script);
		});
	}
	return gisPromise;
}

try { window.localStorage.removeItem(OLD_TOKEN_KEY); } catch (e) { /* storage unavailable */ }

let cached = null; // { token, exp }
let refreshing = null;
let generation = 0; // bumped on sign-in and sign-out, so a slower renewal started earlier can't undo them

async function authRequest(path, body) {
	try {
		const res = await fetch(`/api/auth/${path}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XmlHttpRequest' },
			body: body ? JSON.stringify(body) : undefined,
		});
		// Not JSON means something else answered, e.g. a login page in front of the site.
		return { status: res.status, data: await res.json() };
	} catch (e) {
		throw new Error("Couldn't reach the sign-in service. Check your connection, or reload the page.");
	}
}

function remember(data) {
	cached = { token: data.access_token, exp: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
	return cached.token;
}

async function renew() {
	const started = generation;
	const { status, data } = await authRequest('token');
	if (started !== generation) return cached?.token ?? null;
	if (status === 401) return null;
	if (status !== 200 || !data.access_token) throw new Error(data.error || `Google sign-in error ${status}.`);
	return remember(data);
}

// A valid access token, renewed without a popup if needed. null means the user has to sign in; throws if that
// couldn't be determined (e.g. offline).
export function getToken() {
	if (cached && cached.exp > Date.now() + 60000) return Promise.resolve(cached.token);
	if (!refreshing) {
		const request = renew().finally(() => { if (refreshing === request) refreshing = null; });
		refreshing = request;
	}
	return refreshing;
}

// Forget the access token (e.g. Drive rejected it). The next getToken() fetches a new one.
export function clearToken() {
	cached = null;
}

// Forget this browser's Google sign-in.
export async function signOut() {
	generation += 1;
	refreshing = null;
	clearToken();
	const { status, data } = await authRequest('signout');
	if (status !== 200) throw new Error(data.error || `Google sign-out error ${status}.`);
}

// Opens Google's sign-in window, so it must only be called from a click (the sign-in button in the sync window).
export async function signIn() {
	await preloadGoogle();
	if (!getClientId()) throw new Error('Google Drive is not set up for this site (no Client ID).');
	const code = await new Promise((resolve, reject) => {
		const client = window.google.accounts.oauth2.initCodeClient({
			client_id: getClientId(),
			scope: SCOPE,
			ux_mode: 'popup',
			callback: (resp) => {
				if (resp.error || !resp.code) reject(new Error(resp.error_description || resp.error || 'Google sign-in failed.'));
				else resolve(resp.code);
			},
			error_callback: (err) => reject(new Error(
				err?.type === 'popup_closed' ? 'The Google sign-in window was closed.'
					: err?.type === 'popup_failed_to_open' ? 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.'
						: err?.message || 'Google sign-in failed.',
			)),
		});
		client.requestCode();
	});
	const { status, data } = await authRequest('exchange', { code });
	if (status !== 200 || !data.access_token) throw new Error(data.error || `Google sign-in error ${status}.`);
	generation += 1;
	refreshing = null;
	return remember(data);
}

async function api(url, init = {}) {
	const token = await getToken();
	if (!token) throw new AuthError('Google sign-in expired.');
	const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
	if (res.status === 401) {
		clearToken();
		throw new AuthError('Google sign-in expired.');
	}
	if (!res.ok) {
		let detail = '';
		try { detail = (await res.json()).error?.message || ''; } catch (e) { /* not json */ }
		const error = new Error(`Google Drive error (${res.status}). ${detail}`.trim());
		error.status = res.status;
		throw error;
	}
	return res;
}

// Every character file in the app folder: { id, name, version, modifiedTime, appProperties }.
export async function listFiles() {
	const files = [];
	let pageToken = '';
	do {
		const params = new URLSearchParams({
			spaces: 'appDataFolder',
			q: 'trashed=false',
			fields: 'nextPageToken,files(id,name,version,modifiedTime,appProperties)',
			pageSize: '100',
		});
		if (pageToken) params.set('pageToken', pageToken);
		const body = await (await api(`${API}?${params}`)).json();
		files.push(...(body.files || []).filter((f) => f.name.endsWith(FILE_SUFFIX)));
		pageToken = body.nextPageToken || '';
	} while (pageToken);
	return files;
}

// The file with this exact name in the app folder (the custom item library has a file of its own), or null.
export async function findFileByName(name) {
	const params = new URLSearchParams({
		spaces: 'appDataFolder',
		q: `trashed=false and name='${name}'`, // only ever called with our own fixed file name, which has no quotes in it
		fields: 'files(id,name,version,modifiedTime,appProperties)',
		pageSize: '10',
	});
	const body = await (await api(`${API}?${params}`)).json();
	return (body.files || [])[0] || null;
}

export async function downloadFile(id) {
	return (await api(`${API}/${id}?alt=media`)).json();
}

// Creates the file, or updates it when `id` is given. Returns { id, version }.
export async function writeFile({ id, name, appProperties, content }) {
	const boundary = `dndbuilder${Date.now()}${Math.floor(Math.random() * 1e6)}`;
	const metadata = { name, mimeType: 'application/json', appProperties, ...(id ? {} : { parents: ['appDataFolder'] }) };
	const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
		+ `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(content)}\r\n--${boundary}--`;
	const res = await api(`${id ? `${UPLOAD}/${id}` : UPLOAD}?uploadType=multipart&fields=id,version`, {
		method: id ? 'PATCH' : 'POST',
		headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
		body,
	});
	return res.json();
}

// Whether a file is still in Drive. Used before treating a file missing from the listing as deleted, because the
// listing can lag a moment behind recent writes.
export async function fileExists(id) {
	try {
		const body = await (await api(`${API}/${id}?fields=id,trashed`)).json();
		return !body.trashed;
	} catch (e) {
		if (e.status === 404) return false;
		throw e;
	}
}

export async function deleteFile(id) {
	try {
		await api(`${API}/${id}`, { method: 'DELETE' });
	} catch (e) {
		if (e.status !== 404) throw e; // already gone
	}
}

// The custom item library is one file next to the characters. Its name does not end with FILE_SUFFIX, so it is never mistaken for one.
export const ITEMS_FILE = 'Custom items (dndBuilder-items).json';

export const fileNameFor = (name) => `${(name || 'Unnamed character').replace(/[\\/:*?"<>|]/g, '-').trim()}${FILE_SUFFIX}`;
