// Fills DnD_Beyond_Character_Sheet.pdf from a built character. Works for 2014 and 2024 characters. The template's main page
// and spell page are filled in; its features, equipment and background pages are replaced by pages laid out to fit the
// character (see columnPages.js).
// The sheet's fields are looked up by name with spacing and case ignored (some names carry trailing spaces); the spell
// page is a table whose rows are listed in beyondSpellRows.js.
// Nothing is cut off: what does not fit a box, a cell or a table is put on pages added after the sheet (see sheetText.js).
import { ABILITY_KEYS, formatSigned, getModifier } from '../../utils/abilityScore';
import {
	getArmorClass, getArmorProficiencies, getAttacks, getBackground, getClass, getClassFeatureNames, getFinalAbilities,
	getHitPoints, getLanguages, getLevel, getOriginFeats, getProficiencyBonus, getRace, getSavingThrows, getSenseRanges, getSkillBonuses, getSpeeds,
	getSpellcastingStats, getSpellcastingStatsList, getSpellSlots, getSubrace, getWeaponProficiencies, getCarriedGold, getClassToolProficiencies,
	getHitDice, getInitiative, is2024,
} from '../../utils/characterCalc';
import { getEditionData } from '../../data';
import { getClassLevelOf, getClassViews } from '../../utils/multiclass';
import { getActiveChoiceDefs, getChoiceValues, getSheetFeatures } from '../../utils/classChoices';
import { getBackgroundChoiceSummaries, getBackgroundTools } from '../../utils/backgroundChoices';
import { getRaceChoiceSummaries, getRaceSpellInfo, getRaceTools } from '../../utils/raceChoices';
import { getCharacterFeats, getFeatGrantedSpells } from '../../utils/featSpells';
import { richToPlain } from '../../utils/richText';
import { describeItemBonuses, describeMagicItem, getAttunedNames, getCustomGear, getItemSkillPick, MAX_ATTUNED, getOwnedItems, getTotalWeight, getWeaponData, getWornArmorName } from '../../utils/equipment';
import { abilityMaxUses, itemMaxCharges } from '../sheet/itemCharges';
import { getItemSpells } from '../../utils/itemSpells';
import { splitGold } from '../../utils/currency';
import { getSelectedSpells } from '../../utils/spells';
import { getAlwaysPrepared } from '../../utils/spells2014';
import SPELL_ROWS from './beyondSpellRows';
import { featuresMarkdown, removeTablePointers } from './featureText';
import { heading, plainToMarkdown, table } from './pageMarkdown';
import { addColumnPages, appendOverflowPages } from './columnPages';
import { createOverflow, fitBoxes, fitLine, makeSafe, flattenSheet, uprightFields, MORE } from './sheetText';

const norm = (s) => String(s).replace(/\s+/g, ' ').trim().toLowerCase();

// ---- text helpers ------------------------------------------------------------------------------------------------

// ---- the filler -------------------------------------------------------------------------------------------------------

function createFiller(form, font, overflow) {
	const safe = makeSafe(font);
	const byName = new Map(form.getFields().map((f) => [norm(f.getName()), f]));
	const missing = new Set();
	const lookup = (name) => {
		const f = byName.get(norm(name));
		if (!f) { missing.add(name); return null; }
		return f;
	};
	const boxOf = (field) => {
		const widget = field.acroField.getWidgets()[0];
		return { ...widget.getRectangle(), border: widget.getBorderStyle()?.getWidth() ?? 0 };
	};
	const write = (field, str, size, multiline = false) => {
		if (multiline) field.enableMultiline();
		field.setFontSize(size);
		field.setText(str);
	};

	return {
		missing,
		safe,
		overflow,
		// A single line that shrinks to fit its box. If it is still too wide it is shortened, and the whole of it goes on the added
		// pages after `label`. Pass label: null when the caller records the whole row itself. Returns false when shortened.
		text(name, value, { max = 9, min, label = '' } = {}) {
			const f = lookup(name);
			if (!f) return true;
			const str = safe(value).replace(/\s*\n\s*/g, ' ').trim();
			if (!str) return true;
			const fitted = fitLine(font, str, boxOf(f), { max, min });
			write(f, fitted.text, fitted.size, fitted.multiline);
			if (fitted.truncated && label !== null) overflow.add('Entries shortened on the sheet', label ? `${label}: ${str}` : str);
			return !fitted.truncated;
		},
		// Several lines in a box, at the biggest readable font at which all of it fits; the rest goes on the added pages under `title`.
		block(name, value, { max = 8, min, title = name } = {}) {
			const f = lookup(name);
			if (!f) return;
			const str = safe(value).trim();
			if (!str) return;
			const { size, columns, rest } = fitBoxes(font, str, [boxOf(f)], { max, min });
			write(f, columns[0], size, true);
			if (rest) overflow.add(`${title} (continued)`, rest);
		},
		// Would this text fit its box at a readable size?
		fits(name, value, { max = 8 } = {}) {
			const f = lookup(name);
			return !f || !fitBoxes(font, safe(value).trim(), [boxOf(f)], { max }).rest;
		},
	};
}

