// @ts-check
// The signed-in person and their organizations. One session per page, so it
// is module state rather than something each screen makes.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { onAuthChange, setTokens, signedIn } from '@/infrastructure/http/client.js';
import { removeQueries } from '@ostack/core/query/index.js';
import { identityApi } from '@/infrastructure/api/identity/identityApi.js';
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';
import { setupFinished } from './setupStatus.js';

/** Whether there is a session at all, for route guards. */
export const isSignedIn = signedIn;

const me = signal(/** @type {import('@/domain/identity/types.js').Me | null} */ (null));
const authed = signal(signedIn());
onAuthChange((v) => {
  authed.set(v);
  if (!v) {
    me.set(null);
    // Nothing one person read may show to the next.
    removeQueries();
  }
});

/** @type {Promise<import('@/domain/identity/types.js').Me | null> | null} */
let loading = null;
async function load() {
  if (!authed.peek() || me.peek()) return me.peek();
  loading ??= identityApi.me().finally(() => (loading = null));
  const m = await loading;
  me.set(m);
  return m;
}
function reload() {
  me.set(null);
  return load();
}
/** @param {string} email @param {string} password */
async function login(email, password) {
  setTokens(await identityApi.login(email, password));
  await reload();
}
/**
 * Registers, joining the organization of an invite link when given one.
 * @param {string} email @param {string} password @param {string} name @param {string} [link]
 */
async function register(email, password, name, link) {
  await identityApi.register(email, password, name, link);
  await login(email, password);
}
/**
 * Sets up the install and signs in as its owner; returns the organization's subdomain.
 * @param {import('@/domain/identity/setup.js').SetupInput} input
 */
async function setUp(input) {
  const r = await setupApi.setUp(input);
  setupFinished();
  setTokens(r.tokens);
  await reload();
  return r.organization;
}
/**
 * Signs up with an organization of one's own, where sign-up is open, and
 * signs in as its owner; returns the organization's subdomain.
 * @param {import('@/domain/identity/setup.js').SetupInput} input
 */
async function signUp(input) {
  const r = await setupApi.signUp(input);
  setTokens(r.tokens);
  await reload();
  return r.organization;
}
/** Joins the organization of an invite link; returns its subdomain. @param {string} token */
async function joinWithLink(token) {
  const r = await setupApi.join(token);
  await reload();
  return r.organization;
}
async function logout() {
  try {
    await identityApi.logout();
  } catch {
    /* already gone */
  }
  setTokens(null);
}
/** @param {string} subdomain @param {string} name */
async function createOrg(subdomain, name) {
  await identityApi.createOrg(subdomain, name);
  await reload();
}

const orgs = computed(() => me()?.organizations ?? []);
/** The signed-in user as a person, for avatars. */
const person = computed(() => {
  const m = me();
  return m ? { id: m.user.id, display_name: m.user.display_name } : null;
});

const session = { me, person, authed, orgs, load, reload, login, register, setUp, signUp, joinWithLink, logout, createOrg };

export const useSession = () => session;
