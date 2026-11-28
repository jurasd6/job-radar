import { XMLParser } from "fast-xml-parser";
import { fetchText } from "../http";
import type { Job, Source } from "../types";

const FEEDS = [
  "https://weworkremotely.com/categories/remote-programming-jobs.rss",
  "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss",
  "https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss",
  "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss",
];

interface RssItem {
  title?: string;
  link?: string;
  guid?: string | { "#text"?: string };
  pubDate?: string;
  region?: string;
  category?: string | string[];
}

const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false });

/** WWR titles look like "Company: Position"; only the first colon separates them. */
function splitTitle(raw: string): { company: string; title: string } {
  const idx = raw.indexOf(": ");
  if (idx === -1) return { company: "Unknown", title: raw };
  return { company: raw.slice(0, idx), title: raw.slice(idx + 2) };
}

export function parseWwr(xml: string): Job[] {
  const parsed = parser.parse(xml) as { rss?: { channel?: { item?: RssItem | RssItem[] } } };
  const raw = parsed.rss?.channel?.item;
  const items = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];

  const jobs: Job[] = [];
  for (const item of items) {
    if (!item.title || !item.link) continue;
    const { company, title } = splitTitle(item.title);
    const guid = typeof item.guid === "string" ? item.guid : item.guid?.["#text"];
    const published = item.pubDate ? new Date(item.pubDate) : undefined;
    jobs.push({
      id: `weworkremotely:${guid ?? item.link}`,
      source: "weworkremotely",
      title,
      company,
      location: item.region || "Remote",
      remote: true,
      url: item.link,
      tags: item.category === undefined ? [] : [item.category].flat(),
      publishedAt: published && !Number.isNaN(published.getTime()) ? published.toISOString() : undefined,
    });
  }
  return jobs;
}

export const weWorkRemotely: Source = {
  name: "weworkremotely",
  label: "We Work Remotely",
  async fetchJobs() {
    const results = await Promise.allSettled(FEEDS.map((url) => fetchText(url)));
    const byId = new Map<string, Job>();
    let failures = 0;
    for (const result of results) {
      if (result.status === "rejected") {
        failures++;
        continue;
      }
      for (const job of parseWwr(result.value)) byId.set(job.id, job);
    }
    if (failures === FEEDS.length) throw new Error("all We Work Remotely feeds failed");
    return [...byId.values()];
  },
};
