import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ConstructionIcon from '@mui/icons-material/Construction';

export default function UnderConstruction() {
    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '100vh',
                textAlign: 'center',
                gap: 2,
            }}
        >
            <ConstructionIcon sx={{fontSize: 80, color: 'primary.main'}}/>
            <Typography variant="h4" component="h1">
                Page Under Construction
            </Typography>
            <Typography variant="body1">
                We are working hard to bring you this page. Please check back later.
            </Typography>
        </Box>
    );
}