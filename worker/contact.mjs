// Emails a bug report from the footer's form through Resend (resend.com). The settings are Worker secrets, so neither
// the key nor the address is in the repository or the page:
//   RESEND_API_KEY  the Resend account's API key
//   CONTACT_TO      where reports go. Without a domain of your own, Resend only delivers to the address on the account
//   CONTACT_FROM    optional: a sender on a domain verified with Resend, instead of Resend's own test sender

export const MAX_MESSAGE = 5000;
const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'D&D Builder <onboarding@resend.dev>';
const MAX_FIELD = 200;
const EMAIL_SHAPE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

const reply = (status, body) => new Response(JSON.stringify(body), {
	status,
	headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

// one line of typed text, cut to a sensible length
const line = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_FIELD) : '');

// message is { from, to, subject, text, reply_to? }
async function sendWithResend(message, env) {
	const r = await fetch(RESEND_URL, {
		method: 'POST',
		// Resend refuses requests with no User-Agent, and Workers don't add one.
		headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'dnd-builder' },
		body: JSON.stringify(message),
	});
	if (!r.ok) throw new Error(`Resend error ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// deliver can be swapped out, so the dev server can print a report instead of sending it.
export async function handleContact(request, env, deliver = sendWithResend) {
	const url = new URL(request.url);
	if (request.method !== 'POST') return reply(405, { error: 'Method not allowed.' });
	// Blocks forged requests: other sites can't send this header without CORS permission, which we never give.
	if (request.headers.get('Origin') !== url.origin || request.headers.get('X-Requested-With') !== 'XmlHttpRequest') {
		return reply(403, { error: 'Forbidden.' });
	}

	const body = await request.json().catch(() => null);
	const message = typeof body?.message === 'string' ? body.message.trim() : '';
	if (!message) return reply(400, { error: 'Write a message first.' });
	if (message.length > MAX_MESSAGE) return reply(400, { error: `Keep the message under ${MAX_MESSAGE} characters.` });
	const email = line(body.email);
	if (email && !EMAIL_SHAPE.test(email)) return reply(400, { error: "That email address doesn't look right." });

	if (!env.RESEND_API_KEY || !env.CONTACT_TO) {
		return reply(500, { error: "The contact form isn't set up on the server yet." });
	}

	const text = [
		message,
		'',
		'---',
		`Name: ${line(body.name) || 'not given'}`,
		`Email: ${email || 'not given'}`,
		`Page: ${line(body.page) || 'unknown'}`,
		`Browser: ${line(request.headers.get('User-Agent')) || 'unknown'}`,
	].join('\n');
	try {
		await deliver({
			from: env.CONTACT_FROM || DEFAULT_FROM,
			to: env.CONTACT_TO,
			subject: 'D&D Builder bug report',
			text,
			...(email ? { reply_to: email } : {}),
		}, env);
	} catch (e) {
		console.error('Contact form email failed:', e.message);
		return reply(502, { error: "The message couldn't be sent. Try again later." });
	}
	return reply(200, {});
}
