// @ts-check
// A space's list view and boards, loaded when first visited.

/** Under /:org/spaces/:space. @type {import('@ostack/core/router/match.js').RouteRecord[]} */
export const spaceBoardRoutes = [
  { path: 'list', tag: 'list-view', load: () => import('./list-view.js') },
  { path: 'boards/:board', tag: 'board-view', load: () => import('./board/board-view.js') },
  { path: 'boards/:board/backlog', tag: 'backlog-view', load: () => import('./backlog/backlog-view.js') },
];
