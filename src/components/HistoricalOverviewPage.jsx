import { useMemo, useState } from 'react';
import peruData from '../data/peruLstData.json';
import {
  EL_NINO_YEARS,
  get22MonthSeries,
  getNationalDepartment,
  HISTORICAL_BLUE_YEARS,
  MESES_22,
  placeNonOverlappingLabels,
  smoothCurveMonoHFC,
} from '../utils/peruChartMath';

/**
 * Construye una serie de 22 meses para una provincia combinando la estacionalidad mensual
 * de su departamento con el nivel anual real de la provincia (del CSV provincial).
 */
function getProvinceAdjusted22MonthSeries(dept, prov, year, mode) {
  const baseSeries = get22MonthSeries(dept, year, mode);
  if (!prov) return baseSeries;

  const yIdx = Math.min(Math.max(0, year - 2001), prov.yearly.length - 1);
  const provYearly = prov.yearly[yIdx];
  const deptYearly = dept.yearly[yIdx];
  if (provYearly === null || deptYearly === null) return baseSeries;

  const provBase =
    prov.yearly.slice(0, 20).reduce((a, b) => a + (b ?? 0), 0) / 20;
  const deptBase = dept.baselineYearly;

  const offset =
    mode === 'anomaly'
      ? (provYearly - provBase) - (deptYearly - deptBase)
      : provYearly - deptYearly;

  const rawValues = baseSeries.rawValues.map((v) =>
    mode === 'anomaly' ? Math.max(0, v + offset) : v + offset
  );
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
    smoothed,
    peak,
    peakMonthLabel: MESES_22[peakMonthIdx] || 'Ene',
  };
}

