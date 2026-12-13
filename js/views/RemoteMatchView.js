import { SpectatorMatchView } from './SpectatorMatchView.js';

/**
 * A finished match the organizer keeps on the server and this device no longer holds. Read-only, read live from the server
 * into memory (see RemoteMatches); closing or reloading the app discards it. It is the spectator's board on a different library.
 */
export class RemoteMatchView extends SpectatorMatchView {
  /** The scorer reads the whole record of a match they scored, names and log included. */
  get limited() {
    return false;
  }

  constructor(ctx, params) {
    const memory = Object.create(ctx); // the same app, but matches come from the in-memory library
    memory.matches = ctx.remote.library;
    super(memory, params);
  }
}
