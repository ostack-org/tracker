/** Guests and placeholder accounts read; everyone else may change things. */
export const canContribute = (role: string | undefined) =>
  role !== 'guest' && role !== 'placeholder';
export const isOrgAdmin = (role: string | undefined) => role === 'owner' || role === 'admin';
