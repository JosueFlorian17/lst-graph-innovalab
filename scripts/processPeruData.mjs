import fs from 'node:fs';

function parseCSV(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').trim().split(/\r?\n/);
  const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    rows.push(cols);
  }
  return { headers, rows };
}

const r3 = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
};

const DEPT_NAMES = {
  '01': 'Amazonas',
  '02': 'Áncash',
  '03': 'Apurímac',
  '04': 'Arequipa',
  '05': 'Ayacucho',
  '06': 'Cajamarca',
  '07': 'Callao',
  '08': 'Cusco',
  '09': 'Huancavelica',
  '10': 'Huánuco',
  '11': 'Ica',
  '12': 'Junín',
  '13': 'La Libertad',
  '14': 'Lambayeque',
  '15': 'Lima',
  '16': 'Loreto',
  '17': 'Madre de Dios',
  '18': 'Moquegua',
  '19': 'Pasco',
  '20': 'Piura',
  '21': 'Puno',
  '22': 'San Martín',
  '23': 'Tacna',
  '24': 'Tumbes',
  '25': 'Ucayali',
};

const toTitleCase = (str) =>
  str
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bDe\b/g, 'de')
    .replace(/\bDel\b/g, 'del')
    .replace(/\bLa\b/g, 'la');

const monthlyCSV = parseCSV('C:/Users/Florian/Downloads/lst_mean_monthly_peru_departament_2001_2025.csv');
const deptYearlyCSV = parseCSV('C:/Users/Florian/Downloads/lst_mean_yearly_peru_departament_2001-2024.csv');
const provYearlyCSV = parseCSV('C:/Users/Florian/Downloads/lst_mean_yearly_peru_province_2001-2024.csv');
const distYearlyCSV = parseCSV('C:/Users/Florian/Downloads/lst_mean_yearly_peru_district_2001-2024.csv');
const ubigeoProvCSV = parseCSV('C:/Users/Florian/Downloads/ubigeo_provincia.csv');
const ubigeoDistCSV = parseCSV('C:/Users/Florian/Downloads/ubigeo_distrito.csv');

// Build province metadata lookup by INEI code (6 digits)
const provMeta = new Map();
for (const row of ubigeoProvCSV.rows) {
  const inei = row[0].padStart(6, '0');
  provMeta.set(inei, {
    name: toTitleCase(row[3] || ''),
    deptName: DEPT_NAMES[inei.slice(0, 2)] || toTitleCase(row[2] || ''),
    macroregion: toTitleCase(row[5] || ''),
    capital: row[9] || '',
    altitude: row[12] ? Math.round(parseFloat(row[12])) : null,
  });
}

// Build district metadata lookup by INEI code (6 digits)
const distMeta = new Map();
for (const row of ubigeoDistCSV.rows) {
  const inei = row[0].padStart(6, '0');
  distMeta.set(inei, {
    name: toTitleCase(row[4] || ''),
    provName: toTitleCase(row[3] || ''),
    deptName: DEPT_NAMES[inei.slice(0, 2)] || toTitleCase(row[2] || ''),
  });
}

const months = monthlyCSV.headers.slice(2).map((h) => h.replace('LST_mean_', ''));
const years = deptYearlyCSV.headers.slice(1).map((h) => parseInt(h.replace('lst_mean_', ''), 10));

const deptYearlyMap = new Map();
for (const row of deptYearlyCSV.rows) {
  const ub = row[0].padStart(6, '0');
  deptYearlyMap.set(ub, row.slice(1).map(r3));
}

