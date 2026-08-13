// The logo and wordmark, as they appear at the head of the top bar and at the
// head of the sidebar.
//
// Both panels carry their own: whichever the pointer asks for arrives with
// the mark on it, and when both are out the bar stands over the sidebar's
// copy. Sized so the two agree -- as wide as the sidebar, as tall as the bar.

import {Link} from "react-router-dom";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

import {SmallLogoImage} from "../functions.tsx";
import {BRAND_WIDTH, CHROME_HEIGHT, LOGO_SIZE} from "./chrome";

export default function BrandBlock() {
  return (
    <Box
      sx={{
        width: BRAND_WIDTH,
        height: CHROME_HEIGHT,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        overflow: "hidden",
      }}
    >
      <Box
        component={Link}
        to="/"
        sx={{
          width: LOGO_SIZE,
          height: CHROME_HEIGHT,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <SmallLogoImage height={CHROME_HEIGHT - 16}/>
      </Box>

      <Link to={"/project"} style={{textDecoration: "none"}}>
        <Typography color={"text.primary"} variant="subtitle1" noWrap={true}>
          CASM PROJECT
        </Typography>
      </Link>
    </Box>
  );
}
