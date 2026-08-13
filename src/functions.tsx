// 'use client';

// import Image from "next/image";
// import {ImageProps} from 'next/image';
// import Link from "next/link";

// import UseMediaQuery from '@mui/material/useMediaQuery';

import {Link} from 'react-router-dom';

import Box from "@mui/material/Box";
import {BoxProps} from "@mui/material/Box";
import Button from "@mui/material/Button";
import {ButtonProps} from "@mui/material/Button";
import Tooltip from '@mui/material/Tooltip';
import Typography from "@mui/material/Typography";

import casm_logo from './images/logo.svg';
import casm_logo_dark from './images/logo_dark_outline.svg';
import casm_small_logo from './images/small_logo.svg';
import casm_small_logo_dark from './images/small_logo_dark.svg';

import dof_occ_image from './images/dof_occ.svg';
import dof_occ_image_dark from './images/dof_occ_dark.svg';
import dof_disp_image from './images/dof_disp.svg';
import dof_disp_image_dark from './images/dof_disp_dark.svg';
import dof_magspin_image from './images/dof_magspin.svg';
import dof_magspin_image_dark from './images/dof_magspin_dark.svg';
import dof_strain_image from './images/dof_strain.svg';
import dof_strain_image_dark from './images/dof_strain_dark.svg';
import {useColorMode} from "./ColorModeContext.tsx";

