import { type Line, Graph, type Relation } from './index.js';
export type Layout = 'circle' | 'tube' | 'tree';
export type Point = {
    x: number;
    y: number;
};
export interface Station extends Point {
    id: string;
    label: string;
    color: string;
    code?: string;
    anchor?: string;
    dx?: number;
    dy?: number;
    more?: number;
    repeat?: boolean;
    focus?: boolean;
    wrapped?: boolean;
    via?: boolean;
    parent?: number;
}
export interface Track {
    points: Point[];
    color: string;
    branch?: boolean;
    hidden?: boolean;
}
export interface Drawing {
    width: number;
    height: number;
    stations: Station[];
    tracks: Track[];
    dial?: boolean;
    overview?: boolean;
    orbit?: number;
}
export declare function path(p: Point[], radius?: number): string;
export declare function network(lines: Line[], layout: 'circle' | 'tube'): Drawing;
export interface Options {
    levels?: number;
    breadth?: number;
    limit?: number;
    relation?: Relation;
}
export declare function dependencies(g: Graph, id: string, layout: Layout, opts?: Options): Drawing;
