import { actionsFromFeatures, getSheetActions, limitedUsesOf, splitAbilities } from './featureActions';
import { resetTraitUses, traitUsesKey } from './originFeatures';

// A level 11 Wood Elf Sorcerer of the homebrew Elemental Bloodline, with the Gift of the Gem Dragon and War Caster feats
const lia = {
	edition: '2014',
	race: { name: 'Elf', subrace: 'Wood Elf', choices: {}, customize: { on: true, asi: ['cha', 'con'], languages: {}, swaps: {} } },
	classInfo: {
		className: 'Sorcerer',
		level: 11,
		subclass: 'Elemental Bloodline',
		optionalFeatures: ['Sorcerous Versatility', 'Magical Guidance'],
		choices: {
			elementalAncestor: 'Lightning',
			elementalWeapon: 'Rapier',
			metamagic: ['Careful Spell', 'Distant Spell', 'Quickened Spell'],
			'asi-4': { type: 'feat', feat: 'Gift of the Gem Dragon', ability: 'cha' },
			'asi-8': { type: 'feat', feat: 'War Caster', ability: '' },
		},
	},
	background: { name: 'Guild Artisan', choices: {} },
};

describe('limitedUsesOf', () => {
	test('reads the limited uses a feature states', () => {
		expect(limitedUsesOf('You can use this reaction a number of times equal to your proficiency bonus, and you regain all expended uses when you finish a long rest.'))
			.toEqual({ perProficiency: true, on: 'Long rest' });
		expect(limitedUsesOf("After you use this bonus action, you can't do so again until you finish a long rest.")).toEqual({ max: 1, on: 'Long rest' });
		expect(limitedUsesOf('Once you use this feature, you can’t use it again until you finish a short or long rest.')).toEqual({ max: 1, on: 'Short rest' });
		expect(limitedUsesOf('Once you use this feature, you must finish a short or long rest before you can use it again.')).toEqual({ max: 1, on: 'Short rest' });
	});

	test('has none for a feature that only mentions a rest', () => {
		expect(limitedUsesOf('Any spell slot you create with this feature vanishes when you finish a long rest.')).toBe(null);
		expect(limitedUsesOf('You regain all spent sorcery points when you finish a long rest.')).toBe(null);
		expect(limitedUsesOf('')).toBe(null);
	});
});

describe('splitAbilities', () => {
	test('is the whole text when there are no bullets', () => {
		expect(splitAbilities('You can do a thing.')).toEqual([{ name: '', text: 'You can do a thing.' }]);
	});

	test('splits each bulleted ability and takes its name', () => {
		const parts = splitAbilities('You gain these benefits:\n• Chromatic Infusion. As a bonus action, you infuse a weapon.\n• Reactive Resistance. You use your reaction.');
		expect(parts.map((p) => p.name)).toEqual(['', 'Chromatic Infusion', 'Reactive Resistance']);
		expect(parts[1].text).toBe('As a bonus action, you infuse a weapon.');
	});

	test('keeps a bullet with no name of its own', () => {
		const parts = splitAbilities('• When a creature moves, you can use your reaction to cast a spell at it, rather than attacking.');
		expect(parts).toEqual([{ name: '', text: 'When a creature moves, you can use your reaction to cast a spell at it, rather than attacking.' }]);
	});
});

describe('actionsFromFeatures', () => {
	test('turns each bulleted ability of a feat into its own action', () => {
		const feat = {
			name: 'Gift of the Chromatic Dragon',
			label: 'Gift of the Chromatic Dragon (feat)',
			description: "You gain:\n• Chromatic Infusion. As a bonus action, you touch a weapon. After you use this bonus action, you can't do so again until you finish a long rest.\n• Reactive Resistance. You can use your reaction to gain resistance. You can use this reaction a number of times equal to your proficiency bonus, and you regain all expended uses when you finish a long rest.",
		};
		const actions = actionsFromFeatures([feat]);
		expect(actions.map((a) => [a.name, a.activation, a.uses])).toEqual([
			['Chromatic Infusion', 'Bonus action', { max: 1, on: 'Long rest' }],
			['Reactive Resistance', 'Reaction', { perProficiency: true, on: 'Long rest' }],
		]);
		expect(actions[0].from).toBe('Gift of the Chromatic Dragon (feat)');
	});

	test('lists only the options picked from a feature that makes you choose', () => {
		const style = {
			name: 'Fighting Style',
			label: 'Fighting Style',
			description: `Fighting style: Interception (TCE) — When a creature hits an ally, you can use your reaction to reduce the damage.

Choose one of the following options.
• Dueling (PHB). You gain a +2 bonus to damage rolls.
• Interception (TCE). When a creature hits an ally, you can use your reaction to reduce the damage.
• Protection (PHB). When a creature attacks a target other than you, you can use your reaction to impose disadvantage.`,
		};
		expect(actionsFromFeatures([style]).map((a) => [a.name, a.activation])).toEqual([['Interception (TCE)', 'Reaction']]);
	});

	test('keeps every bullet when the text before them picks none of them', () => {
		const feat = {
			name: 'Gift',
			label: 'Gift (feat)',
			description: `You gain the following:

• First. As a bonus action, you do a thing.
• Second. You can use your reaction to do another.`,
		};
		expect(actionsFromFeatures([feat]).map((a) => a.name)).toEqual(['First', 'Second']);
	});

	test('ignores features that say nothing about how they are used', () => {
		expect(actionsFromFeatures([{ name: 'Extra Attack', label: 'Extra Attack', description: 'You can attack twice.' }])).toEqual([]);
	});
});

