// Fills 5E_CharacterSheet_Fillable.pdf (the classic three page 2014 sheet) from a built character.
// Nothing is cut off: what does not fit its box is put on pages added after the sheet (see sheetText.js).
import { SPELL_FIELDS_2014 } from './spellFields2014';
import { getSelectedSpells } from '../../utils/spells';
import { ABILITY_KEYS, formatSigned, getModifier } from '../../utils/abilityScore';
import { appendOverflowPages } from './columnPages';
import { createOverflow, fitBoxes, fitLine, makeSafe, flattenSheet, uprightFields } from './sheetText';
import {
	getArmorClass, getAttacks, getBackground, getClass, getClassFeatureNames,
	getFinalAbilities, getHitPoints, getLanguages, getLevel, getProficiencyBonus, getRace,
	getSavingThrows, getSkillBonuses, getSpeed, getSpellSlots, getSpellcastingStats, getSpellcastingStatsList, getSubrace, getHitDice, getClassToolProficiencies,
	getArmorProficiencies, getCarriedGold, getInitiative, getOriginFeats, getWeaponProficiencies, is2024,
} from '../../utils/characterCalc';
import { getSheetFeatures } from '../../utils/classChoices';
import { getClassSummary } from '../../utils/multiclass';
import { getEquipmentLines } from '../../utils/equipment';
import { getRaceChoiceSummaries, getRaceTools } from '../../utils/raceChoices';
import { getBackgroundChoiceSummaries, getBackgroundTools } from '../../utils/backgroundChoices';

const SHEET_ABILITY_FIELDS = {
	str: ['STR', 'STRmod'], dex: ['DEX', 'DEXmod '], con: ['CON', 'CONmod'],
	int: ['INT', 'INTmod'], wis: ['WIS', 'WISmod'], cha: ['CHA', 'CHamod'],
};
const SHEET_SAVE_FIELDS = {
	str: ['ST Strength', 'Check Box 11'], dex: ['ST Dexterity', 'Check Box 18'],
	con: ['ST Constitution', 'Check Box 19'], int: ['ST Intelligence', 'Check Box 20'],
	wis: ['ST Wisdom', 'Check Box 21'], cha: ['ST Charisma', 'Check Box 22'],
};
const WEAPON_FIELDS = [
	['Wpn Name', 'Wpn1 AtkBonus', 'Wpn1 Damage'],
	['Wpn Name 2', 'Wpn2 AtkBonus ', 'Wpn2 Damage '],
	['Wpn Name 3', 'Wpn3 AtkBonus  ', 'Wpn3 Damage '],
];
// Spell slot total fields on page 3, in spell-level order (1st through 9th).
const SLOT_TOTAL_FIELDS = [19, 20, 21, 22, 23, 24, 25, 26, 27].map((n) => `SlotsTotal ${n}`);

