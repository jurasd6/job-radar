import { fetchJson } from "../http";
import type { Job, Source } from "../types";

const API_URL = "https://remoteok.com/api";

interface RemoteOkItem {
  id?: string | number;
  slug?: string;
  position?: string;
  company?: string;
  location?: string;
  tags?: string[];
  url?: string;
  date?: string;
  salary_min?: number;
  salary_max?: number;
}

function formatSalary(min?: number, max?: number): string | undefined {
  if (!min && !max) return undefined;
  if (min && max) return `$${min.toLocaleString("en-US")}–$${max.toLocaleString("en-US")} / year`;
  return `$${(min ?? max)!.toLocaleString("en-US")} / year`;
}

/** The first array element is a legal notice without an `id`, so it is skipped. */
export function parseRemoteOk(data: unknown): Job[] {
  if (!Array.isArray(data)) return [];
  const jobs: Job[] = [];
  for (const item of data as RemoteOkItem[]) {
    if (!item || item.id === undefined || !item.position || !item.url) continue;
    jobs.push({
      id: `remoteok:${item.id}`,
      source: "remoteok",
      title: item.position,
      company: item.company ?? "Unknown",
      location: item.location?.trim() || "Remote",
      remote: true,
      url: item.url,
      salary: formatSalary(item.salary_min, item.salary_max),
      tags: item.tags ?? [],
      publishedAt: item.date,
    });
  }
  return jobs;
}

export const remoteOk: Source = {
  name: "remoteok",
  label: "Remote OK",
  async fetchJobs() {
    return parseRemoteOk(await fetchJson<unknown>(API_URL));
  },
};
