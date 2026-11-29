// Two-column letter-size pages of page text: the standard sheet's feature, equipment and background pages, and the pages
// added after either sheet for what did not fit. Their content is written in Markdown (see pageMarkdown.js).
//
// A block of the Markdown is never split between two columns: one that does not fit what is left of a column moves to the
// next one whole. Only a block taller than a whole column has to be split; it starts at the top of a column and breaks between
// its paragraphs, and a table too tall for a column breaks between its rows, with its header repeated.
import { rgb } from 'pdf-lib';
import { fitLine, makeSafe, wrapText } from './sheetText';
import { heading, parseMarkdown, plainToMarkdown } from './pageMarkdown';

export const PAGE = { width: 612, height: 792, margin: 36, gutter: 18, top: 726 };
export const COLUMN_WIDTH = (PAGE.width - PAGE.margin * 2 - PAGE.gutter) / 2;
export const BODY = { size: 8.5, line: 10.6 };
const COLUMN_HEIGHT = PAGE.top - PAGE.margin;
const HEADING = { size: 10.5, height: 18 };
const BULLET_INDENT = 8;
const INDENT = 10;
// a table's text shrinks from `size` as far as `min` for its widest words to fit its columns
// the height of an empty row, and the fewest a filled-out last table is given
const BLANK = { height: 18, fewest: 20 };
const TABLE = { size: 8, min: 6, padX: 3, slack: 0.5, padY: 1.5, before: 2, after: 3 };
const INK = rgb(0, 0, 0);
const RULE = rgb(0.55, 0.55, 0.55);
const FAINT = rgb(0.82, 0.82, 0.82);
const SHADE = rgb(0.92, 0.92, 0.92);

// The text size and column widths of a table that is `width` wide. Each column is at least as wide as its longest word; the
// room left over goes to the columns that would otherwise wrap, and any spare to the widest one.
export function tableLayout({ font, boldFont }, { header, rows }, width = COLUMN_WIDTH) {
	const all = [...(header ? [{ cells: header, font: boldFont }] : []), ...rows.map((cells) => ({ cells, font }))];
	const count = all[0].cells.length;
	// per column, the widest of the pieces `piecesOf` makes of its cells
	const widest = (size, piecesOf) => Array.from({ length: count }, (_, c) => TABLE.padX * 2 + TABLE.slack
		+ Math.max(0, ...all.flatMap((row) => piecesOf(row.cells[c]).map((piece) => row.font.widthOfTextAtSize(piece, size)))));
	const longestWords = (size) => widest(size, (cell) => cell.split(' '));
	let size = TABLE.size;
	while (size > TABLE.min && longestWords(size).reduce((a, b) => a + b, 0) > width) size -= 0.25;
	const least = longestWords(size);
	const natural = widest(size, (cell) => [cell]);
	const sum = (list) => list.reduce((a, b) => a + b, 0);
	let widths;
	if (sum(natural) <= width) {
		// in a table with spaces to write in, the first column is the one written in at length
		const main = rows.some((cells) => cells.every((cell) => !cell)) ? 0 : natural.indexOf(Math.max(...natural));
		widths = natural.map((w, i) => (i === main ? w + width - sum(natural) : w));
	} else if (sum(least) <= width) {
		const wanted = sum(natural) - sum(least);
		widths = least.map((w, i) => w + ((natural[i] - w) / wanted) * (width - sum(least)));
	} else widths = least.map((w) => (w / sum(least)) * width);
	return { size, widths };
}

