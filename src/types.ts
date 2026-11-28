export interface Job {
  /** Globally unique id: `<source>:<native id>`. */
  id: string;
  source: SourceName;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  url: string;
  salary?: string;
  tags: string[];
  /** ISO 8601 timestamp, when the board provides one. */
  publishedAt?: string;
}

export const SOURCE_NAMES = ["remoteok", "weworkremotely", "justjoinit", "nofluffjobs"] as const;
export type SourceName = (typeof SOURCE_NAMES)[number];

export interface SourceContext {
  keywords: string[];
}

export interface Source {
  name: SourceName;
  /** Human readable name used in notifications. */
  label: string;
  fetchJobs(ctx: SourceContext): Promise<Job[]>;
}

export interface Config {
  keywords: string[];
  excludeKeywords: string[];
  remoteOnly: boolean;
  maxAgeDays: number;
  maxNotificationsPerRun: number;
  sources: Record<SourceName, boolean>;
}
