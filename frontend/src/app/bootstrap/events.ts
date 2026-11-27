// Connects contexts that react to each other, so neither has to know the other.
import { watchBoardWorkItems } from '@/application/boards';
import { watchProjectWorkItems } from '@/application/projects';

export function subscribeModules() {
  watchBoardWorkItems();
  watchProjectWorkItems();
}
