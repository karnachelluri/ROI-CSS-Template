import {
  getState, save, setProfile, setOura, addRun, deleteRun, setMetrics, setOverride,
  exportJSON, importJSON, wipe,
} from "./storage.js";
import { buildPlan, planForDate, planForWeek, weekIdxForDate, toICS } from "./plan.js";
import { fetchOuraToday } from "./oura.js";
import { parseHealthFile } from "./health.js";
import { lineChart, barChart } from "./charts.js";

// --------- helpers
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const todayISO = () => new Date().toISOString().slice(0, 10);

function paceToSec(p) {
  if (!p) return null;
  const m = String(p).match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}
function secToPace(s) {
  if (s == null || !isFinite(s)) return "—";
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}
function paceFor(run) {
  if (!run.distance || !run.duration) return null;
  return (run.duration * 60) / run.distance; // sec/mi
}
function fmtDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function daysBetween(aISO, bISO) {
  return Math.round((new Date(bISO) - new Date(aISO)) / 86400000);
}
function isoOfWeekStart(iso) {
  // Monday-start
  const d = new Date(iso + "T00:00:00");
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}
function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

// --------- state-derived plan
function currentPlan() {
  const s = getState();
  return buildPlan({
    raceDate: s.profile.raceDate,
    longDay: Number(s.profile.longDay) || 6,
    qualityDay: Number(s.profile.qualityDay) || 3,
    weeks: 8,
  });
}

// --------- tabs
function initTabs() {
  $$("#tabs button").forEach(b => {
    b.addEventListener("click", () => activate(b.dataset.tab));
  });
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-go]");
    if (a) { e.preventDefault(); activate(a.dataset.go); }
  });
}
function activate(tab) {
  $$("#tabs button").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  $$(".tab").forEach(t => t.classList.toggle("active", t.id === `tab-${tab}`));
  if (tab === "insights") renderInsights();
  if (tab === "plan") renderPlan();
  if (tab === "today") renderToday();
  if (tab === "log") renderLog();
  if (tab === "settings") renderSettings();
}

