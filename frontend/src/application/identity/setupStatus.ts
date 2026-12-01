// Whether the install still waits for its first-run setup. Asked once per
// page load, for the route guard; once set up, an install stays so.
import { setupApi } from '@/infrastructure/api/identity/setupApi';

let needed: Promise<boolean> | null = null;

export function isSetupNeeded(): Promise<boolean> {
  needed ??= setupApi.status().catch(() => {
    needed = null; // ask again next time rather than lock the user out
    return false;
  });
  return needed;
}

export function setupFinished() {
  needed = Promise.resolve(false);
}
