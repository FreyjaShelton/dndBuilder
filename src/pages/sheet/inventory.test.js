import { filterItems, itemCategories, itemsSortDirection, moveItem, moveItemTo, sortItemsByName } from './inventory';

const items = [
	{ id: 'a', name: 'Longsword', equipped: true },
	{ id: 'b', name: 'Rope', note: 'hempen' },
	{ id: 'c', name: 'Shield', equipped: false },
	{ id: 'd', name: 'Torch' },
	{ id: 'e', name: 'Dagger', equipped: true },
];
const ids = (list) => list.map((i) => i.id).join('');
const categoryOf = (i) => [{ Longsword: 'weapons', Dagger: 'weapons', Shield: 'armor' }[i.name] || 'gear'];

describe('filterItems', () => {
	test('shows everything with no filter', () => {
		expect(filterItems(items)).toEqual(items);
		expect(filterItems(items, { text: '  ', category: 'all' }, categoryOf)).toEqual(items);
	});

	test('searches names and notes, ignoring case', () => {
		expect(ids(filterItems(items, { text: 'SWORD' }))).toBe('a');
		expect(ids(filterItems(items, { text: 'hemp' }))).toBe('b');
	});

	test('filters by category and by what is equipped', () => {
		expect(ids(filterItems(items, { category: 'weapons' }, categoryOf))).toBe('ae');
		expect(ids(filterItems(items, { category: 'gear' }, categoryOf))).toBe('bd');
		expect(ids(filterItems(items, { category: 'equipped' }, categoryOf))).toBe('ae');
	});

	test('combines the search and the filter', () => {
		expect(ids(filterItems(items, { text: 'dag', category: 'weapons' }, categoryOf))).toBe('e');
		expect(ids(filterItems(items, { text: 'dag', category: 'armor' }, categoryOf))).toBe('');
	});
});

describe('moveItem', () => {
	test('moves an item up or down one place', () => {
		expect(ids(moveItem(items, 'c', -1))).toBe('acbde');
		expect(ids(moveItem(items, 'c', 1))).toBe('abdce');
	});

	test('does nothing at the ends of the list or for an unknown item', () => {
		expect(moveItem(items, 'a', -1)).toBe(items);
		expect(moveItem(items, 'e', 1)).toBe(items);
		expect(moveItem(items, 'zz', 1)).toBe(items);
	});

	test('skips the items a filter hides', () => {
		// only the weapons (a, e) are showing: moving the dagger up puts it before the longsword
		expect(ids(moveItem(items, 'e', -1, ['a', 'e']))).toBe('eabcd');
		expect(ids(moveItem(items, 'a', 1, ['a', 'e']))).toBe('bcdea');
		expect(moveItem(items, 'a', -1, ['a', 'e'])).toBe(items);
	});

	test('does not change the list it was given', () => {
		moveItem(items, 'c', -1);
		expect(ids(items)).toBe('abcde');
	});
});

describe('moveItemTo', () => {
	test('takes the place of the item it is dropped on', () => {
		expect(ids(moveItemTo(items, 'a', 'c'))).toBe('bcade');
		expect(ids(moveItemTo(items, 'e', 'b'))).toBe('aebcd');
	});

	test('does nothing when dropped on itself or on something unknown', () => {
		expect(moveItemTo(items, 'a', 'a')).toBe(items);
		expect(moveItemTo(items, 'a', 'zz')).toBe(items);
	});
});

describe('sortItemsByName', () => {
	test('sorts A to Z, ignoring case, and Z to A', () => {
		const list = [{ id: 1, name: 'rope' }, { id: 2, name: 'Arrow' }, { id: 3, name: 'Torch' }];
		expect(sortItemsByName(list, 'asc').map((i) => i.name)).toEqual(['Arrow', 'rope', 'Torch']);
		expect(sortItemsByName(list, 'desc').map((i) => i.name)).toEqual(['Torch', 'rope', 'Arrow']);
	});

	test('puts numbers in order and keeps items with the same name in their order', () => {
		const list = [{ id: 1, name: 'Potion 10' }, { id: 2, name: 'Potion 2' }, { id: 3, name: 'Potion 2' }];
		expect(sortItemsByName(list).map((i) => i.id)).toEqual([2, 3, 1]);
		expect(sortItemsByName(list, 'desc').map((i) => i.id)).toEqual([1, 2, 3]);
	});

	test('does not change the list it was given', () => {
		const list = [{ id: 1, name: 'b' }, { id: 2, name: 'a' }];
		sortItemsByName(list);
		expect(list.map((i) => i.id)).toEqual([1, 2]);
	});
});

describe('itemsSortDirection', () => {
	test('knows when the list is sorted by name and which way', () => {
		expect(itemsSortDirection(sortItemsByName(items, 'asc'))).toBe('asc');
		expect(itemsSortDirection(sortItemsByName(items, 'desc'))).toBe('desc');
	});

	test('is null for any other order, or when there is nothing to sort', () => {
		expect(itemsSortDirection(items)).toBe(null);
		expect(itemsSortDirection([])).toBe(null);
		expect(itemsSortDirection([items[0]])).toBe(null);
	});

	test('is null again once a sorted list is reordered by hand', () => {
		const sorted = sortItemsByName(items, 'asc');
		expect(itemsSortDirection(moveItem(sorted, sorted[0].id, 1))).toBe(null);
	});
});

describe('itemCategories', () => {
	const character = {
		edition: '2014',
		equipment: {
			customGear: [
				{ name: 'Flame Tongue', group: 'Weapons', type: 'Martial' },
				{ name: 'Mithral Plate', group: 'Armor', type: 'Heavy' },
				{ name: 'Bulwark', group: 'Armor', type: 'Shield' },
				{ name: 'Cloak of Shadows', group: 'Adventuring Gear', attunement: true },
			],
		},
	};

	test('puts a custom weapon in both Weapons and Custom items', () => {
		expect(itemCategories(character, { name: 'Flame Tongue' })).toEqual(['weapons', 'custom']);
	});

	test('puts custom armor and shields in both Armor and Custom items', () => {
		expect(itemCategories(character, { name: 'Mithral Plate' })).toEqual(['armor', 'custom']);
		expect(itemCategories(character, { name: 'Bulwark' })).toEqual(['armor', 'custom']);
	});

	test('puts a custom item of any other type in Custom items', () => {
		expect(itemCategories(character, { name: 'Cloak of Shadows' })).toEqual(['custom']);
	});

	test('counts an item added by typing its name as custom', () => {
		expect(itemCategories(character, { name: 'Lucky coin', custom: true })).toEqual(['custom']);
	});

	test('keeps ordinary catalog items out of Custom items', () => {
		expect(itemCategories(character, { name: 'Longsword' })).toEqual(['weapons']);
		expect(itemCategories(character, { name: 'Chain Mail' })).toEqual(['armor']);
		expect(itemCategories(character, { name: 'Rope, hempen (50 feet)' })).toEqual(['gear']);
	});

	test('filters a custom weapon under both categories', () => {
		const list = [{ id: 'f', name: 'Flame Tongue' }, { id: 'l', name: 'Longsword' }, { id: 'c', name: 'Cloak of Shadows' }];
		const of = (i) => itemCategories(character, i);
		expect(ids(filterItems(list, { category: 'custom' }, of))).toBe('fc');
		expect(ids(filterItems(list, { category: 'weapons' }, of))).toBe('fl');
	});
});