// ---- small derivations -----------------------------------------------------------------------------------------------

const ABILITY_ABBR = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
const ABILITY_BY_NAME = { strength: 'STR', dexterity: 'DEX', constitution: 'CON', intelligence: 'INT', wisdom: 'WIS', charisma: 'CHA' };

const ABILITY_FIELDS = {
	str: { score: 'STR', mod: 'STRmod', prof: 'StrProf', save: 'ST Strength' },
	dex: { score: 'DEX', mod: 'DEXmod', prof: 'DexProf', save: 'ST Dexterity' },
	con: { score: 'CON', mod: 'CONmod', prof: 'ConProf', save: 'ST Constitution' },
	int: { score: 'INT', mod: 'INTmod', prof: 'IntProf', save: 'ST Intelligence' },
	wis: { score: 'WIS', mod: 'WISmod', prof: 'WisProf', save: 'ST Wisdom' },
	cha: { score: 'CHA', mod: 'CHamod', prof: 'ChaProf', save: 'ST Charisma' },
};

// skill key -> [bonus field, proficiency marker field, ability label field]
const SKILL_FIELDS = {
	acrobatics: ['Acrobatics', 'AcrobaticsProf', 'AcrobaticsMod'],
	animalHandling: ['Animal', 'AnimalHandlingProf', 'AnimalMod'],
	arcana: ['Arcana', 'ArcanaProf', 'ArcanaMod'],
	athletics: ['Athletics', 'AthleticsProf', 'AthleticsMod'],
	deception: ['Deception', 'DeceptionProf', 'DeceptionMod'],
	history: ['History', 'HistoryProf', 'HistoryMod'],
	insight: ['Insight', 'InsightProf', 'InsightMod'],
	intimidation: ['Intimidation', 'IntimidationProf', 'IntimidationMod'],
	investigation: ['Investigation', 'InvestigationProf', 'InvestigationMod'],
	medicine: ['Medicine', 'MedicineProf', 'MedicineMod'],
	nature: ['Nature', 'NatureProf', 'NatureMod'],
	perception: ['Perception', 'PerceptionProf', 'PerceptionMod'],
	performance: ['Performance', 'PerformanceProf', 'PerformanceMod'],
	persuasion: ['Persuasion', 'PersuasionProf', 'PersuasionMod'],
	religion: ['Religion', 'ReligionProf', 'ReligionMod'],
	sleightOfHand: ['SleightofHand', 'SleightOfHandProf', 'SleightofHandMod'],
	stealth: ['Stealth', 'StealthProf', 'StealthMod'],
	survival: ['Survival', 'SurvivalProf', 'SurvivalMod'],
};

const traitsOf = (character) => {
	const race = getRace(character);
	const sub = getSubrace(character);
	return [...(race?.traits || []), ...(sub?.traits || [])];
};

// Senses such as "Darkvision 60 ft.": the race's traits plus what carried magic items add (see getSenseRanges).
export function getSenses(character) {
	return Object.entries(getSenseRanges(character)).map(([k, r]) => `${k.charAt(0).toUpperCase()}${k.slice(1)} ${r} ft.`);
}

