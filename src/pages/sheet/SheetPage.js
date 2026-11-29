import * as React from 'react';
import { Box, Button, Container, Tab, Tabs, Typography, useMediaQuery, useTheme } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DownloadIcon from '@mui/icons-material/Download';
import UploadIcon from '@mui/icons-material/Upload';
import { useCharacter } from '../../context/CharacterContext';
import { rollD20, rollExpression, describeD20 } from './dice';
import { defaultPlay, loadSaved, persist } from './storage';
import { derive, hitDiceLeftByDie } from './derive';
import { applyExhaustion, clampExhaustion, EXHAUSTION_EFFECTS, exhaustionAfterLongRest, exhaustionRollMode, rollKindOf } from './exhaustion';
import { getClassViews } from '../../utils/multiclass';
import { withEquipFlags } from './inventory';
import { viewCharacter } from './sheetSync';
import { getSpellRoll, rollSpell } from './spellDice';
import { getAttunedNames, getCustomGear } from '../../utils/equipment';
import { itemSpellKey } from '../../utils/itemSpells';
import { abilityMaxUses, abilityUsesKey, itemMaxCharges, itemSpellStats, rechargeOnRest, rollAbilityDice } from './itemCharges';
import { resetTraitUses, traitUsesKey } from '../../utils/originFeatures';
import { getSheetActions } from '../../utils/featureActions';
import { SORCERY_KEY, applyCreatedSlots, convertSlot, createSlot, itemSorceryCost, sorceryPointsMax } from '../../utils/classResources';
import { describeLongRest, describeShortRest, hitDiceToSpend } from './restSummary';
import RestDialog from './RestDialog';
import HitDiceSpender from './HitDiceSpender';
import HeaderPanel from './HeaderPanel';
import AbilityPanels, { RollModeToggle } from './AbilityPanels';
import ActionsTab from './ActionsTab';
import SpellsTab from './SpellsTab';
import InventoryTab from './InventoryTab';
import FeaturesTab from './FeaturesTab';
import NotesTab from './NotesTab';
import RollLog from './RollLog';
import CharacterLibrary from '../../components/CharacterLibrary';
import useSpellDetails from '../../utils/useSpellDetails';

const TABS = ['Actions', 'Spells', 'Inventory', 'Features', 'Notes'];

