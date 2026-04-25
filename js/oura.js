// Minimal Oura Cloud API v2 client.
// NOTE: Oura's API does not advertise CORS for browsers. Calls from a static page
// may be blocked depending on your environment. We handle the failure gracefully
// and offer a paste-JSON fallback in the UI.

const BASE = "https://api.ouraring.com/v2/usercollection";

async function get(path, token, params = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    throw new Error(`Oura ${r.status}: ${text || r.statusText}`);
  }
  return r.json();
}

export async function fetchOuraToday(token) {
  const today = new Date().toISOString().slice(0, 10);
  // Use a small range so we always get the latest doc
  const params = { start_date: addDays(today, -2), end_date: today };
  const [readiness, sleep, hr] = await Promise.all([
    get("/daily_readiness", token, params).catch(() => ({ data: [] })),
    get("/daily_sleep",     token, params).catch(() => ({ data: [] })),
    get("/daily_activity",  token, params).catch(() => ({ data: [] })),
  ]);
  const last = (arr) => (arr.data && arr.data.length ? arr.data[arr.data.length - 1] : null);
  const rd = last(readiness);
  const sl = last(sleep);
  return {
    date: today,
    readiness: rd?.score ?? null,
    rhr: rd?.contributors?.resting_heart_rate ?? null, // contributor (0-100), not bpm
    rhrBpm: pickRhrBpm(rd) ?? null,
    hrv: pickHrvMs(rd) ?? null,
    sleep: sl?.score ?? null,
    raw: { readiness: rd, sleep: sl },
  };
}

function pickRhrBpm(rd) {
  // The contributor score isn't bpm. Some accounts surface bpm via the readiness
  // payload's "lowest_resting_heart_rate" or similar. Best-effort extraction.
  if (!rd) return null;
  return rd.lowest_resting_heart_rate
    ?? rd.resting_heart_rate
    ?? null;
}

function pickHrvMs(rd) {
  if (!rd) return null;
  return rd.average_hrv ?? null;
}

function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
