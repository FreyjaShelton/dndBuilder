import { characterFileData, characterFileName, parseCharacterFile } from './characterFile';

const character = { info: { name: 'Mira of the Vale' }, classInfo: { className: 'Wizard' } };
const play = { hpCurrent: 7 };

test('names the file after the character', () => {
	expect(characterFileName(character)).toBe('Mira-of-the-Vale.json');
	expect(characterFileName({ info: { name: '' } })).toBe('character.json');
});

test('includes the in-play state only while it matches the build', () => {
	const record = { character, play, playBase: JSON.stringify(character) };
	expect(characterFileData(record)).toEqual({ character, play });
	expect(characterFileData({ ...record, playBase: '{}' })).toEqual({ character });
	expect(characterFileData({ character })).toEqual({ character });
});

test('reads back a saved character and rejects other files', () => {
	expect(parseCharacterFile(JSON.stringify({ character, play }))).toEqual({ character, play });
	expect(() => parseCharacterFile('{"name":"an item"}')).toThrow();
	expect(() => parseCharacterFile('null')).toThrow();
	expect(() => parseCharacterFile('not json')).toThrow();
});
