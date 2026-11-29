import { describeLongRest, describeShortRest, hitDiceRegained, hitDiceToSpend } from './restSummary';

const d = { hpMax: 40, level: 5, hitDice: [{ die: 8, count: 5 }] };
const fresh = { hpCurrent: 40, hpTemp: 0, deathSaves: { successes: 0, failures: 0 }, slotsUsed: {}, pactUsed: 0, concentration: '', hitDiceUsed: 0 };

describe('hitDiceRegained', () => {
	test('is half the level, at least one, and no more than were spent', () => {
		expect(hitDiceRegained(5, 5)).toBe(2);
		expect(hitDiceRegained(1, 1)).toBe(1);
		expect(hitDiceRegained(10, 3)).toBe(3);
		expect(hitDiceRegained(10, 0)).toBe(0);
	});
});

describe('describeLongRest', () => {
	test('has nothing to list for a character that is already rested', () => {
		expect(describeLongRest({ d, play: fresh })).toEqual({ gains: [], losses: [] });
	});

	test('lists the hit points, slots, hit dice and death saves that come back', () => {
		const play = { ...fresh, hpCurrent: 12, slotsUsed: { 1: 2, 3: 1 }, hitDiceUsed: 4, deathSaves: { successes: 1, failures: 2 } };
		const { gains } = describeLongRest({ d, play });
		expect(gains).toEqual([
			'Hit points: regain 28 to reach your maximum of 40 (now 12)',
			'Spell slots: 3 spent slots restored (1st level ×2, 3rd level ×1)',
			'Hit dice: regain 2 spent dice (3 of 5 available afterwards)',
			'Death saves: cleared',
		]);
	});

	test('counts a single hit die and a single pact slot in the singular', () => {
		const { gains } = describeLongRest({ d: { ...d, level: 1, hitDice: [{ die: 8, count: 1 }] }, play: { ...fresh, pactUsed: 1, hitDiceUsed: 1 } });
		expect(gains).toEqual([
			'Pact Magic slots: 1 spent slot restored',
			'Hit dice: regain 1 spent die (1 of 1 available afterwards)',
		]);
	});

	test('ignores slot levels with nothing spent', () => {
		const { gains } = describeLongRest({ d, play: { ...fresh, slotsUsed: { 1: 0, 2: 1 } } });
		expect(gains).toEqual(['Spell slots: 1 spent slot restored (2nd level ×1)']);
	});

	test('lists what items and racial traits get back', () => {
		const { gains } = describeLongRest({ d, play: fresh, itemNotes: ['Wand regains 1d6 charges'], traitNotes: ['Healing Hands can be used again'] });
		expect(gains).toEqual(['Magic items: Wand regains 1d6 charges', 'Racial traits: Healing Hands can be used again']);
	});

	test('lists the level of exhaustion a long rest removes', () => {
		expect(describeLongRest({ d, play: fresh, exhaustion: 1 }).gains).toEqual(['Exhaustion: removed (you need food and drink too)']);
		expect(describeLongRest({ d, play: fresh, exhaustion: 3 }).gains).toEqual(['Exhaustion: level 3 drops to level 2 (you need food and drink too)']);
	});

	test('lists the sorcery points a long rest brings back, and warns that created spell slots vanish', () => {
		const { gains, losses } = describeLongRest({ d, play: fresh, sorcery: { spent: 4, max: 11 }, createdSlots: { 1: 1, 3: 1 } });
		expect(gains).toEqual(['Sorcery points: regain 4 (11 of 11 available afterwards)']);
		expect(losses).toEqual(['The 2 spell slots you made with Flexible Casting vanish']);
		expect(describeLongRest({ d, play: fresh, createdSlots: { 2: 1 } }).losses).toEqual(['The 1 spell slot you made with Flexible Casting vanishes']);
		expect(describeLongRest({ d, play: fresh, sorcery: { spent: 0, max: 11 }, createdSlots: {} })).toEqual({ gains: [], losses: [] });
	});

	test('warns about the temporary hit points and concentration a long rest ends', () => {
		const { losses } = describeLongRest({ d, play: { ...fresh, hpTemp: 7, concentration: 'Bless' } });
		expect(losses).toEqual(['You lose your 7 temporary hit points', 'Your concentration on Bless ends']);
	});
});

describe('hitDiceToSpend', () => {
	const mixed = [{ die: 10, count: 2 }, { die: 8, count: 3 }];

	test('spends the biggest dice first', () => {
		expect(hitDiceToSpend(mixed, 0, 3)).toEqual([10, 10, 8]);
	});

	test('skips the dice that are already spent', () => {
		expect(hitDiceToSpend(mixed, 2, 2)).toEqual([8, 8]);
		expect(hitDiceToSpend(mixed, 3, 5)).toEqual([8, 8]);
	});

	test('never gives more than are left, or a negative number', () => {
		expect(hitDiceToSpend(mixed, 0, Infinity)).toEqual([10, 10, 8, 8, 8]);
		expect(hitDiceToSpend(mixed, 5, 2)).toEqual([]);
		expect(hitDiceToSpend(mixed, 0, -1)).toEqual([]);
	});
});

describe('describeShortRest', () => {
	test('has nothing to list when nothing comes back', () => {
		expect(describeShortRest({ play: { pactUsed: 0 } })).toEqual({ gains: [], losses: [] });
	});

	test('lists the pact slots, item charges and trait uses that come back', () => {
		const { gains } = describeShortRest({ play: { pactUsed: 2 }, itemNotes: ['Wand regains 3 charges'], traitNotes: ['Second Wind can be used again'] });
		expect(gains).toEqual([
			'Pact Magic slots: 2 spent slots restored',
			'Magic items: Wand regains 3 charges',
			'Racial traits: Second Wind can be used again',
		]);
	});
});
