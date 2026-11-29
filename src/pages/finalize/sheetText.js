// Fitting text into the boxes of the fillable sheets so that nothing is cut off when a sheet is printed.
//
// A PDF viewer clips whatever does not fit a form field, so the fillers never hand a field more than it can show. Text is
// shrunk only down to a size that can still be read on paper; what still does not fit is collected here and drawn on extra
// pages added after the sheet (see columnPages.js). Those pages are plain page text, so they print the same everywhere.
// The filled sheet is flattened too (see flattenSheet), so the whole PDF is.

// The smallest sizes text is shrunk to: boxes of running text, and single-line table cells.
export const MIN_BOX_SIZE = 6;
export const MIN_LINE_SIZE = 5.5;
// A cell tall enough for two lines at this size takes two before any of its text is cut.
export const TWO_LINE_SIZE = 5.25;

// pdf-lib draws a field's text inside its border plus 1pt of padding, with lines 1.11 times the font size apart.
export const LINE_HEIGHT = 1.12;

// What a box ends with when its text carries on.
export const MORE = '(more on added pages)';

// The standard PDF font can only draw WinAnsi characters; anything else would make the whole sheet fail.
export function makeSafe(font) {
	const set = new Set(font.getCharacterSet());
	const map = { '‑': '-', '−': '-', '→': '->', '≥': '>=', '≤': '<=', ' ': ' ', '​': '', '⁠': '' };
	return (text) => String(text === undefined || text === null ? '' : text).replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\s\S]/gu, (ch) => {
		if (ch === '\n') return ch;
		if (map[ch] !== undefined) return map[ch];
		return set.has(ch.codePointAt(0)) ? ch : '?';
	});
}

// One paragraph wrapped to a width: [{ text, glued }]. `glued` marks a line that was cut out of the middle of a word (a word
// wider than the whole line), so that putting the lines back together does not add a space inside it.
function wrapParagraph(font, para, size, width) {
	const lines = [];
	let line = '';
	String(para).split(/\s+/).filter(Boolean).forEach((word) => {
		const next = line ? `${line} ${word}` : word;
		if (font.widthOfTextAtSize(next, size) <= width) { line = next; return; }
		if (line) lines.push({ text: line, glued: false });
		let rest = word;
		while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
			let n = rest.length - 1;
			while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n -= 1;
			lines.push({ text: rest.slice(0, n), glued: true });
			rest = rest.slice(n);
		}
		line = rest;
	});
	lines.push({ text: line, glued: false });
	return lines;
}

// Greedy word wrap using the font's real widths; honors existing line breaks.
export function wrapText(font, text, size, width) {
	return String(text).split('\n').flatMap((para) => wrapParagraph(font, para, size, width).map((l) => l.text));
}

const joinLines = (lines) => lines.reduce((out, l, i) => out + l.text + (i === lines.length - 1 || l.glued ? '' : ' '), '');

export const isHeading = (line) => /^===.*===$/.test(String(line).trim());

// Some fields on the sheet templates are defined upside down (a negative height). pdf-lib places a single line in them
// correctly, but puts text of several lines outside the box, where it cannot be seen. This turns their boxes the right way up.
export function uprightFields(form) {
	form.getFields().forEach((field) => field.acroField.getWidgets().forEach((widget) => {
		const { x, y, width, height } = widget.getRectangle();
		if (width >= 0 && height >= 0) return;
		widget.setRectangle({ x: Math.min(x, x + width), y: Math.min(y, y + height), width: Math.abs(width), height: Math.abs(height) });
	}));
}

// Prints the filled fields into the pages, leaving a PDF with nothing to edit. While it is still a form, some viewers lay its
// boxes out again with their own, wider line spacing, which pushes the last lines out of a box where they are cut off. Page
// content looks the same in every viewer and on paper. Returns the text that was in each box: [{ name, text, size, box,
// multiline, alignment }].
export function flattenSheet(pdfDoc, font) {
	const form = pdfDoc.getForm();
	const filled = form.getFields().filter((field) => field.constructor.name === 'PDFTextField' && field.getText()).map((field) => {
		const widget = field.acroField.getWidgets()[0];
		return {
			name: field.getName(),
			text: field.getText(),
			size: Number(/([\d.]+)\s+Tf/.exec(field.acroField.getDefaultAppearance() || '')?.[1]) || 0,
			box: { ...widget.getRectangle(), border: widget.getBorderStyle()?.getWidth() ?? 0 },
			multiline: field.isMultiline(),
			alignment: field.getAlignment(),
		};
	});
	form.updateFieldAppearances(font);
	form.flatten({ updateFieldAppearances: false });
	return filled;
}

