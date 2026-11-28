import { readFile } from "node:fs/promises";
import { SOURCE_NAMES, type Config } from "./types";

export const DEFAULT_CONFIG: Config = {
  keywords: [],
  excludeKeywords: [],
  remoteOnly: false,
  maxAgeDays: 7,
  maxNotificationsPerRun: 20,
  sources: { remoteok: true, weworkremotely: true, justjoinit: true, nofluffjobs: true },
};

function stringList(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new Error(`config.${field} must be an array of strings`);
  }
  return value.map((v) => v.trim()).filter(Boolean);
}

function number(value: unknown, field: string, fallback: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`config.${field} must be a non-negative number`);
  }
  return value;
}

/** Validates untrusted JSON and fills in defaults. */
export function parseConfig(raw: unknown): Config {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("config must be a JSON object");
  }
  const input = raw as Record<string, unknown>;

  const sources = { ...DEFAULT_CONFIG.sources };
  if (input.sources !== undefined) {
    if (typeof input.sources !== "object" || input.sources === null) {
      throw new Error("config.sources must be an object");
    }
    for (const [name, enabled] of Object.entries(input.sources)) {
      if (!(SOURCE_NAMES as readonly string[]).includes(name)) {
        throw new Error(`config.sources: unknown source "${name}" (known: ${SOURCE_NAMES.join(", ")})`);
      }
      if (typeof enabled !== "boolean") throw new Error(`config.sources.${name} must be true or false`);
      sources[name as keyof typeof sources] = enabled;
    }
  }

  if (input.remoteOnly !== undefined && typeof input.remoteOnly !== "boolean") {
    throw new Error("config.remoteOnly must be true or false");
  }

  return {
    keywords: stringList(input.keywords, "keywords"),
    excludeKeywords: stringList(input.excludeKeywords, "excludeKeywords"),
    remoteOnly: (input.remoteOnly as boolean | undefined) ?? DEFAULT_CONFIG.remoteOnly,
    maxAgeDays: number(input.maxAgeDays, "maxAgeDays", DEFAULT_CONFIG.maxAgeDays),
    maxNotificationsPerRun: number(input.maxNotificationsPerRun, "maxNotificationsPerRun", DEFAULT_CONFIG.maxNotificationsPerRun),
    sources,
  };
}

export async function loadConfig(path: string): Promise<Config> {
  return parseConfig(JSON.parse(await readFile(path, "utf8")));
}
