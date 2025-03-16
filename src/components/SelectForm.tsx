import {Dispatch, SetStateAction} from 'react';
// import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import {SelectChangeEvent} from "@mui/material/Select";
import MenuItem from '@mui/material/MenuItem';

interface SelectProjectProps {
  id: string;
  labelID: string;
  label: string;
  value: string;
  setValue: Dispatch<SetStateAction<string>>;
  items: { value: string }[];
  handleChange: (event: SelectChangeEvent<string>) => void;
}

// const [value, setValue] = React.useState(initial_value);
// const navigate = useNavigate();
//
// // Handle Select Change:
// const handleChange = (event: SelectChangeEvent<string>) => {
//     const new_value = event.target.value as string;
//
//     if (new_value === "view_all") {
//         navigate(`/project`);
//     } else {
//         setValue(new_value);
//         // router.push(`/project/${selectedProject}`);
//     }
// };

export default function SelectForm(props: SelectProjectProps) {
  const {id, labelID, label, value, setValue, items, handleChange} = props;

  const onChange = (event: SelectChangeEvent<string>) => {
    setValue(event.target.value);
    handleChange(event);
  };

  return (<FormControl
    sx={{
      m: 1,
      minWidth: 120,
      maxWidth: 300,
    }}
  >
    <InputLabel
      id={labelID}
    >{label}</InputLabel>
    <Select
      labelId={labelID}
      id={id}
      value={value}
      label={label}
      onChange={onChange}
    >
      {items.map((item) => (
        <MenuItem key={item.value} value={item.value}>
          {item.value}
        </MenuItem>
      ))}
      {/*<Divider/>*/}
      {/*<MenuItem key={"view_all"} value={"view_all"}>*/}
      {/*  View all*/}
      {/*</MenuItem>*/}
    </Select>
  </FormControl>);
}