import { mkdir, writeFile } from "node:fs/promises";

const UA = "mytv-bangumi-cache/1.0 (+https://github.com/PlanetEditorX/mytv-bangumi-cache)";
const BROADCAST = /^R\/(.+)\/P(\d+)D$/;

async function fetchText(url, retries = 3) {
  let lastError;
  for (let i = 0; i < retries; i += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": UA } });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
    }
  }
  throw lastError;
}

async function fetchCalendar() {
  return fetchText("https://api.bgm.tv/calendar");
}

async function fetchMonth(year, month) {
  const path = `${String(year).padStart(4, "0")}/${String(month).padStart(2, "0")}.json`;
  const urls = [
    `https://cdn.jsdelivr.net/gh/bangumi-data/bangumi-data@master/data/items/${path}`,
    `https://raw.githubusercontent.com/bangumi-data/bangumi-data/master/data/items/${path}`,
  ];
  for (const url of urls) {
    try {
      return JSON.parse(await fetchText(url));
    } catch {
      // try next mirror
    }
  }
  return [];
}

function parseRules(items) {
  const out = {};
  for (const item of items) {
    const broadcast = String(item.broadcast || "").trim();
    const match = BROADCAST.exec(broadcast);
    if (!match) continue;
    const site = (item.sites || []).find((entry) => entry.site === "bangumi");
    const id = Number.parseInt(site?.id, 10);
    const start = Date.parse(match[1]);
    const days = Number.parseInt(match[2], 10);
    if (!id || Number.isNaN(start) || !(days >= 1 && days <= 60)) continue;
    out[id] = { startMillis: start, days };
  }
  return out;
}

const calendar = JSON.parse(await fetchCalendar());
const now = new Date();
const rules = {};
for (let offset = -1; offset <= 2; offset += 1) {
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const items = await fetchMonth(month.getFullYear(), month.getMonth() + 1);
  Object.assign(rules, parseRules(items));
}

await mkdir("data", { recursive: true });
await writeFile("data/calendar.json", `${JSON.stringify(calendar)}\n`);
await writeFile("data/broadcast-rules.json", `${JSON.stringify(rules)}\n`);
console.log(`calendar days=${calendar.length} rules=${Object.keys(rules).length}`);
