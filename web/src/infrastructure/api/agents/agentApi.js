// @ts-check
import { get, orgPath } from '@/infrastructure/http/client.js';

/** @typedef {import('@/domain/agents/run.js').AgentRun} AgentRun */

/** @param {string} org @param {string} key */
const path = (org, key) => `${orgPath(org)}/issues/${encodeURIComponent(key)}/agent`;

export const agentApi = {
  /** @param {string} org @param {string} key @returns {Promise<AgentRun | null>} */
  current: (org, key) => get(path(org, key)).then((r) => /** @type {{ run: AgentRun | null }} */ (r).run),
  /** Every run that shows on an issue the viewer can see, each with its key. @param {string} org @returns {Promise<AgentRun[]>} */
  shown: (org) => get(`${orgPath(org)}/agents/runs`).then((r) => /** @type {{ runs: AgentRun[] }} */ (r).runs),
};
