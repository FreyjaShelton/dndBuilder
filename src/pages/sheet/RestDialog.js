import * as React from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemText, Typography } from '@mui/material';

function Lines({ title, lines, sx }) {
	if (!lines.length) return null;
	return (
		<>
			<Typography variant="subtitle2" sx={sx}>{title}</Typography>
			<List dense disablePadding>
				{lines.map((line) => <ListItem key={line} disableGutters sx={{ paddingY: 0.25 }}><ListItemText primary={`• ${line}`} /></ListItem>)}
			</List>
		</>
	);
}

// Asks before a short or long rest is taken and lists what it will do: `summary` is { gains, losses } from describeLongRest or
// describeShortRest. `children` is anything extra to choose first (the hit dice to spend on a short rest).
export default function RestDialog({ open, title, confirmLabel, summary, onConfirm, onCancel, children }) {
	const gains = summary?.gains || [];
	const losses = summary?.losses || [];
	return (
		<Dialog open={open} onClose={onCancel} maxWidth="sm" fullWidth>
			<DialogTitle>{title}</DialogTitle>
			<DialogContent>
				<Typography sx={{ marginBottom: 1 }}>{`Are you sure you want to take a ${confirmLabel.toLowerCase()}?`}</Typography>
				{children}
				<Lines title="You will gain" lines={gains} sx={{ marginTop: 1 }} />
				{gains.length === 0 && <Typography color="text.secondary" sx={{ marginTop: 1 }}>{children ? 'Nothing else comes back right now.' : 'You have nothing to recover right now.'}</Typography>}
				<Lines title="You will lose" lines={losses} sx={{ marginTop: 1.5 }} />
			</DialogContent>
			<DialogActions>
				<Button onClick={onCancel}>Cancel</Button>
				<Button variant="contained" onClick={onConfirm} autoFocus>{confirmLabel}</Button>
			</DialogActions>
		</Dialog>
	);
}
