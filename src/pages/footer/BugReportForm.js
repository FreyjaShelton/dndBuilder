import * as React from 'react';
import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import { sendReport } from './sendReport';

const MAX_MESSAGE = 5000; // the same limit as worker/contact.mjs
const EMPTY = { name: '', email: '', message: '' };

// The footer's contact form for bug reports. What is typed stays if sending fails.
export default function BugReportForm() {
	const [fields, setFields] = React.useState(EMPTY);
	const [busy, setBusy] = React.useState(false);
	const [result, setResult] = React.useState(null);
	const set = (key) => (e) => { setFields((f) => ({ ...f, [key]: e.target.value })); setResult(null); };

	const submit = async (e) => {
		e.preventDefault();
		setBusy(true);
		setResult(null);
		try {
			await sendReport({ ...fields, page: window.location.hash || '#/' });
			setFields(EMPTY);
			setResult({ severity: 'success', text: 'Thanks, your report was sent.' });
		} catch (error) {
			setResult({ severity: 'error', text: error.message });
		} finally {
			setBusy(false);
		}
	};

	return (
		<Box component="form" onSubmit={submit} sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, textAlign: 'left' }}>
			<TextField size="small" label="Name (optional)" value={fields.name} onChange={set('name')} autoComplete="name" />
			<TextField size="small" label="Email (optional, for a reply)" type="email" value={fields.email} onChange={set('email')} autoComplete="email" />
			<TextField label="What went wrong?" value={fields.message} onChange={set('message')} required multiline minRows={4} inputProps={{ maxLength: MAX_MESSAGE }} />
			<Typography variant="caption" color="text.secondary">The page you&apos;re on and your browser version are sent with the report.</Typography>
			<Button type="submit" variant="contained" disabled={busy || !fields.message.trim()} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}>
				Send report
			</Button>
			{result && <Alert severity={result.severity}>{result.text}</Alert>}
		</Box>
	);
}
