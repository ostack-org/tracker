// @ts-check

/** Guests and placeholder accounts read; everyone else may change things. @param {string | undefined} role */
export const canContribute = (role) => role !== 'guest' && role !== 'placeholder';
/** @param {string | undefined} role */
export const isOrgAdmin = (role) => role === 'owner' || role === 'admin';
