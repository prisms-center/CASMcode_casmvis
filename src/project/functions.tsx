import * as React from 'react';

// import {useRouter} from 'next/navigation';
import {useNavigate} from 'react-router-dom';

import Box from '@mui/material/Box';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Select from "@mui/material/Select";
import {SelectChangeEvent} from "@mui/material/Select";
import {MenuItem} from "@mui/material";

import Link from "@mui/material/Link";

interface SelectProjectProps {
    label: string;
    initial_value: string;
    items: { value: string }[];
}

export function SelectForm(props: SelectProjectProps) {
    const {label, initial_value, items} = props;
    const [value, setValue] = React.useState(initial_value);
    // const router = useRouter();
    const navigate = useNavigate();

    // Handle Select Change:
    const handleChange = (event: SelectChangeEvent<string>) => {
        const new_value = event.target.value as string;

        if (new_value === "view_all") {
            navigate(`/project`);
        } else {
            setValue(new_value);
            // router.push(`/project/${selectedProject}`);
        }
    };

    return (<FormControl
        sx={{
            m: 1,
            minWidth: 120,
            // backgroundColor: 'white',
        }}
    >
        <InputLabel
            id="demo-simple-select-label"
        >{label}</InputLabel>
        <Select
            labelId="demo-simple-select-label"
            id="demo-simple-select"
            value={value}
            label={label}
            onChange={handleChange}
        >
            {items.map((item) => (
                <MenuItem key={item.value} value={item.value}>
                    {item.value}
                </MenuItem>
            ))}
            <MenuItem key={"view_all"} value={"view_all"}>
                View all projects
            </MenuItem>
        </Select>
    </FormControl>);
}

interface ProjectSidebarProps {
    toolbarHeight: number;
    current_page: string
}

const sidebar_items = [
    {text: 'Prim', url: '/project/prim/vis'},
    {text: 'References', url: '/project/ref/vis'},
    {text: 'Order Parameters', url: '/project/orderparameters/vis'},
    {text: 'Enumerations', url: '/project/enum/vis'},
    {text: 'Calculations', url: '/project/calc/vis'},
    {text: 'Imports', url: '/project/import/vis'},
    {text: 'Basis sets', url: '/project/bset/vis'},
    {text: 'Fits', url: '/project/fit/vis'},
    {text: 'Monte Carlo', url: '/project/monte/vis'}
]

export function ProjectSidebar(props: ProjectSidebarProps) {

    const {toolbarHeight, current_page} = props;
    return (
        <Box
            height='100vh'
            flexShrink={0}
        >

            <Box
                sx={{
                    minHeight: toolbarHeight + 20
                }}/>
            <List>
                {sidebar_items.map(({text, url}) => (
                    <Link
                        key={text}
                        href={text === current_page ? undefined : url}
                        underline="none"
                        color={'inherit'}
                        sx={{
                            pointerEvents: text === current_page ? 'none' : 'auto',
                            cursor: text === current_page ? 'default' : 'pointer',
                        }}
                    >
                        <ListItem
                            disablePadding key={text}
                        >
                            <ListItemButton
                                sx={{
                                    '& .MuiTouchRipple-ripple': {
                                        color: 'secondary.dark', // Change ripple color here
                                    },
                                    backgroundColor: text === current_page ? 'secondary.main' : 'inherit', // Highlight current page
                                    '&:hover': {
                                        backgroundColor: text === current_page ? 'secondary.main' : 'secondary.light', // Change background color on hover for current page
                                    }
                                }}
                            >
                                <ListItemText
                                    primary={text}
                                    sx={{
                                        margin: '0px 20px',
                                    }}
                                />
                            </ListItemButton>
                        </ListItem>
                    </Link>
                ))}
            </List>
        </Box>
    );
};
