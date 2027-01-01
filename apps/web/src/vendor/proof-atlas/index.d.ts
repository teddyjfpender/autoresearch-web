export type Kind = 'theorem' | 'definition' | 'inductive' | 'opaque' | 'axiom';
declare const arity: {
    atom: number;
    not: number;
    and: number;
    or: number;
    iff: number;
    eq: number;
    ne: number;
    implies: number;
    exists: number;
    forall: number;
};
export type Logic = {
    op: 'atom';
    text: string;
    parts?: never;
} | {
    op: Exclude<keyof typeof arity, 'atom'>;
    text: string;
    parts: Logic[];
};
/** Source line is one-based. The half-open columns are zero-based LSP UTF-16. */
export type Mention = [target: string, line: number, start: number, end: number];
export interface Declaration {
    mentions?: Mention[];
    logic?: Logic | null;
    /** Direct indexed constants by binder, then by top-level conjunction or equivalence side. */
    clauses?: {
        binders: string[][];
        conclusions: string[][];
    };
    id: string;
    name: string;
    module: string;
    kind: Kind;
    start: number;
    end: number;
    signature: string;
    binders?: {
        label: string;
        type: string;
        hypothesis: boolean;
    }[];
    claim?: string;
    doc: string;
    axioms: string[];
    source?: string;
    url?: string;
    body: string[];
    type: string[];
    external: string[];
    /** An intermediate generated constant on each compressed path. */
    via: Record<string, string[]>;
}
export declare function validMention(n: Declaration, m: Mention, text?: string): false;
export interface Project {
    id: string;
    title: string;
    lean: string;
    revision?: string;
    modules: string[];
}
export interface CallTrace {
    actor: string;
    step: number;
    ordinal: number;
    spans: {
        label: string;
        count: number;
    }[];
}
export interface Exercise {
    title: string;
    context?: string;
    source?: string;
    rows: {
        choice: string;
        result: string;
        explanation: string;
        connection?: string;
        application?: string;
        trace?: CallTrace;
        before?: string[];
        after?: string[];
        success: boolean;
    }[];
}
/** An optional editorial reading of the exported telescope and conclusion.
 * "parts" follows the two sides of a top-level conjunction or equivalence. */
export interface Reading {
    question: string;
    given?: string;
    parts: string[];
}
export interface Checkpoint {
    question: string;
    options: string[];
    answer: number;
    explanation: string;
}
export interface Stop {
    reading?: Reading;
    exercise?: Exercise;
    id: string;
    label: string;
    text: string;
    note?: string;
}
export interface Line {
    proof?: boolean;
    title: string;
    color: string;
    code: string;
    stops: Stop[];
}
export interface Tour {
    checkpoint?: Checkpoint;
    title: string;
    intro: string;
    steps: {
        id: string;
        why: string;
    }[];
}
/** Reading aid only. These links never participate in graph traversal. */
export interface Comparison {
    title: string;
    text: string;
    ids: [string, string];
}
export interface Atlas {
    comparisons?: Comparison[];
    notes?: Stop[];
    tours?: Tour[];
    version: 1;
    projects: Project[];
    nodes: Declaration[];
    lines: Line[];
    title?: string;
}
export interface Raw extends Omit<Declaration, 'body' | 'type' | 'via' | 'external'> {
    typeRefs: string[];
    bodyRefs: string[];
}
export type Row = Pick<Raw, 'id' | 'typeRefs' | 'bodyRefs'> & Partial<Raw>;
export declare const palette: string[];
export declare function humanize(s: string): string;
export declare function assemble(p: Project, rows: Row[]): Atlas;
export declare function combine(...data: Atlas[]): Atlas;
export declare function validate(a: Atlas): void;
export type Relation = 'proof' | 'all' | 'type' | 'usedBy';
export declare class Graph {
    readonly data: Atlas;
    readonly byId: Map<string, Declaration>;
    readonly notes: Map<string, Stop>;
    readonly stops: Map<string, {
        line: Line;
        stop: Stop;
    }>;
    readonly incoming: Map<string, string[]>;
    constructor(data: Atlas);
    get(id: string): Declaration;
    reading(id: string): Reading | undefined;
    label(id: string): string;
    neighbors(id: string, mode?: Relation): string[];
    /** Distances in displayed edges. A compressed helper chain counts as one. */
    distances(from: string, mode?: Relation): Map<string, number>;
    /** Shortest path. Missing connections stay missing, including between projects. */
    path(from: string, to: string, mode?: Relation): string[];
    search(q: string): Declaration[];
}
export interface Branch {
    id: string;
    depth: number;
    children: Branch[];
    more: number;
    repeated: boolean;
}
/** A path trie. Repeated nodes are visible but never expanded twice. */
export declare function trie(g: Graph, root: string, mode?: Relation, levels?: number, width?: number, limit?: number): Branch;
/**
 * Pick disjoint chains of direct theorem references for an unannotated project.
 * Bounded dynamic programming keeps the cost linear in graph size for a fixed
 * stop count. Short routes are allowed. No link is inferred from spelling.
 */
export declare function autoMap(data: Atlas, options?: {
    count?: number;
    length?: number;
}): Atlas;
export {};