describe('getSheetActions for a Sorcerer with the Elemental Bloodline and Gift of the Gem Dragon', () => {
	const actions = getSheetActions(lia);
	const find = (name) => actions.find((a) => a.name === name);

	test('lists Elemental Form as a bonus action used a proficiency bonus number of times', () => {
		expect(find('Elemental Form')).toMatchObject({ activation: 'Bonus action', uses: { perProficiency: true, on: 'Long rest' } });
	});

	test("lists the Gift of the Gem Dragon's Telekinetic Reprisal as a reaction used a proficiency bonus number of times", () => {
		expect(find('Telekinetic Reprisal')).toMatchObject({ from: 'Gift of the Gem Dragon (feat)', activation: 'Reaction', uses: { perProficiency: true, on: 'Long rest' } });
	});

	test("lists Font of Magic's two ways to convert as one bonus action, Flexible Casting, with no made-up limit on its uses", () => {
		expect(find('Flexible Casting')).toMatchObject({ from: 'Font of Magic', activation: 'Bonus action', uses: null });
		expect(find('Creating Spell Slots')).toBeUndefined();
		expect(find('Converting a Spell Slot to Sorcery Points')).toBeUndefined();
	});

	test("explains both ways in Flexible Casting's details, with the table of costs", () => {
		const text = find('Flexible Casting').description;
		expect(text).toContain('transform unexpended sorcery points into one spell slot');
		expect(text).toContain('expend one spell slot and gain a number of sorcery points');
		expect(text).toContain('Sorcery Point Cost');
	});

	test('lists the reaction War Caster gives', () => {
		expect(find('War Caster')).toMatchObject({ activation: 'Reaction', uses: null });
	});

	test('leaves out features that are not used as actions', () => {
		['Spellcasting', 'Elemental Ancestor', 'Metamagic', 'Magical Guidance', 'Extra Attack'].forEach((name) => expect(find(name)).toBeUndefined());
	});

	test('lists nothing twice, and nothing for a feature of a level the character has not reached', () => {
		const keys = actions.map((a) => `${a.name}|${a.from}`);
		expect(new Set(keys).size).toBe(keys.length);
		expect(find('Elemental Rebound')).toBeUndefined();
	});

	test('shows a later feature once the character reaches its level', () => {
		const rebound = getSheetActions({ ...lia, classInfo: { ...lia.classInfo, level: 14 } }).find((a) => a.name === 'Elemental Rebound');
		expect(rebound).toMatchObject({ activation: 'Reaction' });
	});

	test('gives nothing for a 2024 character', () => {
		expect(getSheetActions({ ...lia, edition: '2024' })).toEqual([]);
	});
});

describe('resetting the uses of features at a rest', () => {
	const actions = getSheetActions(lia);
	const form = actions.find((a) => a.name === 'Elemental Form');
	const reprisal = actions.find((a) => a.name === 'Telekinetic Reprisal');
	const spent = { [traitUsesKey(form)]: 2, [traitUsesKey(reprisal)]: 1 };

	test('a long rest restores them', () => {
		const { charges, notes } = resetTraitUses(lia, spent, 'long', actions);
		expect(charges[traitUsesKey(form)]).toBe(0);
		expect(charges[traitUsesKey(reprisal)]).toBe(0);
		expect(notes).toEqual(['Elemental Form can be used again', 'Telekinetic Reprisal can be used again']);
	});

	test('a short rest does not', () => {
		const { charges, notes } = resetTraitUses(lia, spent, 'short', actions);
		expect(charges).toEqual(spent);
		expect(notes).toEqual([]);
	});
});
