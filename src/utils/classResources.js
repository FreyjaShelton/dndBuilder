// Sorcery points and what they buy, for the interactive sheet: the points a Sorcerer has, Metamagic and the other features that
// spend them, and Flexible Casting (creating spell slots, or turning slots into points). The points spent are kept in play.charges
// under SORCERY_KEY and the slots created in play.createdSlots; a long rest brings the points back and the created slots vanish.
import { getSheetFeatures } from './classChoices';
import { getClassLevelOf, getClassViews } from './multiclass';
import { activationOf } from './originFeatures';
import { onlyPicked, spendCostOf, splitAbilities } from './featureActions';

export const SORCERY_KEY = 'resource::Sorcery Points';

// The sorcery points a character has at most: the Sorcerer level (none at level 1, before Font of Magic).
export function sorceryPointsMax(character) {
	const level = getClassViews(character).filter((v) => v.classInfo.className === 'Sorcerer').reduce((n, v) => n + getClassLevelOf(v), 0);
	return level >= 2 ? level : 0;
}

// The sorcery points a magic item ability costs, from its resource note ("6 sorcery points"): the number, or 0 when it costs none.
export function itemSorceryCost(resource) {
	const m = String(resource || '').match(/(\d+)\s+sorcery points?/i);
	return m ? Number(m[1]) : 0;
}

// Flexible Casting's table: the sorcery points a spell slot of each level costs to create, and the same number is what a slot of that
// level gives when it is turned into sorcery points. Slots above 5th level are not on the table, so neither can be done with them.
export const SLOT_POINT_TABLE = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 };

const baseFeatureName = (name) => String(name).replace(/^[^:]+:/, '');

// The ways a Sorcerer can spend sorcery points besides Flexible Casting: the Metamagic options picked, and features that spend points
// without being an action of their own (Magical Guidance...). [{ name, from, cost, variable, description }]. `cost` is the points
// (0 when variable, "a number of points equal to the spell's level" for Twinned Spell).
export function getSorceryOptions(character) {
	if (!sorceryPointsMax(character)) return [];
	const out = [];
	const add = (name, from, text, description) => {
		const spend = spendCostOf(text);
		if (spend) out.push({ name, from, cost: spend.points || 0, variable: !!spend.variable, description });
	};
	getSheetFeatures(character).forEach((feature) => {
		const base = baseFeatureName(feature.name);
		const pieces = splitAbilities(feature.description);
		if (base === 'Metamagic') {
			onlyPicked(feature.description, pieces).filter((p) => p.name).forEach((p) => add(p.name, feature.label, p.text, p.text));
		} else if (base !== 'Font of Magic') {
			// abilities that are actions already show with the other actions (Elemental Rebound), and spend the points from there
			pieces.forEach((p) => { if (!activationOf(p.text)) add(p.name || feature.name, feature.label, p.text, p.name ? p.text : feature.description); });
		}
	});
	return out;
}

// The character's spell slots with the ones created by Flexible Casting counted: { 1: 1, 3: 2 } = one extra 1st-level slot, two 3rd.
export function applyCreatedSlots(d, created) {
	if (!d.slots || d.slots.type !== 'standard' || !created || !Object.values(created).some((n) => n > 0)) return d;
	const slots = { ...d.slots.slots };
	Object.entries(created).forEach(([level, n]) => { if (n > 0) slots[level] = (slots[level] || 0) + n; });
	return { ...d, slots: { ...d.slots, slots } };
}

// The levels of spell slot that have one left to turn into sorcery points (only the levels on the table). `slotsUsed` is play.slotsUsed.
export function convertibleLevels(d, slotsUsed) {
	if (!d.slots || d.slots.type !== 'standard') return [];
	return Object.entries(d.slots.slots).map(([level, total]) => [Number(level), total])
		.filter(([level, total]) => SLOT_POINT_TABLE[level] && total - ((slotsUsed || {})[level] || 0) > 0).map(([level]) => level);
}

// What the Flexible Casting buttons need, or undefined for a character with no sorcery points: { left, convertLevels, onCreate, onConvert }.
// `left` is the sorcery points left and `convertLevels` the slot levels that can be turned into points; `d` is the derived character.
export function getFlexibleCasting(character, d, play, onCreate, onConvert) {
	const max = sorceryPointsMax(character);
	if (!max) return undefined;
	const spent = Math.min(max, Number((play.charges || {})[SORCERY_KEY]) || 0);
	return { left: max - spent, convertLevels: convertibleLevels(d, play.slotsUsed), onCreate, onConvert };
}

// Creating a slot of this level: { spent, created } after, or null when there aren't enough sorcery points (or the level can't be created).
//   spent    sorcery points spent so far, max the most the character has, created play.createdSlots
export function createSlot({ spent, max, created }, level) {
	const cost = SLOT_POINT_TABLE[level];
	if (!cost || max - spent < cost) return null;
	return { spent: spent + cost, created: { ...(created || {}), [level]: ((created || {})[level] || 0) + 1 }, cost };
}

// Turning a slot of this level into sorcery points, as many as the table says: { spent, slotsUsed, gained } after, or null for a level
// that is not on the table. The points can't go past the most the character has.
export function convertSlot({ spent, slotsUsed }, level) {
	if (!SLOT_POINT_TABLE[level]) return null;
	const gained = Math.min(SLOT_POINT_TABLE[level], spent);
	return { spent: spent - gained, slotsUsed: { ...(slotsUsed || {}), [level]: ((slotsUsed || {})[level] || 0) + 1 }, gained };
}
