/**
 * @jest-environment node
 */
// Fills the real sheet templates and checks that nothing in any box would be cut off, in any viewer or on paper.
import fs from 'fs';
import path from 'path';
import {
	PDFDocument, StandardFonts, layoutMultilineText, layoutSinglelineText,
} from 'pdf-lib';
import { fillBeyondSheet } from './fillBeyondSheet';
import { fillSheet2014 } from './fillSheet2014';
import { BODY, PAGE } from './columnPages';
import { loadSpellDetails } from '../../utils/spells2014';
import wizard from '../../dev/testCharacter';
import fighter from '../../dev/testFighter';

const words = 'This relic hums with a patient, ancient power and has passed between a dozen owners. ';
const copy = (value) => JSON.parse(JSON.stringify(value));

// A multiclassed caster with more of everything than the sheets have room for.
function crowdedCharacter() {
	const character = copy(wizard);
	const items = Array.from({ length: 8 }, (_, i) => ({
		name: `The Extraordinarily Long-Named Artifact of the Sundered Realms number ${i + 1}`,
		group: 'Weapons', weight: 2, homebrew: true, category: 'Martial', kind: 'Melee', damage: '2d6', damageType: 'Slashing',
		properties: ['Versatile', 'Finesse', 'Light', 'Thrown'], range: '20/60', attunement: i < 3, description: words.repeat(10), abilities: [], spells: [],
	}));
	const trinkets = Array.from({ length: 60 }, (_, i) => ({ name: `Spare trinket ${i + 1}`, group: 'Adventuring Gear', quantity: 1 }));
	character.info.name = 'Bartholomew Maximilian Featherstonehaugh-Cholmondeley the Third';
	character.info.hair = 'Black, braided with iron rings and the occasional ribbon';
	character.info.backstory = Array.from({ length: 12 }, (_, i) => `Chapter ${i + 1}. ${words.repeat(5)}`).join('\n\n');
	['personalityTraits', 'ideals', 'bonds', 'flaws'].forEach((key) => { character.background[key] = words.repeat(4); });
	character.classInfo.level = 8;
	character.classInfo.multiclass = {
		enabled: true,
		ignorePrereqs: true,
		classes: [
			{ ...copy(fighter.classInfo), level: 6, skill: '', instrument: '' },
			{
				className: 'Cleric', subclass: 'Life', level: 6, optionalFeatures: [], hpRolls: [], skill: '', instrument: '',
				choices: {
					cantrips: ['Guidance', 'Sacred Flame', 'Thaumaturgy', 'Toll the Dead'],
					prepared: ['Bane', 'Command', 'Guiding Bolt', 'Healing Word', 'Aid', 'Augury', 'Hold Person', 'Silence', 'Spirit Guardians', 'Revivify', 'Dispel Magic', 'Mass Healing Word'],
				},
			},
		],
	};
	character.equipment.selected = [...trinkets, ...items.map((i) => ({ name: i.name, group: i.group, quantity: 1 }))];
	character.equipment.customGear = [...items, ...trinkets.map((t) => ({ name: t.name, group: t.group, weight: 1, homebrew: true }))];
	character.equipment.attuned = items.slice(0, 3).map((i) => i.name);
	return character;
}

const SHEETS = {
	standard: ['DnD_Beyond_Character_Sheet.pdf', fillBeyondSheet],
	2014: ['5E_CharacterSheet_Fillable.pdf', fillSheet2014],
};

async function fill(sheet, character) {
	const [file, filler] = SHEETS[sheet];
	const doc = await PDFDocument.load(fs.readFileSync(path.join(__dirname, file)));
	const templatePages = doc.getPageCount();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const result = filler(doc, character, font, await doc.embedFont(StandardFonts.HelveticaBold), await doc.embedFont(StandardFonts.HelveticaBoldOblique));
	return { doc, font, result, templatePages };
}

