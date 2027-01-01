import { type Theme } from './theme.js';
import { type Graph } from './index.js';
/** Browser-side vector print master. Its geometry is the same as the network
 * view but all stations are equally weighted. No gesture or app code ships. */
export declare function poster(g: Graph, layout?: 'circle' | 'tube', theme?: Theme): string;
