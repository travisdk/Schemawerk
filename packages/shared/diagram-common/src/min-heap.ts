// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Binær min-hob (prioritetskø) til A*: hvert element er en tilstand (et
 * heltal) med en prioritet og den pris, tilstanden havde, da den blev lagt i.
 */
export class StateHeap {
  private readonly keys: number[] = [];
  private readonly states: number[] = [];
  private readonly costs: number[] = [];
  /** Prisen for den tilstand, `pop` sidst returnerede. */
  cost = 0;

  get size(): number {
    return this.keys.length;
  }

  push(key: number, state: number, cost: number): void {
    const { keys, states, costs } = this;
    let i = keys.length;
    keys.push(key);
    states.push(state);
    costs.push(cost);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const parentKey = keys[parent] ?? 0;
      if (parentKey <= key) break;
      keys[i] = parentKey;
      states[i] = states[parent] ?? 0;
      costs[i] = costs[parent] ?? 0;
      i = parent;
    }
    keys[i] = key;
    states[i] = state;
    costs[i] = cost;
  }

  /** Den tilstand med lavest prioritet (-1 hvis tom); dens pris står i `cost`. */
  pop(): number {
    const { keys, states, costs } = this;
    if (keys.length === 0) return -1;
    const top = states[0] ?? -1;
    this.cost = costs[0] ?? 0;
    const key = keys.pop() ?? 0;
    const state = states.pop() ?? 0;
    const cost = costs.pop() ?? 0;
    if (keys.length > 0) this.siftDown(key, state, cost);
    return top;
  }

  /** Lægger (key, state, cost) i roden og lader det synke til sin plads. */
  private siftDown(key: number, state: number, cost: number): void {
    const { keys, states, costs } = this;
    const n = keys.length;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const r = l + 1;
      const m = r < n && (keys[r] ?? 0) < (keys[l] ?? 0) ? r : l;
      if ((keys[m] ?? 0) >= key) break;
      keys[i] = keys[m] ?? 0;
      states[i] = states[m] ?? 0;
      costs[i] = costs[m] ?? 0;
      i = m;
    }
    keys[i] = key;
    states[i] = state;
    costs[i] = cost;
  }
}
