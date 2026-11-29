import * as React from 'react';
import {
	Autocomplete, Box, Button, Checkbox, Chip, IconButton, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel, TextField, Typography,
	createFilterOptions,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import AttunementPanel from '../../components/AttunementPanel';
import { formatItemStats, getAttuned, getAttunableItems, getAttunedNames, getCharacterItem } from '../../utils/equipment';
import { getArmorProficiencies, isWeaponProficient } from '../../utils/characterCalc';
import { describePack, getPackContents } from '../../utils/itemIndex';
import {
	INVENTORY_CATEGORIES, filterItems, getCatalog, getEquipKind, getEquipped, itemCategories, itemsSortDirection, moveItem, moveItemTo, newItemId, sortItemsByName, toggleEquipped, unpackItem, usesEquipping,
} from './inventory';

const COINS = [['pp', 'PP'], ['gp', 'GP'], ['ep', 'EP'], ['sp', 'SP'], ['cp', 'CP']];
const filter = createFilterOptions({ limit: 50 });
const round = (n) => Math.round(n * 100) / 100;

export default function InventoryTab({ character, d, play, setPlay }) {
	const catalog = React.useMemo(() => getCatalog(character), [character.edition, character.equipment?.customGear]); // eslint-disable-line react-hooks/exhaustive-deps
	const items = play.items || [];
	// the magic items carried that need attunement, and the ones the character is attuned to (the sheet keeps its own list while playing)
	const carried = new Set(items.filter((i) => Number(i.qty) > 0).map((i) => i.name));
	const attunable = getAttunableItems(character, carried);
	const attunedNames = getAttunedNames({ ...character, equipment: { ...character.equipment, attuned: Array.isArray(play.attuned) ? play.attuned : getAttuned(character) } }, carried);
	const equipping = usesEquipping(character);
	const equipped = getEquipped(character, items);
	const armorText = getArmorProficiencies(character).toLowerCase();
	const [name, setName] = React.useState('');
	const [qty, setQty] = React.useState(1);
	// the filter on the list, and the item being dragged (and the one it is over) while reordering
	const [search, setSearch] = React.useState('');
	const [category, setCategory] = React.useState('all');
	const [dragId, setDragId] = React.useState(null);
	const [overId, setOverId] = React.useState(null);

	const total = items.reduce((sum, i) => sum + (Number(i.weight) || 0) * (Number(i.qty) || 0), 0);
	const capacity = (Number(d.finals.str) || 0) * 15;

	const setItems = (next) => setPlay({ items: next });
	// the items that match the filter; reordering works on the whole list, moving past the hidden items
	const visible = filterItems(items, { text: search, category }, (i) => itemCategories(character, i));
	const visibleIds = visible.map((i) => i.id);
	const filtering = search.trim() !== '' || category !== 'all';
	const categories = [{ id: 'all', label: 'All' }, ...(equipping ? [{ id: 'equipped', label: 'Equipped' }] : []), ...INVENTORY_CATEGORIES];
	const endDrag = () => { setDragId(null); setOverId(null); };
	// Clicking Item sorts the whole list by name, A to Z, and clicking again reverses it. The order is the real one (the arrows and
	// dragging carry on from it), so the arrow on the heading shows only while the list is still sorted that way.
	const sortDirection = itemsSortDirection(items);
	const sortByName = () => setItems(sortItemsByName(items, sortDirection === 'asc' ? 'desc' : 'asc'));
	const setQtyOf = (id, value) => setItems(items.map((i) => (i.id === id ? { ...i, qty: Math.max(0, Math.floor(Number(value) || 0)) } : i)));
	const setWeightOf = (id, value) => setItems(items.map((i) => (i.id === id ? { ...i, weight: value === '' ? '' : Math.max(0, Number(value) || 0) } : i)));
	const remove = (id) => setItems(items.filter((i) => i.id !== id));
	const toggle = (id) => setItems(toggleEquipped(character, items, id));

	// Warnings shown under an equipped item: gear the character is not trained in, or too weak to wear properly.
	const warningsFor = (item, kind) => {
		const data = getCharacterItem(character, item.name);
		if (!data) return [];
		const out = [];
		if (kind === 'weapon') {
			if (!isWeaponProficient(character, data)) out.push('Not proficient (no proficiency bonus on attacks)');
		} else {
			const trained = /all armor/.test(armorText) || (kind === 'shield' ? /shield/.test(armorText) : armorText.includes(String(data.type).toLowerCase()));
			if (!trained) out.push('Not proficient (disadvantage on Strength and Dexterity checks, attacks and saves, and no spellcasting)');
			if (data.strengthRequirement > (Number(d.finals.str) || 0)) out.push(`Needs Strength ${data.strengthRequirement} (speed drops by 10 ft.)`);
			if (data.stealthDisadvantage) out.push('Disadvantage on Stealth checks');
		}
		return out;
	};

	const add = () => {
		const trimmed = name.trim();
		const amount = Math.max(1, Math.floor(Number(qty) || 1));
		if (!trimmed) return;
		const known = catalog.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
		const label = known ? known.name : trimmed;
		const existing = items.find((i) => i.name.toLowerCase() === label.toLowerCase() && !i.note);
		if (existing) {
			setItems(items.map((i) => (i.id === existing.id ? { ...i, qty: (Number(i.qty) || 0) + amount } : i)));
		} else {
			const kind = known && equipping ? getEquipKind(character, label) : null;
			setItems([...items, { id: newItemId(), name: label, qty: amount, weight: known ? known.weight : 0, ...(known ? {} : { custom: true }), ...(kind ? { equipped: false } : {}) }]);
		}
		setName('');
		setQty(1);
	};

	return (
		<Box>
			<Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, marginBottom: 3 }}>
				{COINS.map(([key, label]) => (
					<TextField
						key={key}
						size="small"
						type="number"
						label={label}
						value={play.currency[key]}
						onChange={(e) => setPlay({ currency: { ...play.currency, [key]: Math.max(0, Number(e.target.value) || 0) } })}
						sx={{ width: 90 }}
					/>
				))}
			</Box>

			{character.edition === '2014' && (
				<Box sx={{ marginBottom: 3 }}>
					<AttunementPanel candidates={attunable} attuned={attunedNames} onChange={(names) => setPlay({ attuned: names })} />
				</Box>
			)}

			<Box sx={{ display: 'flex', gap: 1, marginBottom: 2, alignItems: 'flex-start' }}>
				<Autocomplete
					freeSolo
					size="small"
					fullWidth
					options={catalog}
					getOptionLabel={(o) => (typeof o === 'string' ? o : o.name)}
					inputValue={name}
					onInputChange={(_, v) => setName(v)}
					filterOptions={(options, params) => {
						const filtered = filter(options, params);
						const typed = params.inputValue.trim();
						if (typed && !options.some((o) => o.name.toLowerCase() === typed.toLowerCase())) {
							filtered.push({ name: typed, custom: true });
						}
						return filtered;
					}}
					renderOption={(props, o) => {
						const { key, ...rest } = props;
						return (
							<li key={key} {...rest}>
								{o.custom ? `Add custom item “${o.name}”` : o.name}
								{!o.custom && o.weight ? <Typography component="span" variant="caption" sx={{ marginLeft: 1, color: 'text.secondary' }}>{o.weight} lb</Typography> : null}
							</li>
						);
					}}
					onChange={(_, v) => { if (v) setName(typeof v === 'string' ? v : v.name); }}
					renderInput={(params) => (
						<TextField
							{...params}
							label="Add an item"
							placeholder="Search items or type a custom one"
						/>
					)}
				/>
				<TextField
					size="small"
					type="number"
					label="Qty"
					value={qty}
					onChange={(e) => setQty(e.target.value)}
					slotProps={{ htmlInput: { min: 1 } }}
					sx={{ width: 84, flexShrink: 0 }}
				/>
				<Button variant="contained" startIcon={<AddIcon />} onClick={add} disabled={!name.trim()} sx={{ flexShrink: 0, height: 40 }}>
					Add
				</Button>
			</Box>

			{equipping && (
				<Typography variant="body2" sx={{ marginBottom: 1.5, color: 'text.secondary' }}>
					Armor Class {d.ac} · Wearing {equipped.armor || 'no armor'}{equipped.shield ? ' and a shield' : ''}
					{equipped.weapons.length ? ` · Wielding ${equipped.weapons.join(', ')}` : ' · No weapons equipped'}.
					{' '}Tick Equipped to wear armor or a shield (it changes your AC) or to wield a weapon (it appears under Actions).
				</Typography>
			)}

			<Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, marginBottom: 1 }}>
				<TextField
					size="small"
					label="Filter items"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					sx={{ width: { xs: '100%', sm: 220 } }}
				/>
				{categories.map((c) => (
					<Chip
						key={c.id}
						size="small"
						label={c.label}
						color={category === c.id ? 'primary' : 'default'}
						variant={category === c.id ? 'filled' : 'outlined'}
						onClick={() => setCategory(c.id)}
					/>
				))}
			</Box>
			{filtering && (
				<Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', marginBottom: 1 }}>
					Showing {visible.length} of {items.length} items.{' '}
					<Button size="small" onClick={() => { setSearch(''); setCategory('all'); }} sx={{ padding: '0 6px', minWidth: 0, textTransform: 'none' }}>Clear filter</Button>
				</Typography>
			)}

			<Table size="small" sx={{ '& .MuiTableCell-root': { paddingX: { xs: 0.5, sm: 2 } } }}>
				<TableHead>
					<TableRow>
						<TableCell sx={{ width: 28, padding: 0 }} />
						<TableCell sortDirection={sortDirection || false}>
							<TableSortLabel active={!!sortDirection} direction={sortDirection || 'asc'} onClick={sortByName}>Item</TableSortLabel>
						</TableCell>
						{equipping && <TableCell align="center" sx={{ width: { xs: 64, sm: 84 } }}>Equipped</TableCell>}
						<TableCell align="center" sx={{ width: { xs: 64, sm: 90 } }}>Qty</TableCell>
						<TableCell align="center" sx={{ width: { xs: 72, sm: 96 } }}>Lb each</TableCell>
						<TableCell sx={{ width: { xs: 96, sm: 112 }, padding: 0 }} />
					</TableRow>
				</TableHead>
				<TableBody>
					{visible.map((i, index) => (
						<TableRow
							key={i.id}
							onDragOver={(e) => { if (dragId) { e.preventDefault(); if (overId !== i.id) setOverId(i.id); } }}
							onDrop={(e) => { e.preventDefault(); if (dragId) setItems(moveItemTo(items, dragId, i.id)); endDrag(); }}
							sx={{ opacity: dragId === i.id ? 0.4 : 1, ...(dragId && overId === i.id && dragId !== i.id ? { outline: 2, outlineColor: 'primary.main', outlineStyle: 'solid', outlineOffset: -2 } : {}) }}
						>
							<TableCell
								sx={{ padding: 0, cursor: 'grab', color: 'text.secondary', textAlign: 'center' }}
								draggable
								onDragStart={(e) => {
									e.dataTransfer.effectAllowed = 'move';
									e.dataTransfer.setData('text/plain', i.id);
									const row = e.currentTarget.closest('tr');
									if (row) e.dataTransfer.setDragImage(row, 0, 0);
									setDragId(i.id);
								}}
								onDragEnd={endDrag}
								aria-label={`Drag to move ${i.name}`}
							>
								<DragIndicatorIcon fontSize="small" sx={{ verticalAlign: 'middle' }} />
							</TableCell>
							<TableCell>
								{i.name}
								{i.note && !(equipping && (i.note === 'worn' || i.note === 'equipped')) && <Typography component="span" variant="caption" sx={{ marginLeft: 0.75, color: 'text.secondary' }}>({i.note})</Typography>}
								{getPackContents(character.edition, i.name) && (
									<Box sx={{ marginTop: 0.25 }}>
										<Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>{describePack(character.edition, i.name)}</Typography>
										<Button size="small" onClick={() => setItems(unpackItem(character, items, i.id))} sx={{ padding: '0 6px', minWidth: 0, textTransform: 'none' }}>
											Unpack into separate items
										</Button>
									</Box>
								)}
								{equipping && getEquipKind(character, i.name) && (
									<>
										<Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>{formatItemStats(getCharacterItem(character, i.name))}</Typography>
										{i.equipped && warningsFor(i, getEquipKind(character, i.name)).map((w) => (
											<Typography key={w} variant="caption" sx={{ display: 'block', color: 'warning.main' }}>{w}</Typography>
										))}
									</>
								)}
							</TableCell>
							{equipping && (
								<TableCell align="center" sx={{ padding: 0 }}>
									{getEquipKind(character, i.name) && (
										<Checkbox
											checked={!!i.equipped}
											onChange={() => toggle(i.id)}
											inputProps={{ 'aria-label': `Equip ${i.name}` }}
										/>
									)}
								</TableCell>
							)}
							<TableCell align="center">
								<TextField
									size="small"
									type="number"
									value={i.qty}
									onChange={(e) => setQtyOf(i.id, e.target.value)}
									slotProps={{ htmlInput: { min: 0, 'aria-label': `Quantity of ${i.name}` } }}
									sx={{ width: { xs: 60, sm: 72 } }}
								/>
							</TableCell>
							<TableCell align="center">
								{i.custom ? (
									<TextField
										size="small"
										type="number"
										value={i.weight}
										onChange={(e) => setWeightOf(i.id, e.target.value)}
										slotProps={{ htmlInput: { min: 0, step: 'any', 'aria-label': `Weight of ${i.name} in pounds` } }}
										sx={{ width: { xs: 68, sm: 80 } }}
									/>
								) : (Number(i.weight) || 0)}
							</TableCell>
							<TableCell sx={{ padding: 0, whiteSpace: 'nowrap' }}>
								<IconButton size="small" aria-label={`Move ${i.name} up`} disabled={index === 0} onClick={() => setItems(moveItem(items, i.id, -1, visibleIds))}><KeyboardArrowUpIcon fontSize="small" /></IconButton>
								<IconButton size="small" aria-label={`Move ${i.name} down`} disabled={index === visible.length - 1} onClick={() => setItems(moveItem(items, i.id, 1, visibleIds))}><KeyboardArrowDownIcon fontSize="small" /></IconButton>
								<IconButton size="small" aria-label={`Remove ${i.name}`} onClick={() => remove(i.id)}><DeleteIcon fontSize="small" /></IconButton>
							</TableCell>
						</TableRow>
					))}
					{items.length === 0 && (
						<TableRow><TableCell colSpan={equipping ? 6 : 5} sx={{ color: 'text.secondary' }}>Nothing in your inventory yet. Add an item above.</TableCell></TableRow>
					)}
					{items.length > 0 && visible.length === 0 && (
						<TableRow><TableCell colSpan={equipping ? 6 : 5} sx={{ color: 'text.secondary' }}>No items match the filter.</TableCell></TableRow>
					)}
				</TableBody>
			</Table>
			<Typography variant="body2" sx={{ marginTop: 2, color: total > capacity && capacity ? 'error.main' : 'text.secondary' }}>
				Carried {round(total)} lb{capacity ? ` of ${capacity} lb capacity (Strength × 15)` : ''}
			</Typography>
		</Box>
	);
}
