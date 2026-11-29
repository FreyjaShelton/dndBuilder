import { useEffect, useState } from "react";
import { Box, Button, Card, CardContent, CircularProgress, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { PDFDocument, StandardFonts } from "pdf-lib";
import characterSheet from './5E_CharacterSheet_Fillable.pdf';
import characterSheet2024 from './DnD_2024_Character_Sheet.pdf';
import { fillSheet2024 } from './fillSheet2024';
import characterSheetBeyond from './DnD_Beyond_Character_Sheet.pdf';
import { fillBeyondSheet } from './fillBeyondSheet';
import { loadSpellDetails } from '../../utils/spells2014';
import { fillSheet2014 } from './fillSheet2014';
import { useCharacter } from '../../context/CharacterContext';
import library from '../../utils/library';
import PageHeader from '../../components/PageHeader';
import { getStepEyebrow } from '../../data/wizardSteps';

const PdfEditor = () => {
	const [pdfUrl, setPdfUrl] = useState(null);
	// The standard sheet is the default for both editions; any sheet can be filled from any character.
	const [sheet, setSheet] = useState('beyond');
	const { character, characterId } = useCharacter();

	// Reaching this step is what makes a character eligible to sync to Google Drive; drafts stay on this device.
	useEffect(() => { library.markFinalized(characterId); }, [characterId, character]);

	const fillPdf = async () => {
		if (sheet === 'beyond') {
			const sheetBytes = await fetch(characterSheetBeyond).then((res) => res.arrayBuffer());
			const doc = await PDFDocument.load(sheetBytes);
			// the spell page needs casting times, ranges and so on, which load on demand
			if (character.edition === '2014') { try { await loadSpellDetails(); } catch (e) { /* the sheet still fills without them */ } }
			fillBeyondSheet(doc, character, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold), await doc.embedFont(StandardFonts.HelveticaBoldOblique));
			const bytes = await doc.save();
			return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
		}
		if (sheet === '2024') {
			const sheetBytes = await fetch(characterSheet2024).then((res) => res.arrayBuffer());
			const doc = await PDFDocument.load(sheetBytes);
			fillSheet2024(doc, character, await doc.embedFont(StandardFonts.Helvetica));
			const bytes = await doc.save();
			return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
		}
		const existingPdfBytes = await fetch(characterSheet).then((res) => res.arrayBuffer());
		const pdfDoc = await PDFDocument.load(existingPdfBytes);
		fillSheet2014(pdfDoc, character, await pdfDoc.embedFont(StandardFonts.Helvetica));

		const pdfBytes = await pdfDoc.save();
		const blob = new Blob([pdfBytes], { type: "application/pdf" });
		return URL.createObjectURL(blob);
	};

	useEffect(() => {
		let cancelled = false;
		let url = null;
		setPdfUrl(null);
		fillPdf().then((result) => {
			url = result;
			if (cancelled) URL.revokeObjectURL(result);
			else setPdfUrl(result);
		});
		return () => {
			cancelled = true;
			if (url) URL.revokeObjectURL(url);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [sheet, character]);

	return (
		<>
			<PageHeader
				eyebrow={getStepEyebrow('Finalize', character)}
				title="Finalize"
				subtitle="Your character sheet, filled out automatically from everything you've entered."
			/>
			<Card sx={{ backgroundColor: 'background.paper' }}>
				<CardContent sx={{ padding: 3 }}>
					<Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', marginBottom: 2 }}>
						<Button variant="contained" href="#/sheet" endIcon={<OpenInNewIcon />}>Open interactive sheet</Button>
						<Typography variant="body2" sx={{ color: 'text.secondary' }}>or a printable PDF:</Typography>
						<ToggleButtonGroup
							exclusive
							size="small"
							value={sheet}
							onChange={(_, next) => { if (next) setSheet(next); }}
						>
							<ToggleButton value="beyond">Standard sheet</ToggleButton>
							<ToggleButton value="2014">2014 sheet</ToggleButton>
							<ToggleButton value="2024">2024 sheet</ToggleButton>
						</ToggleButtonGroup>
					</Box>
					{pdfUrl && (
						<Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', marginBottom: 2 }}>
							<Button variant="outlined" size="small" href={pdfUrl} target="_blank" rel="noreferrer">Open PDF</Button>
							<Button variant="outlined" size="small" href={pdfUrl} download="character-sheet.pdf">Download PDF</Button>
						</Box>
					)}
					{pdfUrl ? (
						<Box sx={{ display: { xs: 'none', sm: 'block' }, border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 2, overflow: 'hidden' }}>
							<iframe
								src={pdfUrl}
								width="100%"
								height="700px"
								style={{ border: 'none', display: 'block' }}
								title="Filled PDF"
							/>
						</Box>
					) : (
						<Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: 6 }}>
							<CircularProgress size={32} />
							<Typography variant="body2" sx={{ color: 'text.secondary' }}>
								Generating character sheet...
							</Typography>
						</Box>
					)}
				</CardContent>
			</Card>
		</>
	);
};

export default PdfEditor;
