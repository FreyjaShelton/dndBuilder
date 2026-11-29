import * as React from 'react';
import { Box, Button, Typography } from '@mui/material';
import { signed } from './dice';

// Chooses how many hit dice to spend during a short rest: `left` is the number available, `value` the number chosen.
// `dice` is the text of what is left ("3d8 + 1d10"), `con` the Constitution modifier each die adds to its healing.
export default function HitDiceSpender({ left, value, onChange, dice, con, hp }) {
	if (left === 0) return <Typography color="text.secondary" sx={{ marginY: 1 }}>You have no hit dice left to spend.</Typography>;
	return (
		<Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, padding: 1.5, marginY: 1.5 }}>
			<Typography variant="subtitle2">Spend hit dice</Typography>
			<Typography variant="body2" color="text.secondary">
				Hit dice left: {dice}. Each die heals its roll {signed(con)} (at least 1). The biggest dice are spent first.
			</Typography>
			<Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, marginTop: 1 }}>
				<Button size="small" variant="outlined" aria-label="Spend one fewer hit die" disabled={value <= 0} onClick={() => onChange(value - 1)}>−</Button>
				<Typography sx={{ minWidth: 24, textAlign: 'center', fontWeight: 600 }} data-testid="hit-dice-to-spend">{value}</Typography>
				<Button size="small" variant="outlined" aria-label="Spend one more hit die" disabled={value >= left} onClick={() => onChange(value + 1)}>+</Button>
				<Button size="small" disabled={value === left} onClick={() => onChange(left)}>All</Button>
				<Box sx={{ flex: 1 }} />
				<Typography variant="body2" color="text.secondary">Hit points now: {hp}</Typography>
			</Box>
		</Box>
	);
}
