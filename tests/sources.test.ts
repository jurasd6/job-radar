import { describe, expect, it } from "vitest";
import { parseJustJoin } from "../src/sources/justjoinit";
import { parseNoFluff } from "../src/sources/nofluffjobs";
import { parseRemoteOk } from "../src/sources/remoteok";
import { parseWwr } from "../src/sources/weworkremotely";

describe("parseRemoteOk", () => {
  const payload = [
    { last_updated: 1, legal: "API Terms of Service" },
    {
      id: "42",
      position: "Backend Engineer",
      company: "Acme",
      location: "",
      tags: ["node", "typescript"],
      url: "https://remoteok.com/remote-jobs/42",
      date: "2026-11-27T13:32:52+00:00",
      salary_min: 80000,
      salary_max: 120000,
    },
  ];

  it("skips the legal notice and maps offers", () => {
    const jobs = parseRemoteOk(payload);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      id: "remoteok:42",
      title: "Backend Engineer",
      company: "Acme",
      location: "Remote",
      remote: true,
      salary: "$80,000–$120,000 / year",
    });
  });

  it("returns an empty list for unexpected payloads", () => {
    expect(parseRemoteOk({ error: "nope" })).toEqual([]);
  });
});

describe("parseWwr", () => {
  const rss = `<?xml version="1.0"?>
    <rss version="2.0"><channel>
      <item>
        <title>Terac: Offensive Engineer: Build RL Environments</title>
        <region>USA Only</region>
        <category>Full-Stack Programming</category>
        <guid>https://weworkremotely.com/remote-jobs/terac-1</guid>
        <link>https://weworkremotely.com/remote-jobs/terac-1</link>
        <pubDate>Fri, 27 Nov 2026 10:00:00 +0000</pubDate>
      </item>
    </channel></rss>`;

  it("splits company from title on the first colon only", () => {
    const [job] = parseWwr(rss);
    expect(job).toMatchObject({
      company: "Terac",
      title: "Offensive Engineer: Build RL Environments",
      location: "USA Only",
      tags: ["Full-Stack Programming"],
      publishedAt: "2026-11-27T10:00:00.000Z",
    });
  });

  it("handles a feed with a single item and an empty feed", () => {
    expect(parseWwr(rss)).toHaveLength(1);
    expect(parseWwr(`<rss><channel></channel></rss>`)).toEqual([]);
  });
});

describe("parseJustJoin", () => {
  const offer = {
    guid: "abc",
    slug: "acme-dev-warsaw",
    title: "Frontend Developer",
    workplaceType: "hybrid",
    experienceLevel: "mid",
    category: { key: "js" },
    city: "Warszawa",
    companyName: "Acme",
    publishedAt: "2026-11-28T10:00:00.000Z",
    employmentTypes: [
      { from: null, to: null, currency: "EUR", type: "b2b" },
      { from: 15000, to: 20000, currency: "PLN", type: "b2b" },
    ],
    requiredSkills: [{ name: "React" }],
  };

  it("maps an offer and prefers a PLN salary range", () => {
    const [job] = parseJustJoin({ data: [offer] });
    expect(job).toMatchObject({
      id: "justjoinit:abc",
      url: "https://justjoin.it/job-offer/acme-dev-warsaw",
      location: "Warszawa · hybrid",
      remote: false,
      salary: "15,000–20,000 PLN (b2b)",
      tags: ["js", "mid", "React"],
    });
  });

  it("marks remote offers", () => {
    const [job] = parseJustJoin({ data: [{ ...offer, workplaceType: "remote" }] });
    expect(job).toMatchObject({ remote: true, location: "Remote" });
  });
});

describe("parseNoFluff", () => {
  const posting = (url: string) => ({
    id: url,
    reference: "REF1",
    name: "Braver IT",
    title: "Node.js Engineer",
    url,
    posted: 1795792443057,
    category: "backend",
    seniority: ["Mid"],
    fullyRemote: true,
    location: { places: [{ city: "Remote" }, { city: "Łódź" }] },
    salary: { from: 20000, to: 30000, type: "b2b", currency: "PLN" },
    tiles: { values: [{ type: "requirement", value: "Node.js" }, { type: "category", value: "backend" }] },
  });

  it("collapses per-location duplicates that share a reference", () => {
    const jobs = parseNoFluff({ postings: [posting("a-remote"), posting("a-lodz"), posting("a-opole")] });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.id).toBe("nofluffjobs:REF1");
  });

  it("maps fields, salary and requirement tags", () => {
    const [job] = parseNoFluff({ postings: [posting("a-remote")] });
    expect(job).toMatchObject({
      company: "Braver IT",
      url: "https://nofluffjobs.com/pl/job/a-remote",
      remote: true,
      location: "Łódź",
      salary: "20,000–30,000 PLN (b2b)",
      tags: ["backend", "Mid", "Node.js"],
    });
    expect(job!.publishedAt).toBe(new Date(1795792443057).toISOString());
  });
});
