// Run with `npm run test:worker`.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact, MAX_MESSAGE } from './contact.mjs';

const ORIGIN = 'https://app.example';

const post = (body, headers = {}) => new Request(`${ORIGIN}/api/contact`, {
	method: 'POST',
	headers: { Origin: ORIGIN, 'X-Requested-With': 'XmlHttpRequest', ...headers },
	body: JSON.stringify(body),
});

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

// Stands in for Resend; returns what was sent to it.
function setup(status = 200) {
	const sent = [];
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push({ url, headers: init.headers });
		sent.push(JSON.parse(init.body));
		return new Response('{}', { status });
	};
	return { sent, calls, env: { RESEND_API_KEY: 'key', CONTACT_TO: 'owner@example.com' } };
}

test('emails the report to the owner, with the reporter as reply-to', async () => {
	const { sent, calls, env } = setup();
	const r = await handleContact(post({ message: ' It broke ', name: 'Ann\nBcc: x', email: 'ann@example.com', page: '#/sheet' }), env);
	assert.equal(r.status, 200);
	assert.equal(calls[0].url, 'https://api.resend.com/emails');
	assert.equal(calls[0].headers.Authorization, 'Bearer key');
	assert.ok(calls[0].headers['User-Agent']);
	assert.equal(sent[0].to, 'owner@example.com');
	assert.equal(sent[0].from, 'D&D Builder <onboarding@resend.dev>');
	assert.equal(sent[0].reply_to, 'ann@example.com');
	assert.ok(sent[0].text.startsWith('It broke\n'));
	assert.ok(sent[0].text.includes('Name: Ann Bcc: x'));
	assert.ok(sent[0].text.includes('Page: #/sheet'));
});

test('needs no name or email address', async () => {
	const { sent, env } = setup();
	assert.equal((await handleContact(post({ message: 'Hi' }), env)).status, 200);
	assert.equal('reply_to' in sent[0], false);
});

test('rejects empty, oversized and badly addressed reports, and other sites', async () => {
	const { sent, env } = setup();
	assert.equal((await handleContact(post({ message: '  ' }), env)).status, 400);
	assert.equal((await handleContact(post({ message: 'a'.repeat(MAX_MESSAGE + 1) }), env)).status, 400);
	assert.equal((await handleContact(post({ message: 'Hi', email: 'nope' }), env)).status, 400);
	assert.equal((await handleContact(post({ message: 'Hi' }, { Origin: 'https://evil.example' }), env)).status, 403);
	assert.equal(sent.length, 0);
});

test('says when it is not set up or the email fails', async () => {
	assert.equal((await handleContact(post({ message: 'Hi' }), {})).status, 500);
	const { env } = setup(403);
	assert.equal((await handleContact(post({ message: 'Hi' }), env)).status, 502);
});
