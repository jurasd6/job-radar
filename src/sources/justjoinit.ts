import { fetchJson } from "../http";
import type { Job, Source } from "../types";

/** Unofficial endpoint used by the justjoin.it website. It returns 10 offers per page, newest first. */
const API_URL = "https://justjoin.it/api/candidate-api/offers";
const MAX_PAGES = 5;

interface JjitEmploymentType {
  from: number | null;
  to: number | null;
  currency: string;
  type: string;
}

interface JjitOffer {
  guid: string;
  slug: string;
  title: string;
  workplaceType?: string;
  experienceLevel?: string;
  category?: { key?: string };
  city?: string;
  companyName?: string;
  publishedAt?: string;
  employmentTypes?: JjitEmploymentType[];
  requiredSkills?: { name: string }[];
}

interface JjitResponse {
  data?: JjitOffer[];
}

function formatSalary(types: JjitEmploymentType[] = []): string | undefined {
  const withPay = types.filter((t) => t.from && t.to);
  const best = withPay.find((t) => t.currency === "PLN") ?? withPay[0];
  if (!best) return undefined;
  return `${best.from!.toLocaleString("en-US")}–${best.to!.toLocaleString("en-US")} ${best.currency} (${best.type})`;
}

export function parseJustJoin(data: unknown): Job[] {
  const offers = (data as JjitResponse | undefined)?.data;
  if (!Array.isArray(offers)) return [];
  return offers.map((o): Job => {
    const remote = o.workplaceType === "remote";
    const location = remote ? "Remote" : [o.city, o.workplaceType].filter(Boolean).join(" · ") || "Poland";
    return {
      id: `justjoinit:${o.guid}`,
      source: "justjoinit",
      title: o.title,
      company: o.companyName ?? "Unknown",
      location,
      remote,
      url: `https://justjoin.it/job-offer/${o.slug}`,
      salary: formatSalary(o.employmentTypes),
      tags: [o.category?.key, o.experienceLevel, ...(o.requiredSkills ?? []).map((s) => s.name)].filter(
        (t): t is string => Boolean(t),
      ),
      publishedAt: o.publishedAt,
    };
  });
}

export const justJoinIt: Source = {
  name: "justjoinit",
  label: "Just Join IT",
  async fetchJobs() {
    const jobs: Job[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const data = await fetchJson<unknown>(`${API_URL}?page=${page}&perPage=10`);
      const pageJobs = parseJustJoin(data);
      if (pageJobs.length === 0) break;
      jobs.push(...pageJobs);
    }
    return jobs;
  },
};
