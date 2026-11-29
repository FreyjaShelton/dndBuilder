// The Markdown that the sheet's two-column pages are written in (columnPages.js draws it). Only this much of Markdown is used:
//
//   ## Section title
//   ### Name            a bold heading, such as a feature's name
//   #### Sub-heading    a smaller heading within it
//   - a bullet
//   *Name*              a line wholly in asterisks is a heading in bold italics, such as a magic item ability's name
//   > text              set in from the margin (any of the above but a table can follow the ">")
//   | a | b |           a table; a row of dashes under the first row makes that row its header
//
// Every other line is a paragraph of its own. A blank line ends a block, and the pages keep a block together in one column,
// so there are no blank lines inside a feature. A line that starts with a backslash is plain text, whatever follows it.

const SPECIAL = /^(\\|#|\||- |> |\*)/;

// One line of ordinary text, kept from being read as Markdown.
export const escapeLine = (line) => (SPECIAL.test(line) ? `\\${line}` : line);

const oneLine = (text) => String(text === undefined || text === null ? '' : text).replace(/\s*\n\s*/g, ' ').trim();
export const heading = (level, text) => `${'#'.repeat(level)} ${oneLine(text)}`;

const tableRow = (cells) => `| ${cells.map((cell) => oneLine(cell).replace(/\\/g, '\\\\').replace(/\|/g, '\\|')).join(' | ')} |`;

// A table. Without a header it is only rows.
export const table = (header, rows) => [
	...(header ? [tableRow(header), tableRow(header.map(() => '---'))] : []),
	...rows.map(tableRow),
].join('\n');

// Text as someone typed it: its lines stay lines, its blank lines stay breaks, and nothing in it is read as Markdown.
export const plainToMarkdown = (text) => String(text || '').split('\n').map((line) => escapeLine(line.trim())).join('\n').trim();

const splitRow = (line) => {
	const cells = [];
	let cell = '';
	const inner = line.trim().replace(/^\|/, '');
	for (let i = 0; i < inner.length; i++) {
		if (inner[i] === '\\' && i + 1 < inner.length) { cell += inner[i + 1]; i += 1; } else if (inner[i] === '|') { cells.push(cell.trim()); cell = ''; } else cell += inner[i];
	}
	if (cell.trim()) cells.push(cell.trim());
	return cells;
};
const isDivider = (cells) => cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));

// A run of "|" lines as a table node, with every row given the same number of cells.
function tableNode(lines) {
	const all = lines.map(splitRow);
	const headed = all.length > 1 && isDivider(all[1]);
	const header = headed ? all[0] : null;
	const rows = headed ? all.slice(2) : all;
	const width = Math.max(...all.map((r) => r.length));
	const pad = (r) => [...r, ...Array(width - r.length).fill('')];
	return { type: 'table', header: header && pad(header), rows: rows.map(pad) };
}

// [{ title, blocks: [[node]] }], where a node is { type: 'text', text, bold, italic? }, { type: 'bullet', text } or
// { type: 'table', header, rows }; a text or bullet that is set in also has indent: true.
export function parseMarkdown(markdown) {
	const sections = [];
	let section = null;
	let block = [];
	let rows = [];
	const current = () => {
		if (!section) { section = { title: '', blocks: [] }; sections.push(section); }
		return section;
	};
	const endTable = () => {
		if (rows.length) block.push(tableNode(rows));
		rows = [];
	};
	const endBlock = () => {
		endTable();
		if (block.length) current().blocks.push(block);
		block = [];
	};
	String(markdown || '').split('\n').forEach((raw) => {
		const line = raw.trim();
		if (line.startsWith('|')) { rows.push(line); return; }
		endTable();
		if (!line) { endBlock(); return; }
		const indent = line.startsWith('> ') ? { indent: true } : {};
		const body = indent.indent ? line.slice(2).trim() : line;
		const mark = /^(#{2,4}) +(.*)$/.exec(body);
		const emphasis = /^\*(.+)\*$/.exec(body);
		if (mark && mark[1].length === 2 && !indent.indent) {
			endBlock();
			section = { title: mark[2], blocks: [] };
			sections.push(section);
		} else if (mark) block.push({ type: 'text', text: mark[2], bold: true, ...indent });
		else if (emphasis) block.push({ type: 'text', text: emphasis[1], bold: true, italic: true, ...indent });
		else if (body.startsWith('- ')) block.push({ type: 'bullet', text: body.slice(2).trim(), ...indent });
		else block.push({ type: 'text', text: body.startsWith('\\') ? body.slice(1) : body, bold: false, ...indent });
	});
	endBlock();
	return sections.filter((s) => s.blocks.length);
}
