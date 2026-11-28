import type { Config, Job } from "./types";

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Whole-word, case-insensitive match. "java" must not match "javascript",
 * while terms with symbols ("c++", ".net", "node.js") still work.
 */
export function matchesTerm(text: string, term: string): boolean {
  const t = term.trim();
  if (!t) return false;
  return new RegExp(`(?<![a-z0-9])${escapeRegExp(t)}(?![a-z0-9])`, "i").test(text);
}

export function filterJobs(jobs: Job[], config: Config, now: Date = new Date()): Job[] {
  const maxAgeMs = config.maxAgeDays * 24 * 60 * 60 * 1000;

  return jobs.filter((job) => {
    if (config.remoteOnly && !job.remote) return false;

    if (config.maxAgeDays > 0 && job.publishedAt) {
      const published = Date.parse(job.publishedAt);
      if (!Number.isNaN(published) && now.getTime() - published > maxAgeMs) return false;
    }

    const haystack = [job.title, ...job.tags].join("\n");
    if (config.excludeKeywords.some((kw) => matchesTerm(job.title, kw) || matchesTerm(haystack, kw))) {
      return false;
    }
    if (config.keywords.length > 0 && !config.keywords.some((kw) => matchesTerm(haystack, kw))) {
      return false;
    }
    return true;
  });
}

/** Newest first; jobs without a date go last. */
export function sortNewestFirst(jobs: Job[]): Job[] {
  const ts = (j: Job) => (j.publishedAt ? Date.parse(j.publishedAt) || 0 : 0);
  return [...jobs].sort((a, b) => ts(b) - ts(a));
}