export function fillSheet2014(pdfDoc, character, font) {
	const form = pdfDoc.getForm();
	uprightFields(form);
	const safe = makeSafe(font);
	const overflow = createOverflow();

	const textField = (name) => {
		try {
			return form.getTextField(name);
		} catch (e) {
			console.warn(`Missing PDF field "${name}"`);
			return null;
		}
	};
	const boxOf = (field) => {
		const widget = field.acroField.getWidgets()[0];
		return { ...widget.getRectangle(), border: widget.getBorderStyle()?.getWidth() ?? 0 };
	};
	const write = (field, text, size, multiline = false) => {
		if (multiline) field.enableMultiline();
		// Some sheet fields have no default-appearance string, which setFontSize requires.
		try {
			field.setFontSize(size);
		} catch (e) {
			field.acroField.setDefaultAppearance(`/Helv ${size} Tf 0 g`);
			field.setFontSize(size);
		}
		field.setText(text);
	};

	// A single line that shrinks to fit its box. If it is still too wide it is shortened, and the whole of it goes on the added
	// pages after `label`. Pass label: null when the caller records the whole row itself. Returns false when shortened.
	const setText = (name, value, { max = 28, min, label = '' } = {}) => {
		const field = textField(name);
		const str = safe(value).replace(/\s*\n\s*/g, ' ').trim();
		if (!field || !str) return true;
		const fitted = fitLine(font, str, boxOf(field), { max, min });
		write(field, fitted.text, fitted.size, fitted.multiline);
		if (fitted.truncated && label !== null) overflow.add('Entries shortened on the sheet', label ? `${label}: ${str}` : str);
		return !fitted.truncated;
	};
	// Text flowed through one or more boxes; what does not fit them at a readable size goes on the added pages under `title`.
	const setBox = (names, value, { max = 9, min, title }) => {
		const fields = [].concat(names).map(textField).filter(Boolean);
		const str = safe(value).trim();
		if (!fields.length || !str) return;
		const { size, columns, rest } = fitBoxes(font, str, fields.map(boxOf), { max, min });
		columns.forEach((text, i) => {
			if (!text.trim()) return;
			write(fields[i], text, size, true);
		});
		if (rest) overflow.add(`${title} (continued)`, rest);
	};
	const setChecked = (name, checked) => {
		try {
			const box = form.getCheckBox(name);
			if (checked) box.check(); else box.uncheck();
		} catch (e) {
			console.warn(`Missing PDF checkbox "${name}"`);
		}
	};

	const { info } = character;
	const cls = getClass(character);
	const race = getRace(character);
	const subrace = getSubrace(character);
	const bg = getBackground(character);
	const level = getLevel(character);
	const finals = getFinalAbilities(character);
	const profBonus = getProficiencyBonus(level);
	const classPicked = !!cls;

	// #region Identity
	setText('CharacterName', info.name, { max: 14, label: 'Character name' });
	setText('CharacterName 2', info.name, { max: 14, label: 'Character name' });
	setText('PlayerName', info.player, { max: 12, label: 'Player name' });
	setText('Alignment', info.alignment, { max: 12, label: 'Alignment' });
	setText('ClassLevel', classPicked ? (getClassSummary(character) || `${cls.name} ${level}`) : '', { max: 12, label: 'Class and level' });
	setText('Race ', race ? (subrace ? subrace.name : race.name) : '', { max: 12, label: 'Race' });
	setText('Background', bg ? (bg.name === 'Custom' ? character.background.customName : bg.name) : '', { max: 12, label: 'Background' });
	setBox('PersonalityTraits ', character.background.personalityTraits, { title: 'Personality traits' });
	setBox('Ideals', character.background.ideals, { title: 'Ideals' });
	setBox('Bonds', character.background.bonds, { title: 'Bonds' });
	setBox('Flaws', character.background.flaws, { title: 'Flaws' });
	setText('Age', info.age, { max: 12, label: 'Age' });
	setText('Height', info.height, { max: 12, label: 'Height' });
	setText('Weight', info.weight, { max: 12, label: 'Weight' });
	setText('Eyes', info.eyes, { max: 12, label: 'Eyes' });
	setText('Skin', info.skin, { max: 12, label: 'Skin' });
	setText('Hair', info.hair, { max: 12, label: 'Hair' });
	setBox('Backstory', info.backstory, { title: 'Character backstory' });
	// #endregion Identity

	// #region Abilities, saves and skills
	ABILITY_KEYS.forEach((k) => {
		const [scoreField, modField] = SHEET_ABILITY_FIELDS[k];
		setText(scoreField, finals[k]);
		setText(modField, finals[k] === '' ? '' : formatSigned(getModifier(finals[k])));
	});
	setText('ProfBonus', classPicked ? formatSigned(profBonus) : '');
	getSavingThrows(character).forEach((s) => {
		const [field, box] = SHEET_SAVE_FIELDS[s.key];
		setText(field, finals[s.key] === '' ? '' : formatSigned(s.bonus));
		setChecked(box, classPicked && s.proficient);
	});
	const skillBonuses = getSkillBonuses(character);
	skillBonuses.forEach((s) => {
		setText(s.field, finals[s.ability] === '' ? '' : formatSigned(s.bonus));
		setChecked(s.box, s.proficient);
	});
	const perception = skillBonuses.find((s) => s.key === 'perception');
	setText('Passive', finals.wis === '' ? '' : 10 + perception.bonus);
	// #endregion Abilities, saves and skills

	// #region Combat
	setText('AC', getArmorClass(character));
	setText('Initiative', finals.dex === '' ? '' : formatSigned(getInitiative(character)));
	setText('Speed', getSpeed(character));
	const hp = classPicked ? getHitPoints(character) : '';
	setText('HPMax', hp);
	setText('HPCurrent', hp);
	setText('HDTotal', classPicked ? getHitDice(character).map((x) => `${x.count}d${x.die}`).join(' + ') : '', { label: 'Hit dice' });
	setText('HD', classPicked ? [...new Set(getHitDice(character).map((x) => `d${x.die}`))].join(' + ') : '', { label: 'Hit die types' });
	const attacks = getAttacks(character);
	const attackLine = (atk) => `${atk.name}: ${[`${atk.attackBonus} to hit`, atk.damage].filter(Boolean).join(', ')}`;
	attacks.slice(0, WEAPON_FIELDS.length).forEach((atk, i) => {
		const [nameField, bonusField, dmgField] = WEAPON_FIELDS[i];
		const whole = [
			setText(nameField, atk.name, { label: null }),
			setText(bonusField, atk.attackBonus, { label: null }),
			setText(dmgField, atk.damage, { max: 8, label: null }),
		];
		if (whole.includes(false)) overflow.add('Attacks shortened on the sheet', attackLine(atk));
	});
	// weapons past the three rows go in the box under them
	setBox('AttacksSpellcasting', attacks.slice(WEAPON_FIELDS.length).map(attackLine).join('\n'), { max: 8, title: 'Attacks' });
	// #endregion Combat

	// #region Proficiencies, features and equipment
	const proficiencyLines = [];
	if (cls) {
		proficiencyLines.push(`Armor: ${getArmorProficiencies(character)}`);
		proficiencyLines.push(`Weapons: ${getWeaponProficiencies(character)}`);
		proficiencyLines.push(`Tools: ${is2024(character) ? cls.toolProficiencies : (getClassToolProficiencies(character) || 'None')}`);
	}
	if (bg?.name === 'Custom' && character.background.customProficiency) {
		proficiencyLines.push(`Background: ${character.background.customProficiency}`);
	}
	if (!is2024(character)) {
		const racialTools = [...new Set(getRaceTools(character))];
		if (racialTools.length) proficiencyLines.push(`Racial tools: ${racialTools.join(', ')}`);
		const bgTools = [...new Set(getBackgroundTools(character))];
		if (bgTools.length) proficiencyLines.push(`Background tools: ${bgTools.join(', ')}`);
	}
	proficiencyLines.push(...getLanguages(character).map((l) => `Languages: ${l}`));
	setBox('ProficienciesLang', proficiencyLines.join('\n'), { max: 8, title: 'Other proficiencies and languages' });

	const featureLines = [];
	if (race) {
		[...race.traits, ...(subrace?.traits || [])].forEach((t) => featureLines.push(t.name));
	}
	if (cls) {
		const names = is2024(character) ? getClassFeatureNames(cls, level) : getSheetFeatures(character).map((f) => f.shortLabel);
		names.forEach((n) => featureLines.push(n));
	}
	if (race?.lineage && character.race.lineage) {
		featureLines.push(`${race.lineage.label}: ${character.race.lineage}`);
	}
	if (!is2024(character)) getRaceChoiceSummaries(character).forEach((l) => featureLines.push(l));
	featureLines.push(...getOriginFeats(character));
	if (!is2024(character) && bg?.features) bg.features.filter((f) => f.description).forEach((f) => featureLines.push(f.name));
	else if (bg?.feature?.name) featureLines.push(bg.feature.name);
	if (!is2024(character)) getBackgroundChoiceSummaries(character).forEach((l) => featureLines.push(l));
	// (a feature two classes both give, or a feat also listed by its class, is named once). A long list carries on into the
	// second page's "Additional Features & Traits" box.
	setBox(['Features and Traits', 'Feat+Traits'], [...new Set(featureLines)].join(', '), { max: 8, title: 'Features and traits' });

	setBox('Equipment', getEquipmentLines(character).join(', '), { max: 8, title: 'Equipment' });
	setText('GP', getCarriedGold(character));
	// #endregion Proficiencies, features and equipment

	// #region Spellcasting
	const casting = getSpellcastingStats(character);
	if (casting) {
		// this sheet has room for one spellcasting class; a multiclassed caster lists each class's numbers together
		const castingList = getSpellcastingStatsList(character);
		setText('Spellcasting Class 2', castingList.map((c) => c.className).join(' / '), { max: 14, label: 'Spellcasting class' });
		setText('SpellcastingAbility 2', castingList.map((c) => c.ability.slice(0, 3).toUpperCase()).join('/'), { max: 16, label: 'Spellcasting ability' });
		setText('SpellSaveDC  2', castingList.map((c) => c.saveDc).join('/'), { max: 16, label: 'Spell save DC' });
		setText('SpellAtkBonus 2', castingList.map((c) => formatSigned(c.attackBonus)).join('/'), { max: 16, label: 'Spell attack bonus' });
		const slots = getSpellSlots(character);
		// Pact Magic slots (all of one level) are added to that level's row
		const pact = slots?.type === 'pact' ? slots : slots?.pact;
		SLOT_TOTAL_FIELDS.forEach((field, i) => {
			const regular = slots?.type === 'standard' ? slots.slots[i + 1] || 0 : 0;
			setText(field, regular + (pact && pact.level === i + 1 ? pact.count : 0) || '');
		});
	}
	// Spell names, listed under their spell level on the sheet's spell page.
	const chosenSpells = getSelectedSpells(character);
	if (chosenSpells.length) {
		Object.entries(SPELL_FIELDS_2014).forEach(([lvl, fields]) => {
			const names = chosenSpells.filter((sp) => sp.level === Number(lvl)).map((sp) => sp.name);
			fields.forEach((field, i) => setText(field, names[i] || '', { max: 8 }));
			const title = Number(lvl) === 0 ? 'More cantrips' : `More level ${lvl} spells`;
			names.slice(fields.length).forEach((spellName) => overflow.add(title, spellName));
		});
	}
	// #endregion Spellcasting

	const filled = flattenSheet(pdfDoc, font);
	const addedPages = appendOverflowPages(pdfDoc, { font }, overflow.sections(), { name: info.name });
	return { addedPages, overflow: overflow.sections(), filled };
}
