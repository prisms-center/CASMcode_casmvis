import {useParams} from 'react-router-dom';
import Typography from '@mui/material/Typography';
import ExampleLayout from './ExampleLayout';

function User() {
    const {id} = useParams();
    return (
        <ExampleLayout>
            <Typography variant="h4">User Page: {id}</Typography>
        </ExampleLayout>
    );
}

export default User;
