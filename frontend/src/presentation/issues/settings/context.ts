import { inject, provide, type InjectionKey } from 'vue';
import type { WorkSettings } from '@/application/issues/useWorkSettings';

const key: InjectionKey<WorkSettings> = Symbol('work-settings');
export const provideSettings = (settings: WorkSettings) => provide(key, settings);
export const useSettings = () => inject(key)!;
