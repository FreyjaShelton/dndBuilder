import { createSyncEngine } from './driveSync';

function setup(getToken) {
	const stored = new Map([['dndBuilder.drive.connected', '1']]);
	const drive = {
		AuthError: class extends Error {},
		preloadGoogle: () => Promise.resolve(),
		getToken: jest.fn(getToken),
		signOut: jest.fn(() => Promise.resolve()),
		listFiles: jest.fn(() => Promise.resolve([])),
	};
	const library = { subscribe: () => {}, getIndex: () => ({ entries: {}, deleted: [] }), list: () => [] };
	const storage = {
		getItem: (k) => stored.get(k) ?? null,
		setItem: (k, v) => stored.set(k, v),
		removeItem: (k) => stored.delete(k),
	};
	return { drive, engine: createSyncEngine({ library, drive, getStorage: () => storage }) };
}

test('syncs on startup when the sign-in can be renewed', async () => {
	const { drive, engine } = setup(() => Promise.resolve('token'));
	await engine.init();
	expect(drive.listFiles).toHaveBeenCalledTimes(1);
	expect(engine.getState().status).toBe('idle');
});

test('asks for a sign-in only when it cannot be renewed', async () => {
	const { drive, engine } = setup(() => Promise.resolve(null));
	await engine.init();
	expect(drive.listFiles).not.toHaveBeenCalled();
	expect(engine.getState().status).toBe('needsAuth');
});

test('reports a problem, not a sign-out, when the sign-in service cannot be reached', async () => {
	const { engine } = setup(() => Promise.reject(new Error('offline')));
	await engine.init();
	expect(engine.getState()).toMatchObject({ status: 'error', error: 'offline' });
});

test('runs one pass at a time while the sign-in is being renewed', async () => {
	const { drive, engine } = setup(() => Promise.resolve('token'));
	await Promise.all([engine.syncNow(), engine.syncNow()]);
	expect(drive.listFiles).toHaveBeenCalledTimes(1);
	engine.disconnect(); // also cancels the follow-up pass the second call scheduled
});

test('stopping syncing signs this browser out', async () => {
	const { drive, engine } = setup(() => Promise.resolve('token'));
	await engine.disconnect();
	expect(drive.signOut).toHaveBeenCalled();
	expect(engine.isConnected()).toBe(false);
	expect(engine.getState().status).toBe('off');
});
