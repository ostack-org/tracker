// Theme: light, dark or follow the system. Stored per browser.
import { ref, watch } from 'vue'

export type Theme = 'light' | 'dark' | 'system'
const KEY = 'theme'
function read(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch { return 'system' }
}
export const theme = ref<Theme>(read())
function apply(t: Theme) {
  if (t === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.dataset.theme = t
  try { t === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, t) } catch { /* private mode */ }
}
apply(theme.value)
watch(theme, apply)
