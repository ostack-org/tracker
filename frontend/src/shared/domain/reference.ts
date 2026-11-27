export interface Ref {
  id: string;
  name: string;
  color?: string;
}
/** A project or initiative, as other things point at it. */
export interface PlanRef {
  id: string;
  name: string;
  color: string;
  icon: string;
}
