import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config";
import { filterJobs, matchesTerm, sortNewestFirst } from "../src/filter";
import type { Config, Job } from "../src/types";

const NOW = new Date("2026-11-28T12:00:00Z");

const job = (overrides: Partial<Job> = {}): Job => ({
  id: "remoteok:1",
  source: "remoteok",
  title: "TypeScript Developer",
  company: "Acme",
  location: "Remote",
  remote: true,
  url: "https://example.com/1",
  tags: ["typescript", "node"],
  publishedAt: "2026-11-27T12:00:00Z",
  ...overrides,
});

const config = (overrides: Partial<Config> = {}): Config => ({ ...DEFAULT_CONFIG, ...overrides });

describe("matchesTerm", () => {
  it("matches whole words case-insensitively", () => {
    expect(matchesTerm("Senior TypeScript Developer", "typescript")).toBe(true);
  });

  it("does not match substrings of other words", () => {
    expect(matchesTerm("JavaScript Developer", "java")).toBe(false);
    expect(matchesTerm("Reactive Programming", "react")).toBe(false);
  });

  it("supports terms containing symbols", () => {
    expect(matchesTerm("C++ Engineer", "c++")).toBe(true);
    expect(matchesTerm("Senior .NET Developer", ".net")).toBe(true);
    expect(matchesTerm("ASP.NET Developer", "asp.net")).toBe(true);
    expect(matchesTerm("ASP.NET Developer", ".net")).toBe(false); // part of a longer token
    expect(matchesTerm("Node.js Developer", "node")).toBe(true);
  });

  it("never matches an empty term", () => {
    expect(matchesTerm("anything", "  ")).toBe(false);
  });
});

describe("filterJobs", () => {
  it("keeps everything when no keywords are configured", () => {
    expect(filterJobs([job()], config(), NOW)).toHaveLength(1);
  });

  it("requires at least one keyword in title or tags", () => {
    const jobs = [job(), job({ id: "2", title: "Accountant", tags: ["finance"] })];
    const result = filterJobs(jobs, config({ keywords: ["typescript"] }), NOW);
    expect(result.map((j) => j.id)).toEqual(["remoteok:1"]);
  });

  it("matches keywords found only in tags", () => {
    const result = filterJobs([job({ title: "Software Engineer", tags: ["rust"] })], config({ keywords: ["rust"] }), NOW);
    expect(result).toHaveLength(1);
  });

  it("drops jobs containing an excluded keyword", () => {
    const result = filterJobs([job({ title: "Senior TypeScript Developer" })], config({ excludeKeywords: ["senior"] }), NOW);
    expect(result).toHaveLength(0);
  });

  it("drops non-remote jobs when remoteOnly is set", () => {
    const result = filterJobs([job({ remote: false })], config({ remoteOnly: true }), NOW);
    expect(result).toHaveLength(0);
  });

  it("drops jobs older than maxAgeDays but keeps undated ones", () => {
    const jobs = [
      job({ id: "old", publishedAt: "2026-10-01T00:00:00Z" }),
      job({ id: "undated", publishedAt: undefined }),
      job({ id: "fresh" }),
    ];
    const result = filterJobs(jobs, config({ maxAgeDays: 7 }), NOW);
    expect(result.map((j) => j.id).sort()).toEqual(["fresh", "undated"]);
  });

  it("ignores age when maxAgeDays is 0", () => {
    const result = filterJobs([job({ publishedAt: "2020-01-01T00:00:00Z" })], config({ maxAgeDays: 0 }), NOW);
    expect(result).toHaveLength(1);
  });
});

describe("sortNewestFirst", () => {
  it("orders by date descending and puts undated jobs last", () => {
    const jobs = [
      job({ id: "a", publishedAt: "2026-11-01T00:00:00Z" }),
      job({ id: "b", publishedAt: undefined }),
      job({ id: "c", publishedAt: "2026-11-20T00:00:00Z" }),
    ];
    expect(sortNewestFirst(jobs).map((j) => j.id)).toEqual(["c", "a", "b"]);
  });
});
