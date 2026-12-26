import peruData from '../data/peruLstData.json';

export const MESES_22 = [
  'Sep', 'Oct', 'Nov', 'Dic',
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
];

export const EL_NINO_YEARS = {
  2002: 'El Niño Moderado',
  2009: 'El Niño Moderado',
  2015: 'El Niño Extraordinario',
  2016: 'El Niño Extraordinario',
  2023: 'El Niño Costero / Global',
  2024: 'El Niño / Post-Niño',
};

export const HISTORICAL_BLUE_YEARS = [
  { year: 2015, label: '2015-16', fill: '#265EA8' },
  { year: 2023, label: '2023-24', fill: '#447BB8' },
  { year: 2009, label: '2009-10', fill: '#6498C8' },
  { year: 2019, label: '2019-20', fill: '#8EB7DC' },
  { year: 2004, label: '2004-05', fill: '#CBE0F2' },
];

/**
 * Fritsch-Carlson monotone cubic Hermite spline (equivalente a splinefun(..., method = "monoH.FC") en R)
 */
export function smoothCurveMonoHFC(xs, ys, nOut = 260) {
  const n = xs.length;
  if (n < 2) return xs.map((x, i) => ({ x, y: Math.max(0, ys[i] ?? 0) }));

  const dx = new Array(n - 1);
  const dy = new Array(n - 1);
  const m = new Array(n - 1);

  for (let i = 0; i < n - 1; i++) {
    dx[i] = xs[i + 1] - xs[i];
    dy[i] = ys[i + 1] - ys[i];
    m[i] = dy[i] / dx[i];
  }

  const c1 = new Array(n);
  c1[0] = m[0];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      c1[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      c1[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
    }
  }
  c1[n - 1] = m[n - 2];

  const c2 = new Array(n - 1);
  const c3 = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    const invDx = 1 / dx[i];
    const common = c1[i] + c1[i + 1] - 2 * m[i];
    c2[i] = (m[i] - c1[i] - common) * invDx;
    c3[i] = common * invDx * invDx;
  }

  const xMin = xs[0];
  const xMax = xs[n - 1];
  const out = [];
  for (let k = 0; k < nOut; k++) {
    const x = xMin + ((xMax - xMin) * k) / (nOut - 1);
    let i = n - 2;
    for (let j = 0; j < n - 1; j++) {
      if (x <= xs[j + 1]) {
        i = j;
        break;
      }
    }
    const t = x - xs[i];
    const yRaw = ys[i] + c1[i] * t + c2[i] * t * t + c3[i] * t * t * t;
    out.push({ x, y: Math.max(0, yRaw) });
  }
  return out;
}

export function getNationalDepartment() {
  const depts = peruData.departments;
  const nMonths = peruData.months.length;
  const nYears = peruData.years.length;

  const monthly = new Array(nMonths).fill(0);
  for (let m = 0; m < nMonths; m++) {
    let sum = 0;
    let cnt = 0;
    for (const d of depts) {
      if (d.monthly[m] !== null && d.monthly[m] !== undefined) {
        sum += d.monthly[m];
        cnt++;
      }
    }
    monthly[m] = cnt > 0 ? Math.round((sum / cnt) * 1000) / 1000 : 0;
  }

  const yearly = new Array(nYears).fill(0);
  for (let y = 0; y < nYears; y++) {
    let sum = 0;
    let cnt = 0;
    for (const d of depts) {
      if (d.yearly[y] !== null && d.yearly[y] !== undefined) {
        sum += d.yearly[y];
        cnt++;
      }
    }
    yearly[y] = cnt > 0 ? Math.round((sum / cnt) * 1000) / 1000 : 0;
  }

  const baselineMonthly = new Array(12).fill(0);
  for (let m = 0; m < 12; m++) {
    let sum = 0;
    let cnt = 0;
    for (let y = 0; y < 20; y++) {
      sum += monthly[y * 12 + m];
      cnt++;
    }
    baselineMonthly[m] = Math.round((sum / cnt) * 1000) / 1000;
  }

  const baseY = yearly.slice(0, 20);
  const baselineYearly =
    Math.round((baseY.reduce((a, b) => a + b, 0) / baseY.length) * 1000) / 1000;

  return {
    ubigeo: '000000',
    code2: '00',
    name: 'Perú (Promedio Nacional)',
    monthly,
    yearly,
    baselineMonthly,
    baselineYearly,
  };
}

