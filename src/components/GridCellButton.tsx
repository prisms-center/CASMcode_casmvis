import Button from "@mui/material/Button";

class GridCellButtonProps {
    onClick: () => void;
    sx?: object;
    children?: React.ReactNode;

    constructor(onClick: () => void, sx?: object, children?: React.ReactNode) {
        this.onClick = onClick;
        this.sx = sx;
        this.children = children;
    }
}

export default function GridCellButton(props: GridCellButtonProps) {
    return (
        <Button
            variant="text"
            component="a"
            onClick={props.onClick}
            className="list-button"
            sx={{
                justifyContent: 'left',
                width: '100%',
                height: '100%',
                padding: '0px 10px',
                margin: '0px 0px',
                borderRadius: '0',
                '& .MuiTouchRipple-ripple': {
                    color: 'primary.main', // Change ripple color here
                },
                textTransform: 'none',
                color: 'text.primary',
                ...props.sx, // Merge custom sx props
            }}
        >
            {props.children}
        </Button>
    );
}