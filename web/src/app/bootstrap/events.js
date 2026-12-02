// @ts-check
// Connects contexts that react to each other, so neither has to know the other.
import { watchAgentRuns } from '@/application/agents/index.js';
import { watchBoardWorkItems } from '@/application/boards/index.js';
import { watchProjectWorkItems } from '@/application/projects/index.js';

export function subscribeModules() {
  watchAgentRuns();
  watchBoardWorkItems();
  watchProjectWorkItems();
}
