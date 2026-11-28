import { USER_AGENT } from "./http";
import type { Job } from "./types";

export interface DiscordEmbed {
  title: string;
  url?: string;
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
    // Offer data comes from third parties: only ever link to http(s) URLs.
    url: isHttpUrl(job.url) ? job.url : undefined,
    description: truncate(lines.join("\n"), 4096),
    color: SOURCE_COLORS[job.source],
    footer: { text: `via ${SOURCE_LABELS[job.source]}` },
    timestamp: published && !Number.isNaN(published.getTime()) ? published.toISOString() : undefined,
  };
}

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

/** Refuses to POST anywhere except a real Discord webhook, so a typo in the secret can't leak data elsewhere. */
export function isDiscordWebhookUrl(value: string): boolean {
  try {
    const { protocol, hostname, pathname } = new URL(value);
    return (
      protocol === "https:" &&
      ["discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"].includes(hostname) &&
      pathname.startsWith("/api/webhooks/")
    );
  } catch {
    return false;
  }
}

/** Never let offer text (e.g. "@everyone" in a title) ping anybody. */
const NO_MENTIONS = { parse: [] as string[] };

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function post(webhookUrl: string, body: object, attempt = 0): Promise<void> {
  if (!isDiscordWebhookUrl(webhookUrl)) {
    throw new Error("DISCORD_WEBHOOK_URL is not a valid https://discord.com/api/webhooks/... URL");
  }
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({ ...body, allowed_mentions: NO_MENTIONS }),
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
