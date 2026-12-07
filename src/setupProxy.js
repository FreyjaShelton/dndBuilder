// Create React App runs this in the `npm start` dev server (it is not part of the built site). It serves the
// Worker's /api/auth endpoints locally, with the secrets read from .env.

module.exports = function setupProxy(app) {
	app.use(async (req, res, next) => {
		if (!req.url.startsWith('/api/')) return next();
		try {
			const { handleAuth } = await import('../worker/auth.mjs');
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
			const response = await handleAuth(request, {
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
