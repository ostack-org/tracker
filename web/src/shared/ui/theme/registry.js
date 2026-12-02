// @ts-check
// Every theme the app offers. The theme menu is built from this list; a theme's
// values are in themes/<id>.css (web/ARCHITECTURE.md, Themes).

/** @typedef {{ id: string, label: string, icon: string }} ThemeDefinition */

/** @type {ThemeDefinition[]} */
export const themes = [
  { id: 'light', label: 'Light', icon: 'sun' },
  { id: 'dark', label: 'Dark', icon: 'moon' },
];
