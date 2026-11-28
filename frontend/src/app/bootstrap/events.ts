// Connects contexts that react to each other, so neither has to know the other.
import { watchAgentRuns } from '@/application/agents';
import { watchBoardWorkItems } from '@/application/boards';
import { watchProjectWorkItems } from '@/application/projects';

export function subscribeModules() {
  watchAgentRuns();
  watchBoardWorkItems();
  watchProjectWorkItems();
}
