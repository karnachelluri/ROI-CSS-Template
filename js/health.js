// Apple Health export.xml import.
// The Apple Health export is a zip that contains export.xml. We accept either:
//  - .xml file directly (user unzipped)
//  - .zip file (we read export.xml using DecompressionStream where available)
//
// We extract Running workouts and VO2 max samples. Distances normalized to miles.

export async function parseHealthFile(file) {
  let xmlText;
  if (file.name.toLowerCase().endsWith(".zip")) {
    xmlText = await extractExportXmlFromZip(file);
  } else {
    xmlText = await file.text();
  }
  return parseHealthXml(xmlText);
}

function parseHealthXml(xmlText) {
  // Streaming would be ideal for huge exports; for typical sizes, regex extraction
  // is fast and avoids building a full DOM (export.xml can be hundreds of MB).
  const workouts = [];
  const wRe = /<Workout\b([^>]*)\/>|<Workout\b([^>]*)>([\s\S]*?)<\/Workout>/g;
  let m;
  while ((m = wRe.exec(xmlText)) !== null) {
    const attrs = parseAttrs(m[1] || m[2] || "");
    if (attrs.workoutActivityType !== "HKWorkoutActivityTypeRunning") continue;
    const startISO = (attrs.startDate || "").slice(0, 10);
    const duration = numberOr(attrs.duration, null); // minutes (Apple uses minutes for workouts)
    const distance = numberOr(attrs.totalDistance, null);
    const distUnit = attrs.totalDistanceUnit || "mi";
    workouts.push({
      date: startISO,
      type: "easy", // user can refine
      duration,
      distance: toMiles(distance, distUnit),
      hr: null,
      cadence: null,
      rpe: null,
      notes: "Imported from Apple Health",
      source: "apple-health",
    });
  }

  const vo2 = [];
  const rRe = /<Record\b([^>]*)\/>/g;
  while ((m = rRe.exec(xmlText)) !== null) {
    const attrs = parseAttrs(m[1]);
    if (attrs.type !== "HKQuantityTypeIdentifierVO2Max") continue;
    vo2.push({
      date: (attrs.startDate || "").slice(0, 10),
      value: numberOr(attrs.value, null),
      unit: attrs.unit || "mL/min·kg",
    });
  }

  return { workouts, vo2 };
}

function parseAttrs(s) {
  const out = {};
  const attrRe = /(\w+)="([^"]*)"/g;
  let m;
  while ((m = attrRe.exec(s)) !== null) out[m[1]] = m[2];
  return out;
}

function numberOr(v, fallback) {
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toMiles(value, unit) {
  if (value == null) return null;
  if (!unit) return value;
  const u = unit.toLowerCase();
  if (u === "mi") return value;
  if (u === "km") return value * 0.621371;
  if (u === "m")  return value / 1609.344;
  return value;
}

async function extractExportXmlFromZip(file) {
  // Minimal ZIP reader for the Apple Health export bundle.
  // Looks for the local file header for "apple_health_export/export.xml" (or any path ending in export.xml).
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  const sig = 0x04034b50; // PK\x03\x04
  let i = 0;
  while (i + 30 < buf.length) {
    if (dv.getUint32(i, true) !== sig) break;
    const compMethod = dv.getUint16(i + 8, true);
    const compSize = dv.getUint32(i + 18, true);
    const uncompSize = dv.getUint32(i + 22, true);
    const nameLen = dv.getUint16(i + 26, true);
    const extraLen = dv.getUint16(i + 28, true);
    const nameStart = i + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = new TextDecoder().decode(buf.subarray(nameStart, nameStart + nameLen));
    const next = dataStart + compSize;
    if (name.endsWith("export.xml")) {
      const slice = buf.subarray(dataStart, dataStart + compSize);
      if (compMethod === 0) {
        return new TextDecoder().decode(slice);
      }
      if (compMethod === 8) {
        if (typeof DecompressionStream === "undefined") {
          throw new Error("Your browser can't decompress zip. Please unzip the export and import export.xml directly.");
        }
        const ds = new DecompressionStream("deflate-raw");
        const stream = new Blob([slice]).stream().pipeThrough(ds);
        const decoded = await new Response(stream).arrayBuffer();
        return new TextDecoder().decode(new Uint8Array(decoded));
      }
      throw new Error("Unsupported compression in zip — please unzip and import export.xml.");
    }
    if (compSize === 0 && uncompSize === 0) break;
    i = next;
  }
  throw new Error("Could not find export.xml in the zip. Please unzip and import export.xml directly.");
}
