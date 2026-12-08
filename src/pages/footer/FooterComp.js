import githubLogoWhite from './github-mark-white.png'
import linkedinLogoWhite from './In-White-72.png'
import profilePic from './profilePic.png'
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import BugReportIcon from '@mui/icons-material/BugReport';
import { useState } from 'react';
import BugReportForm from './BugReportForm';

export default function FooterComp() {
	const [reporting, setReporting] = useState(false);
	return (
		<footer>
			<br />
			<Box sx={{
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				paddingBottom: 0,
			}}>
				<Button size="small" color="inherit" startIcon={<BugReportIcon />} onClick={() => setReporting((r) => !r)} aria-expanded={reporting}>
					Report a bug
				</Button>
				{/* stays mounted when closed, so a half-written report isn't lost */}
				<Collapse in={reporting} sx={{ width: '100%', maxWidth: 480, paddingX: 2, boxSizing: 'border-box' }}>
					<Box sx={{ paddingY: 1.5 }}><BugReportForm /></Box>
				</Collapse>
				<Box sx={{ textAlign: "center", marginTop: 1.5 }}>
					<a
						href="https://freyjashelton.github.io/"
						style={{ marginRight: '16px' }}
						target="_blank"
						rel="noopener noreferrer"
					>
						<img
							src={profilePic}
							alt="personal website"
							style={{
								borderRadius: '50%',
								width: '40px',
								height: '40px',
							}} />
					</a>
					<a
						href="https://www.linkedin.com/in/freyja-shelton/"
						style={{ marginRight: '16px' }}
						target="_blank"
						rel="noopener noreferrer"
					>
						<img
							src={linkedinLogoWhite}
							alt="linkedin"
							width="40"
							height="40" />
					</a>
					<a
						href="https://github.com/FreyjaShelton"
						target="_blank"
						rel="noopener noreferrer"
					>
						<img
							src={githubLogoWhite}
							alt="github"
							width="40"
							height="40" />
					</a>
					<Typography
						variant="body2"
						sx={{
							textAlign: 'center',
						}}>© 2026 Freyja Shelton. All Rights Reserved.</Typography>
				</Box>
			</Box>
			<br />
		</footer >
	);
}
