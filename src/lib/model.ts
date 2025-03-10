export class ProjectData {

    // Project ID (defaults to project name)
    id: string;

    // Assume relative to CASM_VIS_PROECT_ROOT
    project_path: string;

    // Prim as a JSON string
    prim_str: string;

    // May include: "occ", "strain", "disp", "magspin"
    // Do not include the "flavor" such as "Hstrain",
    // "NCmagspin", etc.
    generic_dof: string[];

    constructor({id, project_path, prim_str, generic_dof}: {
        id: string,
        project_path: string,
        prim_str: string,
        generic_dof: string[]
    }) {
        this.id = id;
        this.project_path = project_path;
        this.prim_str = prim_str;
        this.generic_dof = generic_dof;
    }
}

export class ComponentParams {
    color: string;
    size: number;
    alpha: number;
    line_color: string;
    line_width: number;

    constructor({
                    color,
                    size = 10,
                    alpha = 0.8,
                    line_color = "black",
                    line_width = 0.25
                }: {
        color: string,
        size?: number,
        alpha?: number,
        line_color?: string,
        line_width?: number
    }) {
        this.color = color;
        this.size = size;
        this.alpha = alpha;
        this.line_color = line_color;
        this.line_width = line_width;
    }
}

export class FigureParams {
    component_params: Record<string, ComponentParams>;
    title: string;
    xlabel: string;
    ylabel: string;

    constructor({
                    component_params = {},
                    title = "",
                    xlabel = "",
                    ylabel = ""
                }: {
        component_params?: Record<string, ComponentParams>,
        title?: string,
        xlabel?: string,
        ylabel?: string
    }) {
        this.component_params = component_params;
        this.title = title;
        this.xlabel = xlabel;
        this.ylabel = ylabel;
    }
}

export class StructureVisParams {
    a_range: number;
    b_range: number;
    c_range: number;
    m_range: number;
    marker_size_scale: number;
    marker_alpha_scale: number;
    cabinet_scale: number;
    cabinet_angle: number;

    // Construct from JSON, with default values:
    constructor({
                    a_range = 1,
                    b_range = 1,
                    c_range = 1,
                    m_range = 1,
                    marker_size_scale = 1.0,
                    marker_alpha_scale = 1.0,
                    cabinet_scale = 0.2,
                    cabinet_angle = Math.PI / 6.0
                }: {
        a_range?: number,
        b_range?: number,
        c_range?: number,
        m_range?: number,
        marker_size_scale?: number,
        marker_alpha_scale?: number,
        cabinet_scale?: number,
        cabinet_angle?: number
    }) {
        this.a_range = a_range;
        this.b_range = b_range;
        this.c_range = c_range;
        this.m_range = m_range;
        this.marker_size_scale = marker_size_scale;
        this.marker_alpha_scale = marker_alpha_scale;
        this.cabinet_scale = cabinet_scale;
        this.cabinet_angle = cabinet_angle;
    }

    // Convert to JSON:
    to_dict() {
        return JSON.stringify(this);
    }
}

export class PrimVisData {
    factor_group_ops: string[];
    lattice_point_group_ops: string[];
    crystal_point_group_ops: string[];

    constructor({
                    factor_group_ops = [],
                    lattice_point_group_ops = [],
                    crystal_point_group_ops = []
                }: {
        factor_group_ops?: string[],
        lattice_point_group_ops?: string[],
        crystal_point_group_ops?: string[]
    }) {
        this.factor_group_ops = factor_group_ops;
        this.lattice_point_group_ops = lattice_point_group_ops;
        this.crystal_point_group_ops = crystal_point_group_ops;
    }
}

export class PrimVisRequest {
    color_by_asym: boolean;
    color_by_default_occ: boolean;
    structure_vis: StructureVisParams;

    constructor({
                    color_by_asym = true,
                    color_by_default_occ = false,
                    structure_vis = {}
                }: {
        color_by_asym?: boolean,
        color_by_default_occ?: boolean
        structure_vis?: Partial<StructureVisParams>
    }) {
        this.color_by_asym = color_by_asym;
        this.color_by_default_occ = color_by_default_occ;
        this.structure_vis = new StructureVisParams(structure_vis);
    }
}

export class EnumData {
    id: string;

    constructor({id}: { id: string }) {
        this.id = id;
    }
}

export class EnumConfigurationSetData {
    supercell_names: string[];
    configuration_ids: Record<string, number[]>;

    constructor(supercell_names: string[], configuration_ids: Record<string, number[]>) {
        this.supercell_names = supercell_names;
        this.configuration_ids = configuration_ids;
    }
}

export class EnumVisConfigurationSetRequest {
    supercell_name: string;
    configuration_id: number;
    structure_vis: StructureVisParams;

    constructor({supercell_name, configuration_id, structure_vis}: {
        supercell_name: string,
        configuration_id: number,
        structure_vis: StructureVisParams
    }) {
        this.supercell_name = supercell_name;
        this.configuration_id = configuration_id;
        this.structure_vis = structure_vis;
    }
}


export class Calculation {
    id: string;

    constructor({id}: { id: string }) {
        this.id = id;
    }
}

