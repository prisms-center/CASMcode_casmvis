import {useParams} from 'react-router-dom';
import Typography from '@mui/material/Typography';

function User() {
    const {id} = useParams();
    return (
        <Typography variant="h4">User Page: {id}</Typography>
    );
}

export default User;
