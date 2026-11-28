import { fetchJson } from "../http";
import type { Job, Source } from "../types";

/** Unofficial search endpoint used by the nofluffjobs.com website. */
const API_URL =
  "https://nofluffjobs.com/api/search/posting?salaryCurrency=PLN&salaryPeriod=month&region=pl&language=pl-PL";
const MAX_QUERIES = 5;

interface NfjPlace {
  city?: string;
}

interface NfjPosting {
  id: string;
  reference?: string;
  name?: string;
  title: string;
  url: string;
  posted?: number;
  category?: string;
  seniority?: string[];
  fullyRemote?: boolean;
  location?: { places?: NfjPlace[]; fullyRemote?: boolean; type?: string };
  salary?: { from?: number; to?: number; type?: string; currency?: string };
  tiles?: { values?: { value: string; type: string }[] };
}

interface NfjResponse {
  postings?: NfjPosting[];
}

export function parseNoFluff(data: unknown): Job[] {
  const postings = (data as NfjResponse | undefined)?.postings;
  if (!Array.isArray(postings)) return [];
  // NFJ lists one offer once per location variant (e.g. 17 voivodeships); `reference` is shared by all of them.
  const unique = new Map<string, NfjPosting>();
  for (const p of postings) {
    const key = p.reference ?? p.id;
    if (!unique.has(key)) unique.set(key, p);
  }
  return [...unique.entries()].map(([key, p]): Job => {
    const remote = Boolean(p.fullyRemote || p.location?.fullyRemote || p.location?.type === "remote");
    const cities = (p.location?.places ?? [])
      .map((place) => place.city)
      .filter((c): c is string => Boolean(c) && c !== "Remote");
    const location = remote && cities.length === 0 ? "Remote" : cities.slice(0, 3).join(", ") || "Poland";
    const { from, to, currency, type } = p.salary ?? {};
    const salary =
      from && to
        ? `${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")} ${[currency, type && `(${type})`].filter(Boolean).join(" ")}`.trim()
        : undefined;
    const requirements = (p.tiles?.values ?? []).filter((t) => t.type === "requirement").map((t) => t.value);
    return {
      id: `nofluffjobs:${key}`,
      source: "nofluffjobs",
      title: p.title,
      company: p.name ?? "Unknown",
      location,
      remote,
      url: `https://nofluffjobs.com/pl/job/${p.url}`,
      salary,
      tags: [p.category, ...(p.seniority ?? []), ...requirements].filter((t): t is string => Boolean(t)),
      publishedAt: p.posted ? new Date(p.posted).toISOString() : undefined,
    };
  });
}

export const noFluffJobs: Source = {
  name: "nofluffjobs",
  label: "No Fluff Jobs",
  /** One search per keyword (the API does server-side matching); an empty list means "everything". */
  async fetchJobs({ keywords }) {
    const queries = keywords.length > 0 ? keywords.slice(0, MAX_QUERIES) : [""];
    const results = await Promise.allSettled(
      queries.map((rawSearch) =>
        fetchJson<unknown>(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawSearch, page: 1 }),
        }),
      ),
    );
    const byId = new Map<string, Job>();
    let failures = 0;
    for (const result of results) {
      if (result.status === "rejected") {
        failures++;
        continue;
      }
      for (const job of parseNoFluff(result.value)) byId.set(job.id, job);
    }
    if (failures === queries.length) throw new Error("all No Fluff Jobs queries failed");
    return [...byId.values()];
  },
};