// --------- TODAY
function renderToday() {
  const s = getState();
  const plan = currentPlan();
  const today = todayISO();
  const entry = planForDate(plan, today) || nearestEntry(plan, today);

  $("#today-date").textContent = entry ? `${entry.weekLabel} · ${fmtDate(entry.dateISO)}` : fmtDate(today);
  const session = entry?.session;
  const override = s.planOverrides[entry?.dateISO || today] || {};

  $("#today-title").textContent = session
    ? (override.done ? `✓ ${session.name}` : session.name)
    : "Rest day";
  $("#today-detail").textContent = session ? session.desc : (entry ? entry.weekFocus : "Off-plan day. Easy walk or mobility recommended.");

  const goalSec = paceToSec(s.profile.goalPace);
  const targets = [];
  if (session?.distance) targets.push({ label: "Distance", val: `${session.distance.toFixed(1)} mi` });
  const isEasyish = entry && (entry.slot === "easy" || entry.slot === "easy2" || entry.slot === "long");
  if (isEasyish && goalSec) {
    targets.push({ label: "Easy pace target", val: `${secToPace(goalSec + 90)}–${secToPace(goalSec + 60)}/mi` });
  }
  if (entry?.slot === "quality" && goalSec) targets.push({ label: "Workout pace", val: `~${secToPace(goalSec)}/mi` });
  if (session?.race) targets.push({ label: "Race pace", val: `${s.profile.goalPace}/mi` });
  // Readiness-aware effort suggestion
  const m = s.metrics[today];
  if (m?.readiness != null) {
    const advice = m.readiness >= 80 ? "Green light — full effort"
                : m.readiness >= 65 ? "Yellow — keep it controlled"
                : "Red — consider easy or rest";
    targets.push({ label: "Today's effort", val: advice });
  }
  $("#today-targets").innerHTML = targets.map(t =>
    `<div class="target"><span class="label">${t.label}</span><span class="val">${t.val}</span></div>`
  ).join("");

  $("#btn-log-today").style.display = session ? "" : "none";
  $("#btn-skip-today").style.display = session ? "" : "none";
  $("#btn-log-today").onclick = () => openLogDialog(entry);
  $("#btn-skip-today").onclick = () => {
    setOverride(entry.dateISO, { skipped: true });
    renderToday();
  };

  // Readiness card
  $("#m-rhr").textContent = m?.rhrBpm != null ? `${Math.round(m.rhrBpm)} bpm`
                            : m?.rhr != null ? `${Math.round(m.rhr)}`
                            : "—";
  $("#m-hrv").textContent = m?.hrv != null ? `${Math.round(m.hrv)} ms` : "—";
  $("#m-sleep").textContent = m?.sleep != null ? `${Math.round(m.sleep)}` : "—";
  $("#m-readiness").textContent = m?.readiness != null ? `${Math.round(m.readiness)}` : "—";
  $("#readiness-advice").innerHTML = readinessAdvice(m, s);

  $("#btn-pull-oura").onclick = pullOura;

  // Week strip
  const wkIdx = weekIdxForDate(plan, today);
  const week = wkIdx >= 0 ? planForWeek(plan, wkIdx) : planForWeek(plan, 0);
  const strip = $("#week-strip");
  strip.innerHTML = "";
  for (const e of week) {
    const el = document.createElement("div");
    el.className = "day";
    if (e.dateISO === today) el.classList.add("today");
    const ov = s.planOverrides[e.dateISO] || {};
    const logged = s.runs.some(r => r.date === e.dateISO);
    if (e.session && (logged || ov.done)) el.classList.add("done");
    if (e.session && !logged && !ov.done && new Date(e.dateISO) < new Date(today)) el.classList.add("miss");
    el.innerHTML = `<div class="dow">${e.dowName}</div><div class="label">${e.session ? shortName(e.session) : "Rest"}</div>`;
    strip.appendChild(el);
  }
  // Week stats
  const planned = sum(week.map(e => e.session?.distance || 0));
  const wkRuns = s.runs.filter(r => isoOfWeekStart(r.date) === isoOfWeekStart(week[0].dateISO));
  const logged = sum(wkRuns.map(r => r.distance || 0));
  const paceVals = wkRuns.map(paceFor).filter(v => v != null);
  $("#wk-planned").textContent = planned.toFixed(1) + " mi";
  $("#wk-logged").textContent = logged.toFixed(1) + " mi";
  $("#wk-pace").textContent = paceVals.length ? secToPace(avg(paceVals)) + "/mi" : "—";

  // Countdown
  const days = daysBetween(today, s.profile.raceDate);
  $("#countdown").textContent = days >= 0
    ? `Race day in ${days} day${days === 1 ? "" : "s"} — ${fmtDate(s.profile.raceDate)}`
    : `Race day was ${fmtDate(s.profile.raceDate)}`;
}

function readinessAdvice(m, s) {
  if (!m) return `Connect Oura or paste today's metrics in <a href="#" data-go="settings">Settings</a>.`;
  if (m.readiness == null) return `Some metrics logged. Add readiness for adaptive effort guidance.`;
  if (m.readiness >= 80) return `Looking strong. Hit today's targets confidently.`;
  if (m.readiness >= 65) return `Decent recovery. Stay controlled — finish stronger than you start.`;
  return `Low readiness. Consider swapping for an easy run or rest day. Listen to your body.`;
}

function shortName(session) {
  return session.name.replace(/\d+\s*min/, m => m).slice(0, 18);
}

function nearestEntry(plan, dateISO) {
  if (!plan.length) return null;
  if (dateISO < plan[0].dateISO) return plan[0];
  if (dateISO > plan[plan.length-1].dateISO) return plan[plan.length-1];
  return plan.find(p => p.dateISO === dateISO) || null;
}

