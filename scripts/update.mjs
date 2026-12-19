import { mkdir, writeFile } from "node:fs/promises";

const UA = "mytv-bangumi-cache/1.0 (+https://github.com/PlanetEditorX/mytv-bangumi-cache)";
const BROADCAST = /^R\/(.+)\/P(\d+)D$/;
const API = "https://api.bgm.tv";
const RANK_TOTAL = 200;
const RANK_PAGE = 50;
const YEAR_FIRST = 2015;
const YEAR_PAGE = 20;
const YEAR_PAGES = 3;
const YEAR_SCORE_PAGES = 8;
const YEAR_SCORE_MIN_VOTES = 100;

async function fetchWithRetry(url, init = {}, retries = 3) {
  let lastError;
  for (let i = 0; i < retries; i += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: { "User-Agent": UA, Accept: "application/json", ...(init.headers || {}) },
      });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
    }
  }
  throw lastError;
}

async function fetchText(url) {
  return fetchWithRetry(url);
}

async function fetchJson(url, init) {
  return JSON.parse(await fetchWithRetry(url, init));
}

async function fetchCalendar() {
  return fetchText(`${API}/calendar`);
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

async function fetchRank() {
  const items = [];
  for (let offset = 0; offset < RANK_TOTAL; offset += RANK_PAGE) {
    const data = await fetchJson(`${API}/v0/subjects?type=2&sort=rank&limit=${RANK_PAGE}&offset=${offset}`);
    const page = Array.isArray(data?.data) ? data.data : [];
    items.push(...page);
    if (page.length < RANK_PAGE) break;
  }
  return items;
}

function searchPayload(from, to, sort) {
  return JSON.stringify({
    keyword: "",
    sort,
    filter: {
      type: [2],
      air_date: from ? [`>=${from}`, `<${to}`] : [`<${to}`],
      nsfw: false,
    },
  });
}

async function fetchYear(from, to, sort) {
  const pages = sort === "score" ? YEAR_SCORE_PAGES : YEAR_PAGES;
  const items = [];
  for (let page = 0; page < pages; page += 1) {
    const data = await fetchJson(`${API}/v0/search/subjects?limit=${YEAR_PAGE}&offset=${page * YEAR_PAGE}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: searchPayload(from, to, sort),
    });
    const batch = Array.isArray(data?.data) ? data.data : [];
    items.push(...batch);
    if (batch.length < YEAR_PAGE) break;
    if (sort === "score" && items.filter((item) => (item.rating?.total || 0) >= YEAR_SCORE_MIN_VOTES).length >= 60) {
      break;
    }
  }
  if (sort !== "score") return items;
  // 评分榜排除「1 人打 10 分」的冷门条目，只保留有一定投票量的。
  return items.filter((item) => (item.rating?.total || 0) >= YEAR_SCORE_MIN_VOTES).slice(0, 60);
}

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value)}\n`);
  console.log(`${path} items=${Array.isArray(value) ? value.length : Object.keys(value).length}`);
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
await writeJson("data/calendar.json", calendar);
await writeJson("data/broadcast-rules.json", rules);

const rank = await fetchRank();
await writeJson("data/rank.json", rank);

const currentYear = now.getFullYear();
for (let year = YEAR_FIRST; year <= currentYear; year += 1) {
  const from = `${String(year).padStart(4, "0")}-01-01`;
  const to = `${String(year + 1).padStart(4, "0")}-01-01`;
  await writeJson(`data/year-${year}-heat.json`, await fetchYear(from, to, "heat"));
  await writeJson(`data/year-${year}-score.json`, await fetchYear(from, to, "score"));
}

const before = `${String(YEAR_FIRST + 3).padStart(4, "0")}-01-01`;
await writeJson(`data/before-${YEAR_FIRST + 3}-heat.json`, await fetchYear("", before, "heat"));
await writeJson(`data/before-${YEAR_FIRST + 3}-score.json`, await fetchYear("", before, "score"));

console.log(`done rank=${rank.length} years=${currentYear - YEAR_FIRST + 1}`);
