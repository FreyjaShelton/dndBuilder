import { trimOptions } from './chosenOptions';
import { getSheetFeatures } from './classChoices';
import fighter from '../dev/testFighter';

const build = (className, subclass, choices) => ({
	edition: '2014', info: {}, abilities: {}, race: { name: '', choices: {} }, background: { choices: {} }, skills: { classChoices: [] },
	equipment: {}, spells: { cantrips: [], prepared: [], spellbook: [] },
	classInfo: { className, subclass, level: 20, optionalFeatures: [], choices },
});
const printed = (character, name) => getSheetFeatures(character).find((f) => f.name === name).printDescription;

describe('only the chosen options are printed', () => {
	test('Metamagic keeps the chosen options, with all of their bullets, and the rules for every option', () => {
		const text = printed(build('Sorcerer', 'Draconic Bloodline', { metamagic: ['Distant Spell', 'Seeking Spell'] }), 'Metamagic');
		expect(text).toContain('You can use only one Metamagic option on a spell');
		expect(text).toContain('Distant Spell. When you cast');
		expect(text).toContain('range of touch'); // Distant Spell's second bullet
		expect(text).toContain('Seeking Spell. If you make an attack roll');
		['Careful Spell', 'Twinned Spell', 'Subtle Spell', 'Seeking Spell (UA)', 'Empowered Spell'].forEach((other) => expect(text).not.toContain(other));
	});

	test('an Elemental Bloodline keeps only its own column of the spell table', () => {
		const character = build('Sorcerer', 'Elemental Bloodline', { elementalAncestor: 'Fire' });
		const text = printed(character, 'Elemental Ancestor');
		expect(text).toContain('Sorcerer Level | Fire Spells\n1st | Faerie Fire\n3rd | Flame Blade');
		expect(text).not.toMatch(/Water|Earth Spells|Air Spells|Lightning|Healing Word/);
		expect(text).toContain('You can speak, read, and write Primordial');
		// the full description is still there for the screen
		expect(getSheetFeatures(character).find((f) => f.name === 'Elemental Ancestor').description).toContain('Water Spells');
	});

	test('an Elemental Bloodline\'s element picks its row in the tables of later features too', () => {
		const character = build('Sorcerer', 'Elemental Bloodline', { elementalAncestor: 'Fire' });
		['Elemental Form', 'Elemental Rebound', 'Elemental Infusion'].forEach((name) => {
			const text = printed(character, name);
			expect(text).toMatch(/Elemental Bloodline \| \w+/);
			expect(text).toContain('Fire | ');
			expect(text).not.toMatch(/(Water|Earth|Air|Lightning) \| /);
		});
		// the rules around a table stay
		expect(printed(character, 'Elemental Form')).toContain('You have advantage on saving throws against being grappled');
	});

	test('a Draconic ancestry keeps only its row', () => {
		const text = printed(build('Sorcerer', 'Draconic Bloodline', { dragonAncestor: 'Red' }), 'Dragon Ancestor');
		expect(text).toContain('Dragon Color | Damage Type\nRed | Fire');
		expect(text).not.toMatch(/Black|Silver/);
	});

	test('a Fighting Style lists only the style taken', () => {
		const text = printed(fighter, 'Fighting Style');
		expect(text).toContain('Great Weapon Fighting (PHB). When you roll');
		['Archery', 'Defense', 'Dueling', 'Mariner', 'Unarmed', 'grappled'].forEach((other) => expect(text).not.toContain(other));
		expect(text.match(/Great Weapon Fighting/g)).toHaveLength(1);
	});

	test('chosen maneuvers, whose list is not in the feature, are described after it', () => {
		const text = printed(fighter, 'Combat Superiority');
		expect(text).toContain('Superiority Dice.');
		expect(text).toMatch(/• Riposte\. .{20,}/);
		expect(text).not.toContain('Menacing Attack');
	});

	test('a land druid keeps only the spells of that land', () => {
		const text = printed(build('Druid', 'Land', { landTerrain: 'Forest' }), 'Circle Spells');
		expect(text).toContain('Forest\nDruid Level | Circle Spells\n3rd | Barkskin, Spider Climb');
		expect(text).not.toMatch(/Arctic\n|Underdark\n|Spike Growth/);
		expect(text).toContain('you always have it prepared');
		expect(printed(build('Druid', 'Land', {}), 'Circle Spells')).not.toContain('Barkskin');
	});
});

describe('trimOptions', () => {
	test('leaves bullets that are not options alone', () => {
		const text = 'Benefits:\n• Agile Parry. Parry.\n• Way of the Brush. Paint.';
		expect(trimOptions(text, ['Longsword', 'Longbow'], ['Longbow']).text).toBe(text);
	});

	test('takes out paragraph options with the bullets that belong to them, and keeps what follows', () => {
		const text = 'Choose a model.\nGuardian. Front line:\n• Gauntlets.\nInfiltrator. Subtle:\n• Launcher.\nYou can change it after a rest.';
		expect(trimOptions(text, ['Guardian', 'Infiltrator'], ['Infiltrator']).text).toBe('Choose a model.\nInfiltrator. Subtle:\n• Launcher.\nYou can change it after a rest.');
	});

	test('takes out the whole list when nothing is chosen', () => {
		const text = 'Choose one.\n• Volley. Many.\n• Whirlwind Attack. Spin.';
		expect(trimOptions(text, ['Volley', 'Whirlwind Attack'], []).text).toBe('Choose one.');
	});
});
