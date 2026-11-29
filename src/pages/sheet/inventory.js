import { getCharacterItem, getCustomGear, getItemIndex, getOwnedItems, getWeaponNames, getWornArmorName, hasShield } from '../../utils/equipment';
import { getPackContents } from '../../utils/itemIndex';

let nextId = 0;
export const newItemId = () => `i${Date.now().toString(36)}${(nextId++).toString(36)}`;

// Every item the builder knows about (weapons, armor and gear) plus the character's own custom items, de-duplicated by name.
export function getCatalog(character) {
	const seen = new Map();
	[...getItemIndex(character.edition).all, ...getCustomGear(character)].forEach((i) => {
		if (!seen.has(i.name)) seen.set(i.name, { name: i.name, weight: Number(i.weight) || 0 });
	});
	return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Equipping armor, shields and weapons on the sheet is a 2014 feature for now.
export const usesEquipping = (character) => character.edition === '2014';

// What an item can be equipped as: 'armor' (body armor, one at a time), 'shield' (one at a time), 'weapon', or null.
export function getEquipKind(character, name) {
	const item = getCharacterItem(character, name);
	if (!item) return null;
	if (item.type === 'Shield') return 'shield';
	if (item.group === 'Armor') return 'armor';
	if (item.group === 'Weapons') return 'weapon';
	return null;
}

// The starting inventory: whatever was picked on the builder's Equipment step. In 2014 the armor, shield and
// weapons chosen there start out equipped.
export function seedItems(character) {
	const worn = getWornArmorName(character);
	const shield = hasShield(character);
	const equipping = usesEquipping(character);
	let shieldGiven = false;
	return getOwnedItems(character).map((item, index) => {
		const base = { id: `seed${index}`, name: item.name, qty: item.quantity, weight: Number(item.weight) || 0 };
		if (equipping) {
			const kind = getEquipKind(character, item.name);
			if (!kind) return base;
			let equipped = false;
			if (kind === 'armor') equipped = item.name === worn;
			else if (kind === 'shield') { equipped = shield && !shieldGiven; if (equipped) shieldGiven = true; } else equipped = true;
			return { ...base, equipped };
		}
		const note = item.name === worn ? 'worn' : item.type === 'Shield' && shield ? 'equipped' : '';
		return { ...base, ...(note ? { note } : {}) };
	});
}

// Sheets saved before equipping existed have items without an `equipped` flag: give them one from what the builder
// had selected, so nothing about AC or attacks changes until the player equips something differently.
export function withEquipFlags(character, items) {
	if (!usesEquipping(character) || !Array.isArray(items)) return items;
	if (items.some((i) => 'equipped' in i)) return items;
	const worn = getWornArmorName(character);
	const shield = hasShield(character);
	const weapons = new Set(getWeaponNames(character));
	let shieldGiven = false;
	return items.map((item) => {
		const kind = getEquipKind(character, item.name);
		if (!kind) return item;
		// the old "worn" / "equipped" notes are replaced by the flag (they would go stale when something is unequipped)
		const { note, ...i } = item;
		const keepNote = note && note !== 'worn' && note !== 'equipped';
		let equipped = false;
		if (kind === 'armor') equipped = i.name === worn;
		else if (kind === 'shield') { equipped = shield && !shieldGiven; if (equipped) shieldGiven = true; } else equipped = weapons.has(i.name);
		return { ...i, ...(keepNote ? { note } : {}), equipped };
	});
}

// Breaks a pack (Explorer's Pack...) into the items inside it: one pack comes out, and each item is added, joining a
// row of the same item that is already there.
export function unpackItem(character, items, id) {
	const pack = items.find((i) => i.id === id);
	const contents = pack && getPackContents(character.edition, pack.name);
	if (!contents) return items;
	let next = items.flatMap((i) => {
		if (i.id !== id) return [i];
		return Number(i.qty) > 1 ? [{ ...i, qty: Number(i.qty) - 1 }] : [];
	});
	contents.forEach((c) => {
		const data = getCharacterItem(character, c.name);
		const existing = next.find((i) => i.name === c.name && !i.note && !i.custom);
		if (existing) next = next.map((i) => (i === existing ? { ...i, qty: (Number(i.qty) || 0) + c.quantity } : i));
		else next = [...next, { id: newItemId(), name: c.name, qty: c.quantity, weight: Number(data?.weight) || 0 }];
	});
	return next;
}

// What the inventory has equipped: { armor: name | '', shield: bool, weapons: [names] }. Items with none left don't count.
export function getEquipped(character, items) {
	const result = { armor: '', shield: false, weapons: [] };
	(items || []).forEach((i) => {
		if (!i.equipped || !(Number(i.qty) > 0)) return;
		const kind = getEquipKind(character, i.name);
		if (kind === 'armor' && !result.armor) result.armor = i.name;
		else if (kind === 'shield') result.shield = true;
		else if (kind === 'weapon' && !result.weapons.includes(i.name)) result.weapons.push(i.name);
	});
	return result;
}

// Equips or unequips one item. Only one body armor and one shield can be equipped at a time, so equipping one
// takes the other off.
export function toggleEquipped(character, items, id) {
	const target = items.find((i) => i.id === id);
	const kind = target && getEquipKind(character, target.name);
	if (!kind) return items;
	const on = !target.equipped;
	return items.map((i) => {
		if (i.id === id) return { ...i, equipped: on };
		if (on && (kind === 'armor' || kind === 'shield') && getEquipKind(character, i.name) === kind && i.equipped) return { ...i, equipped: false };
		return i;
	});
}

// ---- Filtering and ordering the inventory list --------------------------------------------------------------------------

// The categories an inventory can be filtered by, besides everything and what is equipped.
export const INVENTORY_CATEGORIES = [
	{ id: 'weapons', label: 'Weapons' },
	{ id: 'armor', label: 'Armor & shields' },
	{ id: 'custom', label: 'Custom items' },
	{ id: 'gear', label: 'Other gear' },
];

// The categories an inventory item belongs to. It can be in more than one: a custom weapon is both a weapon and a custom item.
// Weapons, armor (shields too), custom items (the character's own, and any added by typing a name) and other gear (none of those).
export function itemCategories(character, item) {
	const kind = getEquipKind(character, item.name);
	const categories = [];
	if (kind === 'weapon') categories.push('weapons');
	if (kind === 'armor' || kind === 'shield') categories.push('armor');
	if (item.custom || getCustomGear(character).some((c) => c.name === item.name)) categories.push('custom');
	return categories.length ? categories : ['gear'];
}

// The items that match a search and a filter, in their own order.
//   text      matched against the item's name and note, ignoring case
//   category  'all', 'equipped' or one of the category ids above
//   categoriesOf  (item) => the category ids the item belongs to
export function filterItems(items, { text = '', category = 'all' } = {}, categoriesOf = () => ['gear']) {
	const query = String(text).trim().toLowerCase();
	return items.filter((i) => {
		if (category === 'equipped') { if (!i.equipped) return false; } else if (category !== 'all' && !categoriesOf(i).includes(category)) return false;
		return !query || `${i.name} ${i.note || ''}`.toLowerCase().includes(query);
	});
}

// Moves an item one place up (direction -1) or down (1). When only some items are showing (`visibleIds`), it moves past the next one
// that is showing, so a click always has a visible effect.
export function moveItem(items, id, direction, visibleIds) {
	const from = items.findIndex((i) => i.id === id);
	if (from < 0) return items;
	const visible = visibleIds ? new Set(visibleIds) : null;
	const step = direction < 0 ? -1 : 1;
	let to = from + step;
	while (visible && to >= 0 && to < items.length && !visible.has(items[to].id)) to += step;
	if (to < 0 || to >= items.length) return items;
	const next = [...items];
	next.splice(to, 0, next.splice(from, 1)[0]);
	return next;
}

// Drops an item where another one is: it takes that item's place, which puts it after that item when it comes from above and
// before it when it comes from below.
export function moveItemTo(items, id, targetId) {
	const from = items.findIndex((i) => i.id === id);
	const to = items.findIndex((i) => i.id === targetId);
	if (from < 0 || to < 0 || from === to) return items;
	const next = [...items];
	next.splice(to, 0, next.splice(from, 1)[0]);
	return next;
}

const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' });

// The items sorted by name, 'asc' (A to Z) or 'desc' (Z to A). Items with the same name keep their order.
export function sortItemsByName(items, direction = 'asc') {
	const sign = direction === 'desc' ? -1 : 1;
	return items.map((item, index) => ({ item, index })).sort((a, b) => sign * byName(a.item, b.item) || a.index - b.index).map((x) => x.item);
}

// Which way the list is sorted by name right now: 'asc', 'desc', or null when it is in some other order (or has fewer than two items).
export function itemsSortDirection(items) {
	if (items.length < 2) return null;
	const pairs = items.slice(1).map((item, i) => byName(items[i], item));
	if (pairs.every((c) => c <= 0)) return 'asc';
	if (pairs.every((c) => c >= 0)) return 'desc';
	return null;
}
