// Class, subclass and feat features that are used in play, for the Actions tab: a feature whose text says how it is used ("as a bonus
// action", "use your reaction") becomes an action, with its limited uses ("a number of times equal to your proficiency bonus,
// regained when you finish a long rest") when it has them. They have the shape of the racial trait actions (see originFeatures.js):
// [{ name, from, activation, uses, description }], so the sheet shows and resets them the same way.
import { getSheetFeatures } from './classChoices';
import { activationOf, getOriginFeatEntries, getTraitActions, usesOf } from './originFeatures';

// Limited uses, from a feature's text: only when it says its uses are limited ("a number of times equal to your proficiency bonus",
// "you can't do so again until you finish a long rest"). A feature that only mentions a rest ("...vanishes when you finish a long rest")
// has none. Shaped like usesOf: { max | perProficiency, on } or null.
const LIMITED_USES = [
	/number of times equal to your proficiency bonus/i,
	/can['’]t [^.]*?again until you finish/i,
	/(?:regain|regains) (?:all )?(?:your )?(?:expended|spent) uses/i,
	/must finish [^.]*?before you can use/i,
];
export const limitedUsesOf = (text) => (LIMITED_USES.some((re) => re.test(String(text || ''))) ? usesOf(text) : null);

// A feature's text in pieces, one for each bulleted ability ("• Telekinetic Reprisal. When you take damage...") or the whole text
// when it has none: [{ name, text }]. `name` is '' for the whole text.
export function splitAbilities(description) {
	const text = String(description || '');
	if (!text.includes('•')) return [{ name: '', text }];
	return text.split(/\n?(?=•)/).map((part) => part.trim()).filter(Boolean).map((part) => {
		const bullet = part.match(/^•\s*([^.\n]{1,60})\.\s+/);
		return bullet ? { name: bullet[1].trim(), text: part.slice(bullet[0].length) } : { name: '', text: part.replace(/^•\s*/, '') };
	});
}

// What using a feature costs in sorcery points, from its text ("you can spend 1 sorcery point to..."): { points } for a fixed cost,
// { variable: true } for "a number of sorcery points equal to...", or null.
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5 };
export function spendCostOf(text) {
	const t = String(text || '');
	const m = t.match(/spend(?:ing)? (\d+|one|two|three|four|five) sorcery points?/i);
	if (m) return { points: Number(m[1]) || NUMBER_WORDS[m[1].toLowerCase()] };
	return /spend a number of sorcery points/i.test(t) ? { variable: true } : null;
}

const baseName = (name) => String(name || '').replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase();

// A feature that makes the player choose (a Fighting Style, Metamagic) lists every option as a bullet, after the choices made ("Fighting
// style: Dueling — ..."). Only the options picked are the character's, so the pieces for the others are dropped, and so is the
// paragraph naming the picks (it would show the same ability twice). A feature that names none of its bullets is left as it is.
export function onlyPicked(description, pieces) {
	const [picked, ...rest] = String(description || '').split(/\n\n/);
	if (!rest.length || picked.includes('•') || !rest.join('\n\n').includes('•')) return pieces;
	const text = picked.toLowerCase();
	const named = pieces.filter((p) => p.name && text.includes(baseName(p.name)));
	return named.length ? named : pieces;
}

// Abilities of one feature that are two sides of the same thing and are shown as a single action: { [feature]: { name, abilities } }.
// Font of Magic's two ways to convert (sorcery points into a spell slot, a spell slot into sorcery points) are one ability, Flexible Casting.
const MERGED_ABILITIES = {
	'Font of Magic': { name: 'Flexible Casting', special: 'flexibleCasting', abilities: ['Creating Spell Slots', 'Converting a Spell Slot to Sorcery Points'] },
};

// Joins the abilities a feature lists as one (see MERGED_ABILITIES) into a single action at the place of the first of them. The merged
// action takes the whole feature's text, which explains both ways and has the table of costs. Their limits on uses don't carry over.
function mergeAbilities(feature, actions) {
	// a multiclassed character's features are named "Sorcerer:Font of Magic"
	const merge = MERGED_ABILITIES[String(feature.name).replace(/^[^:]+:/, '')];
	if (!merge) return actions;
	const parts = actions.filter((a) => merge.abilities.includes(a.name));
	if (parts.length < 2) return actions;
	const merged = { ...parts[0], name: merge.name, uses: null, special: merge.special, description: feature.description };
	return actions.filter((a) => !parts.includes(a) || a === parts[0]).map((a) => (a === parts[0] ? merged : a));
}

// The actions a list of features gives: [{ name, label, description }] in, actions out.
export function actionsFromFeatures(features) {
	const out = [];
	features.forEach((feature) => {
		const pieces = onlyPicked(feature.description, splitAbilities(feature.description));
		const actions = [];
		// a feature with several abilities is never a single action: only the pieces that say how they are used count
		pieces.forEach((piece) => {
			const activation = activationOf(piece.text);
			if (!activation) return;
			// a lone piece is the feature itself; a bullet is one ability of it (or of the feat)
			const own = !piece.name;
			actions.push({
				name: own ? feature.name : piece.name,
				from: feature.label || feature.name,
				activation,
				uses: limitedUsesOf(piece.text),
				// sorcery points the ability spends (a fixed cost only), which the sheet takes from the points tracker
				sorceryCost: spendCostOf(piece.text)?.points || 0,
				description: own ? feature.description : piece.text,
			});
		});
		out.push(...mergeAbilities(feature, actions));
	});
	return out;
}

// The racial trait actions plus the ones from the character's class features, subclass features, feats and the feats of the race and background.
export function getSheetActions(character) {
	if (character.edition !== '2014') return [];
	const features = getSheetFeatures(character);
	const origin = getOriginFeatEntries(character).map((f) => ({ name: f.name, label: `${f.name} (${f.from})`, description: f.description }));
	const seen = new Set();
	return [...getTraitActions(character), ...actionsFromFeatures([...features, ...origin])].filter((a) => {
		// the same ability can come up twice (a feat taken twice, a feature listed by level and by name)
		const key = `${a.name}|${a.from}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