// Every filled box, laid out the way pdf-lib prints it: the names of those with text outside the box.
function clippedText(font, filled) {
	const bad = [];
	filled.forEach(({ name, text, size, box, multiline, alignment }) => {
		const inset = box.border + 1;
		const bounds = { x: inset, y: inset, width: box.width - inset * 2, height: box.height - inset * 2 };
		if (!size) { bad.push(`${name}: no font size set`); return; }
		const options = { alignment, fontSize: size, font, bounds };
		if (multiline) {
			const { lines } = layoutMultilineText(text, options);
			const wrappedAgain = lines.length > text.split('\n').length;
			if (wrappedAgain || lines.some((l) => l.y < bounds.y - 0.5 || l.width > bounds.width)) bad.push(`${name}: ${text.slice(0, 60)}`);
		} else if (layoutSinglelineText(text, options).line.width > bounds.width) {
			bad.push(`${name}: ${text}`);
		}
	});
	return bad;
}

const allText = (result) => (result.overflow || []).flatMap((s) => [s.title, ...s.entries]).join('\n');

const detailText = (result) => result.details.flatMap((group) => group.placed.map((line) => line.text)).join('\n');

beforeAll(async () => { await loadSpellDetails(); });

describe.each(Object.keys(SHEETS))('the %s sheet', (sheet) => {
	test.each([['wizard', wizard], ['fighter', fighter]])('cuts nothing off for the test %s', async (_, character) => {
		const { doc, font, result } = await fill(sheet, character);
		expect(result.filled.length).toBeGreaterThan(0);
		expect(clippedText(font, result.filled)).toEqual([]);
		// nothing is left to edit, so no viewer can lay the text out again
		const saved = await PDFDocument.load(await doc.save());
		expect(saved.getForm().getFields()).toEqual([]);
	});

	test('cuts nothing off for a crowded character, and adds pages for the rest', async () => {
		const { doc, font, result, templatePages } = await fill(sheet, crowdedCharacter());
		expect(clippedText(font, result.filled)).toEqual([]);
		expect(result.addedPages).toBeGreaterThan(0);
		// the standard sheet keeps two of its template pages
		const own = sheet === 'standard' ? 2 + result.detailPages : templatePages;
		expect(doc.getPageCount()).toBe(own + result.addedPages);
		expect(sheet === 'standard' ? detailText(result) : allText(result)).toContain('Chapter 12.');
		await expect(doc.save()).resolves.toBeDefined();
	});

	test('lists page 1 features without where they come from', async () => {
		const { result } = await fill(sheet, crowdedCharacter());
		const names = sheet === 'standard' ? ['Actions1', 'Actions2'] : ['Features and Traits'];
		const text = names.map((n) => result.filled.find((t) => t.name === n).text).join('\n').replace(/\s+/g, ' ');
		expect(text).toContain('Second Wind');
		expect(text).not.toMatch(/\((feat|Homebrew|Optional|Wizard|Fighter|Cleric|Elf|Sage)\)/);
		expect(text).toContain('Channel Divinity (x2)');
	});
});

test('the standard sheet lists every item on its equipment pages', async () => {
	const { result } = await fill('standard', crowdedCharacter());
	const text = detailText(result);
	for (let i = 1; i <= 60; i++) expect(text).toMatch(new RegExp(`^Spare trinket ${i} \\| 1 \\| 1 lb\\.$`, 'm'));
});

test.each([['wizard', wizard], ['fighter', fighter], ['crowded', null]])('the standard sheet splits no feature that fits a column (%s)', async (_, character) => {
	const { result } = await fill('standard', character || crowdedCharacter());
	const features = result.details.find((group) => group.title === 'Features & Traits');
	const blocks = new Map();
	features.placed.forEach((line) => {
		const key = `${line.section}:${line.block}`;
		blocks.set(key, [...(blocks.get(key) || []), line]);
	});
	const rowsPerColumn = Math.floor((PAGE.top - PAGE.margin - 18) / BODY.line);
	blocks.forEach((lines) => {
		const columns = new Set(lines.map((line) => `${line.page}:${line.column}`));
		if (lines.length <= rowsPerColumn) expect({ feature: lines[0].text, columns: columns.size }).toEqual({ feature: lines[0].text, columns: 1 });
		// one too tall for a column starts at the top of one
		else expect(lines[0].y).toBeGreaterThan(PAGE.top - 18 - BODY.line - 0.1);
		lines.forEach((line) => expect(line.y).toBeGreaterThanOrEqual(PAGE.margin - 0.1));
	});
});

