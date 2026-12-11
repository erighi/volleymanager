import { JsonStore } from '../core/Storage.js';
import { uid } from '../core/uid.js';

const KEY = 'vk.boards';
const MAX_HISTORY = 100;

/** Court size in the board's units (1 unit = 10 cm): 9 m wide, 18 m long, the net across the middle. */
export const COURT = Object.freeze({ width: 90, length: 180, attackLine: 30 });

export const BOARD_COLORS = Object.freeze({
  black: '#1f2937',
  red: '#dc2626',
  blue: '#2563eb',
  green: '#16a34a',
});

/**
 * The coach's tactical whiteboard for one match: pen strokes, arrows, player tokens and text on a volleyball court.
 * Kept on the device (the coach's own), with undo and redo. Coordinates are court units, x across, y along the court.
 */
export class TacticsBoard {
  #items = [];
  #undo = [];
  #redo = [];

  constructor(matchId, store = new JsonStore()) {
    this.matchId = matchId;
    this.store = store;
    const saved = store.read(KEY, {})[matchId];
    if (Array.isArray(saved)) this.#items = saved.filter((i) => i && typeof i.type === 'string');
  }

  get items() {
    return this.#items;
  }

  get isEmpty() {
    return this.#items.length === 0;
  }

  get canUndo() {
    return this.#undo.length > 0;
  }

  get canRedo() {
    return this.#redo.length > 0;
  }

  /** Tokens already on the board for a team, so the next one gets the next number. */
  tokenCount(team) {
    return this.#items.filter((i) => i.type === 'token' && i.team === team).length;
  }

  add(item) {
    this.#checkpoint();
    const full = { id: uid(), ...item };
    this.#items = [...this.#items, full];
    this.#save();
    return full;
  }

  /** Add several at once as one undo step (a whole lineup). */
  addMany(items) {
    this.#checkpoint();
    this.#items = [...this.#items, ...items.map((i) => ({ id: uid(), ...i }))];
    this.#save();
  }

  /** Move a token or text. The caller marks the start of a drag with `begin()` so it is one undo step. */
  move(id, x, y) {
    this.#items = this.#items.map((i) => (i.id === id && 'x' in i ? { ...i, x, y } : i));
    this.#save();
  }

  /** Start a change made of many small steps (a drag). */
  begin() {
    this.#checkpoint();
  }

  /** Throw away the checkpoint of a gesture that changed nothing. */
  cancelBegin() {
    this.#undo.pop();
  }

  remove(id) {
    if (!this.#items.some((i) => i.id === id)) return false;
    this.#checkpoint();
    this.#items = this.#items.filter((i) => i.id !== id);
    this.#save();
    return true;
  }

  clear() {
    if (this.isEmpty) return;
    this.#checkpoint();
    this.#items = [];
    this.#save();
  }

  undo() {
    if (!this.canUndo) return false;
    this.#redo.push(this.#items);
    this.#items = this.#undo.pop();
    this.#save();
    return true;
  }

  redo() {
    if (!this.canRedo) return false;
    this.#undo.push(this.#items);
    this.#items = this.#redo.pop();
    this.#save();
    return true;
  }

  #checkpoint() {
    this.#undo.push(this.#items);
    if (this.#undo.length > MAX_HISTORY) this.#undo.shift();
    this.#redo = [];
  }

  #save() {
    const all = this.store.read(KEY, {});
    if (this.#items.length) all[this.matchId] = this.#items;
    else delete all[this.matchId];
    this.store.write(KEY, all);
  }

  /**
   * Where the six players of a lineup stand in their half: position 1 back right, 4 front left,
   * seen from behind the team. `half` 'bottom' (near end) or 'top' (the far end, turned round).
   */
  static positions(half = 'bottom') {
    const { width, length } = COURT;
    const net = length / 2;
    const col = [width * 0.17, width * 0.5, width * 0.83]; // left, centre, right
    const front = net + 18;
    const back = net + 55;
    const spots = [
      [col[2], back], // 1
      [col[2], front], // 2
      [col[1], front], // 3
      [col[0], front], // 4
      [col[0], back], // 5
      [col[1], back], // 6
    ];
    return half === 'bottom' ? spots : spots.map(([x, y]) => [width - x, length - y]);
  }
}