export default function HistoricalOverviewPage() {
  const nationalDept = useMemo(() => getNationalDepartment(), []);
  const allDepts = useMemo(() => [nationalDept, ...peruData.departments], [nationalDept]);

  const [selectedUbigeo, setSelectedUbigeo] = useState('000000');
  const [selectedProvUbigeo, setSelectedProvUbigeo] = useState('ALL');
  const [orangeYear, setOrangeYear] = useState(2023);
  const [mode, setMode] = useState('anomaly');
  const [enabledBlueYears, setEnabledBlueYears] = useState(() =>
    HISTORICAL_BLUE_YEARS.map((h) => h.year)
  );

  const activeDept = useMemo(
    () => allDepts.find((d) => d.ubigeo === selectedUbigeo) || nationalDept,
    [allDepts, selectedUbigeo, nationalDept]
  );

  const deptProvinces = useMemo(() => {
    if (selectedUbigeo === '000000') return peruData.provinces;
    return peruData.provinces.filter((p) => p.deptUbigeo === selectedUbigeo);
  }, [selectedUbigeo]);

  const activeProv = useMemo(() => {
    if (selectedProvUbigeo === 'ALL') return null;
    return deptProvinces.find((p) => p.ubigeo === selectedProvUbigeo) || null;
  }, [deptProvinces, selectedProvUbigeo]);

  // If a province from another department was picked, resolve its parent department
  const effectiveDept = useMemo(() => {
    if (!activeProv) return activeDept;
    const placedLabels = useMemo(() => {
    const activePeakY = yToPx(activeSeries.peak.y);
    const activePeakX = xToPx(0.3);
    const avoid = [
      {
        x1: activePeakX - 20,
        y1: activePeakY - 75,
        x2: activePeakX + 490,
        y2: activePeakY + 20,
      },
      {
        x1: activePeakX,
        y1: activePeakY - 16,
        x2: xToPx(activeSeries.peak.x) + 16,
        y2: activePeakY + 16,
      },
    ];
    if (topBlue) {
      const refY = yToPx(topBlue.series.peak.y);
      const refX = xToPx(Math.min(19.3, topBlue.series.peak.x + 2.2));
      avoid.push({ x1: refX - 20, y1: refY - 35, x2: refX + 230, y2: refY + 50 });
    }
    return placeNonOverlappingLabels(sortedAllLayers, xToPx, yToPx, avoid);
  }, [sortedAllLayers, activeSeries, topBlue, yMax, yMin]);

  return (
      peruData.departments.find((d) => d.ubigeo === activeProv.deptUbigeo) || activeDept
    );
  }, [activeProv, activeDept]);

  const activeSeries = useMemo(
    () => getProvinceAdjusted22MonthSeries(effectiveDept, activeProv, orangeYear, mode),
    [effectiveDept, activeProv, orangeYear, mode]
  );

  const BLUE_PALETTE_BY_RANK = ['#265EA8', '#447BB8', '#6498C8', '#8EB7DC', '#CBE0F2'];

  const blueLayers = useMemo(() => {
    return HISTORICAL_BLUE_YEARS.filter(
      (h) => h.year !== orangeYear && enabledBlueYears.includes(h.year)
    )
      .map((h) => ({
        ...h,
        series: getProvinceAdjusted22MonthSeries(effectiveDept, activeProv, h.year, mode),
      }))
      .sort((a, b) => b.series.peak.y - a.series.peak.y)
      .map((layer, idx) => ({
        ...layer,
        fill: BLUE_PALETTE_BY_RANK[Math.min(idx, BLUE_PALETTE_BY_RANK.length - 1)],
      }));
  }, [effectiveDept, activeProv, orangeYear, mode, enabledBlueYears]);

  // Unified layers sorted tallest (back) -> shortest (front)
  const sortedAllLayers = useMemo(() => {
    const activeLayer = {
      year: orangeYear,
      label: String(orangeYear),
      fill: '#EA4E1B',
      isActive: true,
      series: activeSeries,
    };
    const blues = blueLayers.map((b) => ({ ...b, isActive: false }));
    return [activeLayer, ...blues].sort((a, b) => b.series.peak.y - a.series.peak.y);
  }, [orangeYear, activeSeries, blueLayers]);

  const topBlue = blueLayers[0];

  // 1920 x 1080 compact top padding (no images/legends)
  const SVG_W = 1920;
  const SVG_H = 1080;
  const PAD = { top: 120, right: 70, bottom: 155, left: 100 };

  const yMax = useMemo(() => {
    if (mode === 'anomaly') {
      const m = Math.max(
        3.4,
        activeSeries.peak.y,
        ...blueLayers.map((b) => b.series.peak.y)
      );
      return Math.ceil((m + 0.35) * 2) / 2;
    }
    const m = Math.max(
      ...activeSeries.rawValues,
      ...blueLayers.flatMap((b) => b.series.rawValues)
    );
    return Math.ceil(m / 5) * 5 + 3;
  }, [mode, activeSeries, blueLayers]);

  const yMin = mode === 'anomaly' ? -0.78 : -10;
  const xToPx = (x) => PAD.left + (x / 23) * (SVG_W - PAD.left - PAD.right);
  const yToPx = (y) =>
    PAD.top + ((yMax - y) / (yMax - yMin)) * (SVG_H - PAD.top - PAD.bottom);

  const buildAreaPath = (pts) => {
    if (!pts.length) return '';
    const basePx = yToPx(0);
    return `M ${xToPx(pts[0].x).toFixed(1)},${basePx.toFixed(1)} L ${pts
      .map((p) => `${xToPx(p.x).toFixed(1)},${yToPx(p.y).toFixed(1)}`)
      .join(' L ')} L ${xToPx(pts[pts.length - 1].x).toFixed(1)},${basePx.toFixed(1)} Z`;
  };

  const buildLinePath = (pts) => {
    if (!pts.length) return '';
    return `M ${pts.map((p) => `${xToPx(p.x).toFixed(1)},${yToPx(p.y).toFixed(1)}`).join(' L ')}`;
  };

  const wavePaths = useMemo(() => {
    const waveScale = mode === 'anomaly' ? 1 : (yMax - yMin) / 4.5;
    return [0, 1, 2, 3].map((i) => {
      const pts = [];
      const n = 320;
      for (let k = 0; k < n; k++) {
        const x = 1 + (21 * k) / (n - 1);
        const y = (-0.09 - i * 0.052 + 0.015 * Math.sin(11 * x)) * waveScale;
        pts.push({ x, y });
      }
      return { id: i, alpha: 0.65 - i * 0.12, d: buildLinePath(pts) };
    });
  }, [mode, yMax, yMin]);

  const yTicks = useMemo(() => {
    if (mode === 'anomaly') {
      const ticks = [0, 1, 2, 3];
      if (yMax >= 4.2) ticks.push(4);
      if (yMax >= 5.2) ticks.push(5);
      return ticks.map((v) => ({ v, label: v === 0 ? '0' : `+${v}°C` }));
    }
    const ticks = [];
    for (let v = 0; v <= yMax; v += 10) ticks.push({ v, label: `${v}°C` });
    return ticks;
  }, [mode, yMax]);

  const yMonthScale = mode === 'anomaly' ? 1 : (yMax - yMin) / 4.5;
  const isElNinoActive = Boolean(EL_NINO_YEARS[orangeYear]);
  const regionTitle = activeProv
    ? `${activeProv.name} (${effectiveDept.name})`
    : effectiveDept.name;

  const brackets = [
    { xini: 0.65, xfin: 4.35, label: `Año previo (${orangeYear - 1})` },
    {
      xini: 4.65,
      xfin: 16.35,
      label: isElNinoActive ? `Año El Niño (${orangeYear})` : `Año ${orangeYear}`,
      highlight: isElNinoActive,
    },
    { xini: 16.65, xfin: 22.35, label: `Año siguiente (${orangeYear + 1})` },
  ];

  const placedLabels = useMemo(() => {
    const activePeakY = yToPx(activeSeries.peak.y);
    const activePeakX = xToPx(0.3);
    const avoid = [
      {
        x1: activePeakX - 20,
        y1: activePeakY - 75,
        x2: activePeakX + 490,
        y2: activePeakY + 20,
      },
      {
        x1: activePeakX,
        y1: activePeakY - 16,
        x2: xToPx(activeSeries.peak.x) + 16,
        y2: activePeakY + 16,
      },
    ];
    if (topBlue) {
      const refY = yToPx(topBlue.series.peak.y);
      const refX = xToPx(Math.min(19.3, topBlue.series.peak.x + 2.2));
      avoid.push({ x1: refX - 20, y1: refY - 35, x2: refX + 230, y2: refY + 50 });
    }
    return placeNonOverlappingLabels(sortedAllLayers, xToPx, yToPx, avoid);
  }, [sortedAllLayers, activeSeries, topBlue, yMax, yMin]);

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col justify-between gap-2 px-4 py-3 sm:px-6">
      {/* Top Filters: Departamento + Provincia + Año en naranja + Escala */}
      <div className="grid shrink-0 grid-cols-1 gap-4 border-b border-slate-200 pb-2.5 sm:grid-cols-4">
        <div>
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Departamento
          </label>
          <select
            value={selectedUbigeo}
            onChange={(e) => {
              setSelectedUbigeo(e.target.value);
              setSelectedProvUbigeo('ALL');
            }}
            className="w-full border-b border-slate-300 bg-transparent py-1 text-sm font-semibold text-slate-900 focus:border-[#0B4F4A] focus:outline-none"
          >
            {allDepts.map((d) => (
              <option key={d.ubigeo} value={d.ubigeo}>
                {d.ubigeo === '000000' ? d.name : `${d.code2} – ${d.name}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Provincia
          </label>
          <select
            value={selectedProvUbigeo}
            onChange={(e) => setSelectedProvUbigeo(e.target.value)}
            className="w-full border-b border-slate-300 bg-transparent py-1 text-sm font-semibold text-slate-900 focus:border-[#0B4F4A] focus:outline-none"
          >
            <option value="ALL">Todas ({deptProvinces.length})</option>
            {deptProvinces.map((p) => (
              <option key={p.ubigeo} value={p.ubigeo}>
                {p.name} ({p.ubigeo})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-[#EA4E1B]">
            Año en naranja
          </label>
          <select
            value={orangeYear}
            onChange={(e) => setOrangeYear(Number(e.target.value))}
            className="w-full border-b border-[#EA4E1B] bg-transparent py-1 text-sm font-bold text-[#EA4E1B] focus:outline-none"
          >
            {Array.from({ length: 24 }, (_, i) => 2025 - i).map((yr) => (
              <option key={yr} value={yr} className="text-slate-900">
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Escala (°C)
          </label>
          <div className="flex items-center gap-4 py-1 text-sm">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
              <input
                type="radio"
                name="histOverviewMode"
                checked={mode === 'anomaly'}
                onChange={() => setMode('anomaly')}
                className="accent-[#EA4E1B]"
              />
              <span>Grados extra (°C)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
              <input
                type="radio"
                name="histOverviewMode"
                checked={mode === 'lst'}
                onChange={() => setMode('lst')}
                className="accent-[#0B4F4A]"
              />
              <span>Temp. real (°C)</span>
            </label>
          </div>
        </div>
      </div>

      {/* Checkboxes for Blue Historical Layers */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-slate-500">
            Franjas azules ({enabledBlueYears.length}/{HISTORICAL_BLUE_YEARS.length}):
          </span>
          {HISTORICAL_BLUE_YEARS.map((h) => {
            const checked = enabledBlueYears.includes(h.year);
            const placedLabels = useMemo(() => {
    const activePeakY = yToPx(activeSeries.peak.y);
    const activePeakX = xToPx(0.3);
    const avoid = [
      {
        x1: activePeakX - 20,
        y1: activePeakY - 75,
        x2: activePeakX + 490,
        y2: activePeakY + 20,
      },
      {
        x1: activePeakX,
        y1: activePeakY - 16,
        x2: xToPx(activeSeries.peak.x) + 16,
        y2: activePeakY + 16,
      },
    ];
    if (topBlue) {
      const refY = yToPx(topBlue.series.peak.y);
      const refX = xToPx(Math.min(19.3, topBlue.series.peak.x + 2.2));
      avoid.push({ x1: refX - 20, y1: refY - 35, x2: refX + 230, y2: refY + 50 });
    }
    return placeNonOverlappingLabels(sortedAllLayers, xToPx, yToPx, avoid);
  }, [sortedAllLayers, activeSeries, topBlue, yMax, yMin]);

  return (
              <label key={h.year} className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setEnabledBlueYears((prev) =>
                      prev.includes(h.year)
                        ? prev.filter((y) => y !== h.year)
                        : [...prev, h.year]
                    )
                  }
                  className="accent-[#043F3B]"
                />
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: h.fill }}
                />
                <span className={checked ? 'font-semibold' : 'text-slate-400'}>{h.label}</span>
              </label>
            );
          })}
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <button
            onClick={() => setEnabledBlueYears(HISTORICAL_BLUE_YEARS.map((h) => h.year))}
            className="font-semibold text-[#043F3B] hover:underline"
          >
            Todas
          </button>
          <button
            onClick={() => setEnabledBlueYears([])}
            className="text-slate-400 hover:text-slate-700 hover:underline"
          >
            Ninguna
          </button>
        </div>
      </div>

      {/* Full 1920x1080 Copernicus Historical Chart */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center bg-white">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="xMidYMid meet"
          className="h-full max-h-full w-full select-none"
        >
          {/* Clean top title only (no images or legends) */}
          <g>
            <text x="100" y="42" fill="#0F172A" fontSize="28" fontWeight="700">
              {regionTitle} · Comparativa Histórica (Año {orangeYear} vs Históricos)
            </text>
            <text x="100" y="76" fill="#475569" fontSize="20">
              Curva naranja: {orangeYear} · Curvas azules: episodios históricos seleccionados
            </text>
          </g>

          {/* Horizontal Gridlines */}
          {yTicks.map((t) => (
            <g key={t.v}>
              <line
                x1={xToPx(0)}
                x2={xToPx(23)}
                y1={yToPx(t.v)}
                y2={yToPx(t.v)}
                stroke="#E2E8F0"
                strokeWidth="2"
              />
              <text
                x={PAD.left - 18}
                y={yToPx(t.v) + 7}
                textAnchor="end"
                fill="#64748B"
                fontSize="22"
                fontWeight="500"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Ocean Waves */}
          {wavePaths.map((w) => (
            <path
              key={w.id}
              d={w.d}
              fill="none"
              stroke="#6E9FCF"
              strokeOpacity={w.alpha}
              strokeWidth="2.4"
            />
          ))}

          {/* All layers sorted tallest (back) -> shortest (front) */}
          {sortedAllLayers.map((layer) =>
            mode === 'anomaly' ? (
              <path
                key={`${layer.year}-${layer.isActive ? 'act' : 'hist'}`}
                d={buildAreaPath(layer.series.smoothed)}
                fill={layer.fill}
                fillOpacity="1"
                stroke="white"
                strokeWidth="2.6"
              />
            ) : layer.isActive ? (
              <path
                key={`${layer.year}-act`}
                d={buildAreaPath(layer.series.smoothed)}
                fill="#EA4E1B"
                fillOpacity="0.26"
                stroke="#EA4E1B"
                strokeWidth="4.5"
              />
            ) : (
              <path
                key={`${layer.year}-hist`}
                d={buildLinePath(layer.series.smoothed)}
                fill="none"
                stroke={layer.fill}
                strokeOpacity="0.72"
                strokeWidth="3.2"
                strokeDasharray={layer.year === 2015 ? undefined : '8 6'}
              />
            )
          )}

          {/* Non-overlapping Year Labels INSIDE each colored band */}
          {placedLabels.map((lbl) => {
            const isLightBand = lbl.fill === '#8EB7DC' || lbl.fill === '#CBE0F2';
            const textColor = lbl.isActive
              ? 'white'
              : isLightBand
                ? '#163A5F'
                : 'white';
            const haloColor = lbl.isActive
              ? '#C2410C'
              : isLightBand
                ? 'white'
                : '#1E3A5F';
            return (
              <text
                key={`lbl-${lbl.key}`}
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                fill={textColor}
                fontSize={lbl.isActive ? '24' : '21'}
                fontWeight="800"
                paintOrder="stroke"
                stroke={haloColor}
                strokeWidth="5"
                strokeLinejoin="round"
              >
                {lbl.label}
              </text>
            );
          })}

          {/* Active Orange Peak Callout */}
          <g>
            <line
              x1={xToPx(0.3)}
              x2={xToPx(activeSeries.peak.x)}
              y1={yToPx(activeSeries.peak.y)}
              y2={yToPx(activeSeries.peak.y)}
              stroke="#EA4E1B"
              strokeDasharray="5 6"
              strokeWidth="3.2"
            />
            <circle
              cx={xToPx(activeSeries.peak.x)}
              cy={yToPx(activeSeries.peak.y)}
              r="8"
              fill="#EA4E1B"
              stroke="white"
              strokeWidth="2.5"
            />
            <text
              x={xToPx(0.3)}
              y={yToPx(activeSeries.peak.y) - 14}
              fill="#EA4E1B"
              fontSize="40"
              fontWeight="800"
              paintOrder="stroke"
              stroke="white"
              strokeWidth="8"
              strokeLinejoin="round"
            >
              {mode === 'anomaly'
                ? `+${activeSeries.peak.y.toFixed(2)} °C`
                : `${activeSeries.peak.y.toFixed(2)} °C`}
            </text>
            <text
              x={xToPx(0.3) + 205}
              y={yToPx(activeSeries.peak.y) - 20}
              fill="#B45309"
              fontSize="19"
              fontWeight="600"
              paintOrder="stroke"
              stroke="white"
              strokeWidth="6"
              strokeLinejoin="round"
            >
              {activeSeries.peakMonthLabel} {orangeYear} · pico
            </text>
          </g>

          {/* Highest Historical Blue Peak Callout */}
          {topBlue && (
            <g>
              <line
                x1={xToPx(topBlue.series.peak.x)}
                x2={xToPx(Math.min(22.0, topBlue.series.peak.x + 2.0))}
                y1={yToPx(topBlue.series.peak.y)}
                y2={yToPx(topBlue.series.peak.y)}
                stroke="#1D3E6E"
                strokeDasharray="5 6"
                strokeWidth="3"
              />
              <circle
                cx={xToPx(topBlue.series.peak.x)}
                cy={yToPx(topBlue.series.peak.y)}
                r="7"
                fill="#1D3E6E"
              />
              <text
                x={xToPx(Math.min(19.3, topBlue.series.peak.x + 2.2))}
                y={yToPx(topBlue.series.peak.y) + 8}
                fill="#1D3E6E"
                fontSize="34"
                fontWeight="800"
                paintOrder="stroke"
                stroke="white"
                strokeWidth="8"
                strokeLinejoin="round"
              >
                {mode === 'anomaly'
                  ? `+${topBlue.series.peak.y.toFixed(2)}°C`
                  : `${topBlue.series.peak.y.toFixed(2)}°C`}
              </text>
              <text
                x={xToPx(Math.min(19.3, topBlue.series.peak.x + 2.2))}
                y={yToPx(topBlue.series.peak.y) + 32}
                fill="#334155"
                fontSize="18"
                fontWeight="600"
                paintOrder="stroke"
                stroke="white"
                strokeWidth="6"
                strokeLinejoin="round"
              >
                Pico histórico ({topBlue.label})
              </text>
            </g>
          )}

          {/* 22 Month Labels */}
          {MESES_22.map((m, i) => (
            <text
              key={i}
              x={xToPx(i + 1)}
              y={yToPx(-0.42 * yMonthScale)}
              textAnchor="middle"
              fill="#64748B"
              fontSize="21"
              fontWeight="500"
            >
              {m}
            </text>
          ))}

          {/* 3 Period Brackets with generous margin */}
          {brackets.map((b) => {
            const yb = yToPx(-0.57 * yMonthScale);
            const yt = yToPx(-0.51 * yMonthScale);
            const placedLabels = useMemo(() => {
    const activePeakY = yToPx(activeSeries.peak.y);
    const activePeakX = xToPx(0.3);
    const avoid = [
      {
        x1: activePeakX - 20,
        y1: activePeakY - 75,
        x2: activePeakX + 490,
        y2: activePeakY + 20,
      },
      {
        x1: activePeakX,
        y1: activePeakY - 16,
        x2: xToPx(activeSeries.peak.x) + 16,
        y2: activePeakY + 16,
      },
    ];
    if (topBlue) {
      const refY = yToPx(topBlue.series.peak.y);
      const refX = xToPx(Math.min(19.3, topBlue.series.peak.x + 2.2));
      avoid.push({ x1: refX - 20, y1: refY - 35, x2: refX + 230, y2: refY + 50 });
    }
    return placeNonOverlappingLabels(sortedAllLayers, xToPx, yToPx, avoid);
  }, [sortedAllLayers, activeSeries, topBlue, yMax, yMin]);

  return (
              <g key={b.label}>
                <line
                  x1={xToPx(b.xini)}
                  x2={xToPx(b.xfin)}
                  y1={yb}
                  y2={yb}
                  stroke={b.highlight ? '#EA4E1B' : '#CBD5E1'}
                  strokeWidth="2.5"
                />
                <line
                  x1={xToPx(b.xini)}
                  x2={xToPx(b.xini)}
                  y1={yb}
                  y2={yt}
                  stroke={b.highlight ? '#EA4E1B' : '#CBD5E1'}
                  strokeWidth="2.5"
                />
                <line
                  x1={xToPx(b.xfin)}
                  x2={xToPx(b.xfin)}
                  y1={yb}
                  y2={yt}
                  stroke={b.highlight ? '#EA4E1B' : '#CBD5E1'}
                  strokeWidth="2.5"
                />
                <text
                  x={xToPx((b.xini + b.xfin) / 2)}
                  y={yb + 46}
                  textAnchor="middle"
                  fill={b.highlight ? '#EA4E1B' : '#64748B'}
                  fontWeight={b.highlight ? '700' : '500'}
                  fontSize="21"
                >
                  {b.label}
                </text>
              </g>
            );
          })}

          {/* Baseline note */}
          <text
            x={xToPx(22.1)}
            y={yToPx(0.08 * yMonthScale)}
            textAnchor="end"
            fill="#334155"
            fontSize="20"
            fontStyle="italic"
            fontWeight="600"
            paintOrder="stroke"
            stroke="white"
            strokeWidth="8"
            strokeLinejoin="round"
          >
            Línea base: promedio 2001–2020
          </text>
        </svg>
      </div>
    </div>
  );
}
