import type { InjectionKey } from 'vue';

/** grid: labels beside values (side panels). stacked: labels above values (dialogs). */
export type PropertyLayout = 'grid' | 'stacked';
export const propertyLayoutKey: InjectionKey<PropertyLayout> = Symbol('property-layout');
