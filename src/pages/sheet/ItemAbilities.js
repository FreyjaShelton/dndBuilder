import * as React from 'react';
import { Box, Button, Chip, Collapse, Menu, MenuItem, Typography } from '@mui/material';
import { describeItemBonuses, describeMagicItem, getAttunedNames, getItemSkillPick } from '../../utils/equipment';
import { ABILITY_NAMES } from '../../utils/abilityScore';
import { itemSpellKey } from '../../utils/itemSpells';
import { itemSorceryCost } from '../../utils/classResources';
import { abilityChargeOptions, abilityMaxUses, abilityUsesKey, chargesLeft, getItemActions, getMagicItems, itemSpellStats, rechargeText } from './itemCharges';
import ItemSpellCast from './ItemSpellCast';
import RichText from '../../components/RichText';

export const HEADING_SX = { color: 'primary.main', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 1 };

export function Bubbles({ total, used, onChange, label }) {
	return (
		<Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
			{Array.from({ length: total }, (_, i) => {
				const available = i < total - used;
				return (
					<Box
						key={i}
						onClick={() => onChange(available ? used + 1 : used - 1)}
						role="checkbox"
						aria-checked={available}
						aria-label={`${label} ${i + 1}`}
						sx={{
							width: { xs: 26, sm: 18 }, height: { xs: 26, sm: 18 }, borderRadius: '50%', border: 2, borderColor: 'secondary.main', cursor: 'pointer',
							backgroundColor: available ? 'secondary.main' : 'transparent',
						}}
					/>
				);
			})}
		</Box>
	);
}

// The charges of the item an ability or spell spends, shown like an ability's own uses: how many are left, a bubble for each (click one
// to change the count) and when they come back. `entry` is { item, max, used } from getMagicItems.
function ItemCharges({ entry, setCharges }) {
	const { item, max, used } = entry;
	return (
		<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', marginTop: 0.5 }} data-testid="item-charges-line">
			<Typography variant="caption" sx={{ minWidth: 90 }}>Charges {max - used}/{max}</Typography>
			<Bubbles total={max} used={used} label={`${item.name} charge`} onChange={(u) => setCharges({ [item.name]: Math.max(0, Math.min(max, u)) })} />
			<Typography variant="caption" sx={{ color: 'text.secondary' }}>{[item.name, rechargeText(item.charges)].filter(Boolean).join(' · ')}</Typography>
		</Box>
	);
}

// One use of an item's ability: what it is, what it costs, its limited uses, and the button that spends them and rolls its dice.
// sorceryLeft: the sorcery points the character has left, or null when it has none to track
function Ability({ item, ability, active, left, max, used, dc, prof, charges, setCharges, onUse, sorceryLeft }) {
	const cost = Number(ability.cost) || 0;
	const usesMax = abilityMaxUses(ability, prof);
	const usesUsed = usesMax === null ? 0 : Math.min(usesMax, Number(charges[abilityUsesKey(item, ability)]) || 0);
	const points = sorceryLeft === null ? 0 : itemSorceryCost(ability.resource);
	const enough = active && (cost === 0 || left >= cost) && (usesMax === null || usesUsed < usesMax) && points <= (sorceryLeft || 0);
	const [open, setOpen] = React.useState(false);
	const [menu, setMenu] = React.useState(null);
	// an ability that can take extra charges for more dice: a menu of how many to spend
	const options = abilityChargeOptions(ability, left);
	const pick = options.length > 1;
	const save = ability.save ? `${ABILITY_NAMES[ability.save] ? ABILITY_NAMES[ability.save].slice(0, 3).toUpperCase() : ability.save} save${ability.dc ? ` DC ${ability.dc}` : dc ? ` DC ${dc}` : ''}` : '';
	return (
		<Box sx={{ borderTop: 1, borderColor: 'divider', padding: '8px 0', opacity: active ? 1 : 0.6 }}>
			<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
				<Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
					<Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>{ability.name}</Typography>
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>{item.name}</Typography>
				</Box>
				{cost > 0 && <Chip size="small" variant="outlined" color={left >= cost ? 'secondary' : 'default'} label={`${cost}${ability.extraCharges ? '+' : ''} charge${cost === 1 && !ability.extraCharges ? '' : 's'}`} />}
				{ability.resource && <Chip size="small" variant="outlined" color={points > 0 && points <= sorceryLeft ? 'secondary' : 'default'} label={ability.resource} />}
				{save && <Chip size="small" variant="outlined" label={save} />}
				<Button size="small" variant="contained" disabled={!enough} onClick={(e) => (pick ? setMenu(e.currentTarget) : onUse(item, ability))}>
					{ability.dice && !pick ? `Use (${ability.dice})` : 'Use'}
				</Button>
				<Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
					{options.map((o) => (
						<MenuItem key={o.charges} dense onClick={() => { setMenu(null); onUse(item, ability, o.charges); }}>
							{o.charges} charge{o.charges === 1 ? '' : 's'}{o.dice ? `: ${o.dice}` : ''}
						</MenuItem>
					))}
				</Menu>
			</Box>
			{cost > 0 && max > 0 && <ItemCharges entry={{ item, max, used }} setCharges={setCharges} />}
			{usesMax !== null && (
				<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', marginTop: 0.5 }}>
					<Typography variant="caption" sx={{ minWidth: 90 }}>Uses {usesMax - usesUsed}/{usesMax}</Typography>
					<Bubbles total={usesMax} used={usesUsed} label={`${ability.name} use`} onChange={(u) => setCharges({ [abilityUsesKey(item, ability)]: Math.max(0, Math.min(usesMax, u)) })} />
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>
						{ability.uses.perProficiency ? 'A number of times equal to your proficiency bonus' : ''}{ability.uses.on ? `${ability.uses.perProficiency ? ', r' : 'R'}esets after a ${ability.uses.on === 'Dawn' ? 'dawn' : ability.uses.on.toLowerCase()}` : ''}
					</Typography>
				</Box>
			)}
			{ability.description && (
				<>
					<Button size="small" onClick={() => setOpen((o) => !o)} sx={{ paddingX: 0.5, minWidth: 0 }}>{open ? 'Hide details' : 'Details'}</Button>
					<Collapse in={open} unmountOnExit>
						<RichText value={ability.description} sx={{ color: 'text.secondary' }} />
					</Collapse>
				</>
			)}
		</Box>
	);
}

