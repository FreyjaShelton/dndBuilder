// Exhaustion on the interactive sheet (the 2014 rules table; see https://5e.tools/tables.html#exhaustion_screendungeonkit).
// Its effects are cumulative: a character at level 3 has the effects of levels 1, 2 and 3. The level is kept in play.exhaustion
// and applied to the numbers the sheet shows without ever changing the character itself, so removing a level puts them back.

export const EXHAUSTION_MAX = 6;

// The effect of each level, by level (index 0 is no exhaustion).
export const EXHAUSTION_EFFECTS = [
	'',
	'Disadvantage on ability checks',
	'Speed halved',
	'Disadvantage on attack rolls and saving throws',
	'Hit point maximum halved',
	'Speed reduced to 0',
	'Death',
];

// A level as a whole number from 0 to 6 (anything else counts as none).
export const clampExhaustion = (n) => Math.min(EXHAUSTION_MAX, Math.max(0, Math.floor(Number(n)) || 0));

// The effects a character at this level suffers: [{ level, text }], lowest level first.
export const exhaustionEffects = (level) => (
	Array.from({ length: clampExhaustion(level) }, (_, i) => ({ level: i + 1, text: EXHAUSTION_EFFECTS[i + 1] }))
);

// A long rest takes away one level.
export const exhaustionAfterLongRest = (level) => Math.max(0, clampExhaustion(level) - 1);

// What kind of d20 roll a log label is: 'save' ("Dexterity save"), 'attack' ("Longsword attack") or else 'check'
// (ability checks, skills and initiative).
export function rollKindOf(label) {
	const text = String(label || '').trim().toLowerCase();
	if (text.endsWith(' save')) return 'save';
	if (text.endsWith(' attack')) return 'attack';
	return 'check';
}

// The roll mode ('normal' | 'advantage' | 'disadvantage') to use once exhaustion is counted, for a roll of this kind.
// Advantage and disadvantage cancel out, and disadvantage never stacks. { mode, note } where note says what exhaustion did ('' for nothing).
export function exhaustionRollMode(mode, kind, level) {
	const lvl = clampExhaustion(level);
	const disadvantaged = kind === 'check' ? lvl >= 1 : lvl >= 3;
	if (!disadvantaged) return { mode, note: '' };
	if (mode === 'advantage') return { mode: 'normal', note: 'exhaustion disadvantage cancels your advantage' };
	return { mode: 'disadvantage', note: mode === 'disadvantage' ? '' : 'disadvantage from exhaustion' };
}

// The derived character (see derive.js) with exhaustion applied: speeds and the hit point maximum change, and
// `exhaustion` says how: { level, checks, attacksAndSaves, base }. `base` holds the numbers before exhaustion
// ({ speed, hpMax }) and is what the sheet shows as "normally".
export function applyExhaustion(d, level) {
	const lvl = clampExhaustion(level);
	const speedOf = (ft) => (lvl >= 5 ? 0 : lvl >= 2 ? Math.floor((Number(ft) || 0) / 2) : ft);
	const speeds = d.speeds ? Object.fromEntries(Object.entries(d.speeds).map(([k, ft]) => [k, speedOf(ft)])) : d.speeds;
	return {
		...d,
		speed: speedOf(d.speed),
		speeds,
		hpMax: lvl >= 4 && d.hpMax > 0 ? Math.max(1, Math.floor(d.hpMax / 2)) : d.hpMax,
		exhaustion: {
			level: lvl,
			checks: lvl >= 1,
			attacksAndSaves: lvl >= 3,
			base: { speed: d.speed, hpMax: d.hpMax },
		},
	};
}
