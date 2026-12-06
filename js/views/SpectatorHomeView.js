import { HomeView } from './HomeView.js';

/** The spectator's list: every match the scorer keeps, to watch. Nothing to create, change or delete. */
export class SpectatorHomeView extends HomeView {
  get canCreateMatch() {
    return false;
  }
  get canCreateTournament() {
    return false;
  }
  get canDeleteMatch() {
    return false;
  }
  get hasSettings() {
    return false;
  }
  get openLabel() {
    return 'Watch';
  }
}