// A spell a magic item lets the character cast, among the actions: cast it with the spell's own uses (never a slot).
function SpellRow({ spell, d, charges, setCharges, onCast, itemEntry }) {
	const key = itemSpellKey({ name: spell.fromItem }, spell);
	const usesMax = abilityMaxUses(spell, d.prof);
	const usesUsed = usesMax === null ? 0 : Math.min(usesMax, Number(charges[key]) || 0);
	const ready = spell.active && (usesMax === null || usesUsed < usesMax);
	const stats = itemSpellStats(d, spell);
	const saveMatch = String(spell.description || '').match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/);
	const [open, setOpen] = React.useState(false);
	return (
		<Box sx={{ borderTop: 1, borderColor: 'divider', padding: '8px 0', opacity: spell.active ? 1 : 0.6 }} data-testid="item-spell-row">
			<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
				<Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
					<Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>{spell.name}</Typography>
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>
						{[spell.fromItem, spell.level === 0 ? 'Cantrip' : `Level ${spell.level} spell`, spell.castLevel > spell.level ? `cast at level ${spell.castLevel}` : ''].filter(Boolean).join(' · ')}
					</Typography>
				</Box>
				{spell.concentration && <Chip size="small" variant="outlined" label="Concentration" />}
				{saveMatch && stats && <Chip size="small" variant="outlined" label={`${saveMatch[1].slice(0, 3).toUpperCase()} save DC ${stats.saveDc}`} />}
				{spell.cost > 0 && <Chip size="small" variant="outlined" color="secondary" label={`${spell.cost}${spell.upcast ? '+' : ''} charge${spell.cost === 1 && !spell.upcast ? '' : 's'}`} />}
				<ItemSpellCast spell={spell} ready={ready} chargesLeft={itemEntry ? chargesLeft(itemEntry.max, itemEntry.used) : 0} onCast={onCast} />
			</Box>
			{spell.cost > 0 && itemEntry && itemEntry.max > 0 && <ItemCharges entry={itemEntry} setCharges={setCharges} />}
			{usesMax !== null && (
				<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', marginTop: 0.5 }}>
					<Typography variant="caption" sx={{ minWidth: 90 }}>Uses {usesMax - usesUsed}/{usesMax}</Typography>
					<Bubbles total={usesMax} used={usesUsed} label={`${spell.name} use`} onChange={(u) => setCharges({ [key]: Math.max(0, Math.min(usesMax, u)) })} />
					<Typography variant="caption" sx={{ color: 'text.secondary' }}>
						{spell.uses.perProficiency ? 'A number of times equal to your proficiency bonus' : ''}{spell.uses.on ? `${spell.uses.perProficiency ? ', r' : 'R'}esets after a ${spell.uses.on === 'Dawn' ? 'dawn' : spell.uses.on.toLowerCase()}` : ''}
					</Typography>
				</Box>
			)}
			{spell.description && (
				<>
					<Button size="small" onClick={() => setOpen((o) => !o)} sx={{ paddingX: 0.5, minWidth: 0 }}>{open ? 'Hide details' : 'Details'}</Button>
					<Collapse in={open} unmountOnExit>
						<Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>{spell.castingTime} · {spell.range} · {spell.components} · {spell.duration}</Typography>
						<Typography variant="body2" sx={{ whiteSpace: 'pre-line', color: 'text.secondary' }}>{spell.description}</Typography>
						{spell.higherLevels && <Typography variant="body2" sx={{ whiteSpace: 'pre-line', color: 'text.secondary', marginTop: 0.5 }}>{spell.higherLevels}</Typography>}
					</Collapse>
				</>
			)}
		</Box>
	);
}

