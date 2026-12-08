import * as React from 'react';
import {
	Alert, Box, Button, Chip, CircularProgress, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, List,
	ListItem, ListItemButton, ListItemText, Paper, Tooltip, Typography,
} from '@mui/material';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import SyncProblemIcon from '@mui/icons-material/SyncProblem';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import UploadIcon from '@mui/icons-material/Upload';
import { useCharacter } from '../context/CharacterContext';
import { getClientId, preloadGoogle } from '../utils/googleDrive';
import { library, syncEngine, useLibrary, useSyncState } from '../utils/cloud';
import { characterFileData, characterFileName, parseCharacterFile } from '../utils/characterFile';

export function timeAgo(ts) {
	if (!ts) return 'never';
	const s = Math.round((Date.now() - ts) / 1000);
	if (s < 45) return 'just now';
	if (s < 3600) return `${Math.round(s / 60)} min ago`;
	if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
	return new Date(ts).toLocaleString();
}

// What this app asks Google for and keeps, in plain words (see utils/googleDrive.js).
function GoogleDataNote() {
	const [open, setOpen] = React.useState(false);
	return (
		<Box sx={{ marginTop: 1 }} data-testid="google-data-note">
			<Button size="small" variant="outlined" color="inherit" startIcon={<InfoOutlinedIcon />} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
				{open ? 'Hide Google data details' : 'About your Google data'}
			</Button>
			<Collapse in={open} unmountOnExit>
				<Box component="ul" sx={{ margin: 0, paddingLeft: 3, fontSize: '0.875rem', color: 'text.secondary' }}>
					<li>This app asks Google for one permission: access to its own hidden app-data folder in your Drive (the <code>drive.appdata</code> scope). It cannot see, open or change any other file in your Drive.</li>
					<li>It never asks for your name, email address or contacts.</li>
					<li>What is stored there: one file per character and one file for your custom items. You won&apos;t see them in Drive&apos;s file list.</li>
					<li>Your characters are only ever sent between this browser and your Google Drive. No server of the app&apos;s own receives them.</li>
					<li>To keep you signed in, this browser holds Google&apos;s long-lasting sign-in in an encrypted cookie that page scripts can&apos;t read. The site&apos;s sign-in service uses it to get temporary access tokens; your characters never pass through that service. &quot;Stop syncing on this device&quot; removes the sign-in from this browser; it does not remove anything from Drive or change what Google has allowed.</li>
					<li>To withdraw the permission, go to your Google Account &rarr; Security &rarr; Your connections to third-party apps and services. To delete the stored files, go to Google Drive &rarr; Settings &rarr; Manage apps and choose &quot;Delete hidden app data&quot;.</li>
				</Box>
			</Collapse>
		</Box>
	);
}

function SyncPanel({ sync, configured }) {
	const [busy, setBusy] = React.useState(false);
	const connected = syncEngine.isConnected();

	const signIn = async () => {
		setBusy(true);
		try { await syncEngine.connect(); } finally { setBusy(false); }
	};

	if (!configured) {
		return (
			<Alert severity="info">
				Google Drive sync isn&apos;t set up for this site (it needs a Google OAuth Client ID). Characters are still saved on this device.
			</Alert>
		);
	}

	if (!connected) {
		return (
			<Paper variant="outlined" sx={{ padding: 2 }}>
				<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Keep your characters in Google Drive</Typography>
				<Typography variant="body2" color="text.secondary" sx={{ marginTop: 0.5, marginBottom: 1.5 }}>
					Sign in with Google once and each character saves to your Drive automatically once you reach the Finalize step. Your custom items sync too, as soon as you change them. Sign in the same way on any other device and they&apos;re all there.
					The app can only see its own hidden folder, not the rest of your Drive.
				</Typography>
				<Button variant="contained" onClick={signIn} disabled={busy} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}>
					Sign in with Google
				</Button>
				{sync.error && <Alert severity="error" sx={{ marginTop: 1.5 }}>{sync.error}</Alert>}
				<GoogleDataNote />
			</Paper>
		);
	}

	return (
		<Paper variant="outlined" sx={{ padding: 2 }}>
			<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
				{sync.status === 'syncing' ? 'Syncing with Google Drive…'
					: sync.status === 'needsAuth' ? 'Google Drive is paused'
						: sync.status === 'error' ? 'Google Drive sync hit a problem'
							: 'Synced with Google Drive'}
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ marginTop: 0.5 }}>
				{sync.status === 'needsAuth'
					? 'Google needs you to sign in again. Your characters are saved on this device and will upload as soon as you do.'
					: `Last synced ${timeAgo(sync.lastSyncAt)}. A character uploads when you reach the Finalize step, and again if you change it and finalize again. Changes on the interactive sheet upload 20 seconds after your last change.`}
			</Typography>
			{/* the main button sits where "Sign in with Google" sits when signed out: under the text */}
			<Box sx={{ marginTop: 1.5 }}>
				{sync.status === 'needsAuth' ? (
					<Button variant="contained" onClick={signIn} disabled={busy} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}>Sign in with Google</Button>
				) : (
					<Button
						variant="contained"
						onClick={() => syncEngine.syncNow()}
						disabled={sync.status === 'syncing'}
						startIcon={sync.status === 'syncing' ? <CircularProgress size={16} color="inherit" /> : undefined}
					>
						Sync now
					</Button>
				)}
			</Box>
			{sync.error && <Alert severity={sync.status === 'error' ? 'error' : 'warning'} sx={{ marginTop: 1.5 }}>{sync.error}</Alert>}
			<Box sx={{ marginTop: 1 }}>
				<Button
					size="small"
					variant="outlined"
					color="inherit"
					startIcon={<CloudOffOutlinedIcon />}
					onClick={() => { if (window.confirm('Stop syncing on this device? Your characters stay here and in Google Drive.')) syncEngine.disconnect(); }}
				>
					Stop syncing on this device
				</Button>
			</Box>
			<GoogleDataNote />
		</Paper>
				);
				}

