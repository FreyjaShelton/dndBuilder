import {
	canSaveNote, clearedDraft, deleteNote, draftFromNote, getDraft, noteTitle, notePreview, saveNote, sortNotes, today,
} from './sessionNotes';

describe('today', () => {
	test('is the date in the form a date field wants', () => {
		expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
		expect(today(new Date(2026, 10, 29))).toBe('2026-11-29');
	});
});

describe('the draft', () => {
	test('is read from the play state, with the text kept where the single note used to be', () => {
		expect(getDraft({ notes: 'Met the baron', noteTitle: 'Session 3', noteDate: '2026-03-01', noteId: 'n1' }))
			.toEqual({ id: 'n1', title: 'Session 3', date: '2026-03-01', text: 'Met the baron' });
		expect(getDraft({})).toEqual({ id: '', title: '', date: '', text: '' });
	});

	test('is emptied by clearedDraft and filled by draftFromNote', () => {
		expect(clearedDraft()).toEqual({ notes: '', noteTitle: '', noteDate: '', noteId: '' });
		expect(draftFromNote({ id: 'n9', title: 'T', date: '2026-02-02', text: 'body' })).toEqual({ notes: 'body', noteTitle: 'T', noteDate: '2026-02-02', noteId: 'n9' });
	});

	test('can be saved with a title or some text, not with neither', () => {
		expect(canSaveNote({ title: '', text: '  ' })).toBe(false);
		expect(canSaveNote({ title: 'Session 1', text: '' })).toBe(true);
		expect(canSaveNote({ title: '', text: 'something happened' })).toBe(true);
	});
});

describe('saveNote', () => {
	test('adds a new note with its own id', () => {
		const notes = saveNote([], { id: '', title: ' Session 1 ', date: '2026-03-01', text: 'Hello' }, 1000);
		expect(notes).toHaveLength(1);
		expect(notes[0]).toMatchObject({ title: 'Session 1', date: '2026-03-01', text: 'Hello', createdAt: 1000, updatedAt: 1000 });
		expect(notes[0].id).toBeTruthy();
	});

	test('gives every note a different id', () => {
		const first = saveNote([], { id: '', title: 'A', date: 'd', text: '' });
		const both = saveNote(first, { id: '', title: 'B', date: 'd', text: '' });
		expect(new Set(both.map((n) => n.id)).size).toBe(2);
	});

	test('uses today when the draft has no date', () => {
		expect(saveNote([], { id: '', title: 'A', date: '', text: '' }, 1, '2026-05-05')[0].date).toBe('2026-05-05');
	});

	test('updates the note being edited, keeping when it was first made, and adds no new one', () => {
		const [first] = saveNote(undefined, { id: '', title: 'Old', date: '2026-03-01', text: 'one' }, 1000);
		const updated = saveNote([first], { id: first.id, title: 'New', date: '2026-03-02', text: 'two' }, 2000);
		expect(updated).toEqual([{ id: first.id, title: 'New', date: '2026-03-02', text: 'two', createdAt: 1000, updatedAt: 2000 }]);
	});

	test('adds a new note when the one being edited has been deleted', () => {
		expect(saveNote([], { id: 'gone', title: 'A', date: 'd', text: '' })).toHaveLength(1);
	});

	test('does not change the list it was given', () => {
		const list = [{ id: 'a', title: 'A', date: 'd', text: '', createdAt: 1, updatedAt: 1 }];
		saveNote(list, { id: 'a', title: 'B', date: 'd', text: '' });
		expect(list[0].title).toBe('A');
	});
});

describe('deleteNote', () => {
	test('removes one note and leaves the rest', () => {
		expect(deleteNote([{ id: 'a' }, { id: 'b' }], 'a')).toEqual([{ id: 'b' }]);
		expect(deleteNote(undefined, 'a')).toEqual([]);
	});
});

describe('sortNotes', () => {
	test('puts the newest session first, and the latest saved first within a day', () => {
		const notes = [
			{ id: 'a', date: '2026-03-01', updatedAt: 1 },
			{ id: 'b', date: '2026-03-08', updatedAt: 1 },
			{ id: 'c', date: '2026-03-01', updatedAt: 5 },
		];
		expect(sortNotes(notes).map((n) => n.id)).toEqual(['b', 'c', 'a']);
		expect(sortNotes(undefined)).toEqual([]);
	});
});

describe('noteTitle and notePreview', () => {
	test('name an untitled note', () => {
		expect(noteTitle({ title: '  ' })).toBe('Untitled note');
		expect(noteTitle({ title: 'Session 4' })).toBe('Session 4');
	});

	test('show the first line with text, cut short', () => {
		expect(notePreview({ text: '\n\n  The party arrived.\nThen it rained.' })).toBe('The party arrived.');
		expect(notePreview({ text: 'x'.repeat(100) }, 10)).toBe('xxxxxxxxx…');
		expect(notePreview({ text: '' })).toBe('');
	});
});
