import Box from "@mui/material/Box";

export default function LoadingMessage() {
  return (
    <Box // page
      sx={{
        display: 'grid',
        alignItems: 'center',
        justifyItems: 'center',
        minHeight: '100svh',
      }}
    >
      <Box // main
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: '32px',
          gridRowStart: '1',
          fontSize: '36px',
        }}
      >
        <div>Loading...</div>
      </Box>
    </Box>);
}