export default function SheetPage() {
	const { character, characterId, playRevision, importCharacter, syncFromSheet, updateInfo } = useCharacter();
	const [play, setPlayState] = React.useState(null);
	// which character (and revision of it) `play` belongs to, so a stale play state is never saved onto another character
	const [playKey, setPlayKey] = React.useState(null);
	const [log, setLog] = React.useState([]);
	const [tabName, setTabName] = React.useState(null);
	// the rest being confirmed ('short', 'long' or null), and how many hit dice to spend in a short rest
	const [confirmingRest, setConfirmingRest] = React.useState(null);
	const [hitDiceToSpendCount, setHitDiceToSpendCount] = React.useState(0);
	const isMobile = useMediaQuery(useTheme().breakpoints.down('md'));
	const tabNames = isMobile ? ['Stats', ...TABS] : TABS;
	const activeTab = tabName && tabNames.includes(tabName) ? tabName : tabNames[0];
	const fileInput = React.useRef(null);
	const built = !!character.classInfo.className;
	const currentKey = `${characterId}:${playRevision}`;

	// Leaving the sheet for the builder carries what changed here (inventory, prepared spells) over to the rest of the app.
	// Until then the sheet keeps its own copy, so playing never rearranges the builder underneath.
	const syncRef = React.useRef(syncFromSheet);
	syncRef.current = syncFromSheet;
	React.useEffect(() => () => syncRef.current(), []);

	// Load the in-play state saved with this character (HP, spent slots...) when the sheet opens or the open
	// character changes. If the build has changed since it was saved, start fresh.
	React.useEffect(() => {
		if (!built || playKey === currentKey) return;
		const saved = loadSaved(characterId);
		// the sheet state belongs to the build it was recorded against; compare with the saved build, not the in-memory one
		const same = saved?.play && saved.playBase === JSON.stringify(saved.character);
		const loaded = same ? { ...defaultPlay(character), ...saved.play } : defaultPlay(character);
		// exhaustion used to be a plain condition; it is a level now
		if ((loaded.conditions || []).includes('Exhaustion')) {
			loaded.conditions = loaded.conditions.filter((c) => c !== 'Exhaustion');
			loaded.exhaustion = Math.max(1, clampExhaustion(loaded.exhaustion));
		}
		// sheets saved before equipping existed get equipped flags from the builder's selection
		setPlayState({ ...loaded, items: withEquipFlags(character, loaded.items) });
		setPlayKey(currentKey);
	}, [built, character, characterId, currentKey, playKey]);

	React.useEffect(() => {
		if (play && playKey === currentKey) persist(characterId, { character, play });
	}, [character, characterId, play, playKey, currentKey]);

	const spellDetails = useSpellDetails();
	// spell text loads on demand, so the sheet recomputes once it arrives
	// what is equipped in the inventory decides the armor class and the attack list
	const items = play ? play.items : null;
	// the spells prepared on the sheet stand in for the builder's until the sheet is closed
	const preparedOnSheet = play ? play.prepared : undefined;
	const preparedMoreOnSheet = play ? play.preparedMore : undefined;
	const attunedOnSheet = play ? play.attuned : undefined;
	const view = React.useMemo(
		() => viewCharacter(character, { prepared: preparedOnSheet, preparedMore: preparedMoreOnSheet, attuned: attunedOnSheet }),
		[character, preparedOnSheet, preparedMoreOnSheet, attunedOnSheet],
	);
	const baseD = React.useMemo(() => derive(view, items), [view, items, spellDetails]); // eslint-disable-line react-hooks/exhaustive-deps
	// exhaustion changes the numbers the sheet shows (speed, hit point maximum...) while it lasts; baseD is the character without it
	const exhaustion = play ? clampExhaustion(play.exhaustion) : 0;
	// spell slots made with Flexible Casting count as spell slots until the next long rest
	const createdSlots = play ? play.createdSlots : undefined;
	const d = React.useMemo(() => applyCreatedSlots(applyExhaustion(baseD, exhaustion), createdSlots), [baseD, exhaustion, createdSlots]);

	if (!play || playKey !== currentKey) {
		return (
			<Container maxWidth="sm" sx={{ paddingTop: 8, textAlign: 'center' }}>
				<Typography variant="h5" sx={{ marginBottom: 1 }}>No character yet</Typography>
				<Typography color="text.secondary" sx={{ marginBottom: 3 }}>Build a character first, then open the interactive sheet from the Finalize step.</Typography>
				<Box sx={{ display: 'flex', justifyContent: 'center', gap: 1.5, flexWrap: 'wrap' }}>
					<Button variant="contained" href="#/">Go to the builder</Button>
					<CharacterLibrary />
				</Box>
			</Container>
		);
	}

	const setPlay = (patch) => setPlayState((p) => ({ ...p, ...patch }));
	// The prepared spells of one class (index 0 is the first class, 1+ the classes taken after it) are kept on the sheet:
	// play.prepared for the first class, play.preparedMore[index] for the others.
	const setPrepared = (update, index = 0) => setPlayState((p) => {
		const classView = getClassViews(character)[index];
		const saved = (classView?.classInfo.choices || {}).prepared || [];
		if (index === 0) return { ...p, prepared: update(Array.isArray(p.prepared) ? p.prepared : saved) };
		const more = p.preparedMore || {};
		return { ...p, preparedMore: { ...more, [index]: update(Array.isArray(more[index]) ? more[index] : saved) } };
	});
	const addLog = (label, total, detail, flag) => setLog((l) => [{ id: Date.now() + Math.random(), label, total, detail, flag }, ...l].slice(0, 40));

	const roll = (label, bonus) => {
		// exhaustion gives disadvantage on checks (level 1) and on attacks and saves (level 3)
		const { mode, note } = exhaustionRollMode(play.rollMode, rollKindOf(label), exhaustion);
		const r = rollD20(bonus, mode);
		addLog(label, r.total, [describeD20(r), note].filter(Boolean).join(' · '), r.natural20 ? 'Critical!' : r.natural1 ? 'Fumble' : undefined);
		return r;
	};
	const damage = (label, expr, crit = false) => {
		const r = rollExpression(expr, { crit });
		if (!r) return;
		const dice = r.sides ? `[${r.rolls.join(', ')}]${r.mod ? ` ${r.mod > 0 ? '+' : ''}${r.mod}` : ''}` : `${r.mod}`;
		addLog(label, r.total, dice);
	};
	const freeRoll = (expr, r) => addLog(expr, r.total, r.sides ? `[${r.rolls.join(', ')}]${r.mod ? ` ${r.mod > 0 ? '+' : ''}${r.mod}` : ''}` : `${r.mod}`);

	// Sets the exhaustion level. A lower hit point maximum takes current hit points down with it, but taking exhaustion away
	// does not give them back.
	const setExhaustion = (level) => {
		const next = clampExhaustion(level);
		const hpMax = applyExhaustion(baseD, next).hpMax;
		setPlayState((p) => ({ ...p, exhaustion: next, hpCurrent: Math.min(p.hpCurrent, hpMax) }));
		addLog('Exhaustion', '—', next === 0 ? 'No exhaustion' : `Level ${next}: ${EXHAUSTION_EFFECTS[next]}`);
	};

	const hp = {
		damage: (n) => setPlayState((p) => {
			const absorbed = Math.min(p.hpTemp, n);
			const rest = n - absorbed;
			const dyingHit = p.hpCurrent === 0 && n > 0;
			return {
				...p,
				hpTemp: p.hpTemp - absorbed,
				hpCurrent: Math.max(0, p.hpCurrent - rest),
				deathSaves: dyingHit ? { ...p.deathSaves, failures: Math.min(3, p.deathSaves.failures + 1) } : p.deathSaves,
			};
		}),
		heal: (n) => setPlayState((p) => ({
			...p,
			hpCurrent: Math.min(d.hpMax, p.hpCurrent + n),
			deathSaves: p.hpCurrent === 0 ? { successes: 0, failures: 0 } : p.deathSaves,
		})),
		setTemp: (n) => setPlay({ hpTemp: n }),
		setDeathSave: (key, value) => setPlay({ deathSaves: { ...play.deathSaves, [key]: value } }),
		rollDeathSave: () => {
			const r = rollD20(0, 'normal');
			if (r.natural20) {
				setPlay({ hpCurrent: 1, deathSaves: { successes: 0, failures: 0 } });
				addLog('Death save', r.total, describeD20(r), 'Critical! Regain 1 HP');
			} else {
				const failuresAdded = r.natural1 ? 2 : r.total < 10 ? 1 : 0;
				const saves = {
					successes: Math.min(3, play.deathSaves.successes + (r.total >= 10 && !r.natural1 ? 1 : 0)),
					failures: Math.min(3, play.deathSaves.failures + failuresAdded),
				};
				setPlay({ deathSaves: saves });
				addLog('Death save', r.total, describeD20(r), r.total >= 10 && !r.natural1 ? 'Success' : 'Failure');
			}
		},
		spendHitDie: () => {
			// the biggest hit die that is left is spent first (a multiclassed character can have several sizes)
			const die = hitDiceLeftByDie(d.hitDice, play.hitDiceUsed)[0]?.die || d.hitDie;
			const r = rollExpression(`1d${die}`);
			const heal = Math.max(1, r.total + d.mods.con);
			setPlayState((p) => ({ ...p, hitDiceUsed: p.hitDiceUsed + 1, hpCurrent: Math.min(d.hpMax, p.hpCurrent + heal) }));
			addLog('Hit die', heal, `d${die}(${r.rolls[0]}) ${d.mods.con >= 0 ? '+' : ''}${d.mods.con} HP`);
		},
		// spends several hit dice at once (the biggest first) and heals the total, as spendHitDie does for one
		spendHitDice: (count) => {
			const dice = hitDiceToSpend(d.hitDice, play.hitDiceUsed, count);
			if (!dice.length) return;
			let healed = 0;
			dice.forEach((die) => {
				const r = rollExpression(`1d${die}`);
				const heal = Math.max(1, r.total + d.mods.con);
				healed += heal;
				addLog('Hit die', heal, `d${die}(${r.rolls[0]}) ${d.mods.con >= 0 ? '+' : ''}${d.mods.con} HP`);
			});
			setPlayState((p) => ({
				...p,
				hitDiceUsed: p.hitDiceUsed + dice.length,
				hpCurrent: Math.min(d.hpMax, p.hpCurrent + healed),
				deathSaves: p.hpCurrent === 0 ? { successes: 0, failures: 0 } : p.deathSaves,
			}));
		},
	};

	// Using a magic item's ability: spends its charges and rolls its dice, if it has any
	// charges: how many of the item's charges to spend (an ability that can take extra charges rolls more dice for each)
	const useItemAbility = (item, ability, charges) => {
		// an item that needs attunement does nothing until the character is attuned to it
		const carried = new Set((play.items || []).filter((i) => Number(i.qty) > 0).map((i) => i.name));
		if (item.attunement && !getAttunedNames(view, carried).includes(item.name)) return;
		const base = Number(ability.cost) || 0;
		const cost = base > 0 && ability.extraCharges ? Math.max(base, Math.floor(Number(charges)) || base) : base;
		const used = Number((play.charges || {})[item.name]) || 0;
		const max = itemMaxCharges(item, d.prof);
		if (cost > 0 && max - used < cost) return;
		// an ability can also have its own limited uses ("once per long rest", "a number of times equal to your proficiency bonus")
		const useKey = abilityUsesKey(item, ability);
		const usesMax = abilityMaxUses(ability, d.prof);
		const usesUsed = Number((play.charges || {})[useKey]) || 0;
		if (usesMax !== null && usesUsed >= usesMax) return;
		// an ability that costs sorcery points ("6 sorcery points") takes them from the sorcery points the character has, if it has any
		const points = sorceryMax > 0 ? itemSorceryCost(ability.resource) : 0;
		if (points > sorceryMax - sorcerySpent) return;
		if (cost > 0 || usesMax !== null || points > 0) {
			setPlay({ charges: { ...(play.charges || {}), ...(cost > 0 ? { [item.name]: used + cost } : {}), ...(usesMax !== null ? { [useKey]: usesUsed + 1 } : {}), ...(points > 0 ? { [SORCERY_KEY]: sorcerySpent + points } : {}) } });
		}
		// the dice: its own, plus its extra dice for each charge spent beyond its cost
		const rolled = rollAbilityDice(ability, cost - base);
		const dice = rolled ? `${rolled.detail}${ability.diceLabel ? ` ${ability.diceLabel}` : ''}` : '';
		addLog(`${item.name}: ${ability.name}`, rolled ? rolled.total : '—', [dice, cost > 0 ? `${cost} charge${cost === 1 ? '' : 's'} (${max - used - cost}/${max} left)` : '', points > 0 ? `${pointsText(points)} (${sorceryMax - sorcerySpent - points}/${sorceryMax} left)` : ability.resource, ability.activation].filter(Boolean).join(' · '));
	};

	// Sorcery points: the most the character has, how many are spent (kept with the other charges), and what is left
	const sorceryMax = sorceryPointsMax(view);
	const sorcerySpent = Math.min(sorceryMax, Number((play.charges || {})[SORCERY_KEY]) || 0);
	const pointsText = (points) => `${points} sorcery point${points === 1 ? '' : 's'}`;

	// spends sorcery points on a Metamagic option or another feature and notes it in the log
	const spendSorcery = (name, points, detail) => {
		if (!(points > 0) || points > sorceryMax - sorcerySpent) return;
		setPlay({ charges: { ...(play.charges || {}), [SORCERY_KEY]: sorcerySpent + points } });
		addLog(name, '—', [detail, `${pointsText(points)} (${sorceryMax - sorcerySpent - points}/${sorceryMax} left)`].filter(Boolean).join(' · '));
	};

	// Flexible Casting: spend sorcery points on a new spell slot (it lasts until the next long rest)
	const createSpellSlot = (level) => {
		const made = createSlot({ spent: sorcerySpent, max: sorceryMax, created: play.createdSlots }, level);
		if (!made) return;
		setPlay({ charges: { ...(play.charges || {}), [SORCERY_KEY]: made.spent }, createdSlots: made.created });
		addLog('Flexible Casting', '—', `Created a level ${level} spell slot · ${pointsText(made.cost)} (${sorceryMax - made.spent}/${sorceryMax} left)`);
	};

	// Flexible Casting: spend a spell slot to gain the sorcery points the table gives for its level (never more than the character's most)
	const convertSpellSlot = (level) => {
		if ((d.slots?.slots?.[level] || 0) - ((play.slotsUsed || {})[level] || 0) <= 0) return;
		const made = convertSlot({ spent: sorcerySpent, slotsUsed: play.slotsUsed }, level);
		if (!made) return;
		setPlay({ charges: { ...(play.charges || {}), [SORCERY_KEY]: made.spent }, slotsUsed: made.slotsUsed });
		addLog('Flexible Casting', '—', `Turned a level ${level} spell slot into ${pointsText(made.gained)} (${sorceryMax - made.spent}/${sorceryMax} left)`);
	};

	// a racial trait or feature used in play (Radiant Soul, Elemental Form...): spends one of its limited uses and any sorcery points
	// it costs, and notes it in the log
	const useTrait = (action) => {
		const key = traitUsesKey(action);
		const max = action.uses ? abilityMaxUses(action, d.prof) : null;
		const used = Number((play.charges || {})[key]) || 0;
		const points = Number(action.sorceryCost) || 0;
		if (max !== null && used >= max) return;
		if (points > sorceryMax - sorcerySpent) return;
		if (max !== null || points > 0) {
			setPlay({ charges: { ...(play.charges || {}), ...(max !== null ? { [key]: used + 1 } : {}), ...(points > 0 ? { [SORCERY_KEY]: sorcerySpent + points } : {}) } });
		}
		addLog(action.name, '—', [action.activation, max !== null ? `${max - used - 1} of ${max} uses left` : '', points > 0 ? `${pointsText(points)} (${sorceryMax - sorcerySpent - points}/${sorceryMax} left)` : ''].filter(Boolean).join(' · '));
	};

	const rest = (type) => {
		const items = rechargeOnRest(character, play.items, play.charges, type === 'short' ? 'short' : 'long');
		const traits = resetTraitUses(view, items.charges, type === 'short' ? 'short' : 'long', getSheetActions(view));
		const recharged = { charges: traits.charges, notes: [...items.notes, ...traits.notes] };
		items.notes.forEach((note) => addLog('Item charges', '—', note));
		traits.notes.forEach((note) => addLog('Racial traits', '—', note));
		if (type === 'short') {
			setPlay({ pactUsed: 0, ...(recharged.notes.length ? { charges: recharged.charges } : {}) });
			addLog('Short rest', '—', 'Pact Magic slots restored');
		} else {
			// a long rest takes away a level of exhaustion, which can give back some of the hit point maximum
			const restedExhaustion = exhaustionAfterLongRest(exhaustion);
			const restedHpMax = applyExhaustion(baseD, restedExhaustion).hpMax;
			setPlayState((p) => ({
				...p,
				// the sorcery points come back, and the spell slots Flexible Casting made vanish
				charges: { ...recharged.charges, ...(sorcerySpent > 0 ? { [SORCERY_KEY]: 0 } : {}) },
				createdSlots: {},
				exhaustion: restedExhaustion,
				hpCurrent: restedHpMax,
				hpTemp: 0,
				deathSaves: { successes: 0, failures: 0 },
				slotsUsed: {},
				pactUsed: 0,
				concentration: '',
				hitDiceUsed: Math.max(0, p.hitDiceUsed - Math.max(1, Math.floor(d.level / 2))),
			}));
			addLog('Long rest', '—', `HP, spell slots and half your hit dice restored${exhaustion > 0 ? '; one level of exhaustion removed' : ''}`);
		}
	};

	// Both rests ask first, listing what they give back (nothing is rolled for the list). A short rest also lets hit dice be spent.
	const askRest = (type) => {
		setHitDiceToSpendCount(0);
		setConfirmingRest(type);
	};
	const restSummary = (type) => {
		const items = rechargeOnRest(character, play.items, play.charges, type, true);
		const traits = resetTraitUses(view, play.charges, type, getSheetActions(view));
		const parts = { play, itemNotes: items.notes, traitNotes: traits.notes };
		// the hit points a long rest restores are counted against the maximum once its exhaustion level is lifted
		return type === 'long'
			? describeLongRest({ d: applyExhaustion(baseD, exhaustionAfterLongRest(exhaustion)), exhaustion, sorcery: { spent: sorcerySpent, max: sorceryMax }, createdSlots: play.createdSlots, ...parts })
			: describeShortRest(parts);
	};
	const confirmRest = () => {
		const type = confirmingRest;
		setConfirmingRest(null);
		// the hit dice are spent first, so a short rest's healing comes before the rest itself
		if (type === 'short' && hitDiceToSpendCount > 0) hp.spendHitDice(hitDiceToSpendCount);
		rest(type);
	};
	const hitDiceLeftNow = hitDiceToSpend(d.hitDice, play.hitDiceUsed, Infinity).length;

	// source 'pact' spends a Pact Magic slot; otherwise a regular slot of that level is used
	const cast = (spell, level, source) => {
		if (level > 0) {
			if (source === 'pact' || d.slots.type === 'pact') setPlay({ pactUsed: play.pactUsed + 1 });
			else setPlay({ slotsUsed: { ...play.slotsUsed, [level]: (play.slotsUsed[level] || 0) + 1 } });
		}
		if (spell.concentration) setPlay({ concentration: spell.name });
		const how = level > 0 ? `level ${level} ${source === 'pact' || d.slots.type === 'pact' ? 'pact slot' : 'slot'}` : 'cantrip';
		// a spell with damage or healing dice rolls them: bigger with a higher slot (or the caster's level for a cantrip)
		const stats = (d.spellStatsList || []).find((x) => x.index === spell.casterIndex) || d.spellStats;
		const dice = getSpellRoll(spell, { slotLevel: level, characterLevel: d.level, abilityMod: stats ? d.mods[stats.abilityKey] : 0 });
		if (dice) {
			const rolled = rollSpell(dice);
			addLog(`Cast ${spell.name}`, rolled.total, `${rolled.detail} · ${how}`);
		} else {
			addLog(`Cast ${spell.name}`, '—', how);
		}
	};

	// Casting a spell a magic item grants: it spends one of the spell's own uses (never a spell slot) and rolls its dice at the level
	// the item casts it at
	// charges: how many of the item's charges to spend (a spell that uses charges; more than its cost casts it higher when allowed)
	const castItemSpell = (spell, charges) => {
		if (!spell.active) return;
		const key = itemSpellKey({ name: spell.fromItem }, spell);
		const usesMax = abilityMaxUses(spell, d.prof);
		const usesUsed = Number((play.charges || {})[key]) || 0;
		if (usesMax !== null && usesUsed >= usesMax) return;
		// the item's charges
		const item = getCustomGear(view).find((i) => i.name === spell.fromItem);
		const spend = spell.cost > 0 ? Math.max(spell.cost, Number(charges) || spell.cost) : 0;
		const chargesUsed = Number((play.charges || {})[spell.fromItem]) || 0;
		const chargesMax = item ? itemMaxCharges(item, d.prof) : 0;
		if (spend > 0 && chargesMax - chargesUsed < spend) return;
		const castLevel = Math.min(9, spell.castLevel + (spell.upcast ? spend - spell.cost : 0));
		if (usesMax !== null || spend > 0) {
			setPlay({ charges: { ...(play.charges || {}), ...(usesMax !== null ? { [key]: usesUsed + 1 } : {}), ...(spend > 0 ? { [spell.fromItem]: chargesUsed + spend } : {}) } });
		}
		if (spell.concentration) setPlay({ concentration: spell.name });
		const stats = itemSpellStats(d, spell);
		const dice = getSpellRoll(spell, { slotLevel: castLevel, characterLevel: d.level, abilityMod: stats ? stats.mod : 0 });
		const how = [
			spell.level === 0 ? 'cantrip' : `cast at level ${castLevel}`, spell.fromItem,
			spend > 0 ? `${spend} charge${spend === 1 ? '' : 's'} (${chargesMax - chargesUsed - spend}/${chargesMax} left)` : '',
			usesMax !== null ? `${usesMax - usesUsed - 1}/${usesMax} uses left` : '',
		].filter(Boolean).join(' · ');
		if (dice) {
			const rolled = rollSpell(dice);
			addLog(`Cast ${spell.name}`, rolled.total, `${rolled.detail} · ${how}`);
		} else {
			addLog(`Cast ${spell.name}`, '—', how);
		}
	};

	const exportJson = () => {
		const blob = new Blob([JSON.stringify({ character, play }, null, 2)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `${(character.info.name || 'character').replace(/\s+/g, '-')}.json`;
		a.click();
		URL.revokeObjectURL(a.href);
	};
	const importJson = (file) => {
		const reader = new FileReader();
		reader.onload = () => {
			try {
				const data = JSON.parse(reader.result);
				if (!data.character?.classInfo) throw new Error('not a character file');
				importCharacter(data);
			} catch (e) {
				window.alert('That file is not a saved dndBuilder character.');
			}
		};
		reader.readAsText(file);
	};

	return (
		<Box sx={{ minHeight: '100vh', paddingBottom: 16 }}>
			<Container maxWidth="lg" sx={{ paddingTop: 2 }}>
				<Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, marginBottom: 2 }}>
					<Button startIcon={<ArrowBackIcon />} href="#/finalize">Back to builder</Button>
					<Box sx={{ flex: 1 }} />
					<CharacterLibrary />
					<Button startIcon={<DownloadIcon />} onClick={exportJson}>Export</Button>
					<Button startIcon={<UploadIcon />} onClick={() => fileInput.current?.click()}>Import</Button>
					<input
						ref={fileInput}
						type="file"
						accept="application/json,.json"
						hidden
						onChange={(e) => { if (e.target.files[0]) importJson(e.target.files[0]); e.target.value = ''; }}
					/>
				</Box>

				<HeaderPanel character={character} d={d} play={play} setPlay={setPlay} hp={hp} onRoll={roll} onRest={askRest} onExhaustion={setExhaustion} />
				<RestDialog
					open={!!confirmingRest}
					title={confirmingRest === 'long' ? 'Take a long rest?' : 'Take a short rest?'}
					confirmLabel={confirmingRest === 'long' ? 'Long rest' : 'Short rest'}
					summary={confirmingRest ? restSummary(confirmingRest) : null}
					onCancel={() => setConfirmingRest(null)}
					onConfirm={confirmRest}
				>
					{confirmingRest === 'short' && (
						<HitDiceSpender
							left={hitDiceLeftNow}
							value={Math.min(hitDiceToSpendCount, hitDiceLeftNow)}
							onChange={setHitDiceToSpendCount}
							dice={hitDiceLeftByDie(d.hitDice, play.hitDiceUsed).map((x) => `${x.count}d${x.die}`).join(' + ')}
							con={d.mods.con}
							hp={`${play.hpCurrent} / ${d.hpMax}`}
						/>
					)}
				</RestDialog>

				<Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '340px minmax(0, 1fr)' }, gap: 2, marginTop: 2, alignItems: 'start' }}>
					{!isMobile && <AbilityPanels d={d} play={play} setPlay={setPlay} onRoll={roll} />}
					<Box>
						{isMobile && <Box sx={{ marginBottom: 1.5 }}><RollModeToggle play={play} setPlay={setPlay} /></Box>}
						<Tabs value={activeTab} onChange={(_, v) => setTabName(v)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile sx={{ borderBottom: 1, borderColor: 'divider', marginBottom: 2 }}>
							{tabNames.map((t) => <Tab key={t} label={t} value={t} />)}
						</Tabs>
						{activeTab === 'Stats' && <AbilityPanels d={d} play={play} setPlay={setPlay} onRoll={roll} showRollMode={false} />}
						{activeTab === 'Actions' && <ActionsTab character={view} d={d} play={play} setPlay={setPlay} onAttack={roll} onDamage={damage} onUseAbility={useItemAbility} onCastItemSpell={castItemSpell} onUseTrait={useTrait} onSpendSorcery={spendSorcery} onCreateSlot={createSpellSlot} onConvertSlot={convertSpellSlot} />}
						{activeTab === 'Spells' && <SpellsTab character={view} setPrepared={setPrepared} d={d} play={play} setPlay={setPlay} onCast={cast} onCastItemSpell={castItemSpell} onAttack={roll} onDamage={damage} onSpendSorcery={spendSorcery} onCreateSlot={createSpellSlot} onConvertSlot={convertSpellSlot} />}
						{activeTab === 'Inventory' && <InventoryTab character={character} d={d} play={play} setPlay={setPlay} />}
						{activeTab === 'Features' && <FeaturesTab character={view} d={d} play={play} />}
						{activeTab === 'Notes' && <NotesTab character={character} play={play} setPlay={setPlay} updateInfo={updateInfo} />}
					</Box>
				</Box>
			</Container>
			<RollLog entries={log} onFreeRoll={freeRoll} />
		</Box>
	);
}
