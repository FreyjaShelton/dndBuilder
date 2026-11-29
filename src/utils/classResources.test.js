import {
	SLOT_POINT_TABLE, applyCreatedSlots, convertSlot, convertibleLevels, createSlot, getSorceryOptions, itemSorceryCost, sorceryPointsMax,
} from './classResources';
import { getSheetActions, spendCostOf } from './featureActions';

// A level 11 Wood Elf Sorcerer of the Elemental Bloodline with Careful, Distant and Quickened Spell and Magical Guidance
const lia = {
	edition: '2014',
	race: { name: 'Elf', subrace: 'Wood Elf', choices: {}, customize: { on: true, asi: ['cha', 'con'], languages: {}, swaps: {} } },
	classInfo: {
		className: 'Sorcerer',
		level: 11,
		subclass: 'Elemental Bloodline',
		optionalFeatures: ['Sorcerous Versatility', 'Magical Guidance'],
		choices: { elementalAncestor: 'Lightning', elementalWeapon: 'Rapier', metamagic: ['Careful Spell', 'Distant Spell', 'Quickened Spell'] },
	},
	background: { name: 'Guild Artisan', choices: {} },
};

describe('spendCostOf', () => {
	test('reads a fixed cost, in digits or words', () => {
		expect(spendCostOf('you can spend 1 sorcery point to reroll the d20')).toEqual({ points: 1 });
		expect(spendCostOf('you can spend 2 sorcery points as a reaction')).toEqual({ points: 2 });
		expect(spendCostOf('you can spend three sorcery points to do it')).toEqual({ points: 3 });
	});

	test('knows a cost that depends on the spell', () => {
		expect(spendCostOf("you can spend a number of sorcery points equal to the spell's level")).toEqual({ variable: true });
	});

	test('is null when nothing is spent', () => {
		expect(spendCostOf('You have 2 sorcery points.')).toBe(null);
		expect(spendCostOf('')).toBe(null);
	});
});

describe('sorceryPointsMax', () => {
	test('is the Sorcerer level, and none before level 2 or for other classes', () => {
		expect(sorceryPointsMax(lia)).toBe(11);
		expect(sorceryPointsMax({ ...lia, classInfo: { ...lia.classInfo, level: 1 } })).toBe(0);
		expect(sorceryPointsMax({ ...lia, classInfo: { ...lia.classInfo, className: 'Wizard' } })).toBe(0);
	});
});

describe('getSorceryOptions', () => {
	const options = getSorceryOptions(lia);
	const find = (name) => options.find((o) => o.name === name);

	test('lists the Metamagic options picked, with what they cost', () => {
		expect(find('Careful Spell')).toMatchObject({ cost: 1, variable: false });
		expect(find('Distant Spell')).toMatchObject({ cost: 1 });
		expect(find('Quickened Spell')).toMatchObject({ cost: 2 });
	});

	test('leaves out the Metamagic options not picked', () => {
		['Empowered Spell', 'Heightened Spell', 'Twinned Spell', 'Subtle Spell'].forEach((name) => expect(find(name)).toBeUndefined());
	});

	test('lists a feature that spends sorcery points without being an action', () => {
		expect(find('Magical Guidance')).toMatchObject({ cost: 1 });
	});

	test('leaves out Font of Magic, whose uses are Flexible Casting', () => {
		expect(options.some((o) => /Font of Magic/.test(o.from))).toBe(false);
	});

	test('gives a variable cost for Twinned Spell when it is picked', () => {
		const twin = getSorceryOptions({ ...lia, classInfo: { ...lia.classInfo, choices: { ...lia.classInfo.choices, metamagic: ['Twinned Spell', 'Subtle Spell'] } } });
		expect(twin.find((o) => o.name === 'Twinned Spell')).toMatchObject({ variable: true, cost: 0 });
		expect(twin.find((o) => o.name === 'Subtle Spell')).toMatchObject({ cost: 1 });
	});

	test('is empty for a character with no sorcery points', () => {
		expect(getSorceryOptions({ ...lia, classInfo: { ...lia.classInfo, level: 1 } })).toEqual([]);
	});
});

