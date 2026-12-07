// @ts-check
// Projects and initiatives, loaded when first visited.

/** Under /:org. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const projectRoutes = [
  { path: 'projects', tag: 'projects-view', load: () => import('./list/projects-view.js') },
  { path: 'projects/:id', tag: 'project-view', load: () => import('./project/project-view.js') },
  { path: 'initiatives', tag: 'initiatives-view', load: () => import('./list/initiatives-view.js') },
  { path: 'initiatives/:id', tag: 'initiative-view', load: () => import('./initiative/initiative-view.js') },
];
