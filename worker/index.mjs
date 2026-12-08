import { handleAuth } from './auth.mjs';
import { handleContact } from './contact.mjs';

// Only /api/* reaches this Worker (see wrangler.jsonc); everything else is served as static files.
const worker = {
	fetch(request, env) {
		if (new URL(request.url).pathname === '/api/contact') return handleContact(request, env);
		return handleAuth(request, env);
	},
};

export default worker;
