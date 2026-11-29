import * as React from 'react';
import { Box, Button, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { signed } from './dice';
import ItemAbilities, { HEADING_SX, ItemActionRows, getItemActionSections } from './ItemAbilities';
import { TraitActionRows, getTraitActionsOf } from './TraitActions';
import { ACTION_SECTIONS } from './itemCharges';
import { getSheetActions } from '../../utils/featureActions';
import SorceryPoints from './SorceryPoints';
import { SORCERY_KEY, getFlexibleCasting, sorceryPointsMax } from '../../utils/classResources';

// the label for where a group of actions comes from, under the heading of their kind
const SOURCE_SX = { display: 'block', marginTop: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 };

export default function ActionsTab({ character, d, play, setPlay, onAttack, onDamage, onUseAbility, onCastItemSpell, onUseTrait, onSpendSorcery, onCreateSlot, onConvertSlot }) {
	const strMod = d.mods.str;
	const unarmed = {
		name: 'Unarmed Strike',
		attackBonus: signed(strMod + d.prof),
		damage: `${Math.max(1, 1 + strMod)} Bludgeoning`,
		mastery: '',
	};
	const rows = [unarmed, ...d.attacks];
	// the actions of the character's features and traits, and of the magic items carried, to show together by kind of action
	const traitActions = getSheetActions(character);
	const itemSections = getItemActionSections(character, play, d);
	// sorcery points (Sorcerers): how many there are and are spent, for Flexible Casting and the actions that cost them
	const sorceryMax = sorceryPointsMax(character);
	const sorcerySpent = Math.min(sorceryMax, Number((play.charges || {})[SORCERY_KEY]) || 0);
	const flex = getFlexibleCasting(character, d, play, onCreateSlot, onConvertSlot);

	return (
		<Box>
			<TableContainer>
			<Table size="small" sx={{ '& .MuiTableCell-root': { padding: { xs: '6px 4px', sm: '6px 16px' } }, '& .MuiButton-root': { fontSize: { xs: 11, sm: 13 }, padding: { xs: '2px 6px', sm: '4px 10px' } } }}>
				<TableHead>
					<TableRow>
						<TableCell>Attack</TableCell>
						<TableCell align="center">
								To hit
								{d.exhaustion?.attacksAndSaves && <Chip size="small" color="warning" variant="outlined" label="Disadvantage · exhausted" sx={{ display: 'flex', marginTop: 0.5 }} />}
							</TableCell>
						<TableCell align="center">Damage</TableCell>
						<TableCell>Notes</TableCell>
					</TableRow>
				</TableHead>
				<TableBody>
					{rows.map((a) => {
						const bonus = parseInt(a.attackBonus, 10);
						return (
							<TableRow key={a.name}>
								<TableCell>{a.name}</TableCell>
								<TableCell align="center">
									<Button size="small" variant="outlined" onClick={() => onAttack(`${a.name} attack`, bonus)}>{a.attackBonus}</Button>
								</TableCell>
								<TableCell align="center">
									<Button size="small" variant="outlined" onClick={() => onDamage(`${a.name} damage`, a.damage)}>{a.damage}</Button>
									<Button size="small" sx={{ minWidth: 0, marginLeft: 0.5 }} onClick={() => onDamage(`${a.name} damage (crit)`, a.damage, true)}>Crit</Button>
								</TableCell>
								<TableCell>{[a.spellAttack && 'Spell attack', a.mastery && `Mastery: ${a.mastery}`].filter(Boolean).join(' · ')}</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
			</TableContainer>
			<SorceryPoints character={character} play={play} setPlay={setPlay} onSpend={onSpendSorcery} />
			{/* each kind of action under one heading, then where the actions come from */}
			{ACTION_SECTIONS.map((section) => {
				const traitRows = getTraitActionsOf(traitActions, section.id);
				const itemSection = itemSections.find((s) => s.id === section.id);
				if (!traitRows.length && !itemSection) return null;
				return (
					<Box key={section.id} sx={{ marginTop: 3 }} data-testid={`actions-${section.id}`}>
						<Typography variant="subtitle2" sx={HEADING_SX}>{section.title}</Typography>
						{traitRows.length > 0 && (
							<Box data-testid={`trait-actions-${section.id}`}>
								<Typography variant="caption" sx={SOURCE_SX}>Features and traits</Typography>
								<TraitActionRows rows={traitRows} play={play} setPlay={setPlay} prof={d.prof} onUse={onUseTrait} sorceryLeft={sorceryMax - sorcerySpent} flex={flex} />
							</Box>
						)}
						{itemSection && (
							<Box data-testid={`item-actions-${section.id}`}>
								<Typography variant="caption" sx={SOURCE_SX}>Magic items</Typography>
								<ItemActionRows section={itemSection} character={character} play={play} setPlay={setPlay} onUse={onUseAbility} onCastSpell={onCastItemSpell} spellSaveDc={d.spellStats?.saveDc} prof={d.prof} d={d} sorceryLeft={sorceryMax ? sorceryMax - sorcerySpent : null} />
							</Box>
						)}
					</Box>
				);
			})}
			<ItemAbilities character={character} play={play} setPlay={setPlay} />
			{d.attacks.length === 0 && (
				<Typography variant="body2" sx={{ marginTop: 2, color: 'text.secondary' }}>
					{d.equipping
						? 'No weapons equipped. Tick Equipped next to a weapon on the Inventory tab to see it here.'
						: 'No weapons selected. Pick some on the builder’s Equipment step to see them here.'}
				</Typography>
			)}
		</Box>
	);
}
