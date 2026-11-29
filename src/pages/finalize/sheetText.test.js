/**
 * @jest-environment node
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
	MORE, MIN_BOX_SIZE, TWO_LINE_SIZE, createOverflow, fitBoxes, fitLine, innerBox, makeSafe, uprightFields, wrapText,
} from './sheetText';
import { COLUMN_WIDTH, PAGE, addColumnPages, appendOverflowPages, tableLayout } from './columnPages';
import { table } from './pageMarkdown';

let font;
beforeAll(async () => {
	font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
});

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const allWords = (text) => text.split(/\s+/).filter((w) => /^word\d+$/.test(w));
const fitsBox = (text, size, box) => {
	const { width, height } = innerBox(box);
	const lines = text.split('\n');
	return lines.length * size * 1.11 <= height && lines.every((l) => font.widthOfTextAtSize(l, size) <= width);
};

describe('fitBoxes', () => {
	const box = { width: 150, height: 60 };

	test('keeps short text at the largest size', () => {
		const result = fitBoxes(font, 'A short line.', [box], { max: 9 });
		expect(result).toMatchObject({ size: 9, columns: ['A short line.'], rest: '' });
	});

	test('shrinks the text before leaving any of it out', () => {
		const result = fitBoxes(font, words(30), [box], { max: 9 });
		expect(result.size).toBeLessThan(9);
		expect(result.rest).toBe('');
		expect(allWords(result.columns[0])).toHaveLength(30);
		expect(fitsBox(result.columns[0], result.size, box)).toBe(true);
	});

	test('never goes below a readable size, and hands back what is left without losing a word', () => {
		const result = fitBoxes(font, words(300), [box], { max: 9 });
		expect(result.size).toBe(MIN_BOX_SIZE);
		expect(result.columns[0].endsWith(MORE)).toBe(true);
		expect(fitsBox(result.columns[0], result.size, box)).toBe(true);
		expect([...allWords(result.columns[0]), ...allWords(result.rest)]).toEqual(allWords(words(300)));
	});

	test('flows across boxes of different widths', () => {
		const boxes = [box, { width: 300, height: 40 }];
		const result = fitBoxes(font, words(90), boxes, { max: 9 });
		expect(result.rest).toBe('');
		result.columns.forEach((column, i) => expect(fitsBox(column, result.size, boxes[i])).toBe(true));
		expect(result.columns.flatMap(allWords)).toEqual(allWords(words(90)));
	});

	test('keeps paragraphs apart in what is left over', () => {
		const result = fitBoxes(font, `${words(100)}\nSecond paragraph.`, [box], { max: 6 });
		expect(result.rest.split('\n').pop()).toBe('Second paragraph.');
	});

	test('does not leave a heading at the bottom of a box', () => {
		const lines = Math.floor(innerBox(box).height / (6 * 1.12));
		const text = [...Array(lines - 1).fill('line'), '=== FEATS ===', 'Tough'].join('\n');
		const result = fitBoxes(font, text, [box, box], { max: 6 });
		expect(result.columns[0]).not.toContain('=== FEATS ===');
		expect(result.columns[1].startsWith('=== FEATS ===')).toBe(true);
	});
});

describe('fitLine', () => {
	test('shrinks a line to fit its cell', () => {
		const result = fitLine(font, 'Quarterstaff', { width: 62, height: 14 }, { max: 12 });
		expect(result).toMatchObject({ text: 'Quarterstaff', truncated: false, multiline: false });
		expect(font.widthOfTextAtSize(result.text, result.size)).toBeLessThanOrEqual(62 - 2);
	});

	test('uses two small lines before cutting anything', () => {
		const long = 'Trophy taken from a fallen enemy (a dagger, broken blade, or piece of a banner)';
		const result = fitLine(font, long, { width: 155, height: 14 });
		expect(result).toMatchObject({ size: TWO_LINE_SIZE, truncated: false, multiline: true });
		expect(result.text.replace('\n', ' ')).toBe(long);
	});

	test('shortens what cannot fit, and says so', () => {
		const result = fitLine(font, 'An extraordinarily long name for a very small cell indeed', { width: 40, height: 14 });
		expect(result.truncated).toBe(true);
		expect(result.text.endsWith('...')).toBe(true);
		expect(font.widthOfTextAtSize(result.text, result.size)).toBeLessThanOrEqual(38);
	});

	test('a cell too short for two lines is not given two', () => {
		const result = fitLine(font, 'An extraordinarily long name for a small cell', { width: 100, height: 9 });
		expect(result).toMatchObject({ truncated: true, multiline: false });
	});
});

test('wrapText cuts a word wider than the line without losing characters', () => {
	const lines = wrapText(font, 'a'.repeat(200), 8, 50);
	expect(lines.join('')).toBe('a'.repeat(200));
	lines.forEach((l) => expect(font.widthOfTextAtSize(l, 8)).toBeLessThanOrEqual(50));
});

test('makeSafe replaces what the font cannot draw and keeps line breaks', () => {
	expect(makeSafe(font)('−1 → 2\r\nnext\u{1F409}')).toBe('-1 -> 2\nnext?');
});

test('createOverflow keeps sections in order and does not repeat an entry', () => {
	const overflow = createOverflow();
	overflow.add('B', 'one');
	overflow.add('A', 'two');
	overflow.add('B', 'one');
	overflow.add('A', '   ');
	expect(overflow.sections()).toEqual([{ title: 'B', entries: ['one'] }, { title: 'A', entries: ['two'] }]);
});

test('uprightFields turns a field with a negative height the right way up', async () => {
	const doc = await PDFDocument.create();
	const field = doc.getForm().createTextField('upside down');
	field.addToPage(doc.addPage(), { x: 10, y: 50, width: 100, height: 14 });
	const widget = field.acroField.getWidgets()[0];
	widget.setRectangle({ x: 10, y: 64, width: 100, height: -14 });
	uprightFields(doc.getForm());
	expect(widget.getRectangle()).toEqual({ x: 10, y: 50, width: 100, height: 14 });
});

describe('appendOverflowPages', () => {
	test('adds nothing when everything fitted', async () => {
		const doc = await PDFDocument.create();
		expect(appendOverflowPages(doc, { font }, [])).toBe(0);
		expect(doc.getPageCount()).toBe(0);
	});

	test('adds as many pages as the text needs', async () => {
		const doc = await PDFDocument.create();
		const pageFont = await doc.embedFont(StandardFonts.Helvetica);
		const added = appendOverflowPages(doc, { font: pageFont }, [{ title: 'Backstory', entries: [words(4000)] }], { name: 'Test' });
		expect(added).toBeGreaterThan(1);
		expect(doc.getPageCount()).toBe(added);
	});
});

describe('tables on the pages', () => {
	const levels = ['Fighter Level', 'Cantrips Known', 'Spells Known', '1st', '2nd', '3rd', '4th'];

	test('fits a table of many columns into the page column', () => {
		const node = { header: levels, rows: [['3rd', '2', '3', '2', '-', '-', '-']] };
		const { size, widths } = tableLayout({ font, boldFont: font }, node);
		expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(COLUMN_WIDTH);
		levels.forEach((cell, i) => cell.split(' ').forEach((word) => expect(font.widthOfTextAtSize(word, size)).toBeLessThanOrEqual(widths[i])));
	});

	test('keeps a short column wide enough for its heading when another column has long text', () => {
		const node = { header: ['Name', 'Qty', 'Weight'], rows: [['The Extraordinarily Long-Named Artifact of the Sundered Realms number 1', '1', '2 lb.']] };
		const { size, widths } = tableLayout({ font, boldFont: font }, node);
		expect(wrapText(font, 'Qty', size, widths[1] - 6)).toEqual(['Qty']);
		expect(wrapText(font, 'Weight', size, widths[2] - 6)).toEqual(['Weight']);
	});

	test('gives the room to the first column of a table with spaces to write in', () => {
		const { widths } = tableLayout({ font, boldFont: font }, { header: ['Name', 'Qty', 'Weight'], rows: [['Ring', '1', ''], ['', '', '']] });
		expect(widths[0]).toBeGreaterThan(widths[1] + widths[2]);
	});

	test('breaks a table taller than a column between rows, repeating its header', async () => {
		const doc = await PDFDocument.create();
		const pageFont = await doc.embedFont(StandardFonts.Helvetica);
		const rows = Array.from({ length: 150 }, (_, i) => [`Row ${i}`, 'value']);
		const { placed } = addColumnPages(doc, { font: pageFont, boldFont: pageFont }, table(['Name', 'Value'], rows));
		expect(placed.filter((line) => /^Row /.test(line.text))).toHaveLength(150);
		const columns = new Set(placed.map((line) => `${line.page}:${line.column}`));
		expect(columns.size).toBeGreaterThan(1);
		expect(placed.filter((line) => line.text === 'Name | Value')).toHaveLength(columns.size);
		placed.forEach((line) => expect(line.y).toBeGreaterThanOrEqual(PAGE.margin - 0.1));
	});
});
