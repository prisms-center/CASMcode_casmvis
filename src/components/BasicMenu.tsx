import React, {useState} from 'react';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';

// import { SelectChangeEvent } from "@mui/material/Select";

interface BasicMenuProps {
  id: string;
  label: string;
  choices: string[];
  handleChoice: (value: string) => void;
}

export default function BasicMenu(props: BasicMenuProps) {
  const {id, label, choices, handleChoice} = props;
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };
  const handleClose = () => {
    setAnchorEl(null);
  };

  return (
    <div>
      <Button
        variant="outlined"
        id={`${id}-button`}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-haspopup="true"
        aria-expanded={open ? 'true' : undefined}
        onClick={handleClick}
        sx={{
          height: '40px',
          borderColor: 'outline.button',
          fontWeight: 'bold',
          color: 'text.primary',
        }}
      >
        {label}
      </Button>
      <Menu
        id={`${id}-menu`}
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
      >
        {choices.map((choice) => (
          <MenuItem
            key={choice}
            onClick={() => {
              handleChoice(choice);
              handleClose();
            }}
            sx={{
              color: 'text.primary',
              backgroundColor: 'background.default',
            }}
          >
            {choice}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}
