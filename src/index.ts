import { parseArgs } from "node:util";
import { loadConfig } from "./config";
import { sendJobs, sendText } from "./discord";
import { filterJobs, sortNewestFirst } from "./filter";
import { ALL_SOURCES } from "./sources";
import { SeenStore } from "./store";
import type { Job, SourceName } from "./types";

const STATE_RETENTION_DAYS = 60;

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      config: { type: "string", default: "config.json" },
      state: { type: "string", default: "data/seen.json" },
      "dry-run": { type: "boolean", default: false },
    },
  });

  const config = await loadConfig(values.config!);
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim();
  const dryRun = values["dry-run"] || !webhookUrl;
  if (!values["dry-run"] && !webhookUrl) {
    console.warn("DISCORD_WEBHOOK_URL is not set – running in dry-run mode (nothing is sent or saved).");
  }

  // 1. Fetch from every enabled source; one failing board must not break the others.
  const enabled = (Object.keys(config.sources) as SourceName[]).filter((name) => config.sources[name]);
  const results = await Promise.allSettled(
    enabled.map((name) => ALL_SOURCES[name].fetchJobs({ keywords: config.keywords })),
  );

  const fetched: Job[] = [];
  let failed = 0;
  results.forEach((result, i) => {
    const name = enabled[i]!;
    if (result.status === "fulfilled") {
      console.log(`✓ ${name}: ${result.value.length} offers`);
      fetched.push(...result.value);
    } else {
      failed++;
      console.error(`✗ ${name}: ${result.reason instanceof Error ? result.reason.message : result.reason}`);
    }
  });
  if (enabled.length > 0 && failed === enabled.length) {
    console.error("All sources failed.");
    return 1;
  }

  // 2. Keep only offers that match the config, then drop the ones already reported.
  const matching = filterJobs(fetched, config);
  const store = await SeenStore.load(values.state!);
  const fresh = sortNewestFirst(matching.filter((job) => !store.has(job.id)));
  console.log(`${fetched.length} fetched → ${matching.length} match filters → ${fresh.length} new`);

  // 3. First run: remember everything instead of flooding the channel with old offers.
  if (store.isNew && !dryRun) {
    fresh.forEach((job) => store.add(job.id));
    await store.save();
    await sendText(
      webhookUrl!,
      `✅ Job Radar is up. Tracking ${fresh.length} current offers — you'll be pinged only about new ones from now on.`,
    );
    console.log(`First run: seeded ${fresh.length} offers without notifying.`);
    return 0;
  }

  // 4. Notify. Anything above the per-run cap stays unseen and goes out on the next run.
  const toSend = fresh.slice(0, config.maxNotificationsPerRun || undefined);
  if (dryRun) {
    for (const job of toSend) console.log(`• [${job.source}] ${job.title} @ ${job.company} (${job.location}) ${job.url}`);
    return 0;
  }
  if (toSend.length > 0) await sendJobs(webhookUrl!, toSend);
  toSend.forEach((job) => store.add(job.id));
  const pruned = store.prune(STATE_RETENTION_DAYS);
  await store.save();
  console.log(`Sent ${toSend.length} notifications (${fresh.length - toSend.length} deferred, ${pruned} pruned).`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
