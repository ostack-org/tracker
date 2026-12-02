// @ts-check
// Projects and initiatives live above spaces.

/**
 * @typedef {'backlog' | 'planned' | 'in_progress' | 'paused' | 'completed' | 'canceled'} ProjectStatus
 * @typedef {'planned' | 'active' | 'completed'} InitiativeStatus
 * @typedef {'on_track' | 'at_risk' | 'off_track'} Health
 * @typedef {'projects' | 'initiatives'} PlanKind what a plan is, named as its API collection
 * @typedef {import('@/shared/domain/reference.js').PlanRef} PlanRef
 * @typedef {import('@/shared/domain/person.js').Person} Person
 *
 * @typedef {{ total: number, started: number, done: number }} Progress
 * @typedef {{ id: string, name: string, description: string | null, target_date: string | null, progress: Progress }} Milestone
 * @typedef {{ id: string, health: Health, body: string, author: Person | null, created_at: string, can_delete: boolean }} Update
 *
 * @typedef {object} Project
 * @property {string} id
 * @property {string} name
 * @property {string | null} summary
 * @property {string | null} description
 * @property {string} color
 * @property {string} icon
 * @property {ProjectStatus} status
 * @property {number} priority
 * @property {Person | null} lead
 * @property {string | null} start_date
 * @property {string | null} target_date
 * @property {Health | null} health
 * @property {Progress} progress
 * @property {PlanRef[]} initiatives
 * @property {Milestone[]} milestones
 * @property {string} created_at
 * @property {string} updated_at
 * @property {string | null} completed_at
 * @property {boolean} can_delete
 * @property {Person[]} [members]
 * @property {{ key: string, name: string }[]} [spaces]
 * @property {Update} [latest_update]
 *
 * @typedef {object} ProjectItem
 * @property {string} id
 * @property {string} key
 * @property {string} space
 * @property {string} title
 * @property {string} type
 * @property {number} hierarchy_level
 * @property {import('@/domain/issues/types.js').Status} status
 * @property {string | null} priority
 * @property {Person | null} assignee
 * @property {string | null} parent_id
 * @property {string | null} milestone_id
 *
 * @typedef {object} Initiative
 * @property {string} id
 * @property {string} name
 * @property {string | null} summary
 * @property {string | null} description
 * @property {string} color
 * @property {string} icon
 * @property {InitiativeStatus} status
 * @property {Person | null} owner
 * @property {string | null} target_date
 * @property {Health | null} health
 * @property {number} project_count
 * @property {Progress} progress
 * @property {string} created_at
 * @property {string} updated_at
 * @property {boolean} can_delete
 * @property {Project[]} [projects]
 * @property {Update} [latest_update]
 */
export {};
