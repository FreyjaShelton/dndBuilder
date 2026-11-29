import * as React from 'react';
import {
	Box, Button, IconButton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import {
	canSaveNote, clearedDraft, deleteNote, draftFromNote, getDraft, noteTitle, notePreview, saveNote, sortNotes, today,
} from './sessionNotes';

// The session notes: write one, save it, and keep a table of every saved note to open again and edit. Saved notes are kept on the
// character (info.sessionNotes) and show up with its backstory.
export default function NotesTab({ character, play, setPlay, updateInfo }) {
	const { background, info } = character;
	const notes = sortNotes(info.sessionNotes);
	const draft = getDraft(play);
	const editing = notes.find((n) => n.id === draft.id);
	const details = [
		['Personality traits', background.personalityTraits],
		['Ideals', background.ideals],
		['Bonds', background.bonds],
		['Flaws', background.flaws],
		['Backstory', info.backstory],
		['Appearance', ['age', 'height', 'weight', 'eyes', 'skin', 'hair'].filter((k) => info[k]).map((k) => `${k}: ${info[k]}`).join(', ')],
	].filter(([, v]) => v);

	const save = () => {
		if (!canSaveNote(draft)) return;
		updateInfo({ sessionNotes: saveNote(info.sessionNotes, draft) });
		setPlay(clearedDraft());
	};
	const remove = (note) => {
		if (!window.confirm(`Delete the note "${noteTitle(note)}"? This can't be undone.`)) return;
		updateInfo({ sessionNotes: deleteNote(info.sessionNotes, note.id) });
		if (note.id === draft.id) setPlay(clearedDraft());
	};

	return (
		<Box>
			<Typography variant="subtitle2" sx={{ color: 'primary.main', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 1 }}>
				{editing ? 'Editing a session note' : 'New session note'}
			</Typography>
			<Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, marginBottom: 1.5 }}>
				<TextField
					size="small"
					label="Title"
					value={draft.title}
					onChange={(e) => setPlay({ noteTitle: e.target.value })}
					sx={{ flex: '1 1 220px' }}
				/>
				<TextField
					size="small"
					type="date"
					label="Date"
					value={draft.date || today()}
					onChange={(e) => setPlay({ noteDate: e.target.value })}
					slotProps={{ inputLabel: { shrink: true } }}
					sx={{ width: 170 }}
				/>
			</Box>
			<TextField
				label="Note"
				multiline
				minRows={6}
				fullWidth
				value={draft.text}
				onChange={(e) => setPlay({ notes: e.target.value })}
			/>
			<Box sx={{ display: 'flex', gap: 1, marginTop: 1.5 }}>
				<Button variant="contained" disabled={!canSaveNote(draft)} onClick={save}>{editing ? 'Save changes' : 'Save note'}</Button>
				{(editing || canSaveNote(draft)) && (
					<Button onClick={() => setPlay(clearedDraft())}>{editing ? 'Cancel editing' : 'Clear'}</Button>
				)}
			</Box>

			<Typography variant="subtitle2" sx={{ color: 'primary.main', textTransform: 'uppercase', letterSpacing: 1, marginTop: 3, marginBottom: 0.5 }}>
				Saved notes
			</Typography>
			{notes.length === 0 ? (
				<Typography variant="body2" sx={{ color: 'text.secondary' }}>No saved notes yet. Write one above and press Save note.</Typography>
			) : (
				<Table size="small" data-testid="saved-notes" sx={{ '& .MuiTableCell-root': { paddingX: { xs: 0.5, sm: 2 } } }}>
					<TableHead>
						<TableRow>
							<TableCell sx={{ width: { xs: 92, sm: 110 } }}>Date</TableCell>
							<TableCell>Note</TableCell>
							<TableCell sx={{ width: 88, padding: 0 }} />
						</TableRow>
					</TableHead>
					<TableBody>
						{notes.map((n) => (
							<TableRow
								key={n.id}
								hover
								selected={n.id === draft.id}
								onClick={() => setPlay(draftFromNote(n))}
								sx={{ cursor: 'pointer' }}
							>
								<TableCell sx={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}>{n.date}</TableCell>
								<TableCell>
									<Typography variant="body2" sx={{ fontWeight: 600 }}>{noteTitle(n)}</Typography>
									<Typography variant="caption" sx={{ color: 'text.secondary' }}>{notePreview(n)}</Typography>
								</TableCell>
								<TableCell sx={{ padding: 0, whiteSpace: 'nowrap', verticalAlign: 'top' }}>
									<IconButton size="small" aria-label={`Edit ${noteTitle(n)}`} onClick={(e) => { e.stopPropagation(); setPlay(draftFromNote(n)); }}><EditIcon fontSize="small" /></IconButton>
									<IconButton size="small" aria-label={`Delete ${noteTitle(n)}`} onClick={(e) => { e.stopPropagation(); remove(n); }}><DeleteIcon fontSize="small" /></IconButton>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}

			{details.map(([title, text]) => (
				<Box key={title} sx={{ marginTop: 2 }}>
					<Typography variant="subtitle2" sx={{ color: 'text.secondary' }}>{title}</Typography>
					<Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{text}</Typography>
				</Box>
			))}
		</Box>
	);
}
