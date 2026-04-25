// Beginner-to-10K, 8-week progressive plan.
// Quality day defaults Wed; long run defaults Sat. Easy days fill mid-week and pre-long.
// Distances in miles; durations in minutes; pace is descriptive (zones tied to RPE/HR).

const TEMPLATES = [
  // Week 1 — base, walk/run
  {
    label: "Base — walk/run",
    focus: "Get on feet. 1 min run / 2 min walk intervals.",
    sessions: {
      easy:    { name: "Walk/Run 20 min", desc: "6 sets of 1 min jog / 2 min walk. Easy effort, RPE 4.", distance: 1.6 },
      easy2:   { name: "Walk/Run 25 min", desc: "8 sets of 1 min jog / 2 min walk.", distance: 2.0 },
      quality: { name: "Cross-train 30 min", desc: "Bike, swim or brisk walk. Keep HR Z2.", distance: 0 },
      long:    { name: "Walk/Run 30 min", desc: "10 sets of 1 min jog / 2 min walk. End feeling fresh.", distance: 2.4 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 2 — flip the ratio
  {
    label: "Build — running takes over",
    focus: "Flip the ratio: 2 min run / 1 min walk.",
    sessions: {
      easy:    { name: "Run/Walk 25 min", desc: "8 sets of 2 min jog / 1 min walk. Smooth.", distance: 2.4 },
      easy2:   { name: "Run/Walk 25 min", desc: "Same 2:1 sets. Conversational pace.", distance: 2.5 },
      quality: { name: "Cross-train 35 min", desc: "Z2 effort. Add 2x 20-sec strides at the end.", distance: 0 },
      long:    { name: "Run/Walk 35 min", desc: "10 sets of 2 min jog / 1 min walk.", distance: 3.0 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 3 — continuous emerges
  {
    label: "Continuous — first solid jog",
    focus: "First continuous runs without walk breaks.",
    sessions: {
      easy:    { name: "Easy 25 min", desc: "Continuous easy jog. RPE 4. Cadence ~170+.", distance: 2.6 },
      easy2:   { name: "Easy 25 min + strides", desc: "Easy jog + 4x 20-sec strides on flat ground.", distance: 2.6 },
      quality: { name: "Intervals 4x2 min", desc: "10-min warm-up. 4 sets of 2 min hard / 2 min jog. Cool-down.", distance: 3.0 },
      long:    { name: "Long 40 min", desc: "All easy, 1–2 walk breaks if needed. Hydrate.", distance: 3.6 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 4 — first 4-mile long
  {
    label: "Aerobic build",
    focus: "Volume up. Long run hits 4 miles.",
    sessions: {
      easy:    { name: "Easy 30 min", desc: "Continuous easy. Smooth breathing.", distance: 3.0 },
      easy2:   { name: "Easy 25 min + 4 strides", desc: "Easy run + 4x 20-sec strides.", distance: 2.6 },
      quality: { name: "5x 400m @ 5K pace", desc: "1 mi warm-up. 5x 400m hard / 400m jog rest. 1 mi cool-down.", distance: 3.5 },
      long:    { name: "Long run 4 mi", desc: "Steady easy. Last mile slightly stronger if it feels right.", distance: 4.0 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 5 — tempo introduction
  {
    label: "Tempo intro",
    focus: "Add tempo. Long run 5 miles.",
    sessions: {
      easy:    { name: "Easy 35 min", desc: "Conversational. Focus on relaxed shoulders.", distance: 3.6 },
      easy2:   { name: "Easy 25 min", desc: "Pure recovery. Keep HR low.", distance: 2.6 },
      quality: { name: "Tempo 1+1+1", desc: "1 mi warm-up. 1 mi tempo (RPE 7), 1 mi easy, 1 mi tempo. 1 mi cool-down.", distance: 5.0 },
      long:    { name: "Long run 5 mi", desc: "Easy, last mile at goal 10K pace if comfortable.", distance: 5.0 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 6 — peak, race-distance long
  {
    label: "Peak — race-distance long",
    focus: "Hit 6 miles. Sharpen with 800s.",
    sessions: {
      easy:    { name: "Easy 35 min", desc: "Smooth. Run by feel, not pace.", distance: 3.6 },
      easy2:   { name: "Easy 30 min", desc: "Recovery from intervals. Optional: 4 strides.", distance: 3.0 },
      quality: { name: "6x 800m @ 10K pace", desc: "1 mi warm-up. 6x 800m at goal 10K pace / 400m jog. 1 mi cool-down.", distance: 5.5 },
      long:    { name: "Long run 6 mi", desc: "Steady. This is your dress rehearsal volume.", distance: 6.0 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 7 — race-pace specific
  {
    label: "Sharpen — race pace",
    focus: "Goal-pace tempo. Volume eases.",
    sessions: {
      easy:    { name: "Easy 30 min", desc: "Easy + 4x 20-sec strides at the end.", distance: 3.0 },
      easy2:   { name: "Easy 20 min", desc: "Shake-out. Light and snappy.", distance: 2.0 },
      quality: { name: "Tempo 25 min @ goal pace", desc: "1 mi warm-up. 25 min continuous at goal 10K pace. 1 mi cool-down.", distance: 5.0 },
      long:    { name: "Long run 4 mi (2 mi @ pace)", desc: "1 mi easy, 2 mi at race pace, 1 mi easy.", distance: 4.0 },
    },
    pattern: ["rest","easy","quality","rest","easy2","long","rest"],
  },
  // Week 8 — taper + race
  {
    label: "Taper — race week",
    focus: "Freshness over fitness. Race Sunday.",
    sessions: {
      easy:    { name: "Easy 20 min", desc: "Light jog. Loose, smooth.", distance: 2.0 },
      easy2:   { name: "Easy 15 min + 4 strides", desc: "Short shake-out. Wake the legs up.", distance: 1.5 },
      quality: { name: "Pace primer 3x 400m", desc: "10-min warm-up. 3x 400m at race pace / 400m jog. 10-min cool-down.", distance: 2.5 },
      long:    { name: "Race day — 10K", desc: "Even effort first 5K, finish strong. Goal pace target.", distance: 6.2, race: true },
    },
    pattern: ["rest","easy","quality","rest","easy2","rest","long"], // race on Sun
  },
];

const DAY_NAMES = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

// Build the plan as a flat array of {date, weekIdx, dayIdx, slot, session}
export function buildPlan({ raceDate, longDay = 6, qualityDay = 3, weeks = 8 }) {
  const race = new Date(raceDate + "T00:00:00");
  // Anchor: race day is the long-run slot in week 8.
  // Week 8 starts on the race day's week start (Mon) so race lands on its day-of-week.
  const monOfRaceWeek = startOfWeek(race);
  const startMon = addDays(monOfRaceWeek, -(weeks - 1) * 7);
  const out = [];
  for (let w = 0; w < weeks; w++) {
    const tpl = TEMPLATES[w];
    const weekStart = addDays(startMon, w * 7);
    // Map slot -> dow. Default Mon-Sun template assumes:
    // [Mon rest, Tue easy, Wed quality, Thu rest, Fri easy2, Sat long, Sun rest]
    // Allow user to move quality and long.
    const slots = mapSlots(tpl.pattern, { longDay, qualityDay, isRaceWeek: w === weeks - 1, raceDow: race.getDay() });
    for (let d = 0; d < 7; d++) {
      const date = addDays(weekStart, d); // Mon..Sun
      const dow = date.getDay(); // 0..6
      const slot = slots[d];
      const session = slot && slot !== "rest" ? tpl.sessions[slot] : null;
      out.push({
        dateISO: toISO(date),
        weekIdx: w,
        weekLabel: tpl.label,
        weekFocus: tpl.focus,
        dow,
        dowName: DAY_NAMES[dow],
        slot,
        session, // {name, desc, distance, race?}
      });
    }
  }
  return out;
}

function mapSlots(pattern, { longDay, qualityDay, isRaceWeek, raceDow }) {
  // pattern is Mon-first. We may shift quality & long to user's chosen days.
  // Build index from Mon=0..Sun=6 → slot
  const dowOrder = [1,2,3,4,5,6,0]; // Mon..Sun in JS dow numbers
  const slots = new Array(7).fill("rest");
  // Assign easy/easy2 to Tue/Fri by default if pattern has them
  const slotsByPattern = pattern; // Mon..Sun
  // Find original positions of long & quality in pattern
  const patIdx = (s) => slotsByPattern.indexOf(s);
  const easyIdx = patIdx("easy");
  const easy2Idx = patIdx("easy2");
  const qIdx = patIdx("quality");
  const lIdx = patIdx("long");

  // Helpers
  const setSlot = (jsDow, val) => {
    const i = dowOrder.indexOf(jsDow);
    slots[i] = val;
  };
  const findFreeNear = (preferredJsDow) => {
    // BFS outward from preferredJsDow looking for "rest"
    for (let d = 0; d < 7; d++) {
      const candidates = [preferredJsDow, (preferredJsDow+d)%7, (preferredJsDow-d+7)%7];
      for (const c of candidates) {
        if (slots[dowOrder.indexOf(c)] === "rest") return c;
      }
    }
    return preferredJsDow;
  };

  if (isRaceWeek) {
    // Race day (long slot) lands on raceDow regardless
    setSlot(raceDow, "long");
    if (qIdx >= 0) {
      // place quality 3 days before race
      const qDow = (raceDow - 3 + 7) % 7;
      setSlot(qDow, "quality");
    }
    if (easyIdx >= 0) setSlot((raceDow - 5 + 7) % 7, "easy");
    if (easy2Idx >= 0) setSlot((raceDow - 2 + 7) % 7, "easy2");
    return slots;
  }

  if (lIdx >= 0) setSlot(longDay, "long");
  if (qIdx >= 0) {
    let q = qualityDay;
    // Don't place quality the day before long
    const dayBeforeLong = (longDay - 1 + 7) % 7;
    if (q === dayBeforeLong) q = (q - 1 + 7) % 7;
    setSlot(q, "quality");
  }
  // easy days: 2 days before long, and one early in the week
  if (easy2Idx >= 0) {
    const eDow = (longDay - 2 + 7) % 7;
    setSlot(findFreeNear(eDow), "easy2");
  }
  if (easyIdx >= 0) {
    // Tue (2) by default if free
    setSlot(findFreeNear(2), "easy");
  }
  return slots;
}

function startOfWeek(d) {
  // Monday-start week
  const x = new Date(d);
  const dow = x.getDay(); // 0=Sun
  const diff = (dow === 0 ? -6 : 1 - dow);
  x.setDate(x.getDate() + diff);
  x.setHours(0,0,0,0);
  return x;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function planForDate(plan, dateISO) {
  return plan.find(p => p.dateISO === dateISO) || null;
}

export function planForWeek(plan, weekIdx) {
  return plan.filter(p => p.weekIdx === weekIdx);
}

export function weekIdxForDate(plan, dateISO) {
  const p = plan.find(x => x.dateISO === dateISO);
  return p ? p.weekIdx : -1;
}

// Build .ics calendar export
export function toICS(plan) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//10K Trainer//EN",
  ];
  for (const p of plan) {
    if (!p.session) continue;
    const dt = p.dateISO.replace(/-/g, "");
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${dt}-${p.slot}@10ktrainer`);
    lines.push(`DTSTART;VALUE=DATE:${dt}`);
    lines.push(`SUMMARY:${escapeICS(p.session.name)}${p.session.race ? " — RACE DAY" : ""}`);
    lines.push(`DESCRIPTION:${escapeICS(p.session.desc)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function escapeICS(s = "") {
  return String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
