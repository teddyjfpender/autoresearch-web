import { type Line } from './index.js';
export type Theme = 'light' | 'dark';
export type Preference = Theme | 'system';
export declare const storageKey = "proof-atlas.theme";
export declare function swatch(input: string, theme: Theme): {
    fill: string;
    text: string;
};
export declare function route(color: string): string;
export declare function onRoute(color: string): string;
export declare function tokens(theme: Theme, lines: Line[]): string;
export declare function appearance(signal: AbortSignal, change: (theme: Theme, pref: Preference) => void, initial?: Preference): {
    current: () => Theme;
    refresh: () => void;
    set: (next: Preference) => void;
    toggle: () => void;
};
