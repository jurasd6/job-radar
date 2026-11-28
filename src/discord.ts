import { USER_AGENT } from "./http";
import type { Job } from "./types";

export interface DiscordEmbed {
  title: string;
  url: string;
  description: string;
  color: number;
  footer: { text: string };
  timestamp?: string;
}

const SOURCE_LABELS: Record<Job["source"], string> = {
  remoteok: "Remote OK",
  weworkremotely: "We Work Remotely",
  justjoinit: "Just Join IT",
  nofluffjobs: "No Fluff Jobs",
};

const SOURCE_COLORS: Record<Job["source"], number> = {
  remoteok: 0xff4742,
  weworkremotely: 0x2ec27e,
  justjoinit: 0xff4081,
  nofluffjobs: 0x5865f2,
};

/** Discord limits: 10 embeds per message, 256 chars per title, 4096 per description. */
export const MAX_EMBEDS_PER_MESSAGE = 10;
const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export function buildEmbed(job: Job): DiscordEmbed {
  const lines = [`**${job.company}** · ${job.location}`];
  if (job.salary) lines.push(`💰 ${job.salary}`);
  const tags = job.tags.slice(0, 6).map((t) => `\`${t}\``);
  if (tags.length > 0) lines.push(tags.join(" "));

  const published = job.publishedAt ? new Date(job.publishedAt) : undefined;
  return {
    title: truncate(job.title, 256),
    url: job.url,
    description: truncate(lines.join("\n"), 4096),
    color: SOURCE_COLORS[job.source],
    footer: { text: `via ${SOURCE_LABELS[job.source]}` },
    timestamp: published && !Number.isNaN(published.getTime()) ? published.toISOString() : undefined,
  };
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function post(webhookUrl: string, body: unknown, attempt = 0): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 429 && attempt < 3) {
    const { retry_after } = (await res.json().catch(() => ({}))) as { retry_after?: number };
    await new Promise((resolve) => setTimeout(resolve, Math.ceil((retry_after ?? 1) * 1000)));
    return post(webhookUrl, body, attempt + 1);
  }
  if (!res.ok) throw new Error(`Discord webhook failed: HTTP ${res.status} ${await res.text()}`);
}

export async function sendText(webhookUrl: string, content: string): Promise<void> {
  await post(webhookUrl, { username: "Job Radar", content });
}

export async function sendJobs(webhookUrl: string, jobs: Job[]): Promise<void> {
  for (const batch of chunk(jobs, MAX_EMBEDS_PER_MESSAGE)) {
    await post(webhookUrl, { username: "Job Radar", embeds: batch.map(buildEmbed) });
  }
}