// --------- LOG dialog
const dialog = $("#log-dialog");
function openLogDialog(entry) {
  const f = $("#log-dialog-form");
  $("#log-dialog-title").textContent = entry?.session ? `Log: ${entry.session.name}` : "Log workout";
  f.reset();
  if (entry?.session?.distance) f.elements.distance.value = entry.session.distance;
  dialog.returnValue = "cancel";
  dialog.showModal();
  dialog.addEventListener("close", () => {
    if (dialog.returnValue !== "save") return;
    const fd = new FormData(f);
    const date = entry?.dateISO || todayISO();
    addRun({
      date,
      type: entry?.slot === "long" ? "long" : entry?.slot === "quality" ? "intervals" : "easy",
      distance: numOrNull(fd.get("distance")),
      duration: numOrNull(fd.get("duration")),
      hr: numOrNull(fd.get("hr")),
      cadence: null,
      rpe: numOrNull(fd.get("rpe")),
      notes: fd.get("notes") || "",
    });
    setOverride(date, { done: true });
    renderToday();
  }, { once: true });
}

// --------- PLAN
function renderPlan() {
  const plan = currentPlan();
  const list = $("#plan-list");
  list.innerHTML = "";
  const today = todayISO();
  const s = getState();
  for (let w = 0; w < 8; w++) {
    const wk = planForWeek(plan, w);
    const total = sum(wk.map(e => e.session?.distance || 0));
    const div = document.createElement("div");
    div.className = "week";
    const startISO = wk[0].dateISO, endISO = wk[6].dateISO;
    div.innerHTML = `
      <h3>
        <span>Week ${w + 1} — ${wk[0].weekLabel} <span class="muted small">· ${fmtDate(startISO)} → ${fmtDate(endISO)}</span></span>
        <span class="vol">${total.toFixed(1)} mi</span>
      </h3>
      <p class="muted small" style="margin:4px 0 0">${wk[0].weekFocus}</p>
      <div class="sessions"></div>
    `;
    const sessRoot = div.querySelector(".sessions");
    for (const e of wk) {
      if (!e.session) continue;
      const ov = s.planOverrides[e.dateISO] || {};
      const logged = s.runs.some(r => r.date === e.dateISO);
      const cls = e.session.race ? "session race" : (logged || ov.done ? "session done" : "session");
      const card = document.createElement("div");
      card.className = cls;
      card.innerHTML = `
        <div class="when">${e.dowName} · ${fmtDate(e.dateISO)}${e.dateISO === today ? " · TODAY" : ""}</div>
        <div class="name">${e.session.name}</div>
        <div class="desc">${e.session.desc}</div>
      `;
      card.addEventListener("click", () => openLogDialog(e));
      sessRoot.appendChild(card);
    }
    list.appendChild(div);
  }

  $("#btn-regen-plan").onclick = () => { renderPlan(); renderToday(); };
  $("#btn-export-plan").onclick = () => {
    const ics = toICS(plan);
    const blob = new Blob([ics], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "10k-trainer.ics";
    a.click();
  };
}

// --------- LOG
function renderLog() {
  const s = getState();
  const f = $("#run-form");
  if (!f.elements.date.value) f.elements.date.value = todayISO();
  f.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    addRun({
      date: fd.get("date"),
      type: fd.get("type"),
      distance: numOrNull(fd.get("distance")),
      duration: numOrNull(fd.get("duration")),
      hr: numOrNull(fd.get("hr")),
      cadence: numOrNull(fd.get("cadence")),
      rpe: numOrNull(fd.get("rpe")),
      notes: fd.get("notes") || "",
    });
    setOverride(fd.get("date"), { done: true });
    f.reset();
    f.elements.date.value = todayISO();
    renderLog();
    renderToday();
  };

  const list = $("#runs-list");
  list.innerHTML = "";
  const runs = [...s.runs].reverse();
  if (!runs.length) {
    list.innerHTML = `<p class="muted small">No runs yet. Log your first one to start the trend lines.</p>`;
    return;
  }
  for (const r of runs) {
    const pace = paceFor(r);
    const el = document.createElement("div");
    el.className = "run-item";
    el.innerHTML = `
      <div>
        <div><b>${labelType(r.type)}</b> · ${fmtDate(r.date)}</div>
        <div class="meta">${r.distance ? r.distance.toFixed(2) + " mi" : "—"}${r.duration ? ` · ${r.duration} min` : ""}${r.hr ? ` · ${r.hr} bpm` : ""}${r.rpe ? ` · RPE ${r.rpe}` : ""}</div>
      </div>
      <div class="pace">${pace ? secToPace(pace) + "/mi" : "—"}</div>
      <div class="meta">${r.notes ? "📝" : ""}</div>
      <button class="delete" title="Delete">✕</button>
    `;
    el.querySelector(".delete").addEventListener("click", () => {
      if (confirm("Delete this run?")) { deleteRun(r.id); renderLog(); renderToday(); }
    });
    list.appendChild(el);
  }
}

