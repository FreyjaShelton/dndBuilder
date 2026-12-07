import { handleAuth } from './auth.mjs';

// Only /api/* reaches this Worker (see wrangler.jsonc); everything else is served as static files.
const worker = {
	fetch(request, env) {
		return handleAuth(request, env);
	},
};

export default worker;