// The Characters button: shows whether Google Drive is connected and opens the list of characters, which can be
// opened, deleted, started fresh, imported from a file or exported to one, along with the Google sign-in.
export default function CharacterLibrary({ compact = false }) {
	const [open, setOpen] = React.useState(false);
	const sync = useSyncState();
	const { characters, activeId } = useLibrary();
	const { openCharacter, newCharacter, deleteCharacter, importCharacter } = useCharacter();
	const fileInput = React.useRef(null);
	const configured = !!getClientId();
	const connected = syncEngine.isConnected();

	React.useEffect(() => {
		if (configured) preloadGoogle().catch(() => {});
	}, [configured]);

	const icon = !connected ? <CloudOffIcon />
		: sync.status === 'syncing' ? <CircularProgress size={18} />
			: sync.status === 'needsAuth' || sync.status === 'error' ? <SyncProblemIcon color="warning" />
				: <CloudDoneIcon color="success" />;
	const tip = !connected ? 'Characters (not synced to Google Drive)'
		: sync.status === 'needsAuth' ? 'Characters: sign in to Google to keep syncing'
			: sync.status === 'error' ? `Characters: ${sync.error}`
				: 'Characters (synced with Google Drive)';

	const pick = (id) => { openCharacter(id); setOpen(false); };
	const start = () => { newCharacter(); setOpen(false); window.location.hash = '#/edition'; };
	const remove = (c) => {
		const where = connected ? ' It will also be deleted from your Google Drive.' : '';
		if (window.confirm(`Delete "${c.name}"?${where} This can't be undone.`)) deleteCharacter(c.id);
	};

	// one character from the list, with its interactive sheet state
	const exportCharacter = (id) => {
		const record = library.getRecord(id);
		if (!record?.character) return;
		const data = characterFileData(record);
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
		a.download = characterFileName(data.character);
		a.click();
		URL.revokeObjectURL(a.href);
	};
	// the file becomes a new character, which is then opened
	const importFile = (file) => {
		const reader = new FileReader();
		reader.onload = () => {
			try {
				importCharacter(parseCharacterFile(reader.result));
				setOpen(false);
			} catch (e) {
				window.alert('That file is not a saved dndBuilder character.');
			}
		};
		reader.readAsText(file);
	};

	const statusOf = (c) => {
		if (!connected) return 'Only on this device';
		if (!c.finalized && !c.driveId) return 'Draft · syncs when you reach Finalize';
		if (c.dirty && !c.ready) return 'Edited · syncs when you finalize again';
		return c.dirty ? 'Waiting to sync' : 'In Google Drive';
	};

	return (
		<>
			<Tooltip title={tip}>
				<Button
					startIcon={icon}
					onClick={() => { setOpen(true); syncEngine.syncIfReady(); }}
					aria-label="Characters"
					sx={compact ? {
						minWidth: { xs: 40, sm: 64 },
						paddingX: { xs: 1, sm: 1.5 },
						'& .MuiButton-startIcon': { marginRight: { xs: 0, sm: '8px' }, marginLeft: { xs: 0, sm: '-4px' } },
					} : undefined}
				>
					<Box component="span" sx={{ display: compact ? { xs: 'none', sm: 'inline' } : 'inline' }}>Characters</Box>
				</Button>
			</Tooltip>

			<Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
				<DialogTitle>Your characters</DialogTitle>
				<DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
					<SyncPanel sync={sync} configured={configured} />

					{characters.length === 0 ? (
						<Typography color="text.secondary">
							No saved characters on this device yet.{connected ? ' Anything saved to your Google Drive will appear here after it syncs.' : ''}
						</Typography>
					) : (
						<List disablePadding>
							{characters.map((c) => (
								<ListItem
									key={c.id}
									disablePadding
									secondaryAction={(
										<>
											<Tooltip title="Export to a file">
												<IconButton aria-label={`Export ${c.name}`} onClick={() => exportCharacter(c.id)}><DownloadIcon /></IconButton>
											</Tooltip>
											<Tooltip title="Delete">
												<IconButton edge="end" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><DeleteOutlineIcon /></IconButton>
											</Tooltip>
										</>
									)}
									// room for both buttons, so a long name never runs under them
									sx={{ '& > .MuiListItemButton-root': { paddingRight: '96px' } }}
								>
									<ListItemButton onClick={() => pick(c.id)} selected={c.id === activeId}>
										<ListItemText
											primary={(
												<Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
													{c.name}
													{c.id === activeId && <Chip size="small" color="primary" label="Open" />}
												</Box>
											)}
											secondary={[c.summary, statusOf(c)].filter(Boolean).join(' · ')}
										/>
									</ListItemButton>
								</ListItem>
							))}
						</List>
					)}
				</DialogContent>
				<DialogActions sx={{ justifyContent: 'space-between' }}>
					<Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
						<Button startIcon={<AddIcon />} onClick={start}>New character</Button>
						<Button startIcon={<UploadIcon />} onClick={() => fileInput.current?.click()}>Import</Button>
						<input
							ref={fileInput}
							type="file"
							accept="application/json,.json"
							hidden
							onChange={(e) => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; }}
						/>
					</Box>
					<Button onClick={() => setOpen(false)}>Close</Button>
				</DialogActions>
			</Dialog>
		</>
	);
}
