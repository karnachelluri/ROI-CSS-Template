const KEY = "tk10k.v1";

const defaultState = () => ({
  profile: {
    name: "",
    age: null,
    rhrBase: null,
    goalPace: "9:30",
    raceDate: "2026-06-21",
    longDay: 6,    // Saturday
    qualityDay: 3, // Wednesday
  },
  oura: { token: "", lastPullISO: null },
  runs: [],          // {id, date, type, distance, duration, hr, cadence, rpe, notes}
  metrics: {},       // dateISO -> {rhr, hrv, sleep, readiness, vo2max, source}
  planOverrides: {}, // dateISO -> {done?:bool, skipped?:bool}
  imported: { healthCount: 0, lastFile: null },
});

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed,
      profile: { ...defaultState().profile, ...(parsed.profile || {}) },
      oura: { ...defaultState().oura, ...(parsed.oura || {}) },
    };
  } catch {
    return defaultState();
  }
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function getState() { return state; }

export function setProfile(patch) {
  state.profile = { ...state.profile, ...patch };
  save();
}

export function setOura(patch) {
  state.oura = { ...state.oura, ...patch };
  save();
}

export function addRun(run) {
  const id = crypto.randomUUID();
  state.runs.push({ id, ...run });
  state.runs.sort((a, b) => a.date.localeCompare(b.date));
  save();
  return id;
}

export function deleteRun(id) {
  state.runs = state.runs.filter(r => r.id !== id);
  save();
}

export function setMetrics(dateISO, patch) {
  state.metrics[dateISO] = { ...(state.metrics[dateISO] || {}), ...patch };
  save();
}

export function setOverride(dateISO, patch) {
  state.planOverrides[dateISO] = { ...(state.planOverrides[dateISO] || {}), ...patch };
  save();
}

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}

export function importJSON(json) {
  const parsed = JSON.parse(json);
  state = { ...defaultState(), ...parsed };
  save();
}

export function wipe() {
  state = defaultState();
  save();
}
