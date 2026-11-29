import { descriptionToMarkdown, featuresMarkdown, isSubheading, removeTablePointers } from './featureText';
import { escapeLine, parseMarkdown, plainToMarkdown, table } from './pageMarkdown';

test('makes a section of each group and a block of each feature, keeping paragraphs and bullets apart', () => {
	const sections = parseMarkdown(featuresMarkdown([{
		title: '=== FEATS ===',
		items: [{ name: 'War Caster', text: 'Benefits: • First. • Second.\nSPELLS\n\nMore.' }, { name: 'Tough', text: '' }],
	}]));
	expect(sections).toHaveLength(1);
	expect(sections[0].title).toBe('FEATS');
	expect(sections[0].blocks[0].map((n) => n.text)).toEqual(['War Caster', 'Benefits:', 'First.', 'Second.', 'SPELLS', 'More.']);
	expect(sections[0].blocks[0].map((n) => n.type)).toEqual(['text', 'text', 'bullet', 'bullet', 'text', 'text']);
	expect(sections[0].blocks[0].filter((n) => n.bold).map((n) => n.text)).toEqual(['War Caster', 'SPELLS']);
	expect(sections[0].blocks[1]).toEqual([{ type: 'text', text: 'Tough', bold: false }]);
});

test('turns the lines of a table into a Markdown table inside its feature', () => {
	const markdown = descriptionToMarkdown('Your spells:\nCleric Level | Spells\n1st | Bless, Cure Wounds\n3rd | Lesser Restoration\nAfter it.');
	expect(markdown).toBe('Your spells:\n| Cleric Level | Spells |\n| --- | --- |\n| 1st | Bless, Cure Wounds |\n| 3rd | Lesser Restoration |\nAfter it.');
	const [{ blocks }] = parseMarkdown(markdown);
	expect(blocks).toHaveLength(1);
	expect(blocks[0][1]).toEqual({ type: 'table', header: ['Cleric Level', 'Spells'], rows: [['1st', 'Bless, Cure Wounds'], ['3rd', 'Lesser Restoration']] });
});

test('reads a title row as a heading, and a row on its own as a table without a header', () => {
	const [{ blocks }] = parseMarkdown(descriptionToMarkdown('Runes Known | \nFighter Level | Number of Runes\n3rd | 2\nUnearthed Arcana\nFate | Unearthed Arcana 85'));
	expect(blocks[0][0]).toEqual({ type: 'text', text: 'Runes Known', bold: true });
	expect(blocks[0][1]).toMatchObject({ header: ['Fighter Level', 'Number of Runes'], rows: [['3rd', '2']] });
	expect(blocks[0][3]).toEqual({ type: 'table', header: null, rows: [['Fate', 'Unearthed Arcana 85']] });
});

test('names a magic item\'s abilities in bold italics, with what they do set in beneath', () => {
	const [{ blocks }] = parseMarkdown(featuresMarkdown([{
		title: '=== MAGIC ITEMS ===',
		items: [{ name: 'Staff', text: '*not a heading*', abilities: [{ name: 'Blast (action)', text: 'Boom.\n• Loud.' }] }],
	}]));
	expect(blocks).toHaveLength(1);
	expect(blocks[0]).toEqual([
		{ type: 'text', text: 'Staff', bold: true },
		{ type: 'text', text: '*not a heading*', bold: false },
		{ type: 'text', text: 'Blast (action)', bold: true, italic: true },
		{ type: 'text', text: 'Boom.', bold: false, indent: true },
		{ type: 'bullet', text: 'Loud.', indent: true },
	]);
});

test('keeps typed text as it was typed, whatever Markdown it looks like', () => {
	const typed = '# not a heading\n- not a bullet\n| not a table |\n\n\\ a backslash';
	const [{ blocks }] = parseMarkdown(plainToMarkdown(typed));
	expect(blocks.map((block) => block.map((n) => [n.type, n.text]))).toEqual([
		[['text', '# not a heading'], ['text', '- not a bullet'], ['text', '| not a table |']],
		[['text', '\\ a backslash']],
	]);
	expect(escapeLine('Plain.')).toBe('Plain.');
});

test('keeps a "|" or a backslash inside a table cell', () => {
	const [{ blocks }] = parseMarkdown(table(['Name', 'Qty'], [['Rope | 50 ft \\ hemp', '1'], ['Blank', '']]));
	expect(blocks[0][0].rows).toEqual([['Rope | 50 ft \\ hemp', '1'], ['Blank', '']]);
});

test('tells sub-headings from ordinary text', () => {
	['CANTRIPS', 'LEARNING SPELLS OF 1ST LEVEL AND HIGHER'].forEach((line) => expect(isSubheading(line)).toBe(true));
	['As a student of arcane magic.', 'Sources: Player\'s Handbook', 'DC 15', ''].forEach((line) => expect(isSubheading(line)).toBe(false));
});

describe('removeTablePointers', () => {
	test.each([
		['You had a role in your army. Roll a d8 or choose from the options in the table below to determine your role:', 'You had a role in your army.'],
		['Choose a favorite scam or roll on the table below.', ''],
		['To determine how you make your runes, you can roll on the Rune Style table..', ''],
		['You may choose one of the following options to represent it. It is purely cosmetic.', 'It is purely cosmetic.'],
		['The House Agent Role table gives possibilities.\nYou speak for your house.', 'You speak for your house.'],
	])('takes out the sentence that points to a missing table: %s', (description, expected) => {
		expect(removeTablePointers(description)).toBe(expected);
	});

	test('keeps ordinary rules, and everything when the table is there', () => {
		const rules = 'You can invoke your rank. Choose or randomly determine a defining event. You were taken below.';
		expect(removeTablePointers(rules)).toBe(rules);
		const spells = 'The spells on the Guild Spells table are added to your list. Choose from the table.\nSpell Level | Spells\n1st | Bane';
		expect(removeTablePointers(spells)).toBe(spells);
	});
});