export function get22MonthSeries(dept, year, mode = 'anomaly') {
  const startIdx = (year - 2001 - 1) * 12 + 8; // Sep of year-1
  const rawValues = [];
  const anomalies = [];
  const absValues = [];
  const xs = [];

  for (let k = 0; k < 22; k++) {
    const idx = startIdx + k;
    if (idx < 0 || idx >= dept.monthly.length || dept.monthly[idx] === null || dept.monthly[idx] === undefined) {
      break;
    }
    const monthOfYear = (8 + k) % 12; // 0=Jan..11=Dec
    const lst = dept.monthly[idx];
    const base = dept.baselineMonthly[monthOfYear];
    const anom = Math.round((lst - base) * 1000) / 1000;

    xs.push(k + 1);
    absValues.push(lst);
    anomalies.push(anom);
    rawValues.push(mode === 'anomaly' ? Math.max(0, anom) : lst);
  }

  const nPts = Math.max(30, Math.round((xs.length / 22) * 260));
  const smoothed = smoothCurveMonoHFC(xs, rawValues, nPts);
  let peak = smoothed[0] || { x: 1, y: 0 };
  let peakMonthIdx = 0;
  for (let i = 0; i < rawValues.length; i++) {
    if (rawValues[i] > rawValues[peakMonthIdx]) peakMonthIdx = i;
  }
  for (const pt of smoothed) {
    if (pt.y > peak.y) peak = pt;
  }

  return {
    year,
    xs,
    rawValues,
    anomalies,
    absValues,
    smoothed,
    peak,
    peakMonthLabel: MESES_22[peakMonthIdx] || 'Ene',
  };
}

/**
 * Ajusta la serie mensual de 22 meses de un departamento usando el nivel anual real
 * de una provincia o distrito seleccionado (Departamento -> Provincia -> Distrito).
 */
export function getRegionAdjusted22MonthSeries(dept, prov, dist, year, mode) {
  const baseSeries = get22MonthSeries(dept, year, mode);
  const subRegion = dist || prov;
  if (!subRegion) return baseSeries;

  const yIdx = Math.min(Math.max(0, year - 2001), subRegion.yearly.length - 1);
  const subYearly = subRegion.yearly[yIdx];
  const deptYearly = dept.yearly[yIdx];
  if (subYearly === null || subYearly === undefined || deptYearly === null || deptYearly === undefined) {
    return baseSeries;
  }

  const subBase = subRegion.yearly.slice(0, 20).reduce((a, b) => a + (b ?? 0), 0) / 20;
  const deptBase = dept.baselineYearly;
  const offset =
    mode === 'anomaly' ? (subYearly - subBase) - (deptYearly - deptBase) : subYearly - deptYearly;

  const rawValues = baseSeries.rawValues.map((v) =>
    mode === 'anomaly' ? Math.max(0, v + offset) : v + offset
  );
  const absValues = baseSeries.absValues.map((v) => v + offset);
  const anomalies = baseSeries.anomalies.map((v) => v + offset);

  const xs = baseSeries.xs;
  const nPts = Math.max(30, Math.round((xs.length / 22) * 260));
  const smoothed = smoothCurveMonoHFC(xs, rawValues, nPts);

  let peak = smoothed[0] || { x: 1, y: 0 };
  let peakMonthIdx = 0;
  for (let i = 0; i < rawValues.length; i++) {
    if (rawValues[i] > rawValues[peakMonthIdx]) peakMonthIdx = i;
  }
  for (const pt of smoothed) {
    if (pt.y > peak.y) peak = pt;
  }

  return {
    ...baseSeries,
    rawValues,
    absValues,
    anomalies,
    smoothed,
    peak,
    peakMonthLabel: MESES_22[peakMonthIdx] || 'Ene',
  };
}

