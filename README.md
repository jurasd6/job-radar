# Job Radar

[![CI](https://github.com/YOUR_USERNAME/job-radar/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR_USERNAME/job-radar/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A small, serverless job alert bot. It scans several job boards every 30 minutes, filters offers by your keywords, and posts **only the new ones** to a Discord channel. It runs entirely on GitHub Actions — no server, no database, no cost.

<!-- TODO: add a screenshot of the Discord notifications here -->

## Features

- **4 sources**: [Remote OK](https://remoteok.com), [We Work Remotely](https://weworkremotely.com) (RSS), [Just Join IT](https://justjoin.it), [No Fluff Jobs](https://nofluffjobs.com)
- **Smart filtering**: whole-word keyword matching (`java` ≠ `javascript`), exclusions, remote-only mode, max offer age
- **No duplicates**: remembers reported offers; collapses the same offer listed once per location (No Fluff Jobs lists one posting up to 17×)
- **No first-run flood**: the first run just seeds the state and sends a single "I'm up" message
- **Resilient**: one failing board never breaks the others; HTTP retries with exponential backoff; Discord rate limits (429) are honoured
- **Zero infrastructure**: state is a tiny JSON file kept on a dedicated `state` branch, so `main` keeps a clean history

## Quick start

```bash
git clone https://github.com/YOUR_USERNAME/job-radar.git
cd job-radar
npm install

npm run dry-run   # prints matching offers to the console, sends nothing
```

Edit [`config.json`](config.json) to match what you are looking for:

| Option                   | Description                                                            |
| ------------------------ | ---------------------------------------------------------------------- |
| `keywords`               | Offer must contain at least one in its title or tags (empty = any)     |
| `excludeKeywords`        | Offers containing any of these are dropped (e.g. `senior`, `lead`)     |
| `remoteOnly`             | Skip offers that are not fully remote                                  |
| `maxAgeDays`             | Ignore offers published longer ago than this (`0` = no limit)          |
| `maxNotificationsPerRun` | Cap per run; the rest is delivered on the next run                     |
| `sources`                | Toggle `remoteok`, `weworkremotely`, `justjoinit`, `nofluffjobs`       |

## Deploy on GitHub Actions

1. **Create a Discord webhook**: channel settings → Integrations → Webhooks → New Webhook → copy the URL.
2. **Push this repo** to GitHub.
3. Add the URL as a repository secret: *Settings → Secrets and variables → Actions → New repository secret* named `DISCORD_WEBHOOK_URL`.
4. Open the *Actions* tab → **Scan job boards** → *Run workflow*. After that it runs every 30 minutes on its own.

To test locally with a real webhook:

```bash
# PowerShell
$env:DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/..."; npm start
```

## How it works

```
 sources (4 boards, fetched in parallel)
        │  Job[]   – one normalised shape for every board
        ▼
 filter (keywords / excludes / remote / age)
        │
        ▼
 SeenStore (data/seen.json) ──► drop already-reported offers
        │
        ▼
 Discord webhook (embeds, ≤10 per message)  ──►  update seen state
```

```
src/
  index.ts          entry point / orchestration
  config.ts         config validation and defaults
  filter.ts         matching and sorting
  store.ts          persisted "seen" set with pruning
  discord.ts        embed building, batching, rate-limit handling
  http.ts           fetch with timeout + retries
  sources/          one module per board: pure parser + thin network layer
tests/              parsers, filter, store, config, embeds (no network needed)
```

Adding a board means implementing a single `Source` (`fetchJobs(): Promise<Job[]>`) and registering it in `src/sources/index.ts`.

## Development

```bash
npm test            # vitest, fully offline
npm run typecheck   # tsc --noEmit (strict)
```

## Notes and limitations

- Just Join IT and No Fluff Jobs are read through the **unofficial endpoints their own websites use**. They have no stability guarantee and may change or start blocking automated clients; the other sources keep working if that happens. Please keep the polling interval reasonable and respect each site's terms.
- Remote OK's API terms require linking back to the source and mentioning Remote OK — every notification links straight to the original listing and is labelled "via Remote OK".
- This is a personal notification tool, not a data aggregator; it stores only offer ids and timestamps.

## License

[MIT](LICENSE)
