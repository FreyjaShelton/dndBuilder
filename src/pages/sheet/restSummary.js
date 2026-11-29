// What a long rest does on the interactive sheet, in words, for the confirmation before it is taken.
// It mirrors `rest()` in SheetPage.js, so change the two together.
import { hitDiceLeftByDie } from './derive';

const ordinal = (n) => {
	const v = n % 100;
	if (v >= 11 && v <= 13) return `${n}th`;
	return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The sizes of the hit dice that would be spent if `count` were spent now, the biggest first: [10, 8, 8]. Fewer when fewer are left.
// `hitDice` is [{ die, count }] for the whole character and `used` the number already spent.
export function hitDiceToSpend(hitDice, used, count) {
	return hitDiceLeftByDie(hitDice, used)
		.flatMap(({ die, count: n }) => Array.from({ length: n }, () => die))
		.slice(0, Math.max(0, Math.floor(count) || 0));
}

// What a short rest does apart from the hit dice spent in it: { gains: [string], losses: [] }
//   play       the play state (pactUsed)
//   itemNotes  what carried magic items get back (rechargeOnRest with preview), traitNotes what racial traits get back (resetTraitUses)
export function describeShortRest({ play, itemNotes = [], traitNotes = [] }) {
	const gains = [];
	if ((play.pactUsed || 0) > 0) gains.push(`Pact Magic slots: ${plural(play.pactUsed, 'spent slot')} restored`);
	itemNotes.forEach((note) => gains.push(`Magic items: ${note}`));
	traitNotes.forEach((note) => gains.push(`Racial traits: ${note}`));
	return { gains, losses: [] };
}

// The hit dice a long rest gives back: half the character's level, at least one, and never more than were spent.
export const hitDiceRegained = (level, hitDiceUsed) => Math.min(Math.max(0, hitDiceUsed || 0), Math.max(1, Math.floor((level || 0) / 2)));

// { gains: [string], losses: [string] }
//   d          the derived character (hpMax, level, hitDice)
//   play       the play state (hpCurrent, hpTemp, deathSaves, slotsUsed, pactUsed, concentration, hitDiceUsed)
//   itemNotes  what carried magic items get back (rechargeOnRest with preview), traitNotes what racial traits get back (resetTraitUses)
//   sorcery    { spent, max } sorcery points; createdSlots the spell slots made with Flexible Casting (play.createdSlots), which vanish
//   exhaustion the level of exhaustion now; d should already have the level the rest leaves (a lower level gives back hit point maximum)
export function describeLongRest({ d, play, itemNotes = [], traitNotes = [], exhaustion = 0, sorcery = { spent: 0, max: 0 }, createdSlots = {} }) {
	const gains = [];
	const losses = [];

	const missing = Math.max(0, d.hpMax - play.hpCurrent);
	if (missing > 0) gains.push(`Hit points: regain ${missing} to reach your maximum of ${d.hpMax} (now ${play.hpCurrent})`);

	const slots = Object.entries(play.slotsUsed || {})
		.map(([level, count]) => [Number(level), Number(count) || 0])
		.filter(([, count]) => count > 0)
		.sort((a, b) => a[0] - b[0]);
	if (slots.length) {
		const total = slots.reduce((n, [, count]) => n + count, 0);
		gains.push(`Spell slots: ${plural(total, 'spent slot')} restored (${slots.map(([level, count]) => `${ordinal(level)} level ×${count}`).join(', ')})`);
	}
	if ((play.pactUsed || 0) > 0) gains.push(`Pact Magic slots: ${plural(play.pactUsed, 'spent slot')} restored`);

	const regained = hitDiceRegained(d.level, play.hitDiceUsed);
	if (regained > 0) {
		const total = (d.hitDice || []).reduce((n, x) => n + x.count, 0) || d.level;
		gains.push(`Hit dice: regain ${regained} spent ${regained === 1 ? 'die' : 'dice'} (${Math.max(0, total - play.hitDiceUsed) + regained} of ${total} available afterwards)`);
	}

	if (sorcery.spent > 0) gains.push(`Sorcery points: regain ${sorcery.spent} (${sorcery.max} of ${sorcery.max} available afterwards)`);
	if (exhaustion > 0) gains.push(`Exhaustion: ${exhaustion === 1 ? 'removed' : `level ${exhaustion} drops to level ${exhaustion - 1}`} (you need food and drink too)`);
	if (play.deathSaves && (play.deathSaves.successes > 0 || play.deathSaves.failures > 0)) gains.push('Death saves: cleared');
	itemNotes.forEach((note) => gains.push(`Magic items: ${note}`));
	traitNotes.forEach((note) => gains.push(`Racial traits: ${note}`));

	if (play.hpTemp > 0) losses.push(`You lose your ${play.hpTemp} temporary hit point${play.hpTemp === 1 ? '' : 's'}`);
	const created = Object.values(createdSlots || {}).reduce((n, c) => n + (Number(c) || 0), 0);
	if (created > 0) losses.push(`The ${plural(created, 'spell slot')} you made with Flexible Casting vanish${created === 1 ? 'es' : ''}`);
	if (play.concentration) losses.push(`Your concentration on ${play.concentration} ends`);

	return { gains, losses };
}