function labelType(t) {
  return ({ easy: "Easy", long: "Long", tempo: "Tempo", intervals: "Intervals", race: "Race", "walk-run": "Walk-run", cross: "Cross" })[t] || t;
}

// --------- INSIGHTS
function renderInsights() {
  const s = getState();
  const plan = currentPlan();

  // Weekly mileage
  const weekStarts = [];
  for (let w = 0; w < 8; w++) {
    const wk = planForWeek(plan, w);
    weekStarts.push({ start: wk[0].dateISO, end: wk[6].dateISO, idx: w });
  }
  const mileagePts = weekStarts.map(w => {
    const logged = sum(s.runs.filter(r => r.date >= w.start && r.date <= w.end).map(r => r.distance || 0));
    return { label: `W${w.idx + 1}`, y: Math.round(logged * 10) / 10, color: "#6ea8ff" };
  });
  const targetPts = weekStarts.map(w => {
    const planned = sum(planForWeek(plan, w.idx).map(e => e.session?.distance || 0));
    return { label: `W${w.idx + 1}`, y: planned };
  });
  barChart($("#chart-mileage"), mileagePts, { targets: targetPts });

  // Pace trend (easy + long)
  const easyRuns = s.runs
    .filter(r => (r.type === "easy" || r.type === "long") && r.distance && r.duration)
    .map(r => ({ x: new Date(r.date).getTime(), y: paceFor(r) }))
    .sort((a, b) => a.x - b.x);
  lineChart($("#chart-pace"), [{ name: "Easy/long pace", color: "#6ea8ff", points: easyRuns }], {
    yFmt: (v) => secToPace(v),
    empty: "Log a couple of runs to see pace trend",
  });

  // Recovery
  const dates = Object.keys(s.metrics).sort();
  const rhrPts = dates.map(d => ({ x: new Date(d).getTime(), y: s.metrics[d].rhrBpm ?? null }));
  const hrvPts = dates.map(d => ({ x: new Date(d).getTime(), y: s.metrics[d].hrv ?? null }));
  lineChart($("#chart-recovery"), [
    { name: "Resting HR (bpm)", color: "#ff7a8a", points: rhrPts },
    { name: "HRV (ms)", color: "#5fd0a6", points: hrvPts },
  ], { empty: "Connect Oura or log RHR/HRV to see recovery trends" });

  // Coach notes
  const ul = $("#coach-notes");
  ul.innerHTML = "";
  for (const note of coachNotes(s, plan)) {
    const li = document.createElement("li");
    li.textContent = note;
    ul.appendChild(li);
  }
}