export function getConfigVariable(variableName: string): Promise<string> {
  console.log('Environment Variables:', import.meta.env);

  if (import.meta.env.MODE === 'development') {
    const serverUrl = import.meta.env[`VITE_${variableName}`];
    console.log(`${variableName} URL (development):`, serverUrl);
    if (!serverUrl) {
      return Promise.reject(new Error(`VITE_${variableName} is not defined in the environment variables.`));
    }
    return Promise.resolve(serverUrl);
  } else {
    return fetch('/api/config')
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to fetch configuration: ${response.statusText}`);
        }
        return response.json();
      })
      .then((config) => {
        const serverUrl = config[variableName];
        console.log(`${variableName} URL (production):`, serverUrl);
        if (!serverUrl) {
          throw new Error(`${variableName} is not defined in the API configuration.`);
        }
        return serverUrl;
      })
      .catch((error) => {
        console.error(`Error fetching ${variableName} URL:`, error);
        throw error;
      });
  }
}

// Updated synchronous functions
export function getBokehServerUrl(): Promise<string> {
  return getConfigVariable('CASMVIS_BOKEH_SERVER');
}

export function getApiServerUrl(): Promise<string> {
  return getConfigVariable('CASMVIS_API_SERVER');
}

export function getLogo() {

  // const prefersDarkMode = UseMediaQuery('(prefers-color-scheme: dark)');
  const {mode} = useColorMode();
  return (mode === 'dark') ? casm_logo_dark : casm_logo;
}

export function LogoImage() {
  return (
    <img
      src={getLogo()}
      alt="CASM logo"
      width={400}
      // layout="intrinsic"
      // priority
      style={{display: 'block', margin: 'auto'}}
    />
  );
}

export function getSmallLogo() {
  // const prefersDarkMode = UseMediaQuery('(prefers-color-scheme: dark)');
  // return prefersDarkMode ? casm_small_logo_dark : casm_small_logo;
  const {mode} = useColorMode();
  return (mode === 'dark') ? casm_small_logo_dark : casm_small_logo;
}

class SmallLogoImageProps {
  height: number;

  constructor(height: number) {
    this.height = height;
  }
}

// A functional component that renders the small CASM logo
export function SmallLogoImage(props: SmallLogoImageProps) {
  return (
    <img
      src={getSmallLogo()}
      alt="CASM small logo"
      // width={40}
      height={props.height - 5}
      // layout="intrinsic"
      // style={{margin: margin || '0px'}} // Use provided margin or default to 0px
      style={{display: 'block', margin: '0px'}}
    />
  );
}

interface SmallLogoBoxProps extends ButtonProps {
  toolbar_height: number;
  content: string;
}

export function SmallLogoBox(props: SmallLogoBoxProps) {
  const {content, ...rest} = props;
  // const {content} = props;
  return (
    <Box
      display={'flex'}
      sx={{
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0px 10px',
      }}
    >
      <Link to={'/'}>
        <Button
          {...rest}
          sx={{
            padding: '0px 0px',
            margin: '0px',
            height: `${props.toolbar_height}px`,
            '& .MuiTouchRipple-ripple': {
              color: 'primary.main', // Change ripple color here
            },
            ...props.sx,
          }}
        >
          <SmallLogoImage height={props.toolbar_height}/>
        </Button>
      </Link>
      <Link to={'/project'}>
        <Button
          {...rest}
          sx={{
            padding: '0px 0px',
            margin: '0px',
            height: `${props.toolbar_height}px`,
            '& .MuiTouchRipple-ripple': {
              color: 'primary.main', // Change ripple color here
            },
            ...props.sx,
          }}
        >
          <Typography
            color={'text.primary'}
            variant="h6"
            sx={{
              margin: '0px 5px',
            }}
          >
            {content}
          </Typography>
        </Button>
      </Link>
    </Box>
  );
}

export function getOccDoFImage() {
  const {mode} = useColorMode();
  return (mode === 'dark') ? dof_occ_image_dark : dof_occ_image;
}

export function getStrainDoFImage() {
  const {mode} = useColorMode();
  return (mode === 'dark') ? dof_strain_image_dark : dof_strain_image;
}

export function getDispDoFImage() {
  const {mode} = useColorMode();
  return (mode === 'dark') ? dof_disp_image_dark : dof_disp_image;
}

export function getMagspinDoFImage() {
  const {mode} = useColorMode();
  return (mode === 'dark') ? dof_magspin_image_dark : dof_magspin_image;
}

interface DoFImageBoxProps extends BoxProps {
  occ: boolean;
  disp: boolean;
  magspin: boolean;
  strain: boolean;
}

export function DoFImageBox(props: DoFImageBoxProps) {
  const {occ, disp, magspin, strain, ...rest} = props;

  const ImageStyle = {
    width: 50,
    height: 50,
    margin: '2px 6px',
  }

  return (
    <Box
      {...rest}
      sx={{
        maxHeight: '50px',
        // width: '200px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'left'
      }}
    >
      {occ && (
        <Tooltip title="Occupation DoF" enterDelay={700} placement="top-start">
          <img
            src={getOccDoFImage()}
            alt={"Occupation DoF"}
            style={ImageStyle}/>
        </Tooltip>)}
      {disp && (
        <Tooltip title="Displacement DoF" enterDelay={700} placement="top-start">
          <img
            src={getDispDoFImage()}
            alt={"Displacement DoF"}
            style={ImageStyle}/>
        </Tooltip>)}
      {magspin && (
        <Tooltip title="Magnetic spin DoF" enterDelay={700} placement="top-start">
          <img
            src={getMagspinDoFImage()}
            alt={"Magnetic spin DoF"}
            style={ImageStyle}/>
        </Tooltip>)}
      {strain && (
        <Tooltip title="Strain DoF" enterDelay={700} placement="top-start">
          <img
            src={getStrainDoFImage()}
            alt={"Strain DoF"}
            style={ImageStyle}/>
        </Tooltip>)}
    </Box>
  );
}

export function LongParagraph() {
  return (
    <Typography component="p" marginBottom={2}>
      Lorem ipsum dolor sit amet consectetur adipisicing elit. Similique unde
      fugit veniam eius, perspiciatis sunt? Corporis qui ducimus quibusdam,
      aliquam dolore excepturi quae. Distinctio enim at eligendi perferendis in
      cum quibusdam sed quae, accusantium et aperiam? Quod itaque exercitationem,
      at ab sequi qui modi delectus quia corrupti alias distinctio nostrum.
      Minima ex dolor modi inventore sapiente necessitatibus aliquam fuga et. Sed
      numquam quibusdam at officia sapiente porro maxime corrupti perspiciatis
      asperiores, exercitationem eius nostrum consequuntur iure aliquam itaque,
      assumenda et! Quibusdam temporibus beatae doloremque voluptatum doloribus
      soluta accusamus porro reprehenderit eos inventore facere, fugit, molestiae
      ab officiis illo voluptates recusandae. Vel dolor nobis eius, ratione atque
      soluta, aliquam fugit qui iste architecto perspiciatis. Nobis, voluptatem!
      Cumque, eligendi unde aliquid minus quis sit debitis obcaecati error,
      delectus quo eius exercitationem tempore. Delectus sapiente, provident
      corporis dolorum quibusdam aut beatae repellendus est labore quisquam
      praesentium repudiandae non vel laboriosam quo ab perferendis velit ipsa
      deleniti modi! Ipsam, illo quod. Nesciunt commodi nihil corrupti cum non
      fugiat praesentium doloremque architecto laborum aliquid. Quae, maxime
      recusandae? Eveniet dolore molestiae dicta blanditiis est expedita eius
      debitis cupiditate porro sed aspernatur quidem, repellat nihil quasi
      praesentium quia eos, quibusdam provident. Incidunt tempore vel placeat
      voluptate iure labore, repellendus beatae quia unde est aliquid dolor
      molestias libero. Reiciendis similique exercitationem consequatur, nobis
      placeat illo laudantium! Enim perferendis nulla soluta magni error,
      provident repellat similique cupiditate ipsam, et tempore cumque quod! Qui,
      iure suscipit tempora unde rerum autem saepe nisi vel cupiditate iusto.
      Illum, corrupti? Fugiat quidem accusantium nulla. Aliquid inventore commodi
      reprehenderit rerum reiciendis! Quidem alias repudiandae eaque eveniet
      cumque nihil aliquam in expedita, impedit quas ipsum nesciunt ipsa ullam
      consequuntur dignissimos numquam at nisi porro a, quaerat rem repellendus.
      Voluptates perspiciatis, in pariatur impedit, nam facilis libero dolorem
      dolores sunt inventore perferendis, aut sapiente modi nesciunt.
    </Typography>
  );
}