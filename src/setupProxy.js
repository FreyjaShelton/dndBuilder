// Create React App runs this in the `npm start` dev server (it is not part of the built site). It serves the
// Worker's /api endpoints locally, with the secrets read from .env. A bug report is really emailed only when .env has
// both RESEND_API_KEY and CONTACT_TO; otherwise it is printed in the dev server's output.

module.exports = function setupProxy(app) {
	app.use(async (req, res, next) => {
		if (!req.url.startsWith('/api/')) return next();
		try {
			const { handleAuth } = await import('../worker/auth.mjs');
			const { handleContact } = await import('../worker/contact.mjs');
			const chunks = [];
			for await (const chunk of req) chunks.push(chunk);
			const headers = new Headers();
			for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
			const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
			const request = new Request(`${req.protocol}://${req.headers.host}${req.url}`, {
				method: req.method,
				headers,
				body: hasBody ? Buffer.concat(chunks) : undefined,
			});
			const { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM } = process.env;
			const print = async (message) => console.log('Bug report (not sent, no Resend settings in .env):', message);
			const response = req.url === '/api/contact'
				? await (RESEND_API_KEY && CONTACT_TO
					? handleContact(request, { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM })
					: handleContact(request, { RESEND_API_KEY: 'none', CONTACT_TO: 'owner@example.com' }, print))
				: await handleAuth(request, {
					GOOGLE_CLIENT_ID: process.env.REACT_APP_GOOGLE_CLIENT_ID,
					GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
					COOKIE_SECRET: process.env.COOKIE_SECRET,
				});
			res.statusCode = response.status;
			response.headers.forEach((value, key) => res.setHeader(key, value));
			res.end(await response.text());
		} catch (e) {
			next(e);
		}
	});
};