// The room for text inside a field of this size.
export const innerBox = ({ width, height, border = 0 }) => ({
	width: Math.abs(width) - 2 * (border + 1) - 2,
	height: Math.abs(height) - 2 * (border + 1),
});

// Pours paragraphs into a row of boxes ({ width, height, border }) at one font size. A heading is never left as the last line of
// a box. Returns { columns: [text per box], rest: [paragraphs that did not fit] }.
function pour(font, paragraphs, boxes, size, lineHeight) {
	const queue = [...paragraphs];
	const columns = boxes.map((box) => {
		const { width, height } = innerBox(box);
		const capacity = Math.max(0, Math.floor(height / (size * lineHeight)));
		const out = []; // [{ text, heading }] where heading is set on a whole one-line heading
		while (queue.length && out.length < capacity) {
			if (!out.length && queue[0] === '') { queue.shift(); continue; }
			const para = queue.shift();
			const lines = wrapParagraph(font, para, size, width);
			const room = capacity - out.length;
			lines.slice(0, room).forEach((l) => out.push({ text: l.text, heading: isHeading(para) ? para : null }));
			if (lines.length > room) queue.unshift(joinLines(lines.slice(room)));
		}
		while (out.length && (out[out.length - 1].text === '' || (queue.length && out[out.length - 1].heading))) {
			const last = out.pop();
			if (last.heading) queue.unshift(last.heading);
		}
		return out.map((l) => l.text).join('\n');
	});
	while (queue.length && queue[0] === '') queue.shift();
	return { columns, rest: queue };
}

// Fits text into one box or a row of boxes: the largest font from `max` down to `min` at which all of it fits. If even `min`
// is too big, the boxes are filled at `min`, the last one ends with a "more on added pages" line and the rest is returned.
export function fitBoxes(font, text, boxes, { max = 8, min = MIN_BOX_SIZE, lineHeight = LINE_HEIGHT, marker = MORE } = {}) {
	const paragraphs = String(text).split('\n');
	const floor = Math.min(min, max);
	for (let size = max; size >= floor - 0.001; size -= 0.25) {
		const result = pour(font, paragraphs, boxes, size, lineHeight);
		if (!result.rest.length) return { size, columns: result.columns, rest: '' };
	}
	// keep a line of the last box free for the marker
	const last = boxes[boxes.length - 1];
	const markerLines = wrapText(font, marker, floor, innerBox(last).width);
	const shortened = [...boxes.slice(0, -1), { ...last, height: Math.abs(last.height) - markerLines.length * floor * lineHeight }];
	const { columns, rest } = pour(font, paragraphs, shortened, floor, lineHeight);
	const end = columns.length - 1;
	columns[end] = [columns[end], ...markerLines].filter(Boolean).join('\n');
	return { size: floor, columns, rest: rest.join('\n') };
}

// Fits one line into a cell: it shrinks down to `min`. If it is still too wide and the cell is tall enough, it is set on two
// smaller lines (multiline is then true). Failing that it is shortened with "..." (truncated is then true, and the caller puts
// the whole text on the added pages).
export function fitLine(font, text, box, { max = 9, min = MIN_LINE_SIZE } = {}) {
	const { width, height, border = 0 } = box;
	const room = Math.abs(width) - 2 * (border + 1) - 1;
	const floor = Math.min(min, max);
	let size = Math.max(floor, Math.min(max, Math.abs(height) * 0.78));
	while (size > floor && font.widthOfTextAtSize(text, size) > room) size = Math.max(floor, size - 0.25);
	const result = { size, text, truncated: false, multiline: false };
	if (font.widthOfTextAtSize(text, size) <= room) return result;
	if (innerBox(box).height >= 2 * TWO_LINE_SIZE * LINE_HEIGHT) {
		const lines = wrapParagraph(font, text, TWO_LINE_SIZE, innerBox(box).width);
		if (lines.length === 2 && !lines[0].glued) return { ...result, size: TWO_LINE_SIZE, text: lines.map((l) => l.text).join('\n'), multiline: true };
	}
	let cut = text;
	while (cut.length > 1 && font.widthOfTextAtSize(`${cut.trimEnd()}...`, size) > room) cut = cut.slice(0, -1);
	return { ...result, text: `${cut.trimEnd()}...`, truncated: true };
}

// ---- what did not fit ------------------------------------------------------------------------------------------------

// Collects what did not fit, under section headings, in the order the sections were first used.
export function createOverflow() {
	const sections = new Map();
	return {
		add(title, text) {
			const str = String(text === undefined || text === null ? '' : text).trim();
			if (!str) return;
			if (!sections.has(title)) sections.set(title, []);
			const list = sections.get(title);
			if (!list.includes(str)) list.push(str);
		},
		sections: () => [...sections].map(([title, entries]) => ({ title, entries })),
	};
}
