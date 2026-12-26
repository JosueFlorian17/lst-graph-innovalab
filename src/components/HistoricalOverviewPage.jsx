import { useMemo, useState } from 'react';
import peruData from '../data/peruLstData.json';
import {
  get22MonthSeries,
  getNationalDepartment,
  HISTORICAL_BLUE_YEARS,
  smoothCurveMonoHFC,
} from '../utils/peruChartMath';

function MiniDeptChart({ dept, orangeYear, mode, onSelect }) {
  const activeSeries = useMemo(
    () => get22MonthSeries(dept, orangeYear, mode),
    [dept, orangeYear, mode]
  );

  const blueLayers = useMemo(() => {
    return HISTORICAL_BLUE_YEARS.filter((h) => h.year !== orangeYear)
      .map((h) => ({
        ...h,
        series: get22MonthSeries(dept, h.year, mode),
      }))
      .sort((a, b) => b.series.peak.y - a.series.peak.y);
  }, [dept, orangeYear, mode]);

  const maxHistPeak = blueLayers[0]?.series.peak ?? { x: 1, y: 0 };
  const yMax = useMemo(() => {
    const m = Math.max(
      mode === 'anomaly' ? 3.2 : 35,
      activeSeries.peak.y,
      ...blueLayers.map((b) => b.series.peak.y)
    );
    return mode === 'anomaly' ? Math.ceil(m * 2) / 2 : Math.ceil(m / 5) * 5 + 2;
  }, [mode, activeSeries, blueLayers]);

  const W = 480;
  const H = 220;
  const PAD = { t: 28, r: 16, b: 26, l: 38 };
  const xPx = (x) => PAD.l + (x / 23) * (W - PAD.l - PAD.r);
  const yPx = (y) => PAD.t + ((yMax - y) / yMax) * (H - PAD.t - PAD.b);

  const area = (pts) => {
    if (!pts.length) return '';
    const base = yPx(0);
    return `M ${xPx(pts[0].x).toFixed(1)},${base.toFixed(1)} L ${pts
      .map((p) => `${xPx(p.x).toFixed(1)},${yPx(p.y).toFixed(1)}`)
      .join(' L ')} L ${xPx(pts[pts.length - 1].x).toFixed(1)},${base.toFixed(1)} Z`;
  };

  const line = (pts) => {
    if (!pts.length) return '';
    return `M ${pts.map((p) => `${xPx(p.x).toFixed(1)},${yPx(p.y).toFixed(1)}`).join(' L ')}`;
  };

  return (
    <div
      onClick={() => onSelect(dept.ubigeo, orangeYear)}
      className="group cursor-pointer border-b border-slate-200 pb-4 transition hover:border-[#0B4F4A]"
    >
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-bold text-slate-900 group-hover:text-[#0B4F4A]">
          {dept.name}
        </h3>
        <div className="shrink-0 text-xs font-semibold">
          <span className="text-[#EA4E1B]">
            {orangeYear}:{' '}
            {mode === 'anomaly'
              ? `+${activeSeries.peak.y.toFixed(2)}°`
              : `${activeSeries.peak.y.toFixed(1)}°`}
          </span>
          <span className="ml-2 text-[#1D3E6E]">
            Máx ({blueLayers[0]?.label}):{' '}
            {mode === 'anomaly'
              ? `+${maxHistPeak.y.toFixed(2)}°`
              : `${maxHistPeak.y.toFixed(1)}°`}
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
        {[0, yMax / 2, yMax].map((v) => (
          <g key={v}>
            <line
              x1={xPx(0)}
              x2={xPx(23)}
              y1={yPx(v)}
              y2={yPx(v)}
              stroke="#E2E8F0"
              strokeWidth="1"
            />
            <text
              x={PAD.l - 6}
              y={yPx(v) + 4}
              textAnchor="end"
              fill="#94A3B8"
              fontSize="10"
            >
              {mode === 'anomaly' ? (v === 0 ? '0' : `+${v.toFixed(1)}°`) : `${v.toFixed(0)}°`}
            </text>
          </g>
        ))}

        {blueLayers.map((layer) =>
          mode === 'anomaly' ? (
            <path
              key={layer.year}
              d={area(layer.series.smoothed)}
              fill={layer.fill}
              fillOpacity="0.55"
              stroke="white"
              strokeWidth="1"
            />
          ) : (
            <path
              key={layer.year}
              d={line(layer.series.smoothed)}
              fill="none"
              stroke={layer.fill}
              strokeOpacity="0.7"
              strokeWidth="1.4"
            />
          )
        )}

        <path
          d={area(activeSeries.smoothed)}
          fill="#EA4E1B"
          fillOpacity={mode === 'anomaly' ? '0.88' : '0.24'}
          stroke={mode === 'anomaly' ? 'white' : '#EA4E1B'}
          strokeWidth="1.6"
        />

        {/* Label for top historical peak */}
        <text
          x={xPx(maxHistPeak.x)}
          y={Math.max(14, yPx(maxHistPeak.y) - 6)}
          textAnchor="middle"
          fill="#1D3E6E"
          fontSize="11"
          fontWeight="700"
          paintOrder="stroke"
          stroke="white"
          strokeWidth="3"
        >
          {blueLayers[0]?.label}
        </text>

        {/* Label for selected orange year */}
        <text
          x={xPx(activeSeries.peak.x)}
          y={Math.max(14, yPx(activeSeries.peak.y) - 6)}
          textAnchor="middle"
          fill="#EA4E1B"
          fontSize="11"
          fontWeight="800"
          paintOrder="stroke"
          stroke="white"
          strokeWidth="3"
        >
          {orangeYear}
        </text>

        <text x={xPx(1)} y={H - 6} fill="#94A3B8" fontSize="10">
          Sep
        </text>
        <text
          x={xPx(11.5)}
          y={H - 6}
          fill="#EA4E1B"
          fontSize="10"
          fontWeight="700"
          textAnchor="middle"
        >
          {orangeYear === 2025 ? '2025 (hasta Jul)' : orangeYear}
        </text>
        <text x={xPx(22)} y={H - 6} fill="#94A3B8" fontSize="10" textAnchor="end">
          Jun
        </text>
      </svg>
    </div>
  );
}

function MiniProvChart({ prov, orangeYear, mode }) {
  const effectiveYear = Math.min(orangeYear, 2024);
  const base20 = useMemo(() => {
    const slice = prov.yearly.slice(0, 20).filter((v) => v !== null);
    return slice.length ? slice.reduce((a, b) => a + b, 0) / slice.length : 0;
  }, [prov]);

  const series = useMemo(() => {
    const xs = [];
    const ys = [];
    for (let i = 0; i < prov.yearly.length; i++) {
      const v = prov.yearly[i];
      if (v === null || v === undefined) continue;
      xs.push(i + 1);
      ys.push(mode === 'anomaly' ? Math.max(0, v - base20) : v);
    }
    const smoothed = smoothCurveMonoHFC(xs, ys, 120);
    let maxVal = 0;
    let maxYr = 2001;
    for (let i = 0; i < ys.length; i++) {
      if (ys[i] >= maxVal) {
        maxVal = ys[i];
        maxYr = 2001 + i;
      }
    }
    const selectedIdx = Math.max(0, Math.min(ys.length - 1, effectiveYear - 2001));
    const selectedVal = ys[selectedIdx] ?? 0;
    return { smoothed, maxVal, maxYr, selectedVal };
  }, [prov, mode, base20, effectiveYear]);

  const yMax =
    mode === 'anomaly' ? Math.max(2.5, series.maxVal + 0.4) : Math.max(35, series.maxVal + 3);
  const W = 420;
  const H = 180;
  const PAD = { t: 22, r: 14, b: 24, l: 34 };
  const xPx = (x) => PAD.l + ((x - 1) / 23) * (W - PAD.l - PAD.r);
  const yPx = (y) => PAD.t + ((yMax - y) / yMax) * (H - PAD.t - PAD.b);

  const area = (pts) => {
    if (!pts.length) return '';
    const base = yPx(0);
    return `M ${xPx(pts[0].x).toFixed(1)},${base.toFixed(1)} L ${pts
      .map((p) => `${xPx(p.x).toFixed(1)},${yPx(p.y).toFixed(1)}`)
      .join(' L ')} L ${xPx(pts[pts.length - 1].x).toFixed(1)},${base.toFixed(1)} Z`;
  };

  const selX = xPx(effectiveYear - 2000);
  const selY = yPx(series.selectedVal);

  return (
    <div className="border-b border-slate-200 pb-3">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <div className="min-w-0 truncate">
          <span className="text-xs font-bold text-slate-900">{prov.name.toUpperCase()}</span>
          <span className="ml-1.5 text-[11px] text-slate-400">{prov.deptName}</span>
        </div>
        <div className="shrink-0 text-[11px] font-semibold">
          <span className="text-[#EA4E1B]">
            {effectiveYear}:{' '}
            {mode === 'anomaly'
              ? `+${series.selectedVal.toFixed(2)}°`
              : `${series.selectedVal.toFixed(1)}°`}
          </span>
          <span className="ml-2 text-[#1D3E6E]">
            Máx ({series.maxYr}):{' '}
            {mode === 'anomaly'
              ? `+${series.maxVal.toFixed(2)}°`
              : `${series.maxVal.toFixed(1)}°`}
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
        {[0, yMax / 2, yMax].map((v) => (
          <g key={v}>
            <line
              x1={xPx(1)}
              x2={xPx(24)}
              y1={yPx(v)}
              y2={yPx(v)}
              stroke="#E2E8F0"
              strokeWidth="1"
            />
            <text x={PAD.l - 5} y={yPx(v) + 4} textAnchor="end" fill="#94A3B8" fontSize="9">
              {mode === 'anomaly' ? (v === 0 ? '0' : `+${v.toFixed(1)}°`) : `${v.toFixed(0)}°`}
            </text>
          </g>
        ))}

        <path
          d={area(series.smoothed)}
          fill="#447BB8"
          fillOpacity="0.52"
          stroke="#265EA8"
          strokeWidth="1.5"
        />

        {/* Selected orange year highlight */}
        <line
          x1={selX}
          x2={selX}
          y1={yPx(0)}
          y2={selY}
          stroke="#EA4E1B"
          strokeWidth="2"
          strokeDasharray="3 2"
        />
        <circle cx={selX} cy={selY} r="5" fill="#EA4E1B" stroke="white" strokeWidth="1.5" />

        <text x={xPx(1)} y={H - 5} fill="#94A3B8" fontSize="9">
          2001
        </text>
        <text
          x={selX}
          y={H - 5}
          fill="#EA4E1B"
          fontSize="9"
          fontWeight="700"
          textAnchor="middle"
        >
          {effectiveYear}
        </text>
        <text x={xPx(24)} y={H - 5} fill="#94A3B8" fontSize="9" textAnchor="end">
          2024
        </text>
      </svg>
    </div>
  );
}

export default function HistoricalOverviewPage({ onSelectDepartment }) {
  const nationalDept = useMemo(() => getNationalDepartment(), []);
  const allDepts = useMemo(() => [nationalDept, ...peruData.departments], [nationalDept]);

  const [scope, setScope] = useState('department'); // 'department' | 'province'
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [provFilter, setProvFilter] = useState('ALL');
  const [orangeYear, setOrangeYear] = useState(2025);
  const [mode, setMode] = useState('anomaly');

  const filteredDepts = useMemo(() => {
    if (deptFilter === 'ALL') return allDepts;
    return allDepts.filter((d) => d.ubigeo === deptFilter);
  }, [allDepts, deptFilter]);

  const availableProvsForDept = useMemo(() => {
    if (deptFilter === 'ALL' || deptFilter === '000000') return peruData.provinces;
    return peruData.provinces.filter((p) => p.deptUbigeo === deptFilter);
  }, [deptFilter]);

  const filteredProvinces = useMemo(() => {
    let list = availableProvsForDept;
    if (provFilter !== 'ALL') {
      list = list.filter((p) => p.ubigeo === provFilter);
    }
    return list;
  }, [availableProvsForDept, provFilter]);

  return (
    <div className="mx-auto max-w-[1680px] px-4 py-4 sm:px-6">
      {/* Flat Filters Bar */}
      <div className="mb-5 grid grid-cols-1 gap-4 border-b border-slate-200 pb-4 lg:grid-cols-12 lg:items-end">
        <div className="flex items-center gap-5 text-sm lg:col-span-3">
          <button
            onClick={() => setScope('department')}
            className={`pb-1 font-semibold transition ${
              scope === 'department'
                ? 'border-b-2 border-[#0B4F4A] text-[#0B4F4A]'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Departamentos ({filteredDepts.length})
          </button>
          <button
            onClick={() => setScope('province')}
            className={`pb-1 font-semibold transition ${
              scope === 'province'
                ? 'border-b-2 border-[#0B4F4A] text-[#0B4F4A]'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Provincias ({filteredProvinces.length})
          </button>
        </div>

        <div className="lg:col-span-3">
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Departamento
          </label>
          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setProvFilter('ALL');
            }}
            className="w-full border-b border-slate-300 bg-transparent py-1 text-xs font-semibold text-slate-900 focus:border-[#0B4F4A] focus:outline-none"
          >
            <option value="ALL">Todos los departamentos</option>
            {allDepts.map((d) => (
              <option key={d.ubigeo} value={d.ubigeo}>
                {d.ubigeo === '000000' ? d.name : `${d.code2} – ${d.name}`}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Provincia
          </label>
          <select
            value={provFilter}
            onChange={(e) => {
              setProvFilter(e.target.value);
              if (e.target.value !== 'ALL') setScope('province');
            }}
            className="w-full border-b border-slate-300 bg-transparent py-1 text-xs font-semibold text-slate-900 focus:border-[#0B4F4A] focus:outline-none"
          >
            <option value="ALL">Todas ({availableProvsForDept.length})</option>
            {availableProvsForDept.map((p) => (
              <option key={p.ubigeo} value={p.ubigeo}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-[#EA4E1B]">
            Año en naranja
          </label>
          <select
            value={orangeYear}
            onChange={(e) => setOrangeYear(Number(e.target.value))}
            className="w-full border-b border-[#EA4E1B] bg-transparent py-1 text-xs font-bold text-[#EA4E1B] focus:outline-none"
          >
            {Array.from({ length: 24 }, (_, i) => 2025 - i).map((yr) => (
              <option key={yr} value={yr} className="text-slate-900">
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 py-1 text-xs lg:col-span-2">
          <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
            <input
              type="radio"
              name="histMode"
              checked={mode === 'anomaly'}
              onChange={() => setMode('anomaly')}
              className="accent-[#EA4E1B]"
            />
            <span>Grados extra (°C)</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
            <input
              type="radio"
              name="histMode"
              checked={mode === 'lst'}
              onChange={() => setMode('lst')}
              className="accent-[#0B4F4A]"
            />
            <span>Temp. real (°C)</span>
          </label>
        </div>
      </div>

      {/* Legend */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#EA4E1B]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EA4E1B]" />
            Año seleccionado ({scope === 'province' ? Math.min(orangeYear, 2024) : orangeYear})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D3E6E]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#265EA8]" />
            {scope === 'department'
              ? 'Histórico El Niño (2015–16, 2023–24, 2009–10, 2019–20, 2004–05)'
              : 'Serie histórica anual (2001–2024)'}
          </span>
        </div>
        {scope === 'department' && (
          <span className="text-slate-400">
            Haz clic en cualquier departamento para abrirlo en el explorador animado
          </span>
        )}
      </div>

      {/* Grid of Charts */}
      {scope === 'department' ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDepts.map((dept) => (
            <MiniDeptChart
              key={dept.ubigeo}
              dept={dept}
              orangeYear={orangeYear}
              mode={mode}
              onSelect={onSelectDepartment}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {filteredProvinces.map((prov) => (
            <MiniProvChart
              key={prov.ubigeo}
              prov={prov}
              orangeYear={orangeYear}
              mode={mode}
            />
          ))}
        </div>
      )}
    </div>
  );
}
