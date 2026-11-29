import * as React from 'react';
import { Alert, Box, Chip, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { EXHAUSTION_MAX, exhaustionEffects } from './exhaustion';

// Sets the exhaustion level (0 to 6) and lists the effects of the current one. `d` is the derived character with exhaustion applied.
export default function ExhaustionTracker({ d, onChange }) {
	const { level } = d.exhaustion;
	const effects = exhaustionEffects(level);
	return (
		<Box sx={{ border: 1, borderColor: level ? 'warning.main' : 'divider', borderRadius: 2, padding: 1.5, marginTop: 2 }} data-testid="exhaustion-tracker">
			<Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
				<Typography variant="subtitle2">Exhaustion</Typography>
				<ToggleButtonGroup
					exclusive
					size="small"
					value={level}
					aria-label="Exhaustion level"
					onChange={(_, v) => { if (v !== null) onChange(v); }}
				>
					{Array.from({ length: EXHAUSTION_MAX + 1 }, (_, n) => (
						<ToggleButton key={n} value={n} sx={{ paddingX: 1.5, paddingY: 0.25 }} color={n > 0 ? 'warning' : undefined}>{n}</ToggleButton>
					))}
				</ToggleButtonGroup>
				{level > 0 && <Chip size="small" color="warning" label="Temporary" />}
			</Box>
			{level > 0 && (
				<Box sx={{ marginTop: 1 }}>
					{effects.map((e) => (
						<Typography key={e.level} variant="body2" sx={{ color: e.level === level ? 'text.primary' : 'text.secondary', fontWeight: e.level === level ? 600 : 400 }}>
							Level {e.level}: {e.text}
						</Typography>
					))}
					<Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', marginTop: 0.75 }}>
						These effects last only while you are exhausted and change the numbers marked as exhausted below, not your character. Finishing a long rest (with food and drink) removes one level.
					</Typography>
				</Box>
			)}
			{level >= EXHAUSTION_MAX && <Alert severity="error" sx={{ marginTop: 1 }}>Level 6 exhaustion is death.</Alert>}
		</Box>
	);
}