// Damage resistances / immunities and "advantage on saving throws against..." lines from the race's traits.
export function getDefenses(character) {
	const resist = [];
	const saves = [];
	traitsOf(character).forEach((t) => {
		const text = String(t.description || '').replace(/\s+/g, ' ');
		text.split(/[.!]\s+/).forEach((s) => {
			const r = s.match(/resistance to ([a-z, and]+?) damage/i);
			if (r) resist.push(`Resistance: ${r[1].replace(/\s+/g, ' ')}`);
			if (/immun(e|ity) to/i.test(s) && !/spell|can't|cannot/i.test(s.slice(0, 20))) resist.push(s.trim().replace(/\.$/, ''));
			if (/advantage on saving throws against/i.test(s)) saves.push(s.replace(/^You have /i, '').replace(/^you /i, '').trim().replace(/\.$/, ''));
		});
	});
	return { defenses: [...new Set(resist)].join('\n'), saves: [...new Set(saves)].join('\n') };
}

const castingTimeShort = (t) => {
	const s = String(t || '').split(',')[0].trim();
	let m = s.match(/^(\d+)\s*(bonus action|action|reaction)/i);
	if (m) return `${m[1]}${{ 'bonus action': 'BA', action: 'A', reaction: 'R' }[m[2].toLowerCase()]}`;
	m = s.match(/^(\d+)\s*(minute|hour)s?/i);
	if (m) return `${m[1]}${m[2][0].toLowerCase()}`;
	return s.slice(0, 5);
};
const rangeShort = (r) => String(r || '').replace(/\s*feet/gi, ' ft').replace(/-foot/gi, '-ft').replace(/\s*miles?/gi, ' mi').replace(/Self \((.*)\)/, 'Self/$1');
const durationShort = (d) => String(d || '').replace(/Concentration, up to /i, 'C: ').replace(/Instantaneous/i, 'Instant').replace(/ minutes?/gi, 'm').replace(/ hours?/gi, 'h').replace(/ rounds?/gi, 'rd').replace(/ days?/gi, 'd').replace(/Until dispelled/i, 'Until dispelled');
const componentsShort = (c) => String(c || '').replace(/\s*\(.*\)/, '').replace(/\s*,\s*/g, ',').replace(/\s+/g, '');

// What the spell asks of its target: a saving throw ability, a spell attack roll, or nothing.
function saveOrHit(spell, attackBonus) {
	const text = String(spell.description || '');
	const save = text.match(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i);
	if (save) return ABILITY_BY_NAME[save[1].toLowerCase()];
	if (/\b(ranged|melee) spell attack\b/i.test(text)) return attackBonus === undefined ? 'ATK' : formatSigned(attackBonus);
	return '--';
}

function spellSourceOf(character, spell, className, always, grants) {
	if (always.has(spell.name)) return always.get(spell.name);
	if (grants.has(spell.name)) return grants.get(spell.name);
	if (spell.classes && className && !spell.classes.includes(className)) return 'Other';
	return className || '';
}

// Where each non-class spell comes from (a feat, the species, a subclass), for the Source column.
function spellOrigins(character) {
	const always = new Map();
	const grants = new Map();
	if (!is2024(character)) {
		try { getAlwaysPrepared(character).forEach((sp) => always.set(sp.name, sp.from)); } catch (e) { /* no subclass spells */ }
		try { getFeatGrantedSpells(character).forEach((sp) => grants.set(sp.name, sp.from)); } catch (e) { /* no feat spells */ }
		try {
			const raceName = getSubrace(character)?.name || getRace(character)?.name || 'Species';
			getRaceSpellInfo(character).fixed.forEach((sp) => grants.set(sp.name, raceName));
			Object.entries(character.race?.choices || {}).filter(([k]) => /^cantrip:/.test(k)).forEach(([, v]) => (v || []).forEach((n) => grants.set(n, raceName)));
		} catch (e) { /* no racial spells */ }
	}
	return { always, grants };
}

const ordinal = (n) => ({ 1: '1st', 2: '2nd', 3: '3rd' }[n] || `${n}th`);

// ---- the main function -------------------------------------------------------------------------------------------------------

const ATTACK_ROWS = 6;
const REPLACED_PAGES = 3; // the template's pages 2 to 4

export function fillBeyondSheet(pdfDoc, character, font, boldFont, italicFont) {
	const form = pdfDoc.getForm();
	uprightFields(form);
	const overflow = createOverflow();
	const f = createFiller(form, font, overflow);
	const { info } = character;
	const cls = getClass(character);
	const race = getRace(character);
	const subrace = getSubrace(character);
	const bg = getBackground(character);
	const level = getLevel(character);
	const finals = getFinalAbilities(character);
	const prof = getProficiencyBonus(level);
	const picked = !!cls;
	const edition2024 = is2024(character);
	// "Champion Fighter 3 / Evocation Wizard 2": each class with its level (and subclass, in 2014)
	const classLabel = picked ? getClassViews(character).filter((v) => v.classInfo.className).map((v) => {
		const sub = !edition2024 && v.classInfo.subclass ? v.classInfo.subclass : '';
		return `${sub ? `${sub} ` : ''}${v.classInfo.className} ${getClassLevelOf(v)}`;
	}).join(' / ') : '';
	const classNames = getClassViews(character).map((v) => v.classInfo.className);
	const speciesLabel = race ? (subrace ? subrace.name : race.name) : '';
	const bgLabel = bg ? (bg.name === 'Custom' ? character.background.customName : bg.name) : '';

	// ---- page 1 header
	f.text('CharacterName', info.name, { max: 13, label: 'Character name' });
	f.text('CLASS  LEVEL', classLabel, { max: 9, label: 'Class and level' });
	f.text('PLAYER NAME', info.player, { max: 9, label: 'Player name' });
	f.text('RACE', speciesLabel, { max: 9, label: 'Race' });
	f.text('BACKGROUND', bgLabel, { max: 9, label: 'Background' });

	// ---- abilities, saves, skills
	const saves = getSavingThrows(character);
	ABILITY_KEYS.forEach((k) => {
		const af = ABILITY_FIELDS[k];
		if (finals[k] !== '') {
			f.text(af.score, finals[k], { max: 15 });
			f.text(af.mod, formatSigned(getModifier(finals[k])), { max: 9 });
		}
		const s = saves.find((x) => x.key === k);
		if (s && finals[k] !== '') {
			f.text(af.save, formatSigned(s.bonus), { max: 8 });
			if (picked && s.proficient) f.text(af.prof, '•', { max: 8 });
		}
	});
	const skillBonuses = getSkillBonuses(character);
	skillBonuses.forEach((s) => {
		const fields = SKILL_FIELDS[s.key];
		if (!fields) return;
		f.text(fields[2], ABILITY_ABBR[s.ability], { max: 6 });
		if (finals[s.ability] === '') return;
		f.text(fields[0], formatSigned(s.bonus), { max: 8 });
		if (s.expertise) f.text(fields[1], 'E', { max: 7 });
		else if (s.proficient) f.text(fields[1], 'P', { max: 7 });
	});
	const skillBonus = (key) => skillBonuses.find((s) => s.key === key)?.bonus ?? 0;
	if (finals.wis !== '') f.text('Passive1', 10 + skillBonus('perception'), { max: 11 });
	if (finals.wis !== '') f.text('Passive2', 10 + skillBonus('insight'), { max: 11 });
	if (finals.int !== '') f.text('Passive3', 10 + skillBonus('investigation'), { max: 11 });
	f.block('AdditionalSenses', getSenses(character).join('\n'), { max: 8, title: 'Senses' });

	// ---- combat numbers
	if (finals.dex !== '') f.text('Init', formatSigned(getInitiative(character)), { max: 14 });
	f.text('AC', picked || finals.dex !== '' ? getArmorClass(character) : '', { max: 15 });
	if (picked) f.text('ProfBonus', formatSigned(prof), { max: 11 });
	const casting = getSpellcastingStats(character);
	const castingList = getSpellcastingStatsList(character);
	if (casting) {
		f.text('AbilitySaveScore1', casting.ability.slice(0, 3).toUpperCase(), { max: 7 });
		f.text('AbilitySaveDC', casting.saveDc, { max: 11 });
	}
	// a second spellcasting class gets the sheet's second set of boxes
	if (castingList[1]) {
		f.text('AbilitySaveScore2', castingList[1].ability.slice(0, 3).toUpperCase(), { max: 7 });
		f.text('AbilitySaveDC2', castingList[1].saveDc, { max: 11 });
	}
	if (race) {
		// walking first, then any other speed the race or a magic item gives
		const names = { walk: 'Walking', swim: 'Swimming', climb: 'Climbing', fly: 'Flying', burrow: 'Burrowing' };
		const speeds = getSpeeds(character);
		f.block('Speed', Object.keys(names).filter((k) => k in speeds).map((k) => `${speeds[k]} ft. (${names[k]})`).join('\n'), { max: 9, min: 5.5, title: 'Speed' });
	}
	if (picked) {
		f.text('MaxHP', getHitPoints(character), { max: 15 });
		f.text('Total', getHitDice(character).map((x) => `${x.count}d${x.die}`).join(' + '), { max: 9 });
	}
	const { defenses, saves: saveNotes } = getDefenses(character);
	f.block('Defenses', defenses, { max: 7.5, title: 'Defenses' });
	f.block('SaveModifiers', saveNotes, { max: 7, title: 'Saving throw modifiers' });

	// ---- attacks: weapons first, then attack-roll cantrips
	const weaponData = getWeaponData(character);
	const rows = getAttacks(character).map((a) => {
		const w = weaponData.find((x) => x.name === a.name);
		const props = w ? [...(w.properties || []), w.range ? `range ${w.range}` : ''].filter(Boolean).join(', ') : '';
		// a weapon with several damage types ("2d6+3 Slashing / Bludgeoning / Lightning") would not fit the box: shorten the types
		const damage = a.damage.includes(' / ') ? a.damage.replace(/^(\S+) (.*)$/,(_, dice, types) => `${dice} ${types.split(' / ').map((t) => t.slice(0, 4)).join('/')}`) : a.damage;
		return { name: a.name, bonus: a.attackBonus, damage, notes: [a.spellAttack ? 'Spell attack' : '', props, a.mastery ? `Mastery: ${a.mastery}` : ''].filter(Boolean).join('; ') };
	});
	// spells that carried magic items let the character cast are listed too (their Source column names the item)
	const classSpells = getSelectedSpells(character);
	const spells = [...classSpells, ...getItemSpells(character).filter((s) => !classSpells.some((c) => c.name === s.name))];
	if (casting) {
		// attack cantrips deal more dice at 5th, 11th and 17th level
		const cantripTier = 1 + (level >= 5 ? 1 : 0) + (level >= 11 ? 1 : 0) + (level >= 17 ? 1 : 0);
		spells.filter((s) => s.level === 0 && /\b(ranged|melee) spell attack\b/i.test(s.description || '')).forEach((s) => {
			const dmg = String(s.description).match(/(\d+)d(\d+)\s+(\w+)\s+damage/i);
			const scales = /5th level/i.test(`${s.higherLevels || ''} ${s.description || ''}`);
			const damage = dmg ? `${Number(dmg[1]) * (scales ? cantripTier : 1)}d${dmg[2]} ${dmg[3]}` : '';
			rows.push({ name: s.name, bonus: formatSigned(casting.attackBonus), damage, notes: `Cantrip; ${rangeShort(s.range)}; ${componentsShort(s.components)}` });
		});
	}
	const attackLine = (r) => `${r.name}: ${[`${r.bonus} to hit`, r.damage, r.notes].filter(Boolean).join(', ')}`;
	rows.slice(0, ATTACK_ROWS).forEach((r, i) => {
		const n = i + 1;
		const whole = [
			f.text(n === 1 ? 'Wpn Name' : `Wpn Name ${n}`, r.name, { max: 9, label: null }),
			f.text(`Wpn${n} AtkBonus`, r.bonus, { max: 9, label: null }),
			f.text(`Wpn${n} Damage`, r.damage, { max: 8, label: null }),
			f.text(`Wpn Notes ${n}`, r.notes, { max: 7.5, label: null }),
		];
		if (whole.includes(false)) overflow.add('Attacks shortened on the sheet', attackLine(r));
	});
	rows.slice(ATTACK_ROWS).forEach((r) => overflow.add('More attacks and cantrips', attackLine(r)));

	// ---- proficiencies and languages
	const toolNames = [];
	if (!edition2024) {
		const classTools = getClassToolProficiencies(character);
		if (classTools) toolNames.push(classTools);
	} else if (cls && cls.toolProficiencies && !/^none$/i.test(cls.toolProficiencies)) toolNames.push(cls.toolProficiencies);
	if (!edition2024) {
		const values = getChoiceValues(character);
		getActiveChoiceDefs(character).filter((d) => d.kind === 'tools').forEach((d) => (values[d.id] || []).forEach((t) => toolNames.push(t)));
		toolNames.push(...new Set(getRaceTools(character)), ...new Set(getBackgroundTools(character)));
	} else if (bg?.name === 'Custom' && character.background.customProficiency) toolNames.push(character.background.customProficiency);
	else if (bg?.toolProficiencies) toolNames.push(bg.toolProficiencies);
	if (picked) {
		const profText = [
			'=== ARMOR ===', getArmorProficiencies(character) || 'None', '',
			'=== WEAPONS ===', getWeaponProficiencies(character) || 'None', '',
			'=== TOOLS ===', [...new Set(toolNames)].join(', ') || 'None', '',
			'=== LANGUAGES ===', getLanguages(character).join('; '),
		].join('\n');
		f.block('ProficienciesLang', profText, { max: 8, title: 'Proficiencies and languages' });
	}

	// ---- features, traits and feats (for the feature pages)
	const featureBlocks = [];
	const feats = edition2024 ? getOriginFeats(character) : getCharacterFeats(character).map((x) => x.feat);
	if (picked) {
		featureBlocks.push({ title: `=== ${[...new Set(classNames.filter(Boolean))].join(' / ').toUpperCase()} FEATURES ===`, items: (edition2024 ? getClassFeatureNames(cls, level).map((n) => ({ name: n, text: '' })) : getSheetFeatures(character).filter((x) => !(/\(feat\)/.test(x.label) && feats.includes(x.shortLabel))).map((x) => ({ name: x.label, text: x.printDescription || '' }))) });
	}
	if (race) {
		const items = traitsOf(character).map((t) => ({ name: t.name, text: t.description || '' }));
		if (!edition2024) getRaceChoiceSummaries(character).forEach((l) => items.push({ name: l, text: '' }));
		if (items.length) featureBlocks.push({ title: `=== ${(speciesLabel || 'SPECIES').toUpperCase()} TRAITS ===`, items });
	}
	if (feats.length) {
		const featData = getEditionData(character.edition).feats || [];
		featureBlocks.push({ title: '=== FEATS ===', items: [...new Set(feats)].map((n) => ({ name: n, text: (featData.find((x) => x.name === n) || {}).description || '' })) });
	}
	const bgItems = [];
	if (!edition2024 && bg?.features) bg.features.filter((x) => x.description).forEach((x) => bgItems.push({ name: `${x.name} (${bg.name})`, text: removeTablePointers(x.description) }));
	else if (bg?.feature?.name) bgItems.push({ name: `${bg.feature.name} (${bg.name})`, text: bg.feature.description || '' });
	if (!edition2024) getBackgroundChoiceSummaries(character).forEach((l) => bgItems.push({ name: l, text: '' }));
	if (bgItems.length) featureBlocks.push({ title: `=== ${(bgLabel || 'BACKGROUND').toUpperCase()} ===`, items: bgItems });
	// the player's own magic items: what they are, their charges and abilities
	const carriedNames = new Set(getOwnedItems(character).map((i) => i.name));
	const magic = getCustomGear(character).filter((i) => carriedNames.has(i.name) && (i.description || i.abilities?.length || i.spells?.length || itemMaxCharges(i, prof) > 0 || i.bonuses));
	const attunedNow = getAttunedNames(character, carriedNames);
	const bonusLine = describeItemBonuses;
	const usesLine = (a) => { const max = abilityMaxUses(a, prof); return max === null ? '' : ` [${max}/${a.uses.on ? a.uses.on.toLowerCase() : 'rest'}]`; };
	if (magic.length) {
		featureBlocks.push({
			title: '=== MAGIC ITEMS ===',
			items: magic.map((item) => ({
				name: [item.name, describeMagicItem(item) && `(${describeMagicItem(item)})`, item.attunement && (attunedNow.includes(item.name) ? '[attuned]' : '[not attuned]')].filter(Boolean).join(' '),
				text: [
					itemMaxCharges(item, prof) > 0 ? `Charges: ${itemMaxCharges(item, prof)}${item.charges.recharge ? `, regains ${item.charges.recharge} after a ${String(item.charges.on || 'Long rest').toLowerCase()}` : ''}.` : '',
					bonusLine(item.bonuses, getItemSkillPick(character, item.name)) ? `Bonus${item.attunement ? ' while attuned' : ''}: ${bonusLine(item.bonuses, getItemSkillPick(character, item.name))}.` : '',
					richToPlain(item.description),
					...(item.spells || []).map((sp) => { const max = abilityMaxUses(sp, prof); return `Casts ${sp.name}${Number(sp.level) > 0 ? ` at level ${sp.level}` : ''}: ${max === null ? 'no limit' : `${max}/${sp.uses.on ? sp.uses.on.toLowerCase() : 'rest'}`}${sp.ability ? ` (${sp.ability.toUpperCase()})` : ''}.`; }),
				].filter(Boolean).join('\n'),
				abilities: (item.abilities || []).map((a) => ({
					name: `${a.name}${a.activation ? ` (${a.activation.toLowerCase()})` : ''}${a.cost ? ` [${a.cost} charge${a.cost === 1 ? '' : 's'}]` : ''}${usesLine(a)}`,
					text: [richToPlain(a.description), a.dice ? `Roll ${a.dice}${a.diceLabel ? ` ${a.diceLabel}` : ''}.` : ''].filter(Boolean).join('\n'),
				})),
			})),
		});
	}
	// A short list of key features and traits for the ACTIONS boxes on page 1: names only, without where they come from.
	if (picked) fillNameList(f, 'Actions1', getClassFeatureGroups(character, cls, level), 'Class features');
	if (race) fillNameList(f, 'Actions2', [{ title: `=== ${(speciesLabel || 'SPECIES').toUpperCase()} TRAITS ===`, names: traitsOf(character).map((t) => t.name) }], 'Traits');

	// ---- equipment and coins (for the equipment pages)
	const owned = getOwnedItems(character);
	const worn = getWornArmorName(character);
	const weightOf = (item) => {
		const w = Math.round((Number(item.weight) || 0) * (item.quantity || 1) * 100) / 100;
		return w ? `${w} lb.` : '';
	};
	// `slots` empty rows are added to make up that many, to write in
	const itemTable = (items, slots = 0) => table(['Name', 'Qty', 'Weight'], [
		...items.map((item) => [`${item.name}${item.name === worn ? ' (worn)' : ''}`, String(item.quantity || 1), weightOf(item)]),
		...Array.from({ length: Math.max(0, slots - items.length) }, () => ['', '', '']),
	]);
	// a section with nothing in it is left out
	const sectionsMarkdown = (sections) => sections.filter(([, body]) => body).map(([title, body]) => `${heading(2, title)}\n\n${body}`).join('\n\n');
	const coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, ...splitGold(getCarriedGold(character) || 0) };
	const carrying = [
		['Coins', ['cp', 'sp', 'ep', 'gp', 'pp'].filter((k) => coins[k]).map((k) => `${coins[k]} ${k.toUpperCase()}`).join(', ')],
		['Weight carried', owned.length ? `${Math.round(getTotalWeight(character) * 100) / 100} lb.` : ''],
		['Encumbered', Number(finals.str) ? `${finals.str * 5} lb.` : ''],
		['Push / drag / lift', Number(finals.str) ? `${finals.str * 30} lb.` : ''],
	].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');
	const equipmentMarkdown = sectionsMarkdown([
		['Coins and carrying', carrying],
		['Attuned magic items', itemTable(attunedNow.map((name) => owned.find((x) => x.name === name)), MAX_ATTUNED)],
		['Equipment', itemTable(owned)],
	]);

	// ---- background and appearance (for the background pages)
	const details = [
		['Size', race?.size], ['Age', info.age], ['Height', info.height], ['Weight', info.weight], ['Alignment', info.alignment],
		['Skin', info.skin], ['Eyes', info.eyes], ['Hair', info.hair],
	].filter(([, value]) => value).map(([label, value]) => plainToMarkdown(`${label}: ${value}`)).join('\n');
	const backgroundMarkdown = sectionsMarkdown([
		['Details', details],
		...[
			['Personality traits', character.background.personalityTraits], ['Ideals', character.background.ideals],
			['Bonds', character.background.bonds], ['Flaws', character.background.flaws], ['Character backstory', info.backstory],
		].map(([title, text]) => [title, plainToMarkdown(text)]),
	]);

	// ---- spells (page 5)
	if (casting && cls) {
		// the sheet has one casting header; a multiclassed caster lists each class's numbers side by side
		f.text('spellCastingClass0', castingList.map((c) => c.className.split(' (')[0]).join(' / '), { max: 11 });
		f.text('spellCastingAbility0', castingList.map((c) => c.ability.slice(0, 3).toUpperCase()).join('/'), { max: 13 });
		f.text('spellSaveDC0', castingList.map((c) => c.saveDc).join('/'), { max: 14 });
		f.text('spellAtkBonus0', castingList.map((c) => formatSigned(c.attackBonus)).join('/'), { max: 14 });
	}
	fillSpellTable(f, character, spells, casting, cls, castingList, classNames);

	const filled = flattenSheet(pdfDoc, font);

	// the template's features, equipment and background pages give way to pages laid out to fit this character
	for (let i = 0; i < REPLACED_PAGES; i++) pdfDoc.removePage(1);
	const fonts = { font, boldFont: boldFont || font, italicFont: italicFont || boldFont || font };
	let detailPages = 0;
	const groups = [
		['Features & Traits', featuresMarkdown(featureBlocks)],
		['Equipment', equipmentMarkdown],
		['Background', backgroundMarkdown],
	].map(([title, markdown]) => {
		const result = addColumnPages(pdfDoc, fonts, markdown, {
			// the equipment list ends in empty rows, for what is picked up later
			fillLastTable: title === 'Equipment', title: info.name ? `${info.name} - ${title}` : title, index: 1 + detailPages });
		detailPages += result.pages;
		return { title, markdown, ...result };
	});

	const addedPages = appendOverflowPages(pdfDoc, fonts, overflow.sections(), { name: info.name });
	return { missing: [...f.missing], addedPages, detailPages, details: groups, overflow: overflow.sections(), filled };
}

