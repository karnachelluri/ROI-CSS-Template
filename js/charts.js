// Tiny canvas chart helper. No external deps.

export function lineChart(canvas, series, opts = {}) {
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const pad = { l: 36, r: 12, t: 14, b: 22 };
  const cw = W - pad.l - pad.r;
  const ch = H - pad.t - pad.b;

  const all = series.flatMap(s => s.points.map(p => p.y).filter(v => v != null));
  if (!all.length) {
    ctx.fillStyle = "#7a85ad";
    ctx.font = "12px system-ui";
    ctx.fillText(opts.empty || "No data yet", pad.l, H / 2);
    return;
  }
  const yMin = Math.min(...all);
  const yMax = Math.max(...all);
  const yPad = (yMax - yMin) * 0.1 || 1;
  const lo = opts.yMin ?? (yMin - yPad);
  const hi = opts.yMax ?? (yMax + yPad);

  const allX = series.flatMap(s => s.points.map(p => p.x));
  const xMin = Math.min(...allX);
  const xMax = Math.max(...allX);

  const x = (v) => pad.l + ((v - xMin) / (xMax - xMin || 1)) * cw;
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * ch;

  // Grid
  ctx.strokeStyle = "rgba(122,133,173,0.2)";
  ctx.lineWidth = 1;
  ctx.font = "11px system-ui";
  ctx.fillStyle = "#7a85ad";
  for (let i = 0; i <= 4; i++) {
    const yy = pad.t + (ch * i) / 4;
    ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(pad.l + cw, yy); ctx.stroke();
    const val = hi - ((hi - lo) * i) / 4;
    const label = opts.yFmt ? opts.yFmt(val) : Math.round(val * 10) / 10;
    ctx.fillText(String(label), 4, yy + 3);
  }

  // X labels
  if (opts.xLabels) {
    const labels = opts.xLabels(xMin, xMax);
    for (const { x: xv, label } of labels) {
      const xx = x(xv);
      ctx.fillStyle = "#7a85ad";
      ctx.fillText(label, xx - 14, H - 6);
    }
  }

  // Series
  for (const s of series) {
    const pts = s.points.filter(p => p.y != null);
    if (!pts.length) continue;
    ctx.strokeStyle = s.color || "#6ea8ff";
    ctx.fillStyle = s.color || "#6ea8ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const xx = x(p.x), yy = y(p.y);
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
    pts.forEach(p => { ctx.beginPath(); ctx.arc(x(p.x), y(p.y), 2.5, 0, Math.PI*2); ctx.fill(); });
  }

  // Legend
  if (series.length > 1) {
    let lx = pad.l;
    const ly = pad.t - 4;
    ctx.font = "11px system-ui";
    series.forEach(s => {
      ctx.fillStyle = s.color || "#6ea8ff";
      ctx.fillRect(lx, ly - 8, 10, 3);
      ctx.fillStyle = "#aab4d6";
      ctx.fillText(s.name, lx + 14, ly);
      lx += ctx.measureText(s.name).width + 36;
    });
  }
}

export function barChart(canvas, points, opts = {}) {
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const pad = { l: 36, r: 12, t: 14, b: 28 };
  const cw = W - pad.l - pad.r;
  const ch = H - pad.t - pad.b;
  if (!points.length) {
    ctx.fillStyle = "#7a85ad";
    ctx.font = "12px system-ui";
    ctx.fillText("No data yet", pad.l, H / 2);
    return;
  }
  const yMax = Math.max(1, ...points.map(p => p.y), ...(opts.targets || []).map(t => t.y));
  const bw = cw / points.length * 0.7;
  const gap = cw / points.length * 0.3;

  ctx.strokeStyle = "rgba(122,133,173,0.2)";
  ctx.font = "11px system-ui";
  ctx.fillStyle = "#7a85ad";
  for (let i = 0; i <= 4; i++) {
    const yy = pad.t + (ch * i) / 4;
    ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(pad.l + cw, yy); ctx.stroke();
    const val = yMax - (yMax * i) / 4;
    ctx.fillText(String(Math.round(val * 10) / 10), 4, yy + 3);
  }

  points.forEach((p, i) => {
    const x = pad.l + i * (bw + gap) + gap / 2;
    const h = (p.y / yMax) * ch;
    ctx.fillStyle = p.color || "#6ea8ff";
    ctx.fillRect(x, pad.t + ch - h, bw, h);
    ctx.fillStyle = "#7a85ad";
    ctx.fillText(p.label, x, H - 10);
  });

  // Targets overlay (planned mileage)
  if (opts.targets) {
    ctx.strokeStyle = "#b59cff";
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    opts.targets.forEach((t, i) => {
      const x = pad.l + i * (bw + gap) + gap / 2 + bw / 2;
      const yy = pad.t + ch - (t.y / yMax) * ch;
      if (i === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
