// A character saved to a .json file: { character, play? }, where play is the interactive sheet's in-play state.

export const characterFileName = (character) => `${(character?.info?.name || 'character').replace(/\s+/g, '-')}.json`;

// What goes in the file. record is the character's library record ({ character, play, playBase }); the in-play state
// is left out when the build has changed since it was recorded, as the sheet would start fresh anyway.
export function characterFileData({ character, play, playBase }) {
	const current = play && playBase === JSON.stringify(character);
	return { character, ...(current ? { play } : {}) };
}

// The data in a file's text; throws if it is not a saved character.
export function parseCharacterFile(text) {
	const data = JSON.parse(text);
	if (!data?.character?.classInfo) throw new Error('not a character file');
	return data;
}