// "+1 Armor Class, +2 Stealth checks": what an item's bonuses add (see utils/equipment.js)
export const bonusText = describeItemBonuses;

// The carried magic items' abilities and spells, by the kind of action they are: [{ id, title, rows }] (see getItemActions). The
// Actions tab shows each kind under one heading, together with the actions of the character's features and traits.
export function getItemActionSections(character, play, d) {
	const carried = new Set((play.items || []).filter((i) => Number(i.qty) > 0).map((i) => i.name));
	return getItemActions(character, play.items, play.charges || {}, getAttunedNames(character, carried), (d && d.itemSpells) || []);
}

// The rows of one kind of action from magic items (a section from getItemActionSections).
export function ItemActionRows({ section, character, play, setPlay, onUse, onCastSpell, spellSaveDc, prof, d, sorceryLeft = null }) {
	const entries = getMagicItems(character, play.items, play.charges);
	const charges = play.charges || {};
	const setCharges = (patch) => setPlay({ charges: { ...charges, ...patch } });
	return section.rows.map(({ item, ability, spell, active, max, used }, i) => (spell ? (
		<SpellRow
			key={`spell${item.name}${spell.name}`} spell={spell} d={d} charges={charges} setCharges={setCharges} onCast={onCastSpell}
			itemEntry={entries.find((x) => x.item.name === spell.fromItem)}
		/>
	) : (
		<Ability
			key={`${item.name}${ability.name}${i}`} item={item} ability={ability} active={active} left={chargesLeft(max, used)} max={max} used={used} dc={spellSaveDc} prof={prof}
			charges={charges} setCharges={setCharges} onUse={onUse} sorceryLeft={sorceryLeft}
		/>
	)));
}

// Each carried magic item with its charges and bonuses. On the Actions tab, below the actions.
// (Attunement is chosen on the Inventory tab, not here.)
export default function ItemAbilities({ character, play, setPlay }) {
	const entries = getMagicItems(character, play.items, play.charges);
	const [open, setOpen] = React.useState({});
	if (!entries.length) return null;
	const charges = play.charges || {};
	const setCharges = (patch) => setPlay({ charges: { ...charges, ...patch } });

	return (
		<Box>
			<Box sx={{ marginTop: 3 }}>
				<Typography variant="subtitle2" sx={HEADING_SX}>Magic items</Typography>
				{entries.map(({ item, max, used }) => {
					const left = chargesLeft(max, used);
					const rule = item.charges;
					const bonuses = bonusText(item.bonuses, getItemSkillPick(character, item.name));
					const passives = (item.abilities || []).filter((a) => a.activation === 'Passive');
					return (
						<Box key={item.name} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, padding: 1.5, marginBottom: 1.5 }}>
							<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
								<Typography sx={{ fontWeight: 700, flex: 1 }}>{item.name}</Typography>
							</Box>
							{describeMagicItem(item) && <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>{describeMagicItem(item)}</Typography>}
							{bonuses && (
								<Typography variant="body2" sx={{ marginTop: 0.5, color: 'success.main' }}>
									{bonuses}
								</Typography>
							)}
							{passives.length > 0 && (
								<Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>Always on: {passives.map((a) => a.name).join(', ')} (see the Features tab)</Typography>
							)}
							{max > 0 && (
								<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', marginTop: 1 }}>
									<Typography variant="body2" sx={{ minWidth: 90 }}>Charges {left}/{max}</Typography>
									<Bubbles total={max} used={used} label="Charge" onChange={(u) => setCharges({ [item.name]: Math.max(0, Math.min(max, u)) })} />
									{rule.recharge && (
										<Typography variant="caption" sx={{ color: 'text.secondary' }}>
											{rechargeText(rule)}
										</Typography>
									)}
								</Box>
							)}
							{item.description && (
								<>
									<Button size="small" onClick={() => setOpen((o) => ({ ...o, [item.name]: !o[item.name] }))} sx={{ paddingX: 0.5, minWidth: 0 }}>{open[item.name] ? 'Hide description' : 'Description'}</Button>
									<Collapse in={!!open[item.name]} unmountOnExit>
										<RichText value={item.description} sx={{ marginBottom: 1 }} />
									</Collapse>
								</>
							)}
						</Box>
					);
				})}
			</Box>
		</Box>
	);
}
