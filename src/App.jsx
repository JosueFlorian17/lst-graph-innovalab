import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import HistoricalOverviewPage from './components/HistoricalOverviewPage';
import peruData from './data/peruLstData.json';
import {
  EL_NINO_YEARS,
  get22MonthSeries,
  getNationalDepartment,
  HISTORICAL_BLUE_YEARS,
  MESES_22,
} from './utils/peruChartMath';

const MIN_YEAR = 2002;
const MAX_YEAR = 2025;

export default function App() {
  const nationalDept = useMemo(() => getNationalDepartment(), []);
  const allDepartments = useMemo(
    () => [nationalDept, ...peruData.departments],
    [nationalDept]
  );

  const [pageTab, setPageTab] = useState('explorer'); // 'explorer' | 'overview'
  const [selectedUbigeo, setSelectedUbigeo] = useState('000000');
  const [selectedProvUbigeo, setSelectedProvUbigeo] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState(2023);
  const [mode, setMode] = useState('anomaly'); // 'anomaly' (grados extra) | 'lst' (temperatura real)
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(750);
  const [hoverIdx, setHoverIdx] = useState(null);
  const [customImageUrl, setCustomImageUrl] = useState('/nino34.jpg');
  const fileInputRef = useRef(null);

  const [rankLevel, setRankLevel] = useState('province'); // 'province' | 'district'
  const [rankOrder, setRankOrder] = useState('max'); // 'max' | 'min'
  const [enabledBlueYears, setEnabledBlueYears] = useState(() =>
    HISTORICAL_BLUE_YEARS.map((h) => h.year)
  );

  const activeDept = useMemo(
    () => allDepartments.find((d) => d.ubigeo === selectedUbigeo) || nationalDept,
    [allDepartments, selectedUbigeo, nationalDept]
  );

  const deptProvinces = useMemo(() => {
    if (selectedUbigeo === '000000') return peruData.provinces;
    return peruData.provinces.filter((p) => p.deptUbigeo === selectedUbigeo);
  }, [selectedUbigeo]);

  const deptDistricts = useMemo(() => {
    let list =
      selectedUbigeo === '000000'
        ? peruData.districts
        : peruData.districts.filter((d) => d.deptUbigeo === selectedUbigeo);
    if (selectedProvUbigeo !== 'ALL') {
      list = list.filter((d) => d.provUbigeo === selectedProvUbigeo);
    }
    return list;
  }, [selectedUbigeo, selectedProvUbigeo]);

  useEffect(() => {
    setSelectedProvUbigeo('ALL');
  }, [selectedUbigeo]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setSelectedYear((prev) => (prev >= MAX_YEAR ? MIN_YEAR : prev + 1));
    }, speedMs);
    return () => clearInterval(timer);
  }, [isPlaying, speedMs]);

  const activeSeries = useMemo(
    () => get22MonthSeries(activeDept, selectedYear, mode),
    [activeDept, selectedYear, mode]
  );

  const blueSeriesList = useMemo(() => {
    return HISTORICAL_BLUE_YEARS.filter(
      (h) => h.year !== selectedYear && enabledBlueYears.includes(h.year)
    ).map((h) => ({
      ...h,
      series: get22MonthSeries(activeDept, h.year, mode),
    }));
  }, [activeDept, selectedYear, mode, enabledBlueYears]);

  const sortedBlueLayers = useMemo(() => {
    return [...blueSeriesList].sort((a, b) => b.series.peak.y - a.series.peak.y);
  }, [blueSeriesList]);

  // Unified layers sorted from tallest (back) to shortest (front) so shorter curves are never hidden
  const sortedAllLayers = useMemo(() => {
    const activeLayer = {
      year: selectedYear,
      label: String(selectedYear),
      fill: '#EA4E1B',
      isActive: true,
      series: activeSeries,
    };
    const blues = blueSeriesList.map((b) => ({ ...b, isActive: false }));
    return [activeLayer, ...blues].sort((a, b) => b.series.peak.y - a.series.peak.y);
  }, [selectedYear, activeSeries, blueSeriesList]);

  const ref2015 = useMemo(
    () => get22MonthSeries(activeDept, 2015, mode),
    [activeDept, mode]
  );

  // 1920 x 1080 internal resolution; PAD.top = 290 reserves space for map + double-arrow legend above +3°C
  const SVG_W = 1920;
  const SVG_H = 1080;
  const PAD = { top: 290, right: 70, bottom: 160, left: 100 };

  const yMax = useMemo(() => {
    if (mode === 'anomaly') {
      const maxVal = Math.max(
        3.4,
        activeSeries.peak.y,
        ...blueSeriesList.map((b) => b.series.peak.y)
      );
      return Math.ceil((maxVal + 0.35) * 2) / 2;
    }
    const maxLst = Math.max(
      ...activeSeries.rawValues,
      ...blueSeriesList.flatMap((b) => b.series.rawValues)
    );
    return Math.ceil(maxLst / 5) * 5 + 3;
  }, [mode, activeSeries, blueSeriesList]);

  const yMin = mode === 'anomaly' ? -0.78 : -10;

  const xToPx = (x) => PAD.left + (x / 23) * (SVG_W - PAD.left - PAD.right);
  const yToPx = (y) =>
    PAD.top + ((yMax - y) / (yMax - yMin)) * (SVG_H - PAD.top - PAD.bottom);

  const buildAreaPath = (pts) => {
    if (!pts.length) return '';
    const basePx = yToPx(0);
    const startPx = xToPx(pts[0].x);
    const endPx = xToPx(pts[pts.length - 1].x);
    const lineSegs = pts.map((p) => `${xToPx(p.x).toFixed(1)},${yToPx(p.y).toFixed(1)}`);
    return `M ${startPx.toFixed(1)},${basePx.toFixed(1)} L ${lineSegs.join(' L ')} L ${endPx.toFixed(1)},${basePx.toFixed(1)} Z`;
  };

  const buildLinePath = (pts) => {
    if (!pts.length) return '';
    return (
      'M ' +
      pts.map((p) => `${xToPx(p.x).toFixed(1)},${yToPx(p.y).toFixed(1)}`).join(' L ')
    );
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
      return {
        id: i,
        alpha: 0.65 - i * 0.12,
        d: buildLinePath(pts),
      };
    });
  }, [mode, yMax, yMin]);

  const yTicks = useMemo(() => {
    if (mode === 'anomaly') {
      const ticks = [0, 1, 2, 3];
      if (yMax >= 4.2) ticks.push(4);
      if (yMax >= 5.2) ticks.push(5);
      return ticks.map((v) => ({
        v,
        label: v === 0 ? '0' : `+${v}°C`,
      }));
    }
    const step = 10;
    const ticks = [];
    for (let v = 0; v <= yMax; v += step) {
      ticks.push({ v, label: `${v}°C` });
    }
    return ticks;
  }, [mode, yMax]);

  const yearIdx = Math.min(selectedYear - 2001, peruData.years.length - 1);
  const rankingYear = peruData.years[yearIdx];
  const activeYearlyMean =
    selectedYear <= 2024
      ? (activeDept.yearly[yearIdx] ?? null)
      : (() => {
          // Promedio Ene-Jul 2025 desde datos mensuales
          const vals = activeDept.monthly.slice(24 * 12).filter((v) => v !== null && v !== undefined);
          return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        })();

  const rankingRows = useMemo(() => {
    const source = rankLevel === 'province' ? deptProvinces : deptDistricts;
    const mapped = source
      .map((item) => {
        const val = item.yearly[yearIdx];
        if (val === null || val === undefined) return null;
        return {
          ubigeo: item.ubigeo,
          title:
            rankLevel === 'province'
              ? item.name.toUpperCase()
              : item.provName.toUpperCase(),
          subtitle: item.ubigeo,
          val,
        };
      })
      .filter(Boolean);

    mapped.sort((a, b) => (rankOrder === 'max' ? b.val - a.val : a.val - b.val));
    return mapped.slice(0, 10);
  }, [rankLevel, rankOrder, deptProvinces, deptDistricts, yearIdx]);

  const yMonthScale = mode === 'anomaly' ? 1 : (yMax - yMin) / 4.5;
  const isElNinoActive = Boolean(EL_NINO_YEARS[selectedYear]);

  const brackets = useMemo(() => {
    return [
      { xini: 0.65, xfin: 4.35, label: `Año previo (${selectedYear - 1})` },
      {
        xini: 4.65,
        xfin: 16.35,
        label: isElNinoActive ? `Año El Niño (${selectedYear})` : `Año ${selectedYear}`,
        highlight: isElNinoActive,
      },
      { xini: 16.65, xfin: 22.35, label: `Año siguiente (${selectedYear + 1})` },
    ];
  }, [selectedYear, isElNinoActive]);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCustomImageUrl(url);
  };

  const activePeakY = yToPx(activeSeries.peak.y);
  const activePeakLabelX = xToPx(0.3);

  return (
    <div className="min-h-screen bg-white text-slate-900 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      {/* Dark teal header matching InnovaLab style: no logo, title "Temperaturas promedio", tabs on right */}
      <header className="w-full shrink-0 bg-[#043F3B] text-white">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between px-4 py-2.5 sm:px-6">
          <h1 className="text-sm font-bold tracking-tight sm:text-base">
            Temperaturas promedio
          </h1>

          <nav className="flex items-center gap-6 text-xs sm:text-sm">
            <button
              onClick={() => setPageTab('explorer')}
              className={`pb-0.5 transition ${
                pageTab === 'explorer'
                  ? 'border-b-2 border-teal-300 font-semibold text-white'
                  : 'text-teal-100/75 hover:text-white'
              }`}
            >
              Explorador por año
            </button>
            <button
              onClick={() => {
                setIsPlaying(false);
                setPageTab('overview');
              }}
              className={`pb-0.5 transition ${
                pageTab === 'overview'
                  ? 'border-b-2 border-teal-300 font-semibold text-white'
                  : 'text-teal-100/75 hover:text-white'
              }`}
            >
              Panorama histórico
            </button>
          </nav>
        </div>
      </header>

      {pageTab === 'overview' ? (
        <HistoricalOverviewPage />
      ) : (
        <main className="mx-auto grid min-h-0 w-full max-w-[1680px] flex-1 grid-cols-1 gap-6 px-4 py-3 sm:px-6 lg:grid-cols-12">
        {/* Left/Main Column: fits 100% inside 1920x1080 without scrolling */}
        <section className="flex min-h-0 flex-col justify-between gap-2 lg:col-span-9">
          {/* Flat Minimal Filters */}
          <div className="grid shrink-0 grid-cols-1 gap-4 border-b border-slate-200 pb-2.5 sm:grid-cols-3">
            <div>
              <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Departamento
              </label>
              <select
                value={selectedUbigeo}
                onChange={(e) => setSelectedUbigeo(e.target.value)}
                className="w-full border-b border-slate-300 bg-transparent py-1 text-sm font-semibold text-slate-900 focus:border-[#0B4F4A] focus:outline-none"
              >
                {allDepartments.map((d) => (
                  <option key={d.ubigeo} value={d.ubigeo}>
                    {d.ubigeo === '000000' ? d.name : `${d.code2} – ${d.name}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Provincia (filtra distritos)
              </label>
              <select
                value={selectedProvUbigeo}
                onChange={(e) => setSelectedProvUbigeo(e.target.value)}
                className="w-full border-b border-slate-300 bg-transparent py-1 text-sm font-semibold text-slate-900 focus:border-[#0B4F4A] focus:outline-none"
              >
                <option value="ALL">Todas las provincias ({deptProvinces.length})</option>
                {deptProvinces.map((p) => (
                  <option key={p.ubigeo} value={p.ubigeo}>
                    {p.name} ({p.ubigeo})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Escala (°C)
              </label>
              <div className="flex items-center gap-5 py-1 text-sm">
                <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
                  <input
                    type="radio"
                    name="lstMode"
                    checked={mode === 'anomaly'}
                    onChange={() => setMode('anomaly')}
                    className="accent-[#EA4E1B]"
                  />
                  <span>Grados extra (°C)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
                  <input
                    type="radio"
                    name="lstMode"
                    checked={mode === 'lst'}
                    onChange={() => setMode('lst')}
                    className="accent-[#0B4F4A]"
                  />
                  <span>Temperatura real (°C)</span>
                </label>
              </div>
            </div>
          </div>

          {/* 1920x1080 SVG Chart scaled to fit remaining viewport height */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center bg-white">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              preserveAspectRatio="xMidYMid meet"
              className="h-full max-h-full w-full select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Top-left region summary + photo slot + color scale ALL in the upper band (y=20..240) */}
              <g>
                <text x="100" y="38" fill="#0F172A" fontSize="26" fontWeight="700">
                  {activeDept.name} · Año {selectedYear}
                </text>
                <text x="100" y="68" fill="#475569" fontSize="19">
                  Media anual:{' '}
                  {activeYearlyMean !== null ? `${activeYearlyMean.toFixed(2)} °C` : '—'} · Base
                  2001–20: {activeDept.baselineYearly.toFixed(1)} °C · {deptProvinces.length}{' '}
                  provincias · {deptDistricts.length} distritos
                </text>

                {/* Photo Slot + Copernicus Double-Arrow Legend directly below it */}
                <g
                  className="cursor-pointer"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <text x="100" y="98" fill="#0F172A" fontSize="17" fontWeight="600">
                    Dónde se mide el índice (Niño 3.4)
                  </text>
                  {customImageUrl ? (
                    <image
                      href={customImageUrl}
                      x="100"
                      y="106"
                      width="520"
                      height="112"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  ) : (
                    <g>
                      <rect
                        x="100"
                        y="106"
                        width="520"
                        height="112"
                        rx="6"
                        fill="#F8FAFC"
                        stroke="#CBD5E1"
                        strokeDasharray="8 6"
                        strokeWidth="2"
                      />
                      <text
                        x="360"
                        y="168"
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize="18"
                        fontWeight="600"
                      >
                        Tu imagen .png / .jpg (clic para cargar)
                      </text>
                    </g>
                  )}
                </g>

                {/* Double-arrow Copernicus color bar centered directly below the map */}
                <g transform="translate(100, 240)">
                  <text
                    x="260"
                    y="-4"
                    textAnchor="middle"
                    fill="#334155"
                    fontSize="15"
                    fontWeight="600"
                  >
                    Grados extra de temperatura superficial en {selectedYear} (°C)
                  </text>
                  <polygon points="0,12 28,4 28,20" fill="#1E3A8A" />
                  {[
                    '#1E3A8A',
                    '#2563EB',
                    '#60A5FA',
                    '#93C5FD',
                    '#DBEAFE',
                    '#F1F5F9',
                    '#FEF9C3',
                    '#FDE047',
                    '#FDBA74',
                    '#FB923C',
                    '#EA4E1B',
                    '#B91C1C',
                  ].map((col, idx) => (
                    <rect
                      key={col}
                      x={28 + idx * 38.6}
                      y="4"
                      width="38.8"
                      height="16"
                      fill={col}
                    />
                  ))}
                  <polygon points="520,12 491.2,4 491.2,20" fill="#B91C1C" />
                  {[
                    { lbl: '-3', x: 28 },
                    { lbl: '-2', x: 105 },
                    { lbl: '-1', x: 182 },
                    { lbl: '0', x: 260 },
                    { lbl: '+1', x: 337 },
                    { lbl: '+2', x: 414 },
                    { lbl: '+3', x: 491 },
                  ].map((t) => (
                    <text
                      key={t.lbl}
                      x={t.x}
                      y="36"
                      fill="#64748B"
                      fontSize="14"
                      textAnchor="middle"
                    >
                      {t.lbl}
                    </text>
                  ))}
                </g>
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

              {/* Compact Ocean Waves */}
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

              {/* All layers sorted tallest (back) -> shortest (front) so shortest is NEVER covered */}
              {sortedAllLayers.map((layer) =>
                mode === 'anomaly' ? (
                  <path
                    key={`${layer.year}-${layer.isActive ? 'act' : 'hist'}`}
                    d={buildAreaPath(layer.series.smoothed)}
                    fill={layer.fill}
                    fillOpacity={layer.isActive ? '0.92' : '0.82'}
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
                    strokeOpacity="0.7"
                    strokeWidth="3.2"
                    strokeDasharray={layer.year === 2015 ? undefined : '8 6'}
                  />
                )
              )}

              {/* Direct Year Labels on EACH Mountain Crest */}
              {sortedAllLayers.map((layer) => {
                const px = xToPx(layer.series.peak.x);
                const py = yToPx(layer.series.peak.y);
                return (
                  <text
                    key={`lbl-${layer.year}-${layer.isActive ? 'act' : 'hist'}`}
                    x={px}
                    y={Math.min(yToPx(0.15), py + 32)}
                    textAnchor="middle"
                    fill={layer.isActive ? 'white' : '#1E3A5F'}
                    fontSize={layer.isActive ? '24' : '22'}
                    fontWeight="800"
                    paintOrder="stroke"
                    stroke={layer.isActive ? '#C2410C' : 'white'}
                    strokeWidth={layer.isActive ? '5' : '6'}
                    strokeLinejoin="round"
                  >
                    {layer.label}
                  </text>
                );
              })}

              {/* Peak Callout for Active Year */}
              <g>
                <line
                  x1={xToPx(0.3)}
                  x2={xToPx(activeSeries.peak.x)}
                  y1={activePeakY}
                  y2={activePeakY}
                  stroke="#EA4E1B"
                  strokeDasharray="5 6"
                  strokeWidth="3.2"
                />
                <circle
                  cx={xToPx(activeSeries.peak.x)}
                  cy={activePeakY}
                  r="8"
                  fill="#EA4E1B"
                  stroke="white"
                  strokeWidth="2.5"
                />
                <text
                  x={activePeakLabelX}
                  y={activePeakY - 14}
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
                  x={activePeakLabelX + 205}
                  y={activePeakY - 20}
                  fill="#B45309"
                  fontSize="19"
                  fontWeight="600"
                  paintOrder="stroke"
                  stroke="white"
                  strokeWidth="6"
                  strokeLinejoin="round"
                >
                  {activeSeries.peakMonthLabel} {selectedYear} · pico
                </text>
              </g>

              {/* Reference Peak Callout (2015–16) */}
              {selectedYear !== 2015 && enabledBlueYears.includes(2015) && (
                <g>
                  <line
                    x1={xToPx(ref2015.peak.x)}
                    x2={xToPx(Math.min(22.0, ref2015.peak.x + 2.0))}
                    y1={yToPx(ref2015.peak.y)}
                    y2={yToPx(ref2015.peak.y)}
                    stroke="#1D3E6E"
                    strokeDasharray="5 6"
                    strokeWidth="3"
                  />
                  <circle
                    cx={xToPx(ref2015.peak.x)}
                    cy={yToPx(ref2015.peak.y)}
                    r="7"
                    fill="#1D3E6E"
                  />
                  <text
                    x={xToPx(Math.min(19.3, ref2015.peak.x + 2.2))}
                    y={yToPx(ref2015.peak.y) + 8}
                    fill="#1D3E6E"
                    fontSize="34"
                    fontWeight="800"
                    paintOrder="stroke"
                    stroke="white"
                    strokeWidth="8"
                    strokeLinejoin="round"
                  >
                    {mode === 'anomaly'
                      ? `+${ref2015.peak.y.toFixed(2)}°C`
                      : `${ref2015.peak.y.toFixed(2)}°C`}
                  </text>
                  <text
                    x={xToPx(Math.min(19.3, ref2015.peak.x + 2.2))}
                    y={yToPx(ref2015.peak.y) + 32}
                    fill="#334155"
                    fontSize="18"
                    fontWeight="600"
                    paintOrder="stroke"
                    stroke="white"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  >
                    El Niño 2015–16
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
                  fill={hoverIdx === i ? '#EA4E1B' : '#64748B'}
                  fontSize="21"
                  fontWeight={hoverIdx === i ? '700' : '500'}
                >
                  {m}
                </text>
              ))}

              {/* Dynamic 3 Period Brackets */}
              {brackets.map((b) => {
                const yb = yToPx(-0.57 * yMonthScale);
                const yt = yToPx(-0.51 * yMonthScale);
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

              {/* Hover Columns (only for months with available data) */}
              {activeSeries.rawValues.map((_, i) => {
                const colW = (xToPx(2) - xToPx(1)) * 0.98;
                return (
                  <rect
                    key={i}
                    x={xToPx(i + 1) - colW / 2}
                    y={PAD.top}
                    width={colW}
                    height={SVG_H - PAD.top - PAD.bottom}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(i)}
                  />
                );
              })}

              {/* Hover Crosshair */}
              {hoverIdx !== null && hoverIdx < activeSeries.rawValues.length && (
                <g pointerEvents="none">
                  <line
                    x1={xToPx(hoverIdx + 1)}
                    x2={xToPx(hoverIdx + 1)}
                    y1={PAD.top}
                    y2={yToPx(0)}
                    stroke="#94A3B8"
                    strokeDasharray="6 6"
                    strokeWidth="2"
                  />
                  <circle
                    cx={xToPx(hoverIdx + 1)}
                    cy={yToPx(activeSeries.rawValues[hoverIdx])}
                    r="9"
                    fill="#EA4E1B"
                    stroke="white"
                    strokeWidth="3"
                  />
                </g>
              )}
            </svg>

            {hoverIdx !== null && hoverIdx < activeSeries.rawValues.length && (
              <div className="pointer-events-none absolute right-4 top-16 text-right text-xs text-slate-700">
                <div className="font-bold text-slate-900">
                  {MESES_22[hoverIdx]}{' '}
                  {hoverIdx < 4
                    ? selectedYear - 1
                    : hoverIdx < 16
                      ? selectedYear
                      : selectedYear + 1}
                </div>
                <div>
                  Temp. real: <strong>{activeSeries.absValues[hoverIdx].toFixed(2)} °C</strong> ·
                  Grados extra:{' '}
                  <strong
                    className={
                      activeSeries.anomalies[hoverIdx] >= 0
                        ? 'text-[#EA4E1B]'
                        : 'text-sky-700'
                    }
                  >
                    {activeSeries.anomalies[hoverIdx] >= 0 ? '+' : ''}
                    {activeSeries.anomalies[hoverIdx].toFixed(2)} °C
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Compact Bottom Bar: Legend + Player + Year Strip */}
          <div className="shrink-0 space-y-2 border-t border-slate-200 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#EA4E1B]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EA4E1B]" />
                  {selectedYear} (Año activo)
                </span>
                {HISTORICAL_BLUE_YEARS.filter((h) => enabledBlueYears.includes(h.year)).map((h) => (
                  <span key={h.year} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: h.fill }}
                    />
                    {h.label}
                  </span>
                ))}
              </div>
              <span className="text-[11px] text-amber-700">
                Subrayado = años con evento El Niño
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4F4A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#093e3a]"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
              </button>

              <button
                onClick={() => {
                  setIsPlaying(false);
                  setSelectedYear(MIN_YEAR);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 transition hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reiniciar</span>
              </button>

              <div className="flex min-w-[180px] flex-1 items-center gap-3">
                <span className="text-sm font-bold text-[#EA4E1B]">{selectedYear}</span>
                <input
                  type="range"
                  min={MIN_YEAR}
                  max={MAX_YEAR}
                  value={selectedYear}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setSelectedYear(Number(e.target.value));
                  }}
                  className="h-1.5 w-full cursor-pointer accent-[#0B4F4A]"
                />
                <span className="text-xs text-slate-400">{MAX_YEAR}</span>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600">
                {[
                  { label: '0.5x', ms: 1300 },
                  { label: '1x', ms: 750 },
                  { label: '2x', ms: 380 },
                ].map((s) => (
                  <button
                    key={s.label}
                    onClick={() => setSpeedMs(s.ms)}
                    className={`px-1.5 py-0.5 font-semibold transition ${
                      speedMs === s.ms
                        ? 'border-b-2 border-[#0B4F4A] text-[#0B4F4A]'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-x-2.5 gap-y-1">
              {Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => MIN_YEAR + i).map(
                (yr) => {
                  const active = yr === selectedYear;
                  const isNino = Boolean(EL_NINO_YEARS[yr]);
                  return (
                    <button
                      key={yr}
                      onClick={() => {
                        setIsPlaying(false);
                        setSelectedYear(yr);
                      }}
                      className={`text-xs transition ${
                        active
                          ? 'border-b-2 border-[#EA4E1B] font-bold text-[#EA4E1B]'
                          : isNino
                            ? 'font-semibold text-amber-700 underline decoration-amber-400/70 underline-offset-4 hover:text-amber-900'
                            : 'text-slate-500 hover:text-slate-900'
                      }`}
                      title={isNino ? `${yr}: ${EL_NINO_YEARS[yr]}` : `Ver ${yr}`}
                    >
                      {yr}
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Ranking (Top 10) */}
        <aside className="flex min-h-0 flex-col gap-3 lg:col-span-3">
          <div className="shrink-0">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-normal text-slate-900">Ranking (Top 10)</h2>
              <span className="text-xs font-semibold text-slate-500">
                {rankingYear === selectedYear ? selectedYear : `${rankingYear} (últ. anual)`}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-4">
                <label className="flex cursor-pointer items-center gap-1.5 text-slate-800">
                  <input
                    type="radio"
                    name="rankOrder"
                    checked={rankOrder === 'max'}
                    onChange={() => setRankOrder('max')}
                    className="accent-blue-600"
                  />
                  <span>Máx</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-slate-800">
                  <input
                    type="radio"
                    name="rankOrder"
                    checked={rankOrder === 'min'}
                    onChange={() => setRankOrder('min')}
                    className="accent-blue-600"
                  />
                  <span>Mín</span>
                </label>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <button
                  onClick={() => setRankLevel('province')}
                  className={`pb-0.5 font-semibold transition ${
                    rankLevel === 'province'
                      ? 'border-b-2 border-[#0B4F4A] text-[#0B4F4A]'
                      : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Provincia
                </button>
                <button
                  onClick={() => setRankLevel('district')}
                  className={`pb-0.5 font-semibold transition ${
                    rankLevel === 'district'
                      ? 'border-b-2 border-[#0B4F4A] text-[#0B4F4A]'
                      : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Distrito
                </button>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
              <span>Ubicación</span>
              <span>Valor (°C)</span>
            </div>

            <div className="divide-y divide-slate-100">
              {rankingRows.map((row) => (
                <div
                  key={row.ubigeo}
                  className="flex items-center justify-between px-3 py-1.5 transition hover:bg-slate-50/80"
                >
                  <div className="min-w-0 pr-3">
                    <div className="truncate text-xs font-bold tracking-wide text-slate-900">
                      {row.title}
                    </div>
                    <div className="text-[10px] text-slate-400">{row.subtitle}</div>
                  </div>
                  <div className="shrink-0 text-sm font-bold text-[#0B5C55]">
                    {row.val.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Checkboxes para elegir qué franjas azules aparecen */}
          <div className="shrink-0 border-t border-slate-200 pt-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Franjas azules ({enabledBlueYears.length}/{HISTORICAL_BLUE_YEARS.length})
              </span>
              <div className="flex items-center gap-2.5 text-[11px]">
                <button
                  onClick={() =>
                    setEnabledBlueYears(HISTORICAL_BLUE_YEARS.map((h) => h.year))
                  }
                  className="font-semibold text-[#0B4F4A] hover:underline"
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

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              {HISTORICAL_BLUE_YEARS.map((h) => {
                const checked = enabledBlueYears.includes(h.year);
                return (
                  <label
                    key={h.year}
                    className="flex cursor-pointer items-center gap-2 py-0.5 text-slate-700 hover:text-slate-950"
                  >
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
                      className="accent-[#0B4F4A]"
                    />
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: h.fill }}
                    />
                    <span className={checked ? 'font-semibold' : 'text-slate-400'}>
                      {h.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </aside>
      </main>
      )}
    </div>
  );
}