/**
 * Calcula posiciones dentro de cada franja de color evitando cualquier colisión entre etiquetas
 * y con los recuadros de picos (+X.XX °C).
 */
export function placeNonOverlappingLabels(layers, xToPx, yToPx, avoidBoxes = []) {
  const placed = [];
  const BOX_W = 135;
  const BOX_H = 38;

  const overlapsAny = (cx, cy) => {
    for (const b of avoidBoxes) {
      if (
        cx + BOX_W / 2 > b.x1 &&
        cx - BOX_W / 2 < b.x2 &&
        cy + BOX_H / 2 > b.y1 &&
        cy - BOX_H / 2 < b.y2
      ) {
        return true;
      }
    }
    for (const p of placed) {
      if (Math.abs(cx - p.x) < BOX_W && Math.abs(cy - p.y) < BOX_H) {
        return true;
      }
    }
    return false;
  };

  // Process from frontmost (shortest) to backmost (tallest) so front labels get priority inside their bands
  const frontToBack = [...layers].reverse();
  const baseLinePx = yToPx(0);

  for (const layer of frontToBack) {
    const pts = layer.series.smoothed;
    if (!pts.length) continue;

    const peakX = layer.series.peak.x;
    const peakY = layer.series.peak.y;
    const baseCandidates = [
      { x: peakX, y: Math.max(0.14, peakY * 0.62) },
      { x: peakX, y: Math.max(0.14, peakY * 0.40) },
      { x: peakX, y: Math.max(0.14, peakY * 0.82) },
    ];

    // Dense sampling along the curve sorted by height descending so any non-overlapping spot inside the band is found
    const sampled = [...pts]
      .filter((_, idx) => idx % 8 === 0)
      .sort((a, b) => b.y - a.y)
      .filter((pt) => pt.y > 0.25)
      .flatMap((pt) => [
        { x: pt.x, y: Math.max(0.14, pt.y * 0.65) },
        { x: pt.x, y: Math.max(0.14, pt.y * 0.40) },
      ]);

    const candidates = [...baseCandidates, ...sampled];
    let chosen = null;

    for (const cand of candidates) {
      const cx = xToPx(cand.x);
      const cy = Math.min(baseLinePx - 20, yToPx(cand.y));
      if (!overlapsAny(cx, cy)) {
        chosen = { x: cx, y: cy };
        break;
      }
    }

    // Never draw a label if it would overlap another label or peak callout
    if (!chosen) continue;

    placed.push({
      key: `${layer.year}-${layer.isActive ? 'act' : 'hist'}`,
      label: layer.label,
      isActive: layer.isActive,
      fill: layer.fill,
      x: chosen.x,
      y: chosen.y,
    });
  }

  return placed;
}

export function getInterpretiveSentence(deptName, year, series, yearlyAnom, mode) {
  const elNinoTag = EL_NINO_YEARS[year];
  const peakVal = series.peak.y;
  if (mode === 'anomaly') {
    const intensity =
      peakVal >= 2.0
        ? 'un calentamiento anómalo muy fuerte'
        : peakVal >= 1.0
          ? 'un calentamiento moderado por encima de lo normal'
          : 'condiciones térmicas cercanas o por debajo del promedio histórico';
    const ninoNote = elNinoTag ? ` (coincidente con ${elNinoTag})` : '';
    const annualNote =
      yearlyAnom !== null
        ? ` En el balance anual, ${year} estuvo ${yearlyAnom >= 0 ? '+' : ''}${yearlyAnom.toFixed(2)} °C respecto al promedio 2001-2020.`
        : '';
    return `En ${deptName}, la ventana ${year - 1}-${year + 1}${ninoNote} alcanzó un pico de +${peakVal.toFixed(2)} °C alrededor de ${series.peakMonthLabel}, reflejando ${intensity}.${annualNote}`;
  }
  return `En ${deptName}, la temperatura superficial promedio (LST) durante la ventana ${year - 1}-${year + 1} alcanzó su máximo de ${peakVal.toFixed(2)} °C en ${series.peakMonthLabel}, mostrando el ciclo estacional real de la superficie terrestre.`;
}