// ---- the names on page 1 --------------------------------------------------------------------------------------------

// The class features as lists of bare names. A multiclassed character gets one list under each class's name.
function getClassFeatureGroups(character, cls, level) {
	if (is2024(character)) return [{ title: '=== CLASS FEATURES ===', names: getClassFeatureNames(cls, level) }];
	const features = getSheetFeatures(character);
	const classNames = [...new Set(features.map((x) => x.className || ''))];
	return classNames.map((className) => ({
		title: `=== ${className ? `${className.toUpperCase()} FEATURES` : 'CLASS FEATURES'} ===`,
		names: [...new Set(features.filter((x) => (x.className || '') === className).map((x) => x.shortLabel))],
	}));
}

// One name to a line, or when that is too long for the box, the names run together; whatever still does not fit carries on
// onto the added pages.
function fillNameList(f, field, groups, title) {
	const filled = groups.filter((g) => g.names.length);
	if (!filled.length) return;
	const listed = filled.map((g) => [g.title, ...g.names].join('\n')).join('\n');
	const compact = filled.map((g) => `${g.title}\n${g.names.join(', ')}`).join('\n');
	f.block(field, f.fits(field, listed) ? listed : compact, { max: 8, title });
}

// ---- spells: header rows, spells and spacer rows flowed down the table ------------------------------------------------