const departments = monthlyCSV.rows.map((row) => {
  const ubigeo = row[0].padStart(6, '0');
  const code2 = ubigeo.slice(0, 2);
  const name = DEPT_NAMES[code2] || toTitleCase(row[1]);
  const monthly = row.slice(2).map(r3);
  const yearly = deptYearlyMap.get(ubigeo) || [];

  // Baseline 2001-2020 (first 20 years = 240 months)
  const baselineMonthly = [];
  for (let m = 0; m < 12; m++) {
    let sum = 0;
    let cnt = 0;
    for (let y = 0; y < 20; y++) {
      const val = monthly[y * 12 + m];
      if (val !== null) {
        sum += val;
        cnt++;
      }
    }
    baselineMonthly.push(cnt > 0 ? Math.round((sum / cnt) * 1000) / 1000 : 0);
  }

  const baseY = yearly.slice(0, 20).filter((v) => v !== null);
  const baselineYearly =
    baseY.length > 0 ? Math.round((baseY.reduce((a, b) => a + b, 0) / baseY.length) * 1000) / 1000 : 0;

  return { ubigeo, code2, name, monthly, yearly, baselineMonthly, baselineYearly };
});

const provinces = provYearlyCSV.rows.map((row) => {
  const ubigeo = row[0].padStart(6, '0');
  const meta = provMeta.get(ubigeo);
  const deptName = DEPT_NAMES[ubigeo.slice(0, 2)] || '';
  return {
    ubigeo,
    deptUbigeo: ubigeo.slice(0, 2) + '0000',
    name: meta?.name || `Provincia ${ubigeo}`,
    deptName,
    capital: meta?.capital || '',
    altitude: meta?.altitude ?? null,
    yearly: row.slice(1).map(r3),
  };
});

const districts = distYearlyCSV.rows.map((row) => {
  const ubigeo = row[0].padStart(6, '0');
  const provUbigeo = ubigeo.slice(0, 4) + '00';
  const pMeta = provMeta.get(provUbigeo);
  const dMeta = distMeta.get(ubigeo);
  const deptName = DEPT_NAMES[ubigeo.slice(0, 2)] || '';
  return {
    ubigeo,
    deptUbigeo: ubigeo.slice(0, 2) + '0000',
    provUbigeo,
    name: dMeta?.name || `Distrito ${ubigeo.slice(4)}`,
    provName: dMeta?.provName || pMeta?.name || `Prov. ${provUbigeo}`,
    deptName,
    yearly: row.slice(1).map(r3),
  };
});

// Reconstruct missing provinces (e.g. 150100 Lima Metropolitana) by averaging their districts
const existingProvSet = new Set(provinces.map((p) => p.ubigeo));
const districtsByProv = new Map();
for (const d of districts) {
  if (!existingProvSet.has(d.provUbigeo)) {
    if (!districtsByProv.has(d.provUbigeo)) districtsByProv.set(d.provUbigeo, []);
    districtsByProv.get(d.provUbigeo).push(d);
  }
}

for (const [provUbigeo, distList] of districtsByProv.entries()) {
  const meta = provMeta.get(provUbigeo);
  const deptName = DEPT_NAMES[provUbigeo.slice(0, 2)] || '';
  const yearly = years.map((_, yIdx) => {
    const vals = distList.map((d) => d.yearly[yIdx]).filter((v) => v !== null);
    return vals.length > 0
      ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 1000) / 1000
      : null;
  });
  provinces.push({
    ubigeo: provUbigeo,
    deptUbigeo: provUbigeo.slice(0, 2) + '0000',
    name: meta?.name || `Provincia ${provUbigeo}`,
    deptName,
    capital: meta?.capital || '',
    altitude: meta?.altitude ?? null,
    yearly,
  });
}

provinces.sort((a, b) => a.ubigeo.localeCompare(b.ubigeo));

fs.mkdirSync('src/data', { recursive: true });
const out = { months, years, departments, provinces, districts };
fs.writeFileSync('src/data/peruLstData.json', JSON.stringify(out));
console.log('Generated peruLstData.json:', (fs.statSync('src/data/peruLstData.json').size / 1024).toFixed(1), 'KB');
console.log('Depts:', departments.length, 'Provs:', provinces.length, 'Dists:', districts.length);
