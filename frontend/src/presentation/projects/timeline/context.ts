import { inject, provide, type InjectionKey } from 'vue';
import type { useTimeline } from '@/application/projects/useTimeline';
import type { useTimelineDates } from '@/application/projects/useTimelineDates';
import type { Row } from '@/domain/projects/timelineRows';
import type { useBarDrag } from './useBarDrag';

/** The width of the work item and status columns. */
export const LEFT = 440;

export interface TimelineContext {
  model: ReturnType<typeof useTimeline>;
  dates: ReturnType<typeof useTimelineDates>;
  bars: ReturnType<typeof useBarDrag>;
  editable: () => boolean;
  openRow: (row: Row) => void;
}
const key: InjectionKey<TimelineContext> = Symbol('timeline');
export const provideTimeline = (context: TimelineContext) => provide(key, context);
export const useTimelineContext = () => inject(key)!;
