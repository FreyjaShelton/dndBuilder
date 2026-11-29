import {
	applyExhaustion, clampExhaustion, exhaustionAfterLongRest, exhaustionEffects, exhaustionRollMode, rollKindOf,
} from './exhaustion';

const d = { speed: 30, speeds: { walk: 30, swim: 15 }, hpMax: 41, passivePerception: 14 };

describe('clampExhaustion', () => {
	test('keeps a level from 0 to 6 and treats anything else as none', () => {
		expect(clampExhaustion(3)).toBe(3);
		expect(clampExhaustion(9)).toBe(6);
		expect(clampExhaustion(-2)).toBe(0);
		expect(clampExhaustion(undefined)).toBe(0);
		expect(clampExhaustion('2')).toBe(2);
	});
});

describe('exhaustionEffects', () => {
	test('is cumulative', () => {
		expect(exhaustionEffects(0)).toEqual([]);
		expect(exhaustionEffects(3).map((e) => e.level)).toEqual([1, 2, 3]);
		expect(exhaustionEffects(2)[1].text).toBe('Speed halved');
		expect(exhaustionEffects(6)[5].text).toBe('Death');
	});
});

describe('exhaustionAfterLongRest', () => {
	test('takes away one level, never going below none', () => {
		expect(exhaustionAfterLongRest(4)).toBe(3);
		expect(exhaustionAfterLongRest(1)).toBe(0);
		expect(exhaustionAfterLongRest(0)).toBe(0);
	});
});

describe('rollKindOf', () => {
	test('tells checks, saves and attacks apart by their label', () => {
		expect(rollKindOf('Dexterity save')).toBe('save');
		expect(rollKindOf('Longsword attack')).toBe('attack');
		expect(rollKindOf('Fire Bolt attack')).toBe('attack');
		expect(rollKindOf('Stealth check')).toBe('check');
		expect(rollKindOf('Initiative')).toBe('check');
	});
});

describe('exhaustionRollMode', () => {
	test('does nothing without exhaustion', () => {
		expect(exhaustionRollMode('normal', 'check', 0)).toEqual({ mode: 'normal', note: '' });
		expect(exhaustionRollMode('advantage', 'attack', 2)).toEqual({ mode: 'advantage', note: '' });
	});

	test('gives disadvantage on checks from level 1, and on attacks and saves from level 3', () => {
		expect(exhaustionRollMode('normal', 'check', 1).mode).toBe('disadvantage');
		expect(exhaustionRollMode('normal', 'save', 2).mode).toBe('normal');
		expect(exhaustionRollMode('normal', 'save', 3).mode).toBe('disadvantage');
		expect(exhaustionRollMode('normal', 'attack', 3).mode).toBe('disadvantage');
	});

	test('cancels advantage and does not stack with disadvantage already chosen', () => {
		expect(exhaustionRollMode('advantage', 'check', 1).mode).toBe('normal');
		expect(exhaustionRollMode('disadvantage', 'check', 1)).toEqual({ mode: 'disadvantage', note: '' });
	});
});

describe('applyExhaustion', () => {
	test('changes nothing at level 0 but still says what the numbers are', () => {
		const out = applyExhaustion(d, 0);
		expect(out).toMatchObject({ speed: 30, hpMax: 41, passivePerception: 14 });
		expect(out.exhaustion).toMatchObject({ level: 0, checks: false, attacksAndSaves: false });
	});

	test('never changes passive Perception', () => {
		expect(applyExhaustion(d, 1).passivePerception).toBe(14);
		expect(applyExhaustion(d, 6).passivePerception).toBe(14);
	});

	test('level 2 halves every speed, rounding down', () => {
		const out = applyExhaustion({ ...d, speeds: { walk: 35, swim: 15 }, speed: 35 }, 2);
		expect(out.speed).toBe(17);
		expect(out.speeds).toEqual({ walk: 17, swim: 7 });
	});

	test('level 4 halves the hit point maximum, rounding down', () => {
		expect(applyExhaustion(d, 3).hpMax).toBe(41);
		expect(applyExhaustion(d, 4).hpMax).toBe(20);
		expect(applyExhaustion({ ...d, hpMax: 1 }, 4).hpMax).toBe(1);
	});

	test('level 5 leaves no speed', () => {
		const out = applyExhaustion(d, 5);
		expect(out.speed).toBe(0);
		expect(out.speeds).toEqual({ walk: 0, swim: 0 });
	});

	test('keeps the numbers from before exhaustion and does not change what it was given', () => {
		const out = applyExhaustion(d, 5);
		expect(out.exhaustion.base).toEqual({ speed: 30, hpMax: 41 });
		expect(d).toEqual({ speed: 30, speeds: { walk: 30, swim: 15 }, hpMax: 41, passivePerception: 14 });
	});
});