function coachNotes(s, plan) {
  const notes = [];
  const today = todayISO();
  const last14 = s.runs.filter(r => daysBetween(r.date, today) <= 14);
  const totalLast14 = sum(last14.map(r => r.distance || 0));
  const wkStart = isoOfWeekStart(today);
  const thisWeekRuns = s.runs.filter(r => r.date >= wkStart);
  const thisWeekMi = sum(thisWeekRuns.map(r => r.distance || 0));

  const wkIdx = Math.max(0, weekIdxForDate(plan, today));
  const planned = sum(planForWeek(plan, wkIdx).map(e => e.session?.distance || 0));

  if (planned > 0) {
    const pct = Math.round((thisWeekMi / planned) * 100);
    notes.push(`This week: ${thisWeekMi.toFixed(1)} of ${planned.toFixed(1)} mi planned (${pct}%).`);
  }

  const easy = s.runs.filter(r => r.type === "easy" && r.distance && r.duration).slice(-5);
  if (easy.length >= 2) {
    const first = paceFor(easy[0]);
    const last = paceFor(easy[easy.length - 1]);
    const delta = first - last;
    if (delta > 5) notes.push(`Easy pace dropped ~${Math.round(delta)} sec/mi over your last ${easy.length} easy runs — your aerobic engine is improving.`);
    else if (delta < -10) notes.push(`Easy pace has slowed slightly — check sleep, hydration, and run by HR for a week.`);
  }

  const recentRhr = lastN(s.metrics, "rhrBpm", 7);
  const baselineRhr = s.profile.rhrBase || (recentRhr.length ? avg(recentRhr) : null);
  const todayMet = s.metrics[today];
  if (baselineRhr && todayMet?.rhrBpm) {
    if (todayMet.rhrBpm > baselineRhr + 5) notes.push(`Resting HR is ${Math.round(todayMet.rhrBpm - baselineRhr)} bpm above baseline — consider an easier session today.`);
  }

  if (totalLast14 < 5) notes.push(`Volume is light. Stay consistent — 3 runs/week beats 1 long one.`);

  // Cadence cue
  const cadenceRuns = s.runs.filter(r => r.cadence).slice(-5);
  if (cadenceRuns.length >= 3) {
    const c = avg(cadenceRuns.map(r => r.cadence));
    if (c < 165) notes.push(`Avg cadence ${Math.round(c)} spm. Aim for 170–180 with quicker, lighter steps.`);
  }

  // Race readiness
  const days = daysBetween(today, s.profile.raceDate);
  if (days >= 0 && days <= 7) notes.push(`Race in ${days} day${days === 1 ? "" : "s"}. Sleep, carbs, hydration. No new shoes.`);
  if (!notes.length) notes.push(`Keep showing up. The plan only works if you do.`);
  return notes;
}

