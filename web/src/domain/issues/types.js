// @ts-check

/**
 * @typedef {import('@ostack/ui/lib/person.js').Person} Person
 * @typedef {import('../../shared/domain/permission.js').Level} Level
 * @typedef {import('@ostack/ui/lib/palette.js').PaletteColor} PaletteColor
 * @typedef {import('../../shared/domain/reference.js').Ref} Ref
 * @typedef {import('../../shared/domain/reference.js').PlanRef} PlanRef
 *
 * @typedef {'todo' | 'in_progress' | 'done'} Category
 *
 * @typedef {object} Status
 * @property {string} id
 * @property {string} name
 * @property {Category} category
 * @property {PaletteColor | null} [color] the status's own colour; without one it shows in its category's
 *
 * @typedef {object} IssueSummary
 * @property {string} key
 * @property {string} title
 * @property {string} [type]
 * @property {string} [status]
 * @property {Category} [status_category]
 * @property {PaletteColor | null} [status_color]
 * @property {string | null} [priority]
 * @property {Person | null} [assignee]
 * @property {string} [updated_at]
 *
 * @typedef {object} Issue
 * @property {string} id
 * @property {string} key
 * @property {string} space
 * @property {string} title
 * @property {string | null} description
 * @property {{ id: string, name: string, hierarchy_level: number }} type
 * @property {Status} status
 * @property {Ref | null} priority
 * @property {Ref | null} resolution
 * @property {Person | null} assignee
 * @property {Person | null} reporter
 * @property {Person | null} creator
 * @property {IssueSummary | null} parent
 * @property {IssueSummary[]} children
 * @property {string[]} labels
 * @property {PlanRef | null} project
 * @property {Ref | null} milestone
 * @property {number} version
 * @property {string} created_at
 * @property {string} updated_at
 * @property {string | null} resolved_at
 * @property {Level} permission
 * @property {number} watchers
 * @property {boolean} watching
 * @property {Record<string, FieldValue>} fields
 *
 * @typedef {object} NewIssue
 * @property {string} title
 * @property {string} type
 * @property {string} [priority]
 * @property {string} [description]
 * @property {string} [parent]
 * @property {string} [assignee_id]
 * @property {string[]} [labels]
 * @property {Record<string, FieldValue>} [fields]
 *
 * A work item as lists, boards and search results show it.
 * @typedef {object} Card
 * @property {string} id
 * @property {string} key
 * @property {string} title
 * @property {string} type
 * @property {number} hierarchy_level
 * @property {Status} status
 * @property {string | null} column_id
 * @property {string | null} priority
 * @property {string | null} priority_color
 * @property {Person | null} assignee
 * @property {{ key: string, title: string } | null} parent
 * @property {string | null} sprint_id
 * @property {string} rank
 * @property {number} version
 * @property {string} created_at
 * @property {string} updated_at
 * @property {string | null} resolved_at
 * @property {string[]} [labels]
 * @property {Record<string, FieldValue>} [fields]
 *
 * A custom field value: text, number, yes/no, YYYY-MM-DD, user id, option id or option ids.
 * @typedef {string | number | boolean | string[] | null} FieldValue
 * @typedef {'text' | 'number' | 'date' | 'checkbox' | 'select' | 'multi_select' | 'user' | 'url'} FieldType
 *
 * A choice on a select field, or a step on a number field's scale (value is the number it stands for).
 * @typedef {{ id: string, name: string, color?: string, value?: number }} FieldOption
 *
 * @typedef {object} Field
 * @property {string} id
 * @property {string} name
 * @property {FieldType} type
 * @property {string | null} description
 * @property {FieldOption[]} options
 * @property {boolean} space_specific
 * @property {string[]} issue_types the work item type ids it applies to; empty for all
 *
 * @typedef {object} LayoutItem
 * @property {string} key
 * @property {boolean} hidden
 * @property {boolean} [required] a new work item must fill it
 *
 * @typedef {{ items: LayoutItem[], custom: boolean, fields: Field[] }} Layout
 *
 * @typedef {object} Transition
 * @property {string} id
 * @property {string} name
 * @property {Status} to_status
 * @property {boolean} [comment_required] the move needs a comment saying why
 *
 * @typedef {object} Comment
 * @property {string} id
 * @property {string} [parent_id]
 * @property {Person | null} author
 * @property {string} [agent] the author's coding agent that wrote it, such as claude_code
 * @property {string} body
 * @property {{ type: string, value: string }} [visibility]
 * @property {string} created_at
 * @property {string} updated_at
 *
 * @typedef {object} Link
 * @property {string} id
 * @property {string} type
 * @property {string} phrase
 * @property {string} key
 * @property {string} title
 * @property {string} status
 * @property {Category} status_category
 * @property {PaletteColor | null} [status_color]
 *
 * @typedef {{ id: string, url: string, title: string }} RemoteLink
 * @typedef {{ links: Link[], remote_links: RemoteLink[] }} Links
 * @typedef {{ id: string, name: string, outward: string, inward: string }} LinkType
 *
 * @typedef {object} IssueType
 * @property {string} id
 * @property {string} name
 * @property {string | null} description
 * @property {number} hierarchy_level
 * @property {boolean} space_specific
 *
 * @typedef {object} StatusDef
 * @property {string} id
 * @property {string} name
 * @property {string | null} description
 * @property {Category} category
 * @property {PaletteColor | null} color
 * @property {boolean} space_specific
 *
 * @typedef {object} PriorityDef
 * @property {string} id
 * @property {string} name
 * @property {string} [color]
 * @property {number} sort_order
 * @property {boolean} space_specific
 *
 * @typedef {{ issue_types: IssueType[], statuses: StatusDef[], priorities: PriorityDef[], fields: Field[] }} IssueConfig
 *
 * The configurable lists of an organization or space.
 * @typedef {'types' | 'statuses' | 'priorities'} ConfigKind
 *
 * @typedef {object} Criteria
 * @property {string[]} [spaces]
 * @property {string[]} [types]
 * @property {string[]} [statuses]
 * @property {Category[]} [status_categories]
 * @property {string[]} [priorities]
 * @property {string[]} [assignees]
 * @property {string[]} [labels]
 * @property {string} [text]
 *
 * @typedef {object} HistoryEntry
 * @property {string} at
 * @property {Person | null} actor
 * @property {string} [agent] the actor's coding agent that made the edit, such as claude_code
 * @property {{ field: string, from?: string, to?: string }[]} changes
 *
 * @typedef {{ issues: Card[], next: string | null }} SearchResult
 */

export {};