function fillSpellTable(f, character, spells, casting, cls, castingList, classNames) {
	if (!spells.length) return;
	const slots = getSpellSlots(character);
	const slotText = (lvl) => {
		if (lvl === 0) return '(At Will)';
		let n = 0;
		if (slots?.type === 'standard') n = slots.slots[lvl] || 0;
		else if (slots?.type === 'pact' && slots.level === lvl) n = slots.count;
		if (slots?.pact && slots.pact.level === lvl) n += slots.pact.count; // Pact Magic slots next to a multiclass caster's regular ones
		return n ? `${n} Slot${n === 1 ? '' : 's'} ${'O'.repeat(Math.min(n, 4))}` : '';
	};
	const { always, grants } = spellOrigins(character);
	spells.forEach((s) => { if (s.fromItem) grants.set(s.name, s.fromItem); });
	const className = cls?.name;
	const levels = [...new Set(spells.map((s) => s.level))].sort((a, b) => a - b);

	const build = (spacers) => {
		const out = [];
		levels.forEach((lvl, i) => {
			if (i > 0 && spacers) out.push({ kind: 'blank' });
			out.push({ kind: 'header', name: lvl === 0 ? '=== CANTRIPS ===' : `=== ${ordinal(lvl)} LEVEL ===`, source: slotText(lvl) });
			spells.filter((s) => s.level === lvl).forEach((s) => out.push({ kind: 'spell', spell: s }));
		});
		return out;
	};
	let entries = build(true);
	if (entries.length > SPELL_ROWS.length) entries = build(false);
	// when the table is too short for them all, its last row points to the added pages, where the rest are listed
	let left = [];
	if (entries.length > SPELL_ROWS.length) {
		let end = SPELL_ROWS.length - 1;
		if (entries[end - 1].kind === 'header') end -= 1; // no level heading with nothing under it
		left = entries.slice(end);
		entries = [...entries.slice(0, end), { kind: 'more', name: MORE }];
	}

	// a spell's columns, in the order of the table
	const cellsOf = (s) => {
		// a spell is cast with the class it was learned with
		const spellClass = classNames && s.casterIndex !== undefined && classNames[s.casterIndex] ? classNames[s.casterIndex] : className;
		const spellStats = (castingList || []).find((c) => c.index === s.casterIndex) || casting;
		return {
			name: s.name,
			source: spellSourceOf(character, s, spellClass, always, grants),
			saveHit: saveOrHit(s, spellStats?.attackBonus),
			castingTime: castingTimeShort(s.castingTime),
			range: rangeShort(s.range),
			components: componentsShort(s.components),
			duration: durationShort(s.duration),
			notes: [s.concentration ? 'Concentration' : '', s.ritual ? 'Ritual' : ''].filter(Boolean).join(', '),
		};
	};
	const spellLine = (s) => {
		const c = cellsOf(s);
		const detail = [c.source, c.saveHit !== '--' ? `save/attack ${c.saveHit}` : '', `time ${c.castingTime}`, `range ${c.range}`, c.components, c.duration, c.notes].filter(Boolean).join('; ');
		return `${c.name}: ${detail}`;
	};

	entries.forEach((e, i) => {
		const row = SPELL_ROWS[i];
		if (!row || e.kind === 'blank') return;
		if (e.kind === 'header') { f.text(row.name, e.name, { max: 8 }); f.text(row.source, e.source, { max: 8 }); return; }
		if (e.kind === 'more') { f.text(row.name, e.name, { max: 8 }); return; }
		f.text(row.prepared, 'O', { max: 8 });
		const cells = cellsOf(e.spell);
		const whole = Object.entries(cells).map(([key, value]) => f.text(row[key], value, { max: key === 'name' ? 8 : 7.5, label: null }));
		if (whole.includes(false)) f.overflow.add('Spells shortened on the sheet', spellLine(e.spell));
	});
	left.forEach((e) => {
		if (e.kind === 'header') return;
		if (e.kind === 'spell') f.overflow.add('More spells', `${e.spell.level === 0 ? 'Cantrip' : `${ordinal(e.spell.level)} level`} - ${spellLine(e.spell)}`);
	});
}
