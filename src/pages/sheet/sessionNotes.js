// Session notes on the interactive sheet's Notes tab. Saved notes are kept on the character (info.sessionNotes), next to its backstory,
// so they survive the sheet starting fresh, follow the character to Google Drive and are in its exported file. The note being written
// (the draft) lives in the sheet's play state until it is saved: play.notes is its text, play.noteTitle its title, play.noteDate its
// date and play.noteId the saved note it is an edit of ('' for a new one).
//   a saved note   { id, title, date: 'YYYY-MM-DD', text, createdAt, updatedAt }

let counter = 0;
const newNoteId = () => `n${Date.now().toString(36)}${(counter++).toString(36)}`;

// Today's date as the date field wants it, in the player's own time zone.
export function today(now = new Date()) {
	const pad = (n) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The note being written, from the play state.
export const getDraft = (play) => ({ id: play.noteId || '', title: play.noteTitle || '', date: play.noteDate || '', text: play.notes || '' });

// The play state of an empty draft (also what is left after saving).
export const clearedDraft = () => ({ notes: '', noteTitle: '', noteDate: '', noteId: '' });

// The play state that opens a saved note for editing.
export const draftFromNote = (note) => ({ notes: note.text, noteTitle: note.title, noteDate: note.date, noteId: note.id });

// Is there anything to save? A note needs a title or some text.
export const canSaveNote = (draft) => draft.text.trim() !== '' || draft.title.trim() !== '';

export const noteTitle = (note) => note.title.trim() || 'Untitled note';

// The first line of a note, cut short: "The party reached the harbor and..."
export function notePreview(note, max = 80) {
	const line = String(note.text || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
	return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

// The notes with the newest session first; notes from the same day with the most recently saved first.
export function sortNotes(notes) {
	return [...(notes || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.updatedAt || 0) - (a.updatedAt || 0));
}

// The notes with the draft saved: a new note, or an update of the saved note it is an edit of.
export function saveNote(notes, draft, now = Date.now(), date = today()) {
	const list = notes || [];
	const fields = { title: draft.title.trim(), date: draft.date || date, text: draft.text, updatedAt: now };
	if (draft.id && list.some((n) => n.id === draft.id)) return list.map((n) => (n.id === draft.id ? { ...n, ...fields } : n));
	return [...list, { id: newNoteId(), ...fields, createdAt: now }];
}

export const deleteNote = (notes, id) => (notes || []).filter((n) => n.id !== id);
