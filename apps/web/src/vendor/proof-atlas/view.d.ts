import { type Preference } from './theme.js';
export { poster } from './poster.js';
import { type Atlas } from './index.js';
import { network, dependencies, type Layout } from './layout.js';
export interface ViewOptions {
    start?: string;
    layout?: Layout;
    onSelect?: (id: string) => void;
    syncHash?: boolean;
    /** Pass an initial theme to keep this instance independent of browser storage. */
    theme?: Preference;
}
export { network, dependencies, type Layout };
export declare function mount(host: HTMLElement, data: Atlas, options?: ViewOptions): {
    select: (k: string) => void;
    layout: (k: Layout) => void;
    readonly selected: string;
    destroy(): void;
};
