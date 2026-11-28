import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

interface StoreFile {
  version: 1;
  /** job id -> ISO timestamp of when it was first seen */
  seen: Record<string, string>;
}

/** Remembers which offers were already reported, persisted as a small JSON file. */
export class SeenStore {
  private constructor(
    private readonly path: string,
    private readonly seen: Record<string, string>,
    /** True when no state file existed yet (first run). */
    public readonly isNew: boolean,
  ) {}

  static async load(path: string): Promise<SeenStore> {
    try {
      const parsed = JSON.parse(await readFile(path, "utf8")) as Partial<StoreFile>;
      return new SeenStore(path, parsed.seen ?? {}, false);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return new SeenStore(path, {}, true);
      throw error;
    }
  }

  get size(): number {
    return Object.keys(this.seen).length;
  }

  has(id: string): boolean {
    return Object.hasOwn(this.seen, id);
  }

  add(id: string, now: Date = new Date()): void {
    this.seen[id] ??= now.toISOString();
  }

  /** Drops entries older than `maxAgeDays` so the file does not grow forever. */
  prune(maxAgeDays: number, now: Date = new Date()): number {
    const cutoff = now.getTime() - maxAgeDays * 24 * 60 * 60 * 1000;
    let removed = 0;
    for (const [id, seenAt] of Object.entries(this.seen)) {
      if (Date.parse(seenAt) < cutoff) {
        delete this.seen[id];
        removed++;
      }
    }
    return removed;
  }

  async save(): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    const body: StoreFile = { version: 1, seen: this.seen };
    await writeFile(tmp, JSON.stringify(body, null, 2) + "\n", "utf8");
    await rename(tmp, this.path);
  }
}
