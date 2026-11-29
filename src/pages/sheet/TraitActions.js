import * as React from 'react';
import { Box, Button, Chip, Collapse, Menu, MenuItem, Typography } from '@mui/material';
import { abilityMaxUses } from './itemCharges';
import { Bubbles } from './ItemAbilities';
import { traitUsesKey } from '../../utils/originFeatures';
import { SLOT_POINT_TABLE } from '../../utils/classResources';

// Flexible Casting: two buttons, each opening a menu of spell slot levels. `flex` is { left, convertLevels, onCreate, onConvert }.
export function FlexibleCastingButtons({ flex }) {
	const [menu, setMenu] = React.useState(null);
	const levels = Object.keys(SLOT_POINT_TABLE).map(Number);
	return (
		<>
			<Button size="small" variant="contained" onClick={(e) => setMenu({ kind: 'create', anchor: e.currentTarget })}>Create slot</Button>
			<Button size="small" variant="outlined" onClick={(e) => setMenu({ kind: 'convert', anchor: e.currentTarget })}>Slot to points</Button>
			<Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
				{menu?.kind === 'create' && levels.map((l) => (
					<MenuItem key={l} dense disabled={flex.left < SLOT_POINT_TABLE[l]} onClick={() => { setMenu(null); flex.onCreate(l); }}>
						Level {l} slot: {SLOT_POINT_TABLE[l]} sorcery points
					</MenuItem>
				))}
				{menu?.kind === 'convert' && levels.map((l) => (
					<MenuItem key={l} dense disabled={!flex.convertLevels.includes(l)} onClick={() => { setMenu(null); flex.onConvert(l); }}>Level {l} slot: gain {SLOT_POINT_TABLE[l]} sorcery points</MenuItem>
				))}
			</Menu>
		</>
	);
}

function TraitRow({ action, prof, charges, setCharges, onUse, sorceryLeft, flex }) {
	const [open, setOpen] = React.useState(false);
	const key = traitUsesKey(action);
	const max = action.uses ? abilityMaxUses(action, prof) : null;
	const used = max === null ? 0 : Math.min(max, Number(charges[key]) || 0);
	return (
		<Box sx={{ borderTop: 1, borderColor: 'divider', padding: '8px 0' }}>
			<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
				<Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
					<Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>{action.name}</Typography>
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>{action.from}</Typography>
				</Box>
				{action.sorceryCost > 0 && <Chip size="small" variant="outlined" color={sorceryLeft >= action.sorceryCost ? 'secondary' : 'default'} label={`${action.sorceryCost} sorcery point${action.sorceryCost === 1 ? '' : 's'}`} />}
				{action.special === 'flexibleCasting' && flex ? <FlexibleCastingButtons flex={flex} /> : (
					<Button size="small" variant="contained" disabled={(max !== null && used >= max) || (action.sorceryCost > 0 && sorceryLeft < action.sorceryCost)} onClick={() => onUse(action)}>Use</Button>
				)}
			</Box>
			{max !== null && (
				<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', marginTop: 0.5 }}>
					<Typography variant="caption" sx={{ minWidth: 90 }}>Uses {max - used}/{max}</Typography>
					<Bubbles total={max} used={used} label={`${action.name} use`} onChange={(u) => setCharges({ [key]: Math.max(0, Math.min(max, u)) })} />
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>
						{action.uses.perProficiency ? 'A number of times equal to your proficiency bonus, r' : 'R'}esets after a {action.uses.on.toLowerCase()}
					</Typography>
				</Box>
			)}
			<Button size="small" onClick={() => setOpen((o) => !o)} sx={{ paddingX: 0.5, minWidth: 0 }}>{open ? 'Hide details' : 'Details'}</Button>
			<Collapse in={open} unmountOnExit>
				<Typography variant="body2" sx={{ whiteSpace: 'pre-line', color: 'text.secondary' }}>{action.description}</Typography>
			</Collapse>
		</Box>
	);
}

// The racial traits, class and subclass features and feats used in play (Healing Hands, Elemental Form, Telekinetic Reprisal...) that
// take one kind of action, with their limited uses: `rows` are the actions of that kind (see getTraitActionsOf). On the Actions tab.
export function TraitActionRows({ rows, play, setPlay, prof, onUse, sorceryLeft = 0, flex }) {
	const charges = play.charges || {};
	const setCharges = (patch) => setPlay({ charges: { ...charges, ...patch } });
	return rows.map((a) => <TraitRow key={`${a.from}${a.name}`} action={a} prof={prof} charges={charges} setCharges={setCharges} onUse={onUse} sorceryLeft={sorceryLeft} flex={flex} />);
}

// The actions of the character's traits and features that take this kind of action (an id from ACTION_SECTIONS).
export const getTraitActionsOf = (actions, sectionId) => actions.filter((a) => a.activation === sectionId);
