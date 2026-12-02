/** A rule of the game (or of the app) was broken. Safe to show to the user. */
export class DomainError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DomainError';
  }
}