// Draws the Markdown onto new pages, inserted at `index` (at the end when left out). Each page is headed `title`, and
// numbered "<numberLabel> 1", "<numberLabel> 2"... when a numberLabel is given.
// With fillLastTable, a table that ends the content starts where the text before it ends, and is carried on with empty rows to
// the bottom of the page (and onto another when that would leave fewer than BLANK.fewest of them).
// Returns { pages: how many were added, placed: [{ section, block, page, column, y, text, bold, row }] } with a record per
// line of text and per table row (whose text is its cells with " | " between them).
export function addColumnPages(pdfDoc, { font, boldFont, italicFont = boldFont }, markdown, { title = '', index, numberLabel = '', fillLastTable = false } = {}) {
	const safe = makeSafe(font);
	const sections = parseMarkdown(safe(markdown));
	const placed = [];
	if (!sections.length) return { pages: 0, placed };
	const at = index === undefined ? pdfDoc.getPageCount() : index;
	let page = null;
	let pages = 0;
	let column = 0;
	let y = 0;

	const newPage = () => {
		page = pdfDoc.insertPage(at + pages, [PAGE.width, PAGE.height]);
		pages += 1;
		column = 0;
		y = PAGE.top;
		const number = numberLabel ? `${numberLabel} ${pages}` : '';
		const header = fitLine(font, safe(title).replace(/\n/g, ' ').trim(), { width: PAGE.width - PAGE.margin * 2 - (number ? 60 : 0), height: 18 }, { max: 14, min: 9 });
		page.drawText(header.text, { x: PAGE.margin, y: PAGE.height - 46, size: header.size, font, color: INK });
		if (number) page.drawText(number, { x: PAGE.width - PAGE.margin - font.widthOfTextAtSize(number, 8), y: PAGE.height - 46, size: 8, font, color: INK });
		page.drawLine({ start: { x: PAGE.margin, y: PAGE.height - 53 }, end: { x: PAGE.width - PAGE.margin, y: PAGE.height - 53 }, thickness: 1, color: INK });
	};
	const nextColumn = () => {
		if (column === 0) { column = 1; y = PAGE.top; } else newPage();
	};
	const atTop = () => y === PAGE.top;
	const room = () => y - PAGE.margin;
	const x = () => PAGE.margin + column * (COLUMN_WIDTH + PAGE.gutter);
	const record = (where, text, bold, row = false) => placed.push({ ...where, page: pages, column, y, text, bold, row });

	// ---- measuring: each node becomes a part that knows its height
	const measureTable = (node) => {
		const { size, widths } = tableLayout({ font, boldFont }, node);
		const lineHeight = size * 1.2;
		const measureRow = (cells, bold) => {
			const lines = cells.map((cell, c) => wrapText(bold ? boldFont : font, cell, size, widths[c] - TABLE.padX * 2));
			const height = Math.max(1, ...lines.map((l) => l.length)) * lineHeight + TABLE.padY * 2;
			// an empty row is a space to write in
			return { cells, lines, bold, blank: cells.every((cell) => !cell), height: cells.every((cell) => !cell) ? BLANK.height : height };
		};
		const header = node.header && measureRow(node.header, true);
		const rows = node.rows.map((cells) => measureRow(cells, false));
		const height = TABLE.before + TABLE.after + [header, ...rows].filter(Boolean).reduce((sum, r) => sum + r.height, 0);
		return { type: 'table', size, widths, lineHeight, header, rows, height };
	};
	const measure = (node) => {
		if (node.type === 'table') return measureTable(node);
		const bold = !!node.bold;
		const lineFont = node.italic ? italicFont : (bold && boldFont) || font;
		const inset = node.indent ? INDENT : 0;
		const lines = wrapText(lineFont, node.text, BODY.size, COLUMN_WIDTH - inset - (node.type === 'bullet' ? BULLET_INDENT : 0));
		return { type: node.type, bold, font: lineFont, inset, lines: lines.length ? lines : [''], height: Math.max(1, lines.length) * BODY.line };
	};
	const heightOf = (parts) => parts.reduce((sum, p) => sum + p.height, 0);

	// ---- drawing
	const drawHeading = (text) => {
		const fitted = fitLine(font, text.toUpperCase(), { width: COLUMN_WIDTH, height: 14 }, { max: HEADING.size, min: 7 });
		y -= HEADING.size;
		page.drawText(fitted.text, { x: x(), y, size: fitted.size, font, color: INK });
		page.drawLine({ start: { x: x(), y: y - 3 }, end: { x: x() + COLUMN_WIDTH, y: y - 3 }, thickness: 0.6, color: RULE });
		y -= HEADING.height - HEADING.size;
	};
	const drawText = (part, where) => {
		const indent = part.type === 'bullet' ? BULLET_INDENT : 0;
		part.lines.forEach((text, i) => {
			if (room() < BODY.line) nextColumn();
			y -= BODY.line;
			if (indent && i === 0) page.drawText('•', { x: x() + part.inset + 1, y: y + 2, size: BODY.size, font, color: INK });
			if (text) page.drawText(text, { x: x() + part.inset + indent, y: y + 2, size: BODY.size, font: part.font, color: INK });
			record(where, indent && i === 0 ? `• ${text}` : text, part.bold);
		});
	};
	const drawRow = (part, row, where) => {
		const top = y;
		y -= row.height;
		if (row === part.header) page.drawRectangle({ x: x(), y, width: COLUMN_WIDTH, height: row.height, color: SHADE });
		let left = x();
		row.lines.forEach((lines, c) => {
			lines.forEach((text, i) => {
				if (text) page.drawText(text, { x: left + TABLE.padX, y: top - TABLE.padY - part.lineHeight * (i + 1) + part.size * 0.28, size: part.size, font: row.bold ? boldFont : font, color: INK });
			});
			left += part.widths[c];
			if (row.blank && c < row.lines.length - 1) page.drawLine({ start: { x: left, y }, end: { x: left, y: top }, thickness: 0.5, color: FAINT });
		});
		page.drawLine({ start: { x: x(), y }, end: { x: x() + COLUMN_WIDTH, y }, thickness: 0.5, color: row === part.header ? RULE : FAINT });
		record(where, row.cells.join(' | '), row.bold, true);
	};
	const drawTable = (part, where, fill = false) => {
		const start = () => {
			if (!atTop()) y -= TABLE.before;
			page.drawLine({ start: { x: x(), y }, end: { x: x() + COLUMN_WIDTH, y }, thickness: 0.5, color: FAINT });
		};
		// the header goes where the first row goes
		const first = (part.header?.height || 0) + (part.rows[0]?.height || 0);
		if (room() < TABLE.before + first) nextColumn();
		start();
		if (part.header) drawRow(part, part.header, where);
		const carryOn = () => {
			nextColumn();
			start();
			if (part.header) drawRow(part, part.header, where);
		};
		part.rows.forEach((row) => {
			if (room() < row.height) carryOn();
			drawRow(part, row, where);
		});
		if (fill) {
			const cells = part.widths.map(() => '');
			const blank = { cells, lines: cells.map(() => []), bold: false, blank: true, height: BLANK.height };
			for (let added = 0; ;) {
				if (room() >= blank.height) {
					drawRow(part, blank, where);
					added += 1;
				} else if (column === 0 || added < BLANK.fewest) carryOn();
				else break;
			}
		}
		y -= Math.min(TABLE.after, Math.max(0, room()));
	};
	const drawPart = (part, where) => (part.type === 'table' ? drawTable(part, where) : drawText(part, where));

	newPage();
	sections.forEach((section, s) => {
		let previousWasLine = false;
		section.blocks.forEach((nodes, b) => {
			const parts = nodes.map(measure);
			const height = heightOf(parts);
			const isLine = parts.length === 1 && parts[0].type !== 'table' && parts[0].lines.length === 1;
			const first = b === 0;
			// blocks of one line each make a list; anything longer is set off by a space
			let gap = BODY.line * (first ? 0.8 : 0.7);
			if (!first && isLine && previousWasLine) gap = 1;
			if (atTop()) gap = 0;
			previousWasLine = isLine;
			const headingHeight = first && section.title ? HEADING.height : 0;
			const where = { section: s, block: b };
			const fills = fillLastTable && s === sections.length - 1 && b === section.blocks.length - 1 && parts[parts.length - 1].type === 'table';

			if (fills) {
				// not kept together: it takes up the rest of the column and carries on from there
				const table = parts[parts.length - 1];
				const start = heightOf(parts.slice(0, -1)) + TABLE.before + (table.header?.height || 0) + (table.rows[0]?.height || BLANK.height);
				if (gap + headingHeight + start > room()) { nextColumn(); gap = 0; }
				y -= gap;
				if (headingHeight) drawHeading(section.title);
				parts.slice(0, -1).forEach((part) => drawPart(part, where));
				drawTable(table, where, true);
				return;
			}
			if (headingHeight + height <= COLUMN_HEIGHT) {
				if (gap + headingHeight + height > room()) { nextColumn(); gap = 0; }
				y -= gap;
				if (headingHeight) drawHeading(section.title);
				parts.forEach((part) => drawPart(part, where));
				return;
			}
			if (!atTop()) nextColumn();
			if (headingHeight) drawHeading(section.title);
			parts.forEach((part, i) => {
				// headings stay with the first ordinary part after them
				let end = i;
				while (parts[end].bold && end < parts.length - 1) end += 1;
				const needed = heightOf(parts.slice(i, end + 1));
				if (needed > room() && needed <= COLUMN_HEIGHT) nextColumn();
				drawPart(part, where);
			});
		});
	});
	return { pages, placed };
}

// What did not fit (see createOverflow) as Markdown.
export const overflowMarkdown = (sections) => sections
	.map((section) => [heading(2, section.title), ...section.entries.map(plainToMarkdown)].join('\n\n'))
	.join('\n\n');

// Adds the pages after the sheet that hold the overflow. Returns how many were added.
export function appendOverflowPages(pdfDoc, fonts, sections, { name = '' } = {}) {
	const title = name ? `${name} - Additional Information` : 'Additional Information';
	return addColumnPages(pdfDoc, { ...fonts, boldFont: fonts.boldFont || fonts.font }, overflowMarkdown(sections), { title, numberLabel: 'Added page' }).pages;
}