// --------- SETTINGS
function renderSettings() {
  const s = getState();
  const pf = $("#profile-form");
  pf.elements.name.value = s.profile.name || "";
  pf.elements.age.value = s.profile.age ?? "";
  pf.elements.rhrBase.value = s.profile.rhrBase ?? "";
  pf.elements.goalPace.value = s.profile.goalPace || "";
  pf.elements.raceDate.value = s.profile.raceDate || "";
  pf.elements.longDay.value = String(s.profile.longDay ?? 6);
  pf.elements.qualityDay.value = String(s.profile.qualityDay ?? 3);
  pf.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(pf);
    setProfile({
      name: fd.get("name") || "",
      age: numOrNull(fd.get("age")),
      rhrBase: numOrNull(fd.get("rhrBase")),
      goalPace: fd.get("goalPace") || "",
      raceDate: fd.get("raceDate") || s.profile.raceDate,
      longDay: Number(fd.get("longDay")),
      qualityDay: Number(fd.get("qualityDay")),
    });
    renderToday(); renderPlan();
    flash(pf, "Saved");
  };

  // Oura
  const of = $("#oura-form");
  of.elements.ouraToken.value = s.oura.token || "";
  of.onsubmit = (e) => {
    e.preventDefault();
    setOura({ token: of.elements.ouraToken.value.trim() });
    flash(of, "Token saved");
  };
  $("#btn-oura-test").onclick = pullOura;
  $("#btn-oura-paste").onclick = () => {
    try {
      const json = JSON.parse($("#oura-paste").value || "{}");
      setMetrics(todayISO(), {
        readiness: json.readiness ?? null,
        rhr: json.rhr ?? null,
        rhrBpm: json.rhrBpm ?? json.rhr ?? null,
        hrv: json.hrv ?? null,
        sleep: json.sleep ?? null,
        source: "manual",
      });
      flash($("#oura-paste"), "Saved");
      renderToday();
    } catch (err) {
      alert("Invalid JSON: " + err.message);
    }
  };

  // Health
  $("#health-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $("#health-status").textContent = "Parsing…";
    try {
      const { workouts, vo2 } = await parseHealthFile(file);
      let added = 0;
      const existingDates = new Set(getState().runs.map(r => r.date + "|" + (r.distance ?? "")));
      for (const w of workouts) {
        const key = w.date + "|" + (w.distance ?? "");
        if (existingDates.has(key)) continue;
        addRun(w);
        added++;
      }
      for (const v of vo2) {
        if (v.date) setMetrics(v.date, { vo2max: v.value });
      }
      $("#health-status").textContent = `Imported ${added} new runs and ${vo2.length} VO2 max samples.`;
      renderInsights(); renderLog(); renderToday();
    } catch (err) {
      $("#health-status").textContent = "Import failed: " + err.message;
    }
  };

  $("#shortcut-help").onclick = (e) => { e.preventDefault(); $("#shortcut-dialog").showModal(); };

  $("#btn-export").onclick = () => {
    const blob = new Blob([exportJSON()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `10k-trainer-backup-${todayISO()}.json`;
    a.click();
  };
  $("#btn-import").onclick = () => $("#import-file").click();
  $("#import-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { importJSON(await file.text()); location.reload(); }
    catch (err) { alert("Import failed: " + err.message); }
  };
  $("#btn-wipe").onclick = () => {
    if (confirm("Wipe all local data? This cannot be undone.")) { wipe(); location.reload(); }
  };
}

async function pullOura() {
  const s = getState();
  if (!s.oura.token) { alert("Add an Oura Personal Access Token in Settings first."); return; }
  try {
    const data = await fetchOuraToday(s.oura.token);
    setMetrics(data.date, {
      readiness: data.readiness,
      rhr: data.rhr,
      rhrBpm: data.rhrBpm,
      hrv: data.hrv,
      sleep: data.sleep,
      source: "oura",
    });
    setOura({ lastPullISO: new Date().toISOString() });
    renderToday();
    alert(`Pulled Oura metrics for ${data.date}.`);
  } catch (err) {
    alert("Oura pull failed: " + err.message + "\n\nIf this is a CORS error, use the paste-JSON fallback in Settings → Oura.");
  }
}

// --------- utils
function numOrNull(v) { if (v === "" || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
function sum(a) { return a.reduce((x, y) => x + (y || 0), 0); }
function avg(a) { return a.length ? sum(a) / a.length : 0; }
function lastN(metrics, key, n) {
  const dates = Object.keys(metrics).sort().slice(-n);
  return dates.map(d => metrics[d][key]).filter(v => v != null);
}
function flash(el, text) {
  const note = document.createElement("span");
  note.className = "muted small";
  note.style.marginLeft = "8px";
  note.textContent = text;
  el.appendChild(note);
  setTimeout(() => note.remove(), 1500);
}

// --------- boot
function init() {
  initTabs();
  // Default form date
  const f = $("#run-form");
  if (f) f.elements.date.value = todayISO();
  renderToday();
}
init();
