export class MinHeap {
  #entries = [];
  #before;

  constructor(before) {
    this.#before = before;
  }

  get size() {
    return this.#entries.length;
  }

  push(value) {
    const entries = this.#entries;
    let index = entries.length;
    entries.push(value);
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (!this.#before(value, entries[parent])) break;
      entries[index] = entries[parent];
      index = parent;
    }
    entries[index] = value;
  }

  pop() {
    const entries = this.#entries;
    if (!entries.length) return undefined;
    const first = entries[0];
    const last = entries.pop();
    if (!entries.length) return first;
    let index = 0;
    while (index * 2 + 1 < entries.length) {
      let child = index * 2 + 1;
      if (child + 1 < entries.length && this.#before(entries[child + 1], entries[child])) child++;
      if (!this.#before(entries[child], last)) break;
      entries[index] = entries[child];
      index = child;
    }
    entries[index] = last;
    return first;
  }
}