describe('actions that spend sorcery points', () => {
	test('Elemental Rebound is a reaction that costs 2 sorcery points once the character reaches 14th level', () => {
		const rebound = getSheetActions({ ...lia, classInfo: { ...lia.classInfo, level: 14 } }).find((a) => a.name === 'Elemental Rebound');
		expect(rebound).toMatchObject({ activation: 'Reaction', sorceryCost: 2 });
	});

	test('Flexible Casting carries the marker that gives it its buttons', () => {
		expect(getSheetActions(lia).find((a) => a.name === 'Flexible Casting')).toMatchObject({ special: 'flexibleCasting', sorceryCost: 0 });
	});
});

describe('applyCreatedSlots', () => {
	const d = { slots: { type: 'standard', slots: { 1: 4, 2: 3, 3: 3 } } };

	test('adds the slots that were created', () => {
		expect(applyCreatedSlots(d, { 1: 1, 3: 2 }).slots.slots).toEqual({ 1: 5, 2: 3, 3: 5 });
	});

	test('adds a level the character had no slots of', () => {
		expect(applyCreatedSlots(d, { 5: 1 }).slots.slots).toEqual({ 1: 4, 2: 3, 3: 3, 5: 1 });
	});

	test('changes nothing when none were created, and does not change what it was given', () => {
		expect(applyCreatedSlots(d, {})).toBe(d);
		expect(applyCreatedSlots(d, undefined)).toBe(d);
		applyCreatedSlots(d, { 1: 2 });
		expect(d.slots.slots[1]).toBe(4);
	});

	test('leaves a character without ordinary slots alone', () => {
		const warlock = { slots: { type: 'pact', count: 2, level: 3 } };
		expect(applyCreatedSlots(warlock, { 1: 1 })).toBe(warlock);
	});
});

describe('convertibleLevels', () => {
	const d = { slots: { type: 'standard', slots: { 1: 4, 2: 3, 3: 0 } } };

	test('lists the levels with a slot left', () => {
		expect(convertibleLevels(d, { 1: 4, 2: 1 })).toEqual([2]);
		expect(convertibleLevels(d, {})).toEqual([1, 2]);
	});

	test('leaves out levels that are not on the table', () => {
		expect(convertibleLevels({ slots: { type: 'standard', slots: { 5: 2, 6: 1, 7: 1 } } }, {})).toEqual([5]);
	});

	test('is empty with no slots', () => {
		expect(convertibleLevels({ slots: null }, {})).toEqual([]);
	});
});

describe('createSlot', () => {
	test('costs the points for its level and adds the slot', () => {
		expect(createSlot({ spent: 2, max: 11, created: { 1: 1 } }, 3)).toEqual({ spent: 7, created: { 1: 1, 3: 1 }, cost: 5 });
		expect(SLOT_POINT_TABLE).toEqual({ 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 });
	});

	test('is not possible without enough points or above 5th level', () => {
		expect(createSlot({ spent: 8, max: 11, created: {} }, 3)).toBe(null);
		expect(createSlot({ spent: 0, max: 11, created: {} }, 6)).toBe(null);
	});
});

describe('convertSlot', () => {
	test('gives back the points the table gives for the slot level and uses up the slot', () => {
		expect(convertSlot({ spent: 9, slotsUsed: { 2: 1 } }, 3)).toEqual({ spent: 4, slotsUsed: { 2: 1, 3: 1 }, gained: 5 });
		expect([1, 2, 3, 4, 5].map((level) => convertSlot({ spent: 20, slotsUsed: {} }, level).gained)).toEqual([2, 3, 5, 6, 7]);
	});

	test('never goes past the most points the character has', () => {
		expect(convertSlot({ spent: 4, slotsUsed: {} }, 4)).toEqual({ spent: 0, slotsUsed: { 4: 1 }, gained: 4 });
	});

	test('is not possible for a level that is not on the table', () => {
		expect(convertSlot({ spent: 5, slotsUsed: {} }, 6)).toBe(null);
	});
});

describe('itemSorceryCost', () => {
	test('reads the sorcery points a magic item ability costs from its resource note', () => {
		expect(itemSorceryCost('6 sorcery points')).toBe(6);
		expect(itemSorceryCost('1 Sorcery Point')).toBe(1);
		expect(itemSorceryCost('Costs 3 sorcery points per target')).toBe(3);
	});

	test('is 0 for any other note, or none', () => {
		expect(itemSorceryCost('1 ki point')).toBe(0);
		expect(itemSorceryCost('')).toBe(0);
		expect(itemSorceryCost(undefined)).toBe(0);
	});
});
