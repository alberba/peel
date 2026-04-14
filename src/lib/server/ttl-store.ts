interface StoredValue<T> {
  expiresAt: number;
  value: T;
}

export class TtlStore<T> {
  #store = new Map<string, StoredValue<T>>();

  constructor(private readonly defaultTtlMs: number) {}

  get(key: string): T | null {
    const record = this.#store.get(key);

    if (!record) {
      return null;
    }

    if (record.expiresAt <= Date.now()) {
      this.#store.delete(key);
      return null;
    }

    return record.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    this.#store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  take(key: string): T | null {
    const value = this.get(key);
    this.#store.delete(key);
    return value;
  }

  delete(key: string): void {
    this.#store.delete(key);
  }
}