test.each([['wizard', wizard, 'War Caster'], ['fighter', fighter, 'Tough']])('the standard sheet describes a feat of the test %s only once, and still names it on page 1', async (_, character, feat) => {
	const { result } = await fill('standard', character);
	const features = result.details.find((group) => group.title === 'Features & Traits');
	const headings = features.placed.filter((line) => line.bold && line.text.startsWith(feat)).map((line) => line.text);
	expect(headings).toEqual([feat]);
	expect(result.filled.find((t) => t.name === 'Actions1').text).toContain(feat);
});

test('the standard sheet draws the tables in features as tables', async () => {
	const { result } = await fill('standard', crowdedCharacter());
	const features = result.details.find((group) => group.title === 'Features & Traits');
	expect(features.markdown).toContain('| Cleric Level | Spells |\n| --- | --- |');
	expect(features.placed.some((line) => line.row && line.text === 'Cleric Level | Spells')).toBe(true);
	// no table line is left to be printed as ordinary text
	expect(features.placed.filter((line) => !line.row && / \| /.test(line.text))).toEqual([]);
});

test('the standard sheet does not send the reader to a table it does not print', async () => {
	const { result } = await fill('standard', wizard);
	const { markdown } = result.details.find((group) => group.title === 'Features & Traits');
	expect(markdown).toContain('Specialty: Alchemist');
	expect(markdown).not.toMatch(/table below/i);
});

test('the standard sheet sets out the abilities of a custom item under their own names', async () => {
	const character = copy(wizard);
	const ring = {
		name: 'Ring of Embers', group: 'Adventuring Gear', weight: 0, homebrew: true, description: 'A warm ring.',
		abilities: [{ name: 'Flare', activation: 'Action', cost: 0, description: 'The ring flashes.', dice: '1d6', diceLabel: 'fire damage' }],
	};
	character.equipment.customGear = [ring];
	character.equipment.selected = [...character.equipment.selected, { name: ring.name, group: ring.group, quantity: 1 }];
	const { result } = await fill('standard', character);
	const features = result.details.find((group) => group.title === 'Features & Traits');
	expect(features.markdown).toContain('A warm ring.\n*Flare (action)*\n> The ring flashes.\n> Roll 1d6 fire damage.');
	expect(features.placed.map((line) => line.text)).toContain('Flare (action)');
});

test.each([['no', [], 3], ['two', ['Ring 1', 'Ring 2'], 1], ['all three', ['Ring 1', 'Ring 2', 'Ring 3'], 0]])('the standard sheet gives %s attuned items three attunement slots, and blank equipment rows', async (_, attuned, empty) => {
	const character = copy(wizard);
	const rings = attuned.map((name) => ({ name, group: 'Adventuring Gear', weight: 0, homebrew: true, attunement: true }));
	character.equipment.customGear = rings;
	character.equipment.selected = [...character.equipment.selected, ...rings.map((r) => ({ name: r.name, group: r.group, quantity: 1 }))];
	character.equipment.attuned = attuned;
	const { result } = await fill('standard', character);
	const equipment = result.details.find((group) => group.title === 'Equipment');
	// the attuned items are the section before the equipment list
	const rowsOf = (section) => equipment.placed.filter((line) => line.section === section && line.row && !line.bold);
	expect(rowsOf(1)).toHaveLength(3);
	expect(rowsOf(1).filter((line) => line.text === ' |  | ')).toHaveLength(empty);
	const list = rowsOf(2);
	const blanks = list.filter((line) => line.text === ' |  | ');
	expect(blanks.length).toBeGreaterThanOrEqual(20);
	// the blank rows run to the bottom of the last column of the page
	const last = list[list.length - 1];
	expect(last.column).toBe(1);
	expect(last.y - PAGE.margin).toBeLessThan(18);
	equipment.placed.forEach((line) => expect(line.y).toBeGreaterThanOrEqual(PAGE.margin - 0.1));
});

test('a missing field name does not go unnoticed on the standard sheet', async () => {
	const { result } = await fill('standard', crowdedCharacter());
	expect(result.missing).toEqual([]);
});
