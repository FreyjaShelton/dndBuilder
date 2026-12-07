// Run with `npm run test:worker` (Node's own test runner, which has the web APIs the Worker uses).
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { handleAuth } from './auth.mjs';

const ENV = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', COOKIE_SECRET: 'x'.repeat(32) };
const ORIGIN = 'https://app.example';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const realFetch = globalThis.fetch;

afterEach(() => { globalThis.fetch = realFetch; });

const post = (path, { body, cookie, headers } = {}) => new Request(`${ORIGIN}/api/auth/${path}`, {
	method: 'POST',
	headers: { Origin: ORIGIN, 'X-Requested-With': 'XmlHttpRequest', ...(cookie ? { Cookie: cookie } : {}), ...headers },
	body: body ? JSON.stringify(body) : undefined,
});

// Stands in for Google's token endpoint; returns the form fields of each call.
function fakeGoogle(reply, status = 200) {
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push(Object.fromEntries(init.body));
		return new Response(JSON.stringify(reply), { status });
	};
	return calls;
}

async function signInCookie() {
	fakeGoogle({ access_token: 'a1', expires_in: 3600, refresh_token: 'refresh-1', scope: SCOPE });
	const r = await handleAuth(post('exchange', { body: { code: 'c' } }), ENV);
	return r.headers.get('Set-Cookie').split(';')[0];
}

test('exchanges a code and keeps the refresh token only in an encrypted HttpOnly cookie', async () => {
	const calls = fakeGoogle({ access_token: 'a1', expires_in: 3600, refresh_token: 'refresh-1', scope: SCOPE });
	const r = await handleAuth(post('exchange', { body: { code: 'c' } }), ENV);
	assert.equal(r.status, 200);
	assert.deepEqual(await r.json(), { access_token: 'a1', expires_in: 3600 });
	assert.equal(calls[0].grant_type, 'authorization_code');
	assert.equal(calls[0].redirect_uri, ORIGIN);
	const set = r.headers.get('Set-Cookie');
	assert.ok(!set.includes('refresh-1'));
	for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/auth']) assert.ok(set.includes(flag), flag);
});

test('renews an access token from the cookie', async () => {
	const cookie = await signInCookie();
	const calls = fakeGoogle({ access_token: 'a2', expires_in: 3600 });
	const r = await handleAuth(post('token', { cookie }), ENV);
	assert.deepEqual(await r.json(), { access_token: 'a2', expires_in: 3600 });
	assert.equal(calls[0].refresh_token, 'refresh-1');
	assert.ok(r.headers.get('Set-Cookie').includes(cookie));
});

test('clears the cookie when Google rejects the sign-in, but not on temporary errors', async () => {
	const cookie = await signInCookie();
	fakeGoogle({ error: 'temporarily_unavailable' }, 503);
	const temporary = await handleAuth(post('token', { cookie }), ENV);
	assert.equal(temporary.status, 502);
	assert.equal(temporary.headers.get('Set-Cookie'), null);

	fakeGoogle({ error: 'invalid_grant' }, 400);
	const revoked = await handleAuth(post('token', { cookie }), ENV);
	assert.equal(revoked.status, 401);
	assert.ok(revoked.headers.get('Set-Cookie').includes('Max-Age=0'));
});

test('rejects a missing or differently encrypted cookie without calling Google', async () => {
	const cookie = await signInCookie();
	const calls = fakeGoogle({ access_token: 'no' });
	assert.equal((await handleAuth(post('token'), ENV)).status, 401);
	assert.equal((await handleAuth(post('token', { cookie }), { ...ENV, COOKIE_SECRET: 'y'.repeat(32) })).status, 401);
	assert.equal(calls.length, 0);
});

test('blocks requests from other sites, and signs out by clearing the cookie', async () => {
	const other = await handleAuth(post('token', { headers: { Origin: 'https://evil.example' } }), ENV);
	assert.equal(other.status, 403);
	const out = await handleAuth(post('signout'), ENV);
	assert.ok(out.headers.get('Set-Cookie').includes('Max-Age=0'));
});
