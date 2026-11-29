// A feature that has the player pick from a list often describes every option. The printed sheet keeps only what was picked:
// trimOptions takes the other options out of the description. The rules data writes those lists in a few ways:
//   - a bullet per option, "• Defense (PHB). While...", with any further bullets of the same option after it
//   - a paragraph per option, "Bear. While raging...", or its name alone over its own bullets or table ("Arctic")
//   - a row of a table per option (Draconic Ancestry), or a column per option (Elemental Spells)
// Lists that are not options (a feature's benefits in bullets) don't start with the options' names, so they are left alone.

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const isBullet = (line) => line.startsWith('•');
const isTableLine = (line) => /(^|\s)\|(\s|$)/.test(line);
const cellsOf = (line) => line.split('|').map((cell) => cell.trim());

// The option a line starts, or null: { name } for one of `names`; { name: null } for an option that can't be picked here (one
// from Unearthed Arcana, or a bare "Pact of the ..." heading the choice doesn't offer).
function optionStart(line, names) {
	if (isTableLine(line)) return null;
	const text = line.replace(/^•\s*/, '');
	const name = names.find((n) => new RegExp(`^${escapeRegex(n)}( \\([^)]*\\))?(\\.(\\s|$)|$)`, 'i').test(text));
	if (name) return { name: /^[^.]*\(UA\)/.test(text.slice(name.length).trim()) ? null : name };
	if (isBullet(line) && (/^[^.]{2,60}\(UA\)(\.|$)/.test(text) || /^Pact of [^.]{2,40}$/.test(text))) return { name: null };
	return null;
}

// Takes the options that were not picked out of a list written in bullets or paragraphs.
function trimSections(lines, names, chosen, found) {
	const starts = lines.map((line) => optionStart(line, names));
	// one line that happens to open with an option's name is not a list of them
	if (new Set(starts.filter((s) => s?.name).map((s) => s.name)).size < 2) return lines;
	const out = [];
	let inside = null; // the option being read: { keep, bulleted }
	lines.forEach((line, i) => {
		const start = starts[i];
		if (start) {
			const keep = !!start.name && chosen.some((c) => same(c, start.name));
			if (keep) found.add(start.name.toLowerCase());
			inside = { keep, bulleted: isBullet(line) };
		} else if (inside && !(inside.bulleted ? isBullet(line) : isBullet(line) || isTableLine(line))) inside = null;
		if (!inside || inside.keep) out.push(line);
	});
	return out;
}

// One table (its lines) with only the picked options' rows or columns, or no lines when nothing it lists was picked.
function trimTable(lines, names, chosen, found) {
	const rows = lines.map(cellsOf);
	// the option a cell names: "Water", or a heading such as "Water Spells"
	const columnOption = (cell) => names.find((n) => same(cell, n) || cell.toLowerCase().startsWith(`${n.toLowerCase()} `));
	const columns = rows[0].map(columnOption);
	if (new Set(columns.filter(Boolean)).size > 1) {
		const keep = columns.map((option) => !option || chosen.some((c) => same(c, option)));
		columns.forEach((option, i) => { if (option && keep[i]) found.add(option.toLowerCase()); });
		if (!columns.some((option, i) => option && keep[i])) return [];
		return rows.map((row) => row.filter((_, i) => keep[i] !== false).join(' | '));
	}
	const rowOption = rows.map((row) => names.find((n) => row.some((cell) => same(cell, n))));
	if (new Set(rowOption.slice(1).filter(Boolean)).size > 1) {
		const keep = rowOption.map((option, i) => i === 0 || !option || chosen.some((c) => same(c, option)));
		rowOption.forEach((option, i) => { if (i > 0 && option && keep[i]) found.add(option.toLowerCase()); });
		if (!rowOption.some((option, i) => i > 0 && option && keep[i])) return [];
		return lines.filter((_, i) => keep[i]);
	}
	return lines;
}

function trimTables(lines, names, chosen, found) {
	const out = [];
	for (let i = 0; i < lines.length; i++) {
		if (!isTableLine(lines[i])) { out.push(lines[i]); continue; }
		let end = i;
		while (end < lines.length && isTableLine(lines[end])) end += 1;
		const kept = trimTable(lines.slice(i, end), names, chosen, found);
		// a table taken out takes its title with it
		if (!kept.length && out.length && out[out.length - 1].length < 40 && !/[.:]$/.test(out[out.length - 1])) out.pop();
		out.push(...kept);
		i = end - 1;
	}
	return out;
}

// A choice made in one feature can settle the tables of others (an Elemental Bloodline's element picks the row of the tables
// in its later features), so its tables, though not its text, are trimmed wherever they appear.
export const trimOptionTables = (description, names, chosen) => trimTables(String(description || '').split('\n'), names, chosen, new Set()).join('\n');

// `names`: every option on offer; `chosen`: the ones picked. Returns { text, found }, where found holds (in lower case) the
// picked options the text still describes.
export function trimOptions(description, names, chosen) {
	const found = new Set();
	const lines = String(description || '').split('\n').map((line) => line.trim()).filter(Boolean);
	if (!names.length) return { text: lines.join('\n'), found };
	return { text: trimTables(trimSections(lines, names, chosen, found), names, chosen, found).join('\n'), found };
}
