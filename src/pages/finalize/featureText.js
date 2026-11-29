// Turning the rules data's feature descriptions into the Markdown of the standard sheet's feature pages (see pageMarkdown.js).
import { escapeLine, heading, table } from './pageMarkdown';

// Sub-headings within a description, such as "SPELLCASTING ABILITY".
export const isSubheading = (line) => /^[A-Z0-9][A-Z0-9 ,:'()-]{3,}$/.test(line) && /[A-Z]{3}/.test(line);

// The data writes a table as lines of cells with "|" between them.
const isTableLine = (line) => /(^|\s)\|(\s|$)/.test(line);
const cellsOf = (line) => line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

// A run of those lines. A first row with only one cell filled in ("Runes Known | ") is the table's title, and a row on its
// own is a table without a header (the data sets some rows apart under a label such as "Unearthed Arcana").
function tableMarkdown(lines) {
	let rows = lines.map(cellsOf);
	const out = [];
	if (rows.length > 1 && rows[0].filter(Boolean).length === 1 && rows[1].length > 1) {
		out.push(heading(4, rows[0].find(Boolean)));
		rows = rows.slice(1);
	}
	out.push(rows.length > 1 ? table(rows[0], rows.slice(1)) : table(null, rows));
	return out;
}

// A background feature often sends the reader to a table of things to pick or roll ("roll on the table below"). The sheet doesn't
// print those tables (only what was picked), so the sentences pointing to them are left out. A description that does hold its
// table, such as a guild's spells, is left as it is.
export function removeTablePointers(description) {
	const lines = String(description || '').split('\n');
	if (lines.some(isTableLine)) return lines.join('\n');
	const pointsAway = (sentence) => /\bfollowing options\b/i.test(sentence)
		|| (/\btables?\b/i.test(sentence) && /\b(roll|rolling|choose|choosing|select|suggests|gives)\b/i.test(sentence));
	return lines.map((line) => line.split(/(?<=[.!?:])\s+/).filter((sentence) => !pointsAway(sentence)).join(' ').trim()).filter(Boolean).join('\n');
}

// One description as lines of Markdown: paragraphs, sub-headings, bullets and tables. No blank lines, so it stays one block.
export function descriptionToMarkdown(text) {
	const lines = String(text || '').replace(/[ \t]*•[ \t]*/g, '\n• ').split('\n').map((line) => line.trim()).filter(Boolean);
	const out = [];
	for (let i = 0; i < lines.length; i++) {
		if (isTableLine(lines[i])) {
			let end = i;
			while (end < lines.length && isTableLine(lines[end])) end += 1;
			out.push(...tableMarkdown(lines.slice(i, end)));
			i = end - 1;
		} else if (lines[i].startsWith('• ')) out.push(`- ${lines[i].slice(2)}`);
		else if (isSubheading(lines[i])) out.push(heading(4, lines[i]));
		else out.push(escapeLine(lines[i]));
	}
	return out.join('\n');
}

// An ability of a magic item: its name in bold italics, with what it does set in beneath it.
const abilityMarkdown = ({ name, text }) => [
	`*${String(name).replace(/\s*\n\s*/g, ' ').trim()}*`,
	...descriptionToMarkdown(text).split('\n').filter(Boolean).map((line) => (line.startsWith('|') ? line : `> ${line}`)),
].join('\n');

const isDescribed = (item) => !!(item.text || item.abilities?.length);
const itemMarkdown = (item) => [heading(3, item.name), descriptionToMarkdown(item.text), ...(item.abilities || []).map(abilityMarkdown)].filter(Boolean).join('\n');

// [{ title: '=== FEATS ===', items: [{ name, text, abilities?: [{ name, text }] }] }] as Markdown, with a block for each
// feature: a described feature has its name as a heading over its description and abilities; one that is only a name is a
// single line.
export function featuresMarkdown(groups) {
	return groups.filter((group) => group.items.length).map((group) => [
		heading(2, group.title.replace(/^=+\s*|\s*=+$/g, '')),
		...group.items.map((item) => (isDescribed(item) ? itemMarkdown(item) : escapeLine(item.name))),
	].join('\n\n')).join('\n\n');
}
