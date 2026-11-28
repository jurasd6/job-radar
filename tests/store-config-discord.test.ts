import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseConfig } from "../src/config";
import { buildEmbed, chunk, isDiscordWebhookUrl } from "../src/discord";
import { SeenStore } from "../src/store";
import type { Job } from "../src/types";

describe("SeenStore", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "job-radar-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("starts empty and flagged as new when the file is missing", async () => {
    const store = await SeenStore.load(join(dir, "nested", "seen.json"));
    expect(store.isNew).toBe(true);
    expect(store.size).toBe(0);
  });

  it("persists ids across load/save, creating parent directories", async () => {
    const path = join(dir, "nested", "seen.json");
    const first = await SeenStore.load(path);
    first.add("a:1");
    await first.save();

    const second = await SeenStore.load(path);
    expect(second.isNew).toBe(false);
    expect(second.has("a:1")).toBe(true);
    expect(second.has("a:2")).toBe(false);
  });

  it("does not treat inherited object properties as seen ids", async () => {
    const store = await SeenStore.load(join(dir, "seen.json"));
    expect(store.has("constructor")).toBe(false);
    expect(store.has("__proto__")).toBe(false);
  });

  it("prunes entries older than the retention window", async () => {
    const store = await SeenStore.load(join(dir, "seen.json"));
    store.add("old", new Date("2026-01-01T00:00:00Z"));
    store.add("new", new Date("2026-11-27T00:00:00Z"));
    expect(store.prune(60, new Date("2026-11-28T00:00:00Z"))).toBe(1);
    expect(store.has("old")).toBe(false);
    expect(store.has("new")).toBe(true);
  });
});

describe("parseConfig", () => {
  it("fills in defaults", () => {
    const config = parseConfig({ keywords: [" typescript ", ""] });
    expect(config.keywords).toEqual(["typescript"]);
    expect(config.maxAgeDays).toBe(7);
    expect(config.sources.remoteok).toBe(true);
  });

  it("lets sources be switched off individually", () => {
    expect(parseConfig({ sources: { remoteok: false } }).sources).toMatchObject({
      remoteok: false,
      justjoinit: true,
    });
  });

  it.each([
    [[], "must be a JSON object"],
    [{ keywords: "typescript" }, "config.keywords"],
    [{ remoteOnly: "yes" }, "config.remoteOnly"],
    [{ maxAgeDays: -1 }, "config.maxAgeDays"],
    [{ sources: { linkedin: true } }, 'unknown source "linkedin"'],
  ])("rejects invalid input %j", (input, message) => {
    expect(() => parseConfig(input)).toThrow(message);
  });
});

describe("discord", () => {
  const job: Job = {
    id: "remoteok:1",
    source: "remoteok",
    title: "x".repeat(300),
    company: "Acme",
    location: "Remote",
    remote: true,
    url: "https://example.com/1",
    salary: "$100k",
    tags: ["a", "b", "c", "d", "e", "f", "g", "h"],
    publishedAt: "2026-11-27T12:00:00Z",
  };

  it("builds an embed within Discord's limits", () => {
    const embed = buildEmbed(job);
    expect(embed.title.length).toBeLessThanOrEqual(256);
    expect(embed.description).toContain("**Acme** · Remote");
    expect(embed.description).toContain("💰 $100k");
    expect(embed.description.match(/`/g)).toHaveLength(12); // only the first 6 tags
    expect(embed.footer.text).toBe("via Remote OK");
    expect(embed.timestamp).toBe("2026-11-27T12:00:00.000Z");
  });

  it("only links to http(s) URLs", () => {
    expect(buildEmbed({ ...job, url: "javascript:alert(1)" }).url).toBeUndefined();
    expect(buildEmbed({ ...job, url: "not a url" }).url).toBeUndefined();
    expect(buildEmbed({ ...job, url: "https://example.com/ok" }).url).toBe("https://example.com/ok");
  });

  it("only accepts genuine Discord webhook URLs", () => {
    expect(isDiscordWebhookUrl("https://discord.com/api/webhooks/1/abc")).toBe(true);
    expect(isDiscordWebhookUrl("http://discord.com/api/webhooks/1/abc")).toBe(false);
    expect(isDiscordWebhookUrl("https://discord.com.evil.example/api/webhooks/1/abc")).toBe(false);
    expect(isDiscordWebhookUrl("https://evil.example/api/webhooks/1/abc")).toBe(false);
    expect(isDiscordWebhookUrl("https://discord.com/other")).toBe(false);
    expect(isDiscordWebhookUrl("garbage")).toBe(false);
  });

  it("chunks lists into batches", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
