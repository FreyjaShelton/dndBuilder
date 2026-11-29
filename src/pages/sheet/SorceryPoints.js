import * as React from 'react';
import { Box, Button, Chip, Collapse, Menu, MenuItem, Typography } from '@mui/material';
import { Bubbles } from './ItemAbilities';
import { FlexibleCastingButtons } from './TraitActions';
import RichText from '../../components/RichText';
import { SORCERY_KEY, getSorceryOptions, sorceryPointsMax } from '../../utils/classResources';
import { getSheetActions } from '../../utils/featureActions';

const HEADING_SX = { color: 'primary.main', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 1 };

// One way to spend sorcery points (a Metamagic option...): what it costs, a button to spend the points, and its text.
function Option({ option, left, onSpend }) {
	const [open, setOpen] = React.useState(false);
	const [menu, setMenu] = React.useState(null);
	// a cost that depends on the spell (Twinned Spell) is chosen from a menu, one point up to everything that is left
	const amounts = option.variable ? Array.from({ length: Math.min(9, left) }, (_, i) => i + 1) : [];
	return (
		<Box sx={{ borderTop: 1, borderColor: 'divider', padding: '8px 0' }}>
			<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
				<Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
					<Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>{option.name}</Typography>
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>{option.from}</Typography>
				</Box>
				<Chip size="small" variant="outlined" color={left >= (option.cost || 1) ? 'secondary' : 'default'} label={option.variable ? 'Points vary' : `${option.cost} sorcery point${option.cost === 1 ? '' : 's'}`} />
				<Button
					size="small"
					variant="contained"
					disabled={option.variable ? left < 1 : left < option.cost}
					onClick={(e) => (option.variable ? setMenu(e.currentTarget) : onSpend(option.name, option.cost, option.from))}
				>
					Use
				</Button>
				<Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
					{amounts.map((n) => (
						<MenuItem key={n} dense onClick={() => { setMenu(null); onSpend(option.name, n, option.from); }}>{n} sorcery point{n === 1 ? '' : 's'}</MenuItem>
					))}
				</Menu>
			</Box>
			<Button size="small" onClick={() => setOpen((o) => !o)} sx={{ paddingX: 0.5, minWidth: 0 }}>{open ? 'Hide details' : 'Details'}</Button>
			<Collapse in={open} unmountOnExit>
				<RichText value={option.description} sx={{ color: 'text.secondary' }} />
			</Collapse>
		</Box>
	);
}

// The sorcery points tracker and the ways to spend them (Metamagic and other features), on the Actions tab. Flexible Casting is with
// the bonus actions. `onChange` sets how many points are spent (a click on a point), `onSpend(name, points, detail)` spends them.
export function SorceryPointsCard({ max, spent, options, onChange, onSpend, children }) {
	if (!max) return null;
	const left = max - spent;
	return (
		<Box sx={{ marginTop: 3 }} data-testid="sorcery-points">
			<Typography variant="subtitle2" sx={HEADING_SX}>Sorcery points</Typography>
			<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', marginBottom: 0.5 }}>
				<Typography variant="body2" sx={{ minWidth: 90, fontWeight: 600 }}>Points {left}/{max}</Typography>
				<Bubbles total={max} used={spent} label="Sorcery point" onChange={(u) => onChange(Math.max(0, Math.min(max, u)))} />
				<Typography variant="caption" sx={{ color: 'text.secondary' }}>All spent points return after a long rest</Typography>
			</Box>
			{children}
			{options.map((o) => <Option key={`${o.from}${o.name}`} option={o} left={left} onSpend={onSpend} />)}
		</Box>
	);
}

// The sorcery points of a Sorcerer, read from the character and the play state, for the tabs that show them (Actions and Spells).
// Nothing for a character without sorcery points.
export default function SorceryPoints({ character, play, setPlay, onSpend, flex }) {
	const max = sorceryPointsMax(character);
	const options = React.useMemo(() => getSorceryOptions(character), [character]);
	if (!max) return null;
	const spent = Math.min(max, Number((play.charges || {})[SORCERY_KEY]) || 0);
	return (
		<SorceryPointsCard
			max={max}
			spent={spent}
			options={options}
			onChange={(next) => setPlay({ charges: { ...(play.charges || {}), [SORCERY_KEY]: next } })}
			onSpend={onSpend}
		>
			{/* Flexible Casting, where a tab shows it under the sorcery points heading */}
			<FlexibleCasting flex={flex} action={flex ? getSheetActions(character).find((x) => x.special === 'flexibleCasting') : undefined} />
		</SorceryPointsCard>
	);
}

// Flexible Casting among the ways to spend sorcery points, laid out like the other abilities there: its name and where it comes from,
// the buttons to create a spell slot or turn one into sorcery points, and its details. `flex` is from getFlexibleCasting (nothing when
// it is undefined) and `action` the Flexible Casting action of the character (see featureActions.js), for its source and text.
export function FlexibleCasting({ flex, action }) {
	const [open, setOpen] = React.useState(false);
	if (!flex) return null;
	return (
		<Box sx={{ borderTop: 1, borderColor: 'divider', padding: '8px 0' }} data-testid="flexible-casting">
			<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
				<Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
					<Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>Flexible Casting</Typography>
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>{action?.from || 'Font of Magic'} · Bonus action</Typography>
				</Box>
				<FlexibleCastingButtons flex={flex} />
			</Box>
			{action?.description && (
				<>
					<Button size="small" onClick={() => setOpen((o) => !o)} sx={{ paddingX: 0.5, minWidth: 0 }}>{open ? 'Hide details' : 'Details'}</Button>
					<Collapse in={open} unmountOnExit>
						<RichText value={action.description} sx={{ color: 'text.secondary' }} />
					</Collapse>
				</>
			)}
		</Box>
	);
}
