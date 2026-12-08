import { sendReport } from './sendReport';

afterEach(() => { delete global.fetch; });

const answer = (ok, body) => { global.fetch = jest.fn(() => Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) })); };

test('posts the report', async () => {
	answer(true, {});
	await sendReport({ message: 'It broke' });
	expect(global.fetch.mock.calls[0][0]).toBe('/api/contact');
	expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ message: 'It broke' });
});

test('passes on what the server says went wrong', async () => {
	answer(false, { error: 'Write a message first.' });
	await expect(sendReport({ message: '' })).rejects.toThrow('Write a message first.');
});

test('explains when the server cannot be reached', async () => {
	global.fetch = () => Promise.reject(new Error('offline'));
	await expect(sendReport({ message: 'Hi' })).rejects.toThrow("Couldn't reach the server");
});
