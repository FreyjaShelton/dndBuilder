import { rechargeText } from './itemCharges';

describe('rechargeText', () => {
	test('says how many charges come back and when', () => {
		expect(rechargeText({ recharge: '1d4', on: 'Long rest' })).toBe('Regains 1d4 charges after a long rest');
		expect(rechargeText({ recharge: 'all', on: 'Short rest' })).toBe('Regains all charges after a short rest');
		expect(rechargeText({ recharge: '2', on: 'Dawn' })).toBe('Regains 2 charges at dawn');
	});

	test('defaults to a long rest', () => {
		expect(rechargeText({ recharge: 'All' })).toBe('Regains all charges after a long rest');
	});

	test('is empty for an item whose charges do not come back', () => {
		expect(rechargeText({ recharge: '' })).toBe('');
		expect(rechargeText(null)).toBe('');
		expect(rechargeText(undefined)).toBe('');
	});
});
