import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Camera,
  FileText,
  FileSpreadsheet,
  Compass,
  Share2,
  Sliders,
  Plus,
  RotateCcw,
  Trash2,
  ShoppingCart,
  Printer,
  Download,
  Copy,
  Check,
  ArrowLeft,
  Send,
  Cpu,
  Calculator,
  Coins,
  AlertCircle,
  X,
  Package,
  Scissors,
  Layers,
  Loader2,
  CloudUpload,
} from 'lucide-react';

// ============================================================================
// 0. NAPOJENÍ NA SPOLEČNÝ SKLAD NA DISKU GOOGLE
// ============================================================================
const GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxmanhh_aNM_JfbD5JCX9kiETUfBydD5KfN3LFPu9MuvDFdkEZ-3g-57qbAqIAcMVrMUA/exec';
const CLOUD_PIN_KEY = 'rikvan_sklad_cloud_pin_v1';
const CLOUD_USER_KEY = 'rikvan_sklad_cloud_user_v1';

// ============================================================================
// 1. KATALOG MATERIÁLŮ, PROFILŮ A POLOH DLE ČSN EN ISO 128
// ============================================================================

const MATERIALS = [
  {
    id: 'S235JR',
    shortLabel: 'S235JR',
    label: 'S235JR – Běžná ocel',
    badgeClass: 'bg-white text-slate-800 border-slate-300',
    printUnderline: '#94a3b8',
    pdfRgb: [148, 163, 184],
    allowsExtra: true,
  },
  {
    id: 'S355J2',
    shortLabel: 'S355J2',
    label: 'S355J2 – Tvrdý materiál 355',
    badgeClass: 'bg-emerald-600 text-white border-emerald-700',
    printUnderline: '#16a34a',
    pdfRgb: [22, 163, 74],
    allowsExtra: true,
  },
  {
    id: 'P235GH',
    shortLabel: 'P235GH',
    label: 'P235GH – Kotlová / tlaková ocel',
    badgeClass: 'bg-amber-400 text-slate-950 border-amber-500',
    printUnderline: '#eab308',
    pdfRgb: [234, 179, 8],
    allowsExtra: false,
  },
  {
    id: 'NEREZ',
    shortLabel: 'Nerez',
    label: 'Nerez 1.4301 / 1.4404 / 1.4571',
    badgeClass: 'bg-blue-600 text-white border-blue-700',
    printUnderline: '#2563eb',
    pdfRgb: [37, 99, 235],
    allowsExtra: false,
  },
  {
    id: 'ZARUVZDORNA',
    shortLabel: 'Žáruvzd.',
    label: 'Žáruvzdorná ocel (1.4828 / 1.4841)',
    badgeClass: 'bg-orange-600 text-white border-orange-700',
    printUnderline: '#ea580c',
    pdfRgb: [234, 88, 12],
    allowsExtra: false,
  },
];

const MATERIAL_MAP = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

const PROFILE_ORIENTATIONS = {
  I: [
    { id: 'i-upright', label: 'I • nastojato (skrytá stojina)' },
    { id: 'i-flat', label: 'H • naležato (viditelné příruby)' },
  ],
  U: [
    { id: 'u-up', label: '⊔ • příruby nahoru' },
    { id: 'u-down', label: '⊓ • příruby dolů (skryté)' },
    { id: 'u-back', label: '[ • stojina vzadu (skrytá)' },
    { id: 'u-front', label: '] • stojina vpředu (skrytá)' },
  ],
  L: [
    { id: 'up-back', label: 'L • rameno nahoru vzadu' },
    { id: 'up-front', label: '⌋ • rameno nahoru vpředu' },
    { id: 'down-back', label: 'Γ • rameno dolů vzadu' },
    { id: 'down-front', label: '⅂ • rameno dolů vpředu' },
  ],
  T: [
    { id: 't-down', label: '⊤ • stojina dolů (skrytá)' },
    { id: 't-up', label: '⊥ • stojina nahoru (viditelná)' },
  ],
  JEKL: [
    { id: 'jekl-hollow', label: '□ • skryté stěny (dle ČSN)' },
    { id: 'jekl-simple', label: '▭ • jen obrys' },
  ],
  TUBE: [
    { id: 'tube-axis', label: '◯ • osa souměrnosti' },
    { id: 'tube-hollow', label: '◎ • osa + skrytá stěna' },
  ],
  ROUND: [{ id: 'round-axis', label: '⊘ • plná tyč (osa dle ČSN)' }],
  FLAT: [{ id: 'flat-solid', label: '▬ • plný profil (jen obrys)' }],
};

function getProfileCategory(profileName) {
  const p = String(profileName || '').trim();
  if (/^(IPE|HEA|HEB|HEM|IPN|I\s*\d|H\s*\d)/i.test(p)) return 'I';
  if (/^(UPN|UPE|U\s*\d|UE\s*\d)/i.test(p)) return 'U';
  if (/^L\s*\d/i.test(p)) return 'L';
  if (/^T\s*\d/i.test(p)) return 'T';
  if (/^(KUL|KR\s*\d|KRUH)/i.test(p)) return 'ROUND';
  if (/^(TR\.?|TRUBK|Ø)/i.test(p)) return 'TUBE';
  if (
    /^(JEKL|JAKL|TRH|RHS|SHS|J\s*\d)/i.test(p) ||
    /^\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?\s*[x×]\s*\d+/i.test(p)
  ) {
    return 'JEKL';
  }
  return 'FLAT';
}

function getProfileOrientations(profileName) {
  return PROFILE_ORIENTATIONS[getProfileCategory(profileName)] || PROFILE_ORIENTATIONS.FLAT;
}

function resolveProfileOrient(profileName, currentOrient) {
  const options = getProfileOrientations(profileName);
  if (currentOrient && options.some((o) => o.id === currentOrient)) {
    return currentOrient;
  }
  return options[0].id;
}

function getProfileOrientLabel(profileName, currentOrient) {
  const options = getProfileOrientations(profileName);
  const found = options.find((o) => o.id === currentOrient) || options[0];
  return found ? found.label : '';
}

const STEEL_PROFILES = {
  'IPE 80': 6.0,
  'IPE 100': 8.1,
  'IPE 120': 10.4,
  'IPE 140': 12.9,
  'IPE 160': 15.8,
  'IPE 180': 18.8,
  'IPE 200': 22.4,
  'IPE 220': 26.2,
  'IPE 240': 30.7,
  'IPE 270': 36.1,
  'IPE 300': 42.2,
  'IPE 330': 49.1,
  'IPE 360': 57.1,
  'IPE 400': 66.3,
  'HEA 100': 16.7,
  'HEA 120': 19.9,
  'HEA 140': 24.7,
  'HEA 160': 30.4,
  'HEA 180': 35.5,
  'HEA 200': 42.3,
  'HEA 220': 50.5,
  'HEA 240': 60.3,
  'HEA 260': 68.2,
  'HEA 280': 76.4,
  'HEA 300': 88.3,
  'HEB 100': 20.4,
  'HEB 120': 26.7,
  'HEB 140': 33.7,
  'HEB 160': 42.6,
  'HEB 180': 51.2,
  'HEB 200': 61.3,
  'HEB 220': 71.5,
  'HEB 240': 83.2,
  'HEB 260': 93.0,
  'HEB 280': 103.0,
  'HEB 300': 117.0,
  'UPN 80': 8.64,
  'UPN 100': 10.6,
  'UPN 120': 13.4,
  'UPN 140': 16.0,
  'UPN 160': 18.8,
  'UPN 180': 22.0,
  'UPN 200': 25.3,
  'UPN 220': 29.4,
  'UPN 240': 33.2,
  'UPE 100': 9.82,
  'UPE 120': 12.1,
  'UPE 140': 14.5,
  'UPE 160': 17.0,
  'UPE 180': 19.7,
  'UPE 200': 22.8,
  'L 30x30x3': 1.36,
  'L 40x40x4': 2.42,
  'L 50x50x5': 3.77,
  'L 60x60x5': 4.57,
  'L 60x60x6': 5.42,
  'L 70x70x7': 7.38,
  'L 80x80x8': 9.63,
  'L 100x100x10': 15.0,
  'Jekl 40x40x3': 3.45,
  'Jekl 50x50x3': 4.39,
  'Jekl 60x40x3': 4.39,
  'Jekl 60x60x4': 6.97,
  'Jekl 80x40x4': 6.97,
  'Jekl 80x80x4': 9.48,
  'Jekl 100x100x5': 14.7,
  'Tr. Ø 48,3 x 3,2': 3.56,
  'Tr. Ø 60,3 x 4': 5.55,
  'Tr. Ø 76,1 x 4': 7.11,
  'Tr. Ø 88,9 x 4': 8.38,
  'Tr. Ø 114,3 x 4': 10.9,
  'Tr. Ø 168,3 x 5': 20.1,
  'Tr. Ø 219,1 x 5': 26.4,
  'Tr. Ø 273 x 5': 33.05,
  'Pl 20x2': 0.314,
  'Pl 40x5': 1.57,
  'Pl 50x5': 1.96,
  'Pl 60x6': 2.83,
  'Pl 100x10': 7.85,
};

const INITIAL_ITEMS = [
  {
    id: 'item-1',
    length: '1500',
    qty: '2',
    profile: 'IPE 140',
    material: 'S355J2',
    drawing: 'V-01',
    position: '1',
    angleNote: '12° /',
    note: 'Zabrousit',
    profileOrient: 'i-upright',
  },
  {
    id: 'item-2',
    length: '1250',
    qty: '4',
    profile: 'L 60x60x5',
    material: 'S235JR',
    drawing: 'V-02',
    position: '2',
    angleNote: '30° /',
    note: '2× Ø 14 mm',
    profileOrient: 'up-back',
  },
  {
    id: 'item-3',
    length: '2200',
    qty: '3',
    profile: 'Tr. Ø 60,3 x 4',
    material: 'P235GH',
    drawing: 'V-04',
    position: '3',
    angleNote: '45° // 45°',
    note: 'Tlakové potrubí',
    profileOrient: 'tube-axis',
  },
  {
    id: 'item-4',
    length: '1000',
    qty: '5',
    profile: 'Pl 20x2',
    material: 'NEREZ',
    drawing: 'V-03',
    position: '4',
    angleNote: '',
    note: '22× Ø 10, 4× Ø 14',
    profileOrient: 'flat-solid',
  },
];

const PRODUCTION_API_URL = 'https://rikvan-app.vercel.app/api/analyze';

// ============================================================================
// 2. POMOCNÉ FUNKCE (VÁHA, PROFILY, GEOMETRIE ÚHLŮ, PDF, PÁROVÁNÍ SE SKLADEM)
// ============================================================================

function toNum(val, fallback = 0) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val ?? '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatNum(num, decimals = 1) {
  const n = Number.isFinite(num) ? num : 0;
  return n.toLocaleString('cs-CZ', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatMoney(num) {
  const n = Math.round(Number.isFinite(num) ? num : 0);
  return `${n.toLocaleString('cs-CZ')} Kč`;
}

function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function sanitizeFilenamePart(str) {
  const cleaned = String(str || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'Neuvedena_zakazka';
}

// Normalizace názvu profilu pro přesné párování mezi Řezným plánem a Skladem
function normalizeProfileKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/trubka|tr\.?|jekl|svarovany|bezesvy|plocha|ocel|kruhova|ctvercova|sestihran|ø/g, '')
    .replace(/[×*]/g, 'x')
    .replace(/,/g, '.')
    .replace(/\.0(?=\D|$)/g, '')
    .replace(/\s+/g, '');
}

function normalizeGradeGroup(raw) {
  const g = String(raw || '').toLowerCase().trim();
  if (g.includes('355')) return '355';
  if (g.includes('235') && !g.includes('p235')) return '235';
  if (g.includes('p235') || g.includes('p265') || g.includes('16mo3')) return 'pgh';
  if (g.includes('nerez') || g.includes('1.43') || g.includes('1.44') || g.includes('1.45') || g.includes('304') || g.includes('316')) return 'nerez';
  if (g.includes('corten') || g.includes('1.48') || g.includes('zar')) return 'zar';
  return g;
}

function mapToStockCardMeta(profileName, materialId, kgPerM) {
  const cleanName = String(profileName || '').trim();
  const norm = cleanName.toLowerCase().replace(/,/g, '.').replace(/×/g, 'x');
  const nums = (norm.match(/\d+(?:\.\d+)?/g) || []).map(Number);

  const gradeMap = {
    S235JR: 'S235',
    S355J2: 'S355',
    P235GH: 'P235GH',
    NEREZ: '1.4301',
    ZARUVZDORNA: 'Corten',
  };
  const grade = gradeMap[materialId] || 'S235';

  const cat = getProfileCategory(cleanName);
  if (cat === 'TUBE' && nums.length >= 2) {
    return {
      category: 'Trubky',
      calcType: 'tube',
      name: cleanName.startsWith('Tr') ? cleanName : `Trubka ${nums[0]}×${nums[1]}`,
      dim1: nums[0],
      dim2: nums[1],
      dim3: 0,
      enProfile: '',
      grade,
    };
  }
  if (cat === 'JEKL' && nums.length >= 3) {
    return {
      category: 'Jekly',
      calcType: 'rhs_10219',
      name: cleanName.toLowerCase().includes('jekl') ? cleanName : `Jekl svařovaný ${nums[0]}×${nums[1]}×${nums[2]}`,
      dim1: nums[0],
      dim2: nums[1],
      dim3: nums[2],
      enProfile: '',
      grade,
    };
  }
  if (cat === 'FLAT' && nums.length >= 2) {
    return {
      category: 'Plochá ocel',
      calcType: 'flat',
      name: `Plochá ocel ${nums[0]}×${nums[1]}`,
      dim1: nums[0],
      dim2: nums[1],
      dim3: 0,
      enProfile: '',
      grade,
    };
  }
  if (cat === 'ROUND' && nums.length >= 1) {
    return {
      category: 'Kruhová ocel',
      calcType: 'round',
      name: `Kruhová ocel Ø ${nums[0]}`,
      dim1: nums[0],
      dim2: 0,
      dim3: 0,
      enProfile: '',
      grade,
    };
  }
  if (cat === 'I') {
    return {
      category: 'Nosníky HEA/HEB/I/IPE',
      calcType: 'en_profile',
      name: cleanName.toUpperCase(),
      dim1: 0,
      dim2: 0,
      dim3: 0,
      enProfile: cleanName.toUpperCase(),
      grade,
    };
  }
  if (cat === 'U') {
    return {
      category: 'Profily U / UPE',
      calcType: 'en_profile',
      name: cleanName.toUpperCase(),
      dim1: 0,
      dim2: 0,
      dim3: 0,
      enProfile: cleanName.toUpperCase(),
      grade,
    };
  }
  if (cat === 'L') {
    const formattedL = cleanName.toUpperCase().replace(/X/g, '×');
    return {
      category: 'Profily L',
      calcType: 'en_profile',
      name: formattedL,
      dim1: 0,
      dim2: 0,
      dim3: 0,
      enProfile: formattedL,
      grade,
    };
  }

  return {
    category: 'Ostatní',
    calcType: 'custom_kgm',
    name: cleanName,
    dim1: 0,
    dim2: 0,
    dim3: 0,
    enProfile: '',
    customKgPerM: kgPerM || 10,
    grade,
  };
}

function detectMaterialId(raw) {
  const s = String(raw || '').toUpperCase();
  if (/(355|S355|1\.0577)/.test(s)) return 'S355J2';
  if (/(P235|P265|KOTL|1\.0345|11353|11416)/.test(s)) return 'P235GH';
  if (/(1\.48|ŽÁR|ZARU|310S|309)/.test(s)) return 'ZARUVZDORNA';
  if (/(NEREZ|1\.43|1\.44|1\.45|304|316|AISI|INOX|EN10216-5)/.test(s)) return 'NEREZ';
  return 'S235JR';
}

function profileGetsAllowance(profileName, materialId) {
  const mat = MATERIAL_MAP[materialId] || MATERIAL_MAP.S235JR;
  if (!mat.allowsExtra) return false;
  const cat = getProfileCategory(profileName);
  if (cat === 'TUBE') return false;
  return true;
}

function estimateKgPerMeter(profileName, materialId = 'S235JR') {
  const raw = String(profileName || '').trim();
  const densityFactor = materialId === 'NEREZ' || materialId === 'ZARUVZDORNA' ? 7.95 / 7.85 : 1.0;

  const directKey = Object.keys(STEEL_PROFILES).find(
    (k) => k.toLowerCase().replace(/\s+/g, '') === raw.toLowerCase().replace(/\s+/g, '')
  );
  if (directKey) return STEEL_PROFILES[directKey] * densityFactor;

  const normalized = raw.replace(/,/g, '.').replace(/×/g, 'x');
  const density = materialId === 'NEREZ' || materialId === 'ZARUVZDORNA' ? 0.00795 : 0.00785;

  const tubeMatch = normalized.match(/(?:TR\.?|TRUBK\w*|Ø)\s*Ø?\s*(\d+(?:\.\d+)?)\s*[x/]\s*(\d+(?:\.\d+)?)/i);
  if (tubeMatch) {
    const d = parseFloat(tubeMatch[1]);
    const t = parseFloat(tubeMatch[2]);
    if (d > t && t > 0) return Math.PI * (d - t) * t * density;
  }

  const roundMatch = normalized.match(/(?:KUL\.?|KR\.?|KRUH)\s*Ø?\s*(\d+(?:\.\d+)?)/i);
  if (roundMatch) {
    const d = parseFloat(roundMatch[1]);
    return ((Math.PI * (d * d)) / 4) * density;
  }

  const lMatch = normalized.match(/^L\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i);
  if (lMatch) {
    const a = parseFloat(lMatch[1]);
    const b = parseFloat(lMatch[2]);
    const t = parseFloat(lMatch[3]);
    return (a + b - t) * t * density;
  }

  const jeklMatch = normalized.match(
    /(?:JEKL|JAKL|TRH|RHS|SHS|J)?\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i
  );
  if (jeklMatch && !/^L/i.test(normalized)) {
    const a = parseFloat(jeklMatch[1]);
    const b = parseFloat(jeklMatch[2]);
    const t = parseFloat(jeklMatch[3]);
    if (a > 2 * t && b > 2 * t) {
      return (a * b - (a - 2 * t) * (b - 2 * t)) * density * 0.96;
    }
  }

  const flatMatch = normalized.match(/(?:PL\.?|PÁS\w*|FL)?\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i);
  if (flatMatch) {
    const w = parseFloat(flatMatch[1]);
    const t = parseFloat(flatMatch[2]);
    return w * t * density;
  }

  return 10.0 * densityFactor;
}

function getAngleGeometry(angleNote, profile = '', profileOrient = '') {
  const txt = String(angleNote || '').trim();
  if (!txt) return null;

  const isParallel = txt.includes('//');
  const isBackParallel = txt.includes('\\\\');
  const isTrapezoidA = txt.includes('/\\');
  const isTrapezoidV = txt.includes('\\/');
  const isSingleBackslash =
    !isParallel && !isBackParallel && !isTrapezoidA && !isTrapezoidV && txt.includes('\\');

  let topLeft = 6, botLeft = 6, topRight = 74, botRight = 64;

  if (isParallel) { topLeft = 14; botLeft = 6; topRight = 74; botRight = 66; }
  else if (isBackParallel) { topLeft = 6; botLeft = 14; topRight = 66; botRight = 74; }
  else if (isTrapezoidA) { topLeft = 14; botLeft = 6; topRight = 66; botRight = 74; }
  else if (isTrapezoidV) { topLeft = 6; botLeft = 14; topRight = 74; botRight = 66; }
  else if (isSingleBackslash) { topLeft = 6; botLeft = 6; topRight = 64; botRight = 74; }

  const hasLeftCut = topLeft !== botLeft;
  const hasRightCut = topRight !== botRight;

  const makeLine = (y, style, extend = 0) => {
    const t = (y - 3) / (21 - 3);
    const x1 = topLeft + (botLeft - topLeft) * t - extend;
    const x2 = topRight + (botRight - topRight) * t + extend;
    return { x1, y1: y, x2, y2: y, style };
  };

  const orient = resolveProfileOrient(profile, profileOrient);
  const lines = [];

  switch (orient) {
    case 'i-upright': lines.push(makeLine(10, 'dashed'), makeLine(14, 'dashed')); break;
    case 'i-flat': lines.push(makeLine(6.5, 'solid'), makeLine(17.5, 'solid')); break;
    case 'u-up': lines.push(makeLine(6.5, 'solid'), makeLine(17.5, 'solid')); break;
    case 'u-down': lines.push(makeLine(6.5, 'dashed'), makeLine(17.5, 'dashed')); break;
    case 'u-back': lines.push(makeLine(6.5, 'dashed')); break;
    case 'u-front': lines.push(makeLine(17.5, 'dashed')); break;
    case 'up-back': lines.push(makeLine(6.5, 'solid')); break;
    case 'up-front': lines.push(makeLine(17.5, 'solid')); break;
    case 'down-back': lines.push(makeLine(6.5, 'dashed')); break;
    case 'down-front': lines.push(makeLine(17.5, 'dashed')); break;
    case 't-down': lines.push(makeLine(10, 'dashed'), makeLine(14, 'dashed')); break;
    case 't-up': lines.push(makeLine(10, 'solid'), makeLine(14, 'solid')); break;
    case 'jekl-hollow': lines.push(makeLine(6.5, 'dashed'), makeLine(17.5, 'dashed')); break;
    case 'tube-axis': lines.push(makeLine(12, 'dashdot', 2.5)); break;
    case 'tube-hollow': lines.push(makeLine(6.5, 'dashed'), makeLine(12, 'dashdot', 2.5), makeLine(17.5, 'dashed')); break;
    case 'round-axis': lines.push(makeLine(12, 'dashdot', 2.5)); break;
    default: break;
  }

  return { topLeft, botLeft, topRight, botRight, hasLeftCut, hasRightCut, lines };
}

function loadExternalScript(src, globalCheck) {
  return new Promise((resolve, reject) => {
    if (globalCheck && globalCheck()) { resolve(); return; }
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error(`Nelze načíst knihovnu ${src}`)));
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Nelze načíst knihovnu ${src}`));
    document.head.appendChild(script);
  });
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function stripDiacriticsFallback(str) {
  return String(str || '')
    .replace(/Ø/g, 'D')
    .replace(/°/g, ' deg')
    .replace(/×/g, 'x')
    .replace(/–|—/g, '-')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

let cachedPdfFonts = null;

async function ensurePdfLibrariesAndFonts() {
  await loadExternalScript(
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    () => Boolean(window.jspdf && window.jspdf.jsPDF)
  );
  await loadExternalScript(
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
    () => Boolean(window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API && window.jspdf.jsPDF.API.autoTable)
  );

  if (!cachedPdfFonts) {
    try {
      const [regRes, boldRes] = await Promise.all([
        fetch('https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf'),
        fetch('https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf'),
      ]);
      if (regRes.ok && boldRes.ok) {
        const [regBuf, boldBuf] = await Promise.all([regRes.arrayBuffer(), boldRes.arrayBuffer()]);
        cachedPdfFonts = {
          regular: arrayBufferToBase64(regBuf),
          bold: arrayBufferToBase64(boldBuf),
        };
      }
    } catch {
      cachedPdfFonts = null;
    }
  }
  return { jsPDF: window.jspdf.jsPDF, fonts: cachedPdfFonts };
}

function compressImageFileToBase64(file) {
  return new Promise((resolve, reject) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['dng', 'raw', 'cr2', 'nef', 'arw', 'heic', 'heif'].includes(ext)) {
      reject(new Error(`Soubor „${file.name}“ nelze v prohlížeči otevřít jako obrázek (zkuste JPG nebo PNG).`));
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const base64 = dataUrl.split(',')[1];
        resolve({ base64, mimeType: 'image/jpeg' });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Soubor „${file.name}“ nelze otevřít jako obrázek.`));
    };
    img.src = url;
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Nepodařilo se načíst soubor „${file.name}“.`));
    reader.readAsDataURL(file);
  });
}

function downloadFile(filename, content, mimeType) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseExcelRowsToItems(matrix) {
  if (!Array.isArray(matrix) || matrix.length === 0) return [];

  let headerRowIdx = 0;
  let colMap = { length: -1, qty: -1, profile: -1, material: -1, drawing: -1, position: -1, angleNote: -1, note: -1 };

  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const row = matrix[r] || [];
    const normalized = row.map((c) =>
      String(c || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    );
    const candidate = { ...colMap };
    normalized.forEach((cell, idx) => {
      if (!cell) return;
      if (candidate.length < 0 && /(delka|length|rozmer|mm|l\s*\()/.test(cell)) candidate.length = idx;
      else if (candidate.qty < 0 && /(pocet|kus|ks|qty|mnozstvi)/.test(cell)) candidate.qty = idx;
      else if (candidate.profile < 0 && /(profil|polozka|nazev|rozmer profilu|dimenze|trubk)/.test(cell)) candidate.profile = idx;
      else if (candidate.material < 0 && /(material|jakost|ocel|mat\.?)/.test(cell)) candidate.material = idx;
      else if (candidate.drawing < 0 && /(vykres|vyk\.?|drawing)/.test(cell)) candidate.drawing = idx;
      else if (candidate.position < 0 && /(pozice|pol\.?|pos\.?)/.test(cell)) candidate.position = idx;
      else if (candidate.angleNote < 0 && /(uhel|rez|detail|angle)/.test(cell)) candidate.angleNote = idx;
      else if (candidate.note < 0 && /(poznamk|norma|note|operace)/.test(cell)) candidate.note = idx;
    });

    if (candidate.length >= 0 || candidate.profile >= 0) {
      colMap = candidate;
      headerRowIdx = r + 1;
      break;
    }
  }

  const parsed = [];
  for (let r = headerRowIdx; r < matrix.length; r++) {
    const row = matrix[r];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

    let length = colMap.length >= 0 ? toNum(row[colMap.length], 0) : 0;
    let qty = colMap.qty >= 0 ? Math.max(1, Math.round(toNum(row[colMap.qty], 1))) : 1;
    let profile = colMap.profile >= 0 ? String(row[colMap.profile] ?? '') : '';
    let materialRaw = colMap.material >= 0 ? String(row[colMap.material] ?? '') : '';
    let drawing = colMap.drawing >= 0 ? String(row[colMap.drawing] ?? '') : '';
    let position = colMap.position >= 0 ? String(row[colMap.position] ?? '') : '';
    let angleNote = colMap.angleNote >= 0 ? String(row[colMap.angleNote] ?? '') : '';
    let note = colMap.note >= 0 ? String(row[colMap.note] ?? '') : '';

    if (colMap.length < 0) {
      const nums = row.map((c) => toNum(c, 0)).filter((n) => n > 0);
      if (nums.length >= 1) {
        length = Math.max(...nums);
        const small = nums.find((n) => n !== length && n <= 200);
        if (small) qty = Math.round(small);
      }
      const textCell = row.find((c) => /(IPE|HEA|HEB|UPN|UPE|JEKL|TR\.?|Ø|L\s*\d|PL\s*\d)/i.test(String(c || '')));
      if (textCell) profile = String(textCell);
    }

    if (!profile.trim()) profile = 'IPE 140';

    if (length >= 20 && length <= 25000 && qty > 0) {
      parsed.push({
        id: `xls-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 5)}`,
        length: String(Math.round(length)),
        qty: String(qty),
        profile: profile.trim(),
        material: detectMaterialId(materialRaw),
        drawing: drawing.trim(),
        position: position.trim() || String(parsed.length + 1),
        angleNote: angleNote.trim(),
        note: note.trim(),
        profileOrient: resolveProfileOrient(profile.trim(), ''),
      });
    }
  }

  return parsed;
}

function optimizeBarsForGroup(groupItems, barLengthMm, settings) {
  const kerf = Math.max(0, toNum(settings.kerf, 2));
  const trim = Math.max(0, toNum(settings.trim, 50));
  const extra = Math.max(0, toNum(settings.extra, 100));
  const clamp = Math.max(0, toNum(settings.clamp, 80));
  const stockMin = Math.max(0, toNum(settings.stockMin, 1000));
  const enforceClamp = Boolean(settings.enforceClamp);
  const addReserve = Boolean(settings.addReserve);

  const sample = groupItems[0];
  const getsExtra = profileGetsAllowance(sample.profile, sample.material);
  const actualBarLen = barLengthMm + (getsExtra ? extra : 0);
  const usableStart = actualBarLen - trim - (enforceClamp ? clamp : 0);

  const cuts = [];
  let maxLenItem = null;
  let maxLenVal = 0;

  groupItems.forEach((item) => {
    const len = toNum(item.length, 0);
    const qty = Math.max(0, Math.round(toNum(item.qty, 0)));
    if (len <= 0 || qty <= 0) return;
    if (len > maxLenVal) {
      maxLenVal = len;
      maxLenItem = item;
    }
    for (let i = 0; i < qty; i++) {
      cuts.push({
        length: len,
        drawing: item.drawing || '',
        position: item.position || '',
        angleNote: item.angleNote || '',
        note: item.note || '',
        profileOrient: resolveProfileOrient(item.profile, item.profileOrient),
      });
    }
  });

  if (addReserve && maxLenItem) {
    cuts.push({
      length: toNum(maxLenItem.length, 0),
      drawing: maxLenItem.drawing || 'REZ',
      position: 'REZ',
      angleNote: maxLenItem.angleNote || '',
      note: 'Rezervní kus (+1)',
      profileOrient: resolveProfileOrient(maxLenItem.profile, maxLenItem.profileOrient),
    });
  }

  cuts.sort((a, b) => b.length - a.length);
  const bars = [];

  cuts.forEach((cut) => {
    let placed = false;
    for (let b = 0; b < bars.length; b++) {
      const bar = bars[b];
      const needed = cut.length + kerf;
      if (bar.remaining >= needed) {
        bar.cuts.push(cut);
        bar.remaining -= needed;
        bar.usedLength += cut.length;
        bar.cutCount += 1;
        placed = true;
        break;
      }
    }

    if (!placed) {
      const effectiveUsable = Math.max(usableStart, cut.length);
      const remaining = Math.max(0, effectiveUsable - cut.length - (cut.length < effectiveUsable ? kerf : 0));
      bars.push({
        index: bars.length + 1,
        nominalLength: barLengthMm,
        actualLength: actualBarLen,
        cuts: [cut],
        usedLength: cut.length,
        remaining,
        cutCount: trim > 0 ? 2 : 1,
        oversizeWarning: cut.length > usableStart,
      });
    }
  });

  return bars.map((bar) => {
    const leftover = Math.max(0, Math.round(bar.remaining + (enforceClamp ? clamp : 0)));
    const isStock = leftover >= stockMin;
    return {
      ...bar,
      leftover,
      isStock,
      scrap: isStock ? 0 : leftover,
      stock: isStock ? leftover : 0,
    };
  });
}

function AngleSvgPreview({ angleNote, profile = '', profileOrient = '', large = false }) {
  const geom = getAngleGeometry(angleNote, profile, profileOrient);
  if (!geom) return null;

  return (
    <svg
      viewBox="0 0 80 24"
      className={`${large ? 'w-[78px] h-[22px]' : 'w-[66px] h-[19px]'} shrink-0`}
      aria-label="Nákres řezu v půdorysu dle ČSN"
    >
      <polygon
        points={`${geom.topLeft},3 ${geom.topRight},3 ${geom.botRight},21 ${geom.botLeft},21`}
        fill="none"
        stroke="#0f172a"
        strokeWidth="1.4"
      />
      {geom.lines.map((ln, idx) => (
        <line
          key={idx}
          x1={ln.x1}
          y1={ln.y1}
          x2={ln.x2}
          y2={ln.y2}
          stroke={ln.style === 'solid' ? '#0f172a' : '#475569'}
          strokeWidth={ln.style === 'solid' ? '1.15' : ln.style === 'dashdot' ? '0.95' : '1.0'}
          strokeDasharray={
            ln.style === 'dashed' ? '3.5 2' : ln.style === 'dashdot' ? '7 2 1.2 2' : undefined
          }
        />
      ))}
      {geom.hasLeftCut && (
        <line x1={geom.topLeft} y1="3" x2={geom.botLeft} y2="21" stroke="#dc2626" strokeWidth="2" />
      )}
      {geom.hasRightCut && (
        <line x1={geom.topRight} y1="3" x2={geom.botRight} y2="21" stroke="#dc2626" strokeWidth="2" />
      )}
    </svg>
  );
}

// ============================================================================
// 4. HLAVNÍ APLIKACE RIKVAN ŘEZNÝ PLÁN
// ============================================================================

export default function App() {
  const [items, setItems] = useState(INITIAL_ITEMS);
  const [orderNumber, setOrderNumber] = useState('ZAK-2026');
  const [kerf, setKerf] = useState('2');
  const [trim, setTrim] = useState('50');
  const [extra, setExtra] = useState('100');
  const [clamp, setClamp] = useState('80');
  const [stockMin, setStockMin] = useState('1000');
  const [enforceClamp, setEnforceClamp] = useState(false);
  const [addReserve, setAddReserve] = useState(false);

  const [price6m, setPrice6m] = useState('25');
  const [price12m, setPrice12m] = useState('28');
  const [price15m, setPrice15m] = useState('32');
  const [priceCut, setPriceCut] = useState('15');

  const [groupBarLengths, setGroupBarLengths] = useState({});

  const [appendImport, setAppendImport] = useState(false);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [stockExportNotice, setStockExportNotice] = useState('');

  // Stav synchronizace se Skladem na Disku Google
  const [isStockSyncModalOpen, setIsStockSyncModalOpen] = useState(false);
  const [cloudPinInput, setCloudPinInput] = useState('');
  const [cloudUserInput, setCloudUserInput] = useState('');
  const [deductConsumedBars, setDeductConsumedBars] = useState(true);
  const [addLeftoverRemnants, setAddLeftoverRemnants] = useState(true);
  const [isSyncingStock, setIsSyncingStock] = useState(false);
  const [stockSyncError, setStockSyncError] = useState('');

  const [viewMode, setViewMode] = useState('editor');
  const [reportTab, setReportTab] = useState('workshop');
  const [workshopMode, setWorkshopMode] = useState('grouped');
  const [printOrientation, setPrintOrientation] = useState('portrait');
  const [checkedRows, setCheckedRows] = useState({});
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [isPdfGenerating, setIsPdfGenerating] = useState(false);
  const [isCncModalOpen, setIsCncModalOpen] = useState(false);

  const photoInputRef = useRef(null);
  const pdfInputRef = useRef(null);
  const excelInputRef = useRef(null);
  const dxfInputRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 5000);
  };

  useEffect(() => {
    const styleId = 'rikvan-dynamic-page-style';
    let tag = document.getElementById(styleId);
    if (!tag) {
      tag = document.createElement('style');
      tag.id = styleId;
      document.head.appendChild(tag);
    }
    const pageSize = printOrientation === 'landscape' ? '297mm 210mm' : '210mm 297mm';
    tag.textContent = `
      @page {
        size: ${pageSize};
        margin: 6mm;
      }
      @media print {
        html, body {
          background: #ffffff !important;
          margin: 0 !important;
          padding: 0 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .no-print {
          display: none !important;
        }
        .print-break-before {
          page-break-before: always;
          break-before: page;
        }
        tr {
          page-break-inside: avoid;
          break-inside: avoid;
        }
        thead {
          display: table-header-group;
        }
      }
    `;
  }, [printOrientation]);

  const planData = useMemo(() => {
    const groupMap = new Map();
    items.forEach((it) => {
      const len = toNum(it.length, 0);
      const qty = Math.round(toNum(it.qty, 0));
      if (len <= 0 || qty <= 0) return;
      const prof = String(it.profile || 'IPE 140').trim() || 'IPE 140';
      const mat = it.material || 'S235JR';
      const key = `${prof}__${mat}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, { key, profile: prof, material: mat, items: [] });
      }
      groupMap.get(key).items.push(it);
    });

    const settings = { kerf, trim, extra, clamp, stockMin, enforceClamp, addReserve };
    const p6 = toNum(price6m, 25);
    const p12 = toNum(price12m, 28);
    const p15 = toNum(price15m, 32);
    const pCut = toNum(priceCut, 15);

    const groups = [];
    let totalBars = 0;
    let totalBuyKg = 0;
    let totalNetKg = 0;
    let totalStockKg = 0;
    let totalScrapKg = 0;
    let totalCuts = 0;
    let totalMaterialCost = 0;

    groupMap.forEach((grp) => {
      const maxItemLen = Math.max(...grp.items.map((x) => toNum(x.length, 0)));
      const defaultLen = maxItemLen > 12000 ? 15000 : maxItemLen > 6000 ? 12000 : 6000;
      const selectedBarLen = groupBarLengths[grp.key] || defaultLen;
      const kgPerM = estimateKgPerMeter(grp.profile, grp.material);
      const bars = optimizeBarsForGroup(grp.items, selectedBarLen, settings);

      const buyMeters = bars.length * (selectedBarLen / 1000);
      const buyKg = buyMeters * kgPerM;
      const netMeters = bars.reduce((s, b) => s + b.usedLength / 1000, 0);
      const netKg = netMeters * kgPerM;
      const stockKg = bars.reduce((s, b) => s + (b.stock / 1000) * kgPerM, 0);
      const scrapKg = bars.reduce((s, b) => s + (b.scrap / 1000) * kgPerM, 0);
      const cutsCount = bars.reduce((s, b) => s + b.cutCount, 0);
      const unitPriceKg = selectedBarLen === 15000 ? p15 : selectedBarLen === 12000 ? p12 : p6;
      const matCost = buyKg * unitPriceKg;

      totalBars += bars.length;
      totalBuyKg += buyKg;
      totalNetKg += netKg;
      totalStockKg += stockKg;
      totalScrapKg += scrapKg;
      totalCuts += cutsCount;
      totalMaterialCost += matCost;

      groups.push({
        ...grp,
        selectedBarLen,
        kgPerM,
        bars,
        buyMeters,
        buyKg,
        netKg,
        stockKg,
        scrapKg,
        cutsCount,
        unitPriceKg,
        matCost,
        getsExtra: profileGetsAllowance(grp.profile, grp.material),
      });
    });

    const totalCutCost = totalCuts * pCut;
    const grandTotalCost = totalMaterialCost + totalCutCost;

    const remnantMap = new Map();
    groups.forEach((g) => {
      const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
      const jakost = mInfo.shortLabel;
      g.bars.forEach((bar) => {
        if (bar.isStock && bar.stock > 0) {
          const delkaMm = Math.round(bar.stock);
          const rKey = `${g.profile}||${jakost}||${delkaMm}`;
          if (remnantMap.has(rKey)) {
            remnantMap.get(rKey).pocetKs += 1;
          } else {
            remnantMap.set(rKey, {
              profil: g.profile,
              materialId: g.material,
              jakost,
              delkaMm,
              pocetKs: 1,
              kgPerM: g.kgPerM,
              zdrojovaTycMm: bar.nominalLength,
            });
          }
        }
      });
    });
    const stockRemnants = Array.from(remnantMap.values());
    const totalRemnantPieces = stockRemnants.reduce((s, r) => s + r.pocetKs, 0);

    const flatRows = [];
    groups.forEach((g) => {
      g.bars.forEach((bar) => {
        if (workshopMode === 'single') {
          bar.cuts.forEach((cut, idx) => {
            const unitKg = (cut.length / 1000) * g.kgPerM;
            flatRows.push({
              rowKey: `${g.key}-b${bar.index}-s${idx}`,
              tyc: `#${bar.index}`,
              vyk: cut.drawing || '—',
              pol: cut.position || String(idx + 1),
              ks: 1,
              profile: g.profile,
              material: g.material,
              length: cut.length,
              angleNote: cut.angleNote,
              note: cut.note,
              profileOrient: cut.profileOrient,
              rowKg: unitKg,
            });
          });
        } else {
          const groupedOnBar = new Map();
          bar.cuts.forEach((cut, idx) => {
            const sig = [
              cut.drawing || '',
              cut.position || '',
              cut.length,
              cut.angleNote || '',
              cut.note || '',
              cut.profileOrient || '',
            ].join('|');

            if (groupedOnBar.has(sig)) {
              const existing = groupedOnBar.get(sig);
              existing.ks += 1;
              existing.rowKg += (cut.length / 1000) * g.kgPerM;
            } else {
              groupedOnBar.set(sig, {
                rowKey: `${g.key}-b${bar.index}-g${idx}`,
                tyc: `#${bar.index}`,
                vyk: cut.drawing || '—',
                pol: cut.position || String(idx + 1),
                ks: 1,
                profile: g.profile,
                material: g.material,
                length: cut.length,
                angleNote: cut.angleNote,
                note: cut.note,
                profileOrient: cut.profileOrient,
                rowKg: (cut.length / 1000) * g.kgPerM,
              });
            }
          });
          groupedOnBar.forEach((row) => flatRows.push(row));
        }
      });
    });

    const totalPieces = flatRows.reduce((s, r) => s + r.ks, 0);
    const hasAnyAngle = flatRows.some((r) => Boolean(r.angleNote && r.angleNote.trim()));
    const hasAnyNote = flatRows.some((r) => Boolean(r.note && r.note.trim()));

    return {
      groups,
      flatRows,
      stockRemnants,
      totalRemnantPieces,
      totalPieces,
      hasAnyAngle,
      hasAnyNote,
      totalBars,
      totalBuyKg,
      totalNetKg,
      totalStockKg,
      totalScrapKg,
      totalCuts,
      totalMaterialCost,
      totalCutCost,
      grandTotalCost,
    };
  }, [
    items,
    kerf,
    trim,
    extra,
    clamp,
    stockMin,
    enforceClamp,
    addReserve,
    price6m,
    price12m,
    price15m,
    priceCut,
    groupBarLengths,
    workshopMode,
  ]);

  const adaptivePrintSizing = useMemo(() => {
    const count = planData.flatRows.length;
    if (printOrientation === 'landscape') {
      if (count <= 18) return { fontSize: '13px', cellPad: '6px 7px' };
      if (count <= 28) return { fontSize: '11.5px', cellPad: '4px 6px' };
      return { fontSize: '10.5px', cellPad: '2.8px 5px' };
    }
    if (count <= 22) return { fontSize: '13px', cellPad: '6px 6px' };
    if (count <= 34) return { fontSize: '11.5px', cellPad: '4px 5px' };
    if (count <= 48) return { fontSize: '10.5px', cellPad: '2.6px 4.5px' };
    return { fontSize: '9.6px', cellPad: '2px 4px' };
  }, [planData.flatRows.length, printOrientation]);

  // ==========================================================================
  // PŘÍMÉ ODESLÁNÍ ÚBYTKŮ A ZBYTKŮ DO SKLADU NA DISKU GOOGLE
  // ==========================================================================

  const openStockSyncModal = () => {
    setCloudPinInput((localStorage.getItem(CLOUD_PIN_KEY) || '').trim());
    setCloudUserInput((localStorage.getItem(CLOUD_USER_KEY) || 'Pila').trim());
    setStockSyncError('');
    setDeductConsumedBars(true);
    setAddLeftoverRemnants(true);
    setIsStockSyncModalOpen(true);
  };

  const executeDirectStockSync = async () => {
    const pin = String(cloudPinInput || '').trim();
    const user = String(cloudUserInput || 'Pila').trim() || 'Pila';
    if (!pin) {
      setStockSyncError('Zadejte prosím firemní PIN (např. 1234).');
      return;
    }
    if (!deductConsumedBars && !addLeftoverRemnants) {
      setStockSyncError('Zaškrtněte alespoň jednu akci (odečtení spotřeby nebo uložení zbytků).');
      return;
    }

    localStorage.setItem(CLOUD_PIN_KEY, pin);
    localStorage.setItem(CLOUD_USER_KEY, user);
    setIsSyncingStock(true);
    setStockSyncError('');

    try {
      // 1. Načteme aktuální sklad z Disku Google
      const getUrl = `${GOOGLE_SCRIPT_URL}?pin=${encodeURIComponent(pin)}&_t=${Date.now()}`;
      const getResp = await fetch(getUrl, { method: 'GET', redirect: 'follow' });
      const getJson = await getResp.json();

      if (!getJson.ok) {
        throw new Error(getJson.error || 'Neplatný PIN nebo chyba při čtení skladu.');
      }

      const serverVersion = Number(getJson.version) || 0;
      const currentStock =
        getJson.data && Array.isArray(getJson.data.stockData)
          ? JSON.parse(JSON.stringify(getJson.data.stockData))
          : [];
      const processedExports =
        getJson.data && Array.isArray(getJson.data.processedExports)
          ? [...getJson.data.processedExports]
          : [];

      const zakazkaLabel = String(orderNumber || 'ZAK-2026').trim();
      const today = todayISO();
      let deductedBarsCount = 0;
      let notFoundBarsCount = 0;
      let addedRemnantsCount = 0;

      // 2. Odečtení spotřebovaných celých tyčí ze Skladu
      if (deductConsumedBars) {
        planData.groups.forEach((g) => {
          const targetProfNorm = normalizeProfileKey(g.profile);
          const targetGradeGrp = normalizeGradeGroup(g.material);
          const barLenMm = Math.round(g.selectedBarLen);
          let toDeduct = g.bars.length;

          // Nejprve hledáme přesnou délku tyče (např. 6000 mm) se shodným profilem a jakostí
          for (const card of currentStock) {
            if (toDeduct <= 0 || card.calcType === 'fixed' || !Array.isArray(card.items)) continue;
            const cProf = normalizeProfileKey(card.enProfile || card.name);
            const cGrade = normalizeGradeGroup(card.grade);
            if (cProf === targetProfNorm && cGrade === targetGradeGrp) {
              const exactRow = card.items.find((it) => Math.round(Number(it.lengthMm)) === barLenMm && Number(it.pieces) > 0);
              if (exactRow) {
                const take = Math.min(Number(exactRow.pieces), toDeduct);
                exactRow.pieces -= take;
                toDeduct -= take;
                deductedBarsCount += take;
              }
            }
          }

          // Pokud přesná délka 6000 mm nestačila, zkusíme odečíst z delších tyčí (např. 12000 mm)
          if (toDeduct > 0) {
            for (const card of currentStock) {
              if (toDeduct <= 0 || card.calcType === 'fixed' || !Array.isArray(card.items)) continue;
              const cProf = normalizeProfileKey(card.enProfile || card.name);
              const cGrade = normalizeGradeGroup(card.grade);
              if (cProf === targetProfNorm && cGrade === targetGradeGrp) {
                for (const row of card.items) {
                  if (toDeduct <= 0) break;
                  const rLen = Math.round(Number(row.lengthMm));
                  if (rLen > barLenMm && Number(row.pieces) > 0) {
                    const take = Math.min(Number(row.pieces), toDeduct);
                    row.pieces -= take;
                    toDeduct -= take;
                    deductedBarsCount += take;
                    const rest = rLen - barLenMm;
                    if (rest > 0) {
                      const sameRest = card.items.find((r) => Math.round(Number(r.lengthMm)) === rest);
                      if (sameRest) sameRest.pieces += take;
                      else card.items.push({ pieces: take, lengthMm: rest });
                    }
                  }
                }
              }
            }
          }

          if (toDeduct > 0) {
            notFoundBarsCount += toDeduct;
          }
        });

        // Vyčistit prázdné řádky s 0 kusy a prázdné karty
        for (let i = currentStock.length - 1; i >= 0; i--) {
          const card = currentStock[i];
          if (card.calcType === 'fixed') continue;
          card.items = (card.items || []).filter((r) => Number(r.pieces) > 0 && Number(r.lengthMm) > 0);
          if (card.items.length === 0) {
            currentStock.splice(i, 1);
          }
        }
      }

      // 3. Přičtení vzniklých použitelných zbytků na Sklad
      if (addLeftoverRemnants && planData.stockRemnants.length > 0) {
        const originNote = `Zbytek z pily: ${zakazkaLabel}`;
        planData.stockRemnants.forEach((rem, idx) => {
          const targetProfNorm = normalizeProfileKey(rem.profil);
          const targetGradeGrp = normalizeGradeGroup(rem.materialId);
          const remLenMm = Math.round(rem.delkaMm);
          const remPcs = Math.round(rem.pocetKs);

          let matchedCard = null;
          for (const card of currentStock) {
            if (card.calcType === 'fixed' || !Array.isArray(card.items)) continue;
            const cProf = normalizeProfileKey(card.enProfile || card.name);
            const cGrade = normalizeGradeGroup(card.grade);
            if (cProf === targetProfNorm && cGrade === targetGradeGrp) {
              matchedCard = card;
              break;
            }
          }

          if (matchedCard) {
            const exactLenRow = matchedCard.items.find((r) => Math.round(Number(r.lengthMm)) === remLenMm);
            if (exactLenRow) {
              exactLenRow.pieces = (Number(exactLenRow.pieces) || 0) + remPcs;
            } else {
              matchedCard.items.push({ pieces: remPcs, lengthMm: remLenMm });
            }
            if (!matchedCard.note) matchedCard.note = originNote;
            else if (!matchedCard.note.includes(originNote)) matchedCard.note = `${matchedCard.note} | ${originNote}`;
          } else {
            const cardMeta = mapToStockCardMeta(rem.profil, rem.materialId, rem.kgPerM);
            currentStock.push({
              id: `rem-plan-${Date.now()}-${idx}`,
              ...cardMeta,
              purchaseDate: today,
              addedDate: today,
              note: originNote,
              items: [{ pieces: remPcs, lengthMm: remLenMm }],
            });
          }
          addedRemnantsCount += remPcs;
        });
      }

      // 4. Zapsat do historie zpracovaných exportů a odeslat zpět na Disk Google
      processedExports.push({
        exportId: `PLAN-${zakazkaLabel}-${Date.now()}`,
        zakazka: zakazkaLabel,
        datumCas: new Date().toISOString(),
        importedAt: new Date().toLocaleString('cs-CZ'),
      });

      const actionParts = [];
      if (deductedBarsCount > 0) actionParts.push(`-${deductedBarsCount} tyčí`);
      if (addedRemnantsCount > 0) actionParts.push(`+${addedRemnantsCount} zbytků`);
      const actionNote = `Řezný plán ${zakazkaLabel} (${actionParts.join(', ') || 'synchronizace'})`;

      const postResp = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          pin,
          updatedBy: user,
          actionNote,
          expectedVersion: serverVersion,
          force: false,
          stockData: currentStock,
          processedExports,
        }),
      });

      const postJson = await postResp.json();
      if (!postJson.ok) {
        throw new Error(postJson.error || 'Chyba při ukládání změn na Disk Google.');
      }

      setIsStockSyncModalOpen(false);
      const summary = [
        deductConsumedBars ? `odečteno ${deductedBarsCount} ks tyčí` : null,
        addLeftoverRemnants ? `přičteno ${addedRemnantsCount} ks zbytků` : null,
        notFoundBarsCount > 0 ? `(${notFoundBarsCount} tyčí na skladě nebylo v evidenci)` : null,
      ]
        .filter(Boolean)
        .join(', ');

      const fullMsg = `Sklad na Disku Google aktualizován (v${postJson.version}): ${summary}.`;
      setStockExportNotice(fullMsg);
      showToast(fullMsg);
    } catch (err) {
      setStockSyncError(err.message || 'Nepodařilo se spojit se Skladem na Disku Google.');
    } finally {
      setIsSyncingStock(false);
    }
  };

  // ==========================================================================
  // CRUD POLOŽEK
  // ==========================================================================

  const addItem = () => {
    setItems((prev) => {
      const last = prev[prev.length - 1];
      const nextProfile = last?.profile || 'IPE 140';
      return [
        ...prev,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          length: '1000',
          qty: '1',
          profile: nextProfile,
          material: last?.material || 'S235JR',
          drawing: last?.drawing || '',
          position: String(prev.length + 1),
          angleNote: '',
          note: '',
          profileOrient: resolveProfileOrient(nextProfile, ''),
        },
      ];
    });
  };

  const updateItem = (id, field, value) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (field === 'profile') {
          return {
            ...it,
            profile: value,
            profileOrient: resolveProfileOrient(value, it.profileOrient),
          };
        }
        return { ...it, [field]: value };
      })
    );
  };

  const removeItem = (id) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const clearItems = () => {
    setItems([]);
    setCheckedRows({});
    setStockExportNotice('');
    showToast('Seznam položek byl vyčištěn.');
  };

  const appendAngleToken = (itemId, token) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        if (token === 'Ø Díra') {
          const curNote = it.note ? `${it.note}, Ø ` : 'Ø ';
          return { ...it, note: curNote };
        }
        const cur = String(it.angleNote || '').trim();
        const next = token === '°' ? `${cur}°` : cur ? `${cur} ${token}` : token;
        return { ...it, angleNote: next };
      })
    );
  };

  const handleExportStockRemnants = () => {
    const polozky = planData.stockRemnants;
    if (!polozky || polozky.length === 0) return;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const yyyy = now.getFullYear();
    const mm = pad(now.getMonth() + 1);
    const dd = pad(now.getDate());
    const hh = pad(now.getHours());
    const min = pad(now.getMinutes());
    const ss = pad(now.getSeconds());

    const exportId = `EXP-${yyyy}${mm}${dd}-${hh}${min}${ss}`;
    const datumCas = `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`;
    const zakazka = String(orderNumber || '').trim() || 'Neuvedená zakázka';

    const payload = { exportId, zdroj: 'ReznyPlan', zakazka, datumCas, polozky };
    const safeZakazka = sanitizeFilenamePart(zakazka);
    const filename = `zbytky_${safeZakazka}_${yyyy}-${mm}-${dd}_${hh}-${min}.json`;

    downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    const confirmText = `Stažen soubor JSON (${planData.totalRemnantPieces} ks zbytků) → ${filename}`;
    setStockExportNotice(confirmText);
    showToast(confirmText);
  };

  // ==========================================================================
  // AI IMPORT Z FOTEK A PDF
  // ==========================================================================

  const extractItemsFromAiPayload = (aiJson) => {
    const rawText =
      aiJson?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('\n') || '';
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) throw new Error('AI vrátila nečitelnou odpověď – nebyl nalezen seznam položek.');
    const rows = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(rows)) return [];

    return rows
      .filter((row) => toNum(row.length, 0) > 0 && toNum(row.qty, 0) > 0)
      .map((row, idx) => {
        const cleanProfile = String(row.profile || 'IPE 140').trim();
        return {
          id: `ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          length: String(Math.round(toNum(row.length, 0))),
          qty: String(Math.max(1, Math.round(toNum(row.qty, 1)))),
          profile: cleanProfile,
          material: detectMaterialId(row.material || 'S235JR'),
          drawing: String(row.drawing || '').trim(),
          position: String(row.position || idx + 1).trim(),
          angleNote: String(row.angleNote || '').trim(),
          note: String(row.note || '').trim(),
          profileOrient: resolveProfileOrient(cleanProfile, ''),
        };
      });
  };

  const callAnalyzeApi = async (base64Data, mimeType) => {
    const prompt = `Jsi přesný strojírenský technolog. Přečti kusovník / řeznou rozpisku z tohoto dokumentu a vrať POUZE platné JSON pole objektů (bez markdownu a bez komentářů).
Každý objekt musí mít klíče:
- "length": číslo v mm (vnější délka L max)
- "qty": celé číslo (počet kusů)
- "profile": řetězec profilu (např. "IPE 140", "L 60x60x5", "Tr. Ø 273 x 5", "Jekl 60x40x3", "Pl 20x2")
- "material": jakost (např. "S235JR", "S355J2", "P235GH", "Nerez 1.4301")
- "drawing": číslo výkresu (pokud je uvedeno, jinak "")
- "position": číslo pozice (jinak "")
- "angleNote": úhel řezu (např. "45° // 45°", "30° /", jinak "")
- "note": poznámka, norma nebo díry (např. "EN10216-5", "2× Ø 14", jinak "")`;

    const payload = {
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: { temperature: 0.1 },
    };

    const res = await fetch(PRODUCTION_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const bodyText = await res.text();
    let parsed;
    try { parsed = JSON.parse(bodyText); } catch { parsed = { error: bodyText }; }
    if (!res.ok) throw new Error(parsed?.error || `Chyba serveru (${res.status}).`);
    return extractItemsFromAiPayload(parsed);
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg('');
    setIsLoadingAi(true);
    const collected = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setLoadingMsg(`Čtu fotku ${i + 1} / ${files.length} (${f.name})...`);
        const { base64, mimeType } = await compressImageFileToBase64(f);
        const extracted = await callAnalyzeApi(base64, mimeType);
        collected.push(...extracted);
      }

      if (collected.length === 0) {
        setErrorMsg('Z vybraných fotek se nepodařilo rozpoznat žádné řezné položky.');
      } else {
        setItems((prev) => (appendImport ? [...prev, ...collected] : collected));
        showToast(`Načteno ${collected.length} položek z ${files.length} fotek.`);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Nepodařilo se zpracovat fotky.');
    } finally {
      setIsLoadingAi(false);
      setLoadingMsg('');
    }
  };

  const handlePdfUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg('');
    setIsLoadingAi(true);
    const collected = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (f.size > 4.2 * 1024 * 1024) {
          throw new Error(`Soubor „${f.name}“ má více než 4,2 MB.`);
        }
        setLoadingMsg(`Čtu PDF ${i + 1} / ${files.length} (${f.name})...`);
        const base64 = await fileToBase64(f);
        const extracted = await callAnalyzeApi(base64, 'application/pdf');
        collected.push(...extracted);
      }

      if (collected.length === 0) {
        setErrorMsg('Z PDF nebyla rozpoznána žádná položka k řezání.');
      } else {
        setItems((prev) => (appendImport ? [...prev, ...collected] : collected));
        showToast(`Načteno ${collected.length} položek z PDF.`);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Chyba při čtení PDF.');
    } finally {
      setIsLoadingAi(false);
      setLoadingMsg('');
    }
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setIsLoadingAi(true);
    setLoadingMsg(`Načítám tabulku ${file.name}...`);

    try {
      await loadExternalScript(
        'https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js',
        () => Boolean(window.XLSX)
      );
      const buffer = await file.arrayBuffer();
      const workbook = window.XLSX.read(buffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const matrix = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });
      const imported = parseExcelRowsToItems(matrix);
      if (imported.length === 0) {
        setErrorMsg('V Excel souboru nebyly nalezeny platné délky a kusy.');
      } else {
        setItems((prev) => (appendImport ? [...prev, ...imported] : imported));
        showToast(`Načteno ${imported.length} položek z Excelu.`);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Chyba při čtení Excel souboru.');
    } finally {
      setIsLoadingAi(false);
      setLoadingMsg('');
    }
  };

  const handleDxfUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim());
      const grouped = new Map();

      for (let i = 0; i < lines.length - 1; i += 2) {
        if (lines[i] === '0' && lines[i + 1] === 'LINE') {
          let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
          let j = i + 2;
          while (j < lines.length - 1 && lines[j] !== '0') {
            const code = lines[j];
            const val = parseFloat(lines[j + 1]);
            if (code === '10') x1 = val;
            if (code === '20') y1 = val;
            if (code === '11') x2 = val;
            if (code === '21') y2 = val;
            j += 2;
          }
          const len = Math.round(Math.hypot(x2 - x1, y2 - y1));
          if (len >= 50 && len <= 15000) {
            grouped.set(len, (grouped.get(len) || 0) + 1);
          }
        }
      }

      if (grouped.size === 0) {
        setErrorMsg('V DXF souboru nebyly nalezeny žádné úsečky (LINE).');
        return;
      }

      const imported = Array.from(grouped.entries()).map(([len, qty], idx) => ({
        id: `dxf-${Date.now()}-${idx}`,
        length: String(len),
        qty: String(qty),
        profile: 'IPE 140',
        material: 'S235JR',
        drawing: file.name.replace(/\.dxf$/i, ''),
        position: String(idx + 1),
        angleNote: '',
        note: 'AutoCAD DXF',
        profileOrient: 'i-upright',
      }));

      setItems((prev) => (appendImport ? [...prev, ...imported] : imported));
      showToast(`Načteno ${imported.length} unikátních délek z DXF.`);
    } catch (err) {
      setErrorMsg(err.message || 'Nepodařilo se přečíst DXF soubor.');
    }
  };

  // ==========================================================================
  // GENERÁTOR PDF
  // ==========================================================================

  const buildPdfDocument = async () => {
    const { jsPDF, fonts } = await ensurePdfLibrariesAndFonts();
    const isLandscape = printOrientation === 'landscape';
    const doc = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    let fontName = 'helvetica';
    const hasUnicodeFont = Boolean(fonts && fonts.regular && fonts.bold);
    if (hasUnicodeFont) {
      doc.addFileToVFS('DejaVuSans.ttf', fonts.regular);
      doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
      doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.bold);
      doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
      fontName = 'DejaVuSans';
    }

    const txt = (s) => (hasUnicodeFont ? String(s ?? '') : stripDiacriticsFallback(s));
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 6;
    const contentW = pageW - margin * 2;
    const todayStr = new Date().toLocaleDateString('cs-CZ');

    const rows = planData.flatRows;
    const showDetail = planData.hasAnyAngle;
    const showNote = planData.hasAnyNote;

    const availH = pageH - 25;
    const rowCountWithHeader = Math.max(1, rows.length + 2);
    const idealRowH = availH / rowCountWithHeader;

    let fontSize = 10.5;
    let cellPadV = 2.0;
    if (idealRowH < 4.8) { fontSize = 8.4; cellPadV = 0.85; }
    else if (idealRowH < 5.7) { fontSize = 9.2; cellPadV = 1.05; }
    else if (idealRowH < 6.8) { fontSize = 9.8; cellPadV = 1.35; }
    else if (idealRowH < 8.5) { fontSize = 10.6; cellPadV = 1.85; }
    else { fontSize = 11.4; cellPadV = 2.4; }

    const drawPageHeader = () => {
      doc.setFont(fontName, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(txt('ROZPISKA ŘEZÁNÍ'), margin, margin + 4.5);

      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(txt(orderNumber || 'ZAKÁZKA'), margin + 36, margin + 4.5);

      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(txt(todayStr), pageW - margin, margin + 4.5, { align: 'right' });

      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.line(margin, margin + 6.5, pageW - margin, margin + 6.5);
    };

    const columns = [
      { header: txt('TYČ'), key: 'tyc', align: 'center', w: 12 },
      { header: txt('VYK.'), key: 'vyk', align: 'center', w: 15 },
      { header: txt('POL.'), key: 'pol', align: 'center', w: 11 },
      { header: txt('KS'), key: 'ks', align: 'center', w: 10 },
      { header: txt('MATERIÁL – DÉLKA (MM)'), key: 'matLen', align: 'center', w: 0 },
      { header: txt('MAT.'), key: 'mat', align: 'center', w: 19 },
    ];
    if (showDetail) columns.push({ header: txt('DETAIL'), key: 'detail', align: 'center', w: isLandscape ? 42 : 34 });
    if (showNote) columns.push({ header: txt('POZNÁMKA'), key: 'note', align: 'left', w: isLandscape ? 44 : 30 });
    columns.push({ header: txt('HMOTNOST'), key: 'kg', align: 'right', w: 20 });
    columns.push({ header: txt('OK'), key: 'ok', align: 'center', w: 9 });

    const fixedSum = columns.reduce((s, c) => s + c.w, 0);
    const flexW = Math.max(42, contentW - fixedSum);
    const columnStyles = {};
    columns.forEach((c, idx) => {
      columnStyles[idx] = { halign: c.align, cellWidth: c.w === 0 ? flexW : c.w };
    });

    const matColIdx = columns.findIndex((c) => c.key === 'mat');
    const detailColIdx = columns.findIndex((c) => c.key === 'detail');
    const okColIdx = columns.findIndex((c) => c.key === 'ok');

    const bodyRows = rows.map((r) => {
      const mInfo = MATERIAL_MAP[r.material] || MATERIAL_MAP.S235JR;
      const cells = [txt(r.tyc), txt(r.vyk), txt(r.pol), txt(String(r.ks)), txt(`${r.profile}  –  ${r.length}`), txt(mInfo.shortLabel)];
      if (showDetail) cells.push('');
      if (showNote) cells.push(txt(r.note || ''));
      cells.push(txt(`${formatNum(r.rowKg, 1)} kg`));
      cells.push('');
      return cells;
    });

    const totalRow = columns.map((c) => {
      if (c.key === 'tyc') return txt('CELKEM');
      if (c.key === 'ks') return txt(String(planData.totalPieces));
      if (c.key === 'matLen') return txt('Délky = vnější rozměr L max');
      if (c.key === 'kg') return txt(`${formatNum(planData.totalNetKg, 1)} kg`);
      return '';
    });
    bodyRows.push(totalRow);

    doc.autoTable({
      startY: margin + 8.5,
      margin: { top: margin + 8.5, left: margin, right: margin, bottom: 9 },
      head: [columns.map((c) => c.header)],
      body: bodyRows,
      theme: 'grid',
      styles: {
        font: fontName,
        fontSize,
        cellPadding: { top: cellPadV, bottom: cellPadV, left: 1.5, right: 1.5 },
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        valign: 'middle',
        overflow: 'ellipsize',
      },
      headStyles: {
        fillColor: [255, 255, 255],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
        fontSize: Math.max(7.6, fontSize - 1.1),
        lineColor: [15, 23, 42],
        lineWidth: 0.35,
      },
      columnStyles,
      didParseCell: (data) => {
        if (data.section === 'body') {
          const isTotalRow = data.row.index === rows.length;
          if (isTotalRow) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [248, 250, 252];
            data.cell.styles.lineColor = [15, 23, 42];
            if (columns[data.column.index]?.key === 'matLen') {
              data.cell.styles.fontStyle = 'normal';
              data.cell.styles.textColor = [71, 85, 105];
              data.cell.styles.fontSize = Math.max(7.8, fontSize - 0.8);
            }
            return;
          }
          const key = columns[data.column.index]?.key;
          if (key === 'tyc' || key === 'pol' || key === 'ks' || key === 'mat' || key === 'matLen') {
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
      didDrawCell: (data) => {
        if (data.section !== 'body') return;
        const idx = data.row.index;
        const isTotalRow = idx === rows.length;

        if (isTotalRow) {
          doc.setDrawColor(15, 23, 42);
          doc.setLineWidth(0.45);
          doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
          return;
        }

        const r = rows[idx];
        const prev = idx > 0 ? rows[idx - 1] : null;
        if (prev && (prev.material !== r.material || prev.profile !== r.profile)) {
          doc.setDrawColor(30, 41, 59);
          doc.setLineWidth(0.55);
          doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
        }

        if (data.column.index === matColIdx) {
          const mInfo = MATERIAL_MAP[r.material] || MATERIAL_MAP.S235JR;
          const [rr, gg, bb] = mInfo.pdfRgb || [148, 163, 184];
          doc.setDrawColor(rr, gg, bb);
          doc.setLineWidth(0.7);
          const padX = 2.4;
          const uy = data.cell.y + data.cell.height - 1.1;
          doc.line(data.cell.x + padX, uy, data.cell.x + data.cell.width - padX, uy);
        }

        if (detailColIdx >= 0 && data.column.index === detailColIdx && r.angleNote) {
          const geom = getAngleGeometry(r.angleNote, r.profile, r.profileOrient);
          if (geom) {
            const diagW = isLandscape ? 16 : 13.5;
            const diagH = Math.min(4.4, data.cell.height - 1.2);
            const ox = data.cell.x + data.cell.width - diagW - 1.2;
            const oy = data.cell.y + (data.cell.height - diagH) / 2;
            const sx = diagW / 80;
            const sy = diagH / 24;

            doc.setFont(fontName, 'bold');
            doc.setFontSize(Math.max(7.6, fontSize - 0.9));
            doc.setTextColor(15, 23, 42);
            doc.text(txt(r.angleNote), ox - 1.2, data.cell.y + data.cell.height / 2 + 1.0, { align: 'right' });

            const pTL = [ox + geom.topLeft * sx, oy + 3 * sy];
            const pTR = [ox + geom.topRight * sx, oy + 3 * sy];
            const pBR = [ox + geom.botRight * sx, oy + 21 * sy];
            const pBL = [ox + geom.botLeft * sx, oy + 21 * sy];

            doc.setDrawColor(15, 23, 42);
            doc.setLineWidth(0.28);
            doc.setLineDashPattern([], 0);
            doc.line(pTL[0], pTL[1], pTR[0], pTR[1]);
            doc.line(pTR[0], pTR[1], pBR[0], pBR[1]);
            doc.line(pBR[0], pBR[1], pBL[0], pBL[1]);
            doc.line(pBL[0], pBL[1], pTL[0], pTL[1]);

            geom.lines.forEach((ln) => {
              if (ln.style === 'dashed') {
                doc.setDrawColor(71, 85, 105);
                doc.setLineWidth(0.18);
                doc.setLineDashPattern([0.9, 0.55], 0);
              } else if (ln.style === 'dashdot') {
                doc.setDrawColor(71, 85, 105);
                doc.setLineWidth(0.16);
                doc.setLineDashPattern([1.9, 0.55, 0.35, 0.55], 0);
              } else {
                doc.setDrawColor(15, 23, 42);
                doc.setLineWidth(0.24);
                doc.setLineDashPattern([], 0);
              }
              doc.line(ox + ln.x1 * sx, oy + ln.y1 * sy, ox + ln.x2 * sx, oy + ln.y2 * sy);
            });
            doc.setLineDashPattern([], 0);

            doc.setDrawColor(220, 38, 38);
            doc.setLineWidth(0.45);
            if (geom.hasLeftCut) doc.line(pTL[0], pTL[1], pBL[0], pBL[1]);
            if (geom.hasRightCut) doc.line(pTR[0], pTR[1], pBR[0], pBR[1]);
          }
        }

        if (data.column.index === okColIdx) {
          const boxSize = Math.min(3.4, data.cell.height - 1.6);
          const bx = data.cell.x + (data.cell.width - boxSize) / 2;
          const by = data.cell.y + (data.cell.height - boxSize) / 2;
          doc.setDrawColor(100, 116, 139);
          doc.setLineWidth(0.25);
          doc.rect(bx, by, boxSize, boxSize);
        }
      },
      didDrawPage: () => {
        drawPageHeader();
      },
    });

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont(fontName, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(txt(`Strana ${i} / ${pageCount}`), pageW - margin, pageH - 4, { align: 'right' });
    }

    return doc;
  };

  const handleDownloadOrSharePdf = async (mode = 'download') => {
    if (planData.flatRows.length === 0) {
      setErrorMsg('Nejprve zadejte alespoň jednu položku k řezání.');
      return;
    }
    setIsPdfGenerating(true);
    setErrorMsg('');
    try {
      const doc = await buildPdfDocument();
      const safeOrder = (orderNumber || 'zakazka').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `Rozpiska_${safeOrder}.pdf`;
      const pdfBlob = doc.output('blob');
      const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

      if (mode === 'share' && navigator.share && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: `Rozpiska řezání ${orderNumber}`,
          text: `Dílenská rozpiska ${orderNumber} (${planData.totalBars} tyčí, ${formatNum(planData.totalBuyKg, 1)} kg)`,
          files: [pdfFile],
        });
        showToast('PDF soubor byl předán ke sdílení.');
      } else {
        downloadFile(fileName, pdfBlob, 'application/pdf');
        showToast(`Soubor ${fileName} byl stažen.`);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') setErrorMsg(err?.message || 'Nepodařilo se vygenerovat PDF.');
    } finally {
      setIsPdfGenerating(false);
    }
  };

  const copyOrderSummary = async () => {
    const lines = [
      `OBJEDNÁVKA HUTNÍHO MATERIÁLU – ${orderNumber}`,
      `Datum: ${new Date().toLocaleDateString('cs-CZ')}`,
      '----------------------------------------',
      ...planData.groups.map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        return `• ${g.profile} (${mInfo.shortLabel}): ${g.bars.length} ks × ${
          g.selectedBarLen / 1000
        } m (${formatNum(g.buyMeters, 1)} m / ${formatNum(g.buyKg, 1)} kg)`;
      }),
      '----------------------------------------',
      `CELKEM: ${planData.totalBars} ks tyčí • ${formatNum(planData.totalBuyKg, 1)} kg`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedOrder(true);
      showToast('Objednávka zkopírována do schránky.');
      setTimeout(() => setCopiedOrder(false), 2000);
    } catch {
      setErrorMsg('Kopírování do schránky prohlížeč zablokoval.');
    }
  };

  const exportOrderCsv = () => {
    const head = 'Zakazka;Profil;Jakost;PocetTyci;DelkaTyce_m;Celkem_m;Hmotnost_kg\n';
    const body = planData.groups
      .map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        return `${orderNumber};${g.profile};${mInfo.shortLabel};${g.bars.length};${
          g.selectedBarLen / 1000
        };${g.buyMeters.toFixed(1).replace('.', ',')};${g.buyKg.toFixed(1).replace('.', ',')}`;
      })
      .join('\n');
    downloadFile(`objednavka-${orderNumber}.csv`, '\uFEFF' + head + body, 'text/csv;charset=utf-8');
  };

  const exportCncFile = (format) => {
    const flatCuts = [];
    planData.groups.forEach((g) => {
      const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
      g.bars.forEach((b) => {
        b.cuts.forEach((c, idx) => {
          flatCuts.push({
            zakazka: orderNumber,
            profil: g.profile,
            jakost: mInfo.shortLabel,
            tycCislo: b.index,
            delkaTyceMm: b.actualLength,
            rezPoradi: idx + 1,
            delkaKusuMm: c.length,
            vykres: c.drawing,
            pozice: c.position,
            uhel: c.angleNote,
            polohaProfilu: c.angleNote ? getProfileOrientLabel(g.profile, c.profileOrient) : '',
            poznamka: c.note,
          });
        });
      });
    });

    if (format === 'json') {
      downloadFile(`cnc-plan-${orderNumber}.json`, JSON.stringify(flatCuts, null, 2), 'application/json');
    } else if (format === 'csv') {
      const head = 'Zakazka;Profil;Jakost;Tyc;DelkaTyce_mm;Poradi;DelkaKusu_mm;Vykres;Pozice;Uhel;PolohaProfilu;Poznamka\n';
      const body = flatCuts
        .map((r) => `${r.zakazka};${r.profil};${r.jakost};${r.tycCislo};${r.delkaTyceMm};${r.rezPoradi};${r.delkaKusuMm};${r.vykres};${r.pozice};${r.uhel};${r.polohaProfilu};${r.poznamka}`)
        .join('\n');
      downloadFile(`cnc-plan-${orderNumber}.csv`, '\uFEFF' + head + body, 'text/csv;charset=utf-8');
    } else {
      const lines = [
        `CNC ŘEZNÝ PLÁN – ${orderNumber}`,
        `Celkem řezů: ${planData.totalCuts} | Tyčí: ${planData.totalBars}`,
        '====================================================',
        ...flatCuts.map((r) => `Tyč #${r.tycCislo} | ${r.profil} (${r.jakost}) | ${r.delkaKusuMm} mm | Pol. ${r.pozice || '-'} | ${r.uhel || '90°'} ${r.polohaProfilu ? `[${r.polohaProfilu}]` : ''} | ${r.poznamka}`),
      ];
      downloadFile(`cnc-plan-${orderNumber}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    }
    setIsCncModalOpen(false);
    showToast(`CNC soubor (${format.toUpperCase()}) byl stažen.`);
  };

  // ==========================================================================
  // RENDER: REŽIM TISKU A DÍLENSKÉ ROZPISKY A4
  // ==========================================================================

  if (viewMode === 'report') {
    const todayStr = new Date().toLocaleDateString('cs-CZ');
    const sheetMaxWidth = printOrientation === 'landscape' ? 'max-w-[1160px]' : 'max-w-[820px]';

    return (
      <div className="min-h-screen print:min-h-0 bg-slate-100 print:bg-white text-slate-900 pb-10 print:pb-0">
        <div className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-5 py-2.5">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Zpět
            </button>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              {[
                { id: 'all', label: 'Vše' },
                { id: 'order', label: 'Objednávka' },
                { id: 'workshop', label: 'Dílna' },
                { id: 'economy', label: 'Ekonomika' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportTab(t.id)}
                  className={`h-8 px-3 rounded-lg text-xs sm:text-sm font-bold transition ${
                    reportTab === t.id ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isPdfGenerating}
                onClick={() => handleDownloadOrSharePdf('share')}
                className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                {isPdfGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Odeslat PDF
              </button>
              <button
                type="button"
                disabled={isPdfGenerating}
                onClick={() => handleDownloadOrSharePdf('download')}
                className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Stáhnout PDF
              </button>
              <button
                type="button"
                onClick={() => setIsCncModalOpen(true)}
                className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Cpu className="w-3.5 h-3.5" />
                CNC
              </button>
            </div>
          </div>
        </div>

        {(errorMsg || toastMsg) && (
          <div className="no-print max-w-6xl mx-auto px-3 pt-3">
            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <button type="button" onClick={() => setErrorMsg('')}><X className="w-4 h-4" /></button>
              </div>
            )}
            {toastMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold">
                {toastMsg}
              </div>
            )}
          </div>
        )}

        <div className={`${sheetMaxWidth} mx-auto px-2 sm:px-4 pt-4 print:p-0 print:max-w-none space-y-5`}>
          {(reportTab === 'all' || reportTab === 'order') && (
            <div className="bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 p-4 sm:p-6 print:p-0 shadow-xs print:shadow-none">
              <div className="flex items-baseline justify-between border-b-2 border-slate-900 pb-2 mb-3">
                <div className="flex items-baseline gap-3">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Objednávka hutního materiálu</span>
                  <span className="text-lg font-black text-slate-900">{orderNumber}</span>
                </div>
                <span className="text-xs font-semibold text-slate-500">{todayStr}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-800 text-[11px] uppercase text-slate-600">
                      <th className="py-2 px-2 text-left">Profil</th>
                      <th className="py-2 px-2 text-center">Jakost</th>
                      <th className="py-2 px-2 text-center">Objednat tyčí</th>
                      <th className="py-2 px-2 text-right">Celkem metrů</th>
                      <th className="py-2 px-2 text-right">Hmotnost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planData.groups.map((g) => {
                      const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                      return (
                        <tr key={g.key} className="border-b border-slate-200">
                          <td className="py-2 px-2 font-bold text-slate-900">{g.profile}</td>
                          <td className="py-2 px-2 text-center font-bold">
                            <span className="inline-block px-1 pb-0.5 border-b-2" style={{ borderBottomColor: mInfo.printUnderline }}>
                              {mInfo.shortLabel}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-extrabold text-slate-900">
                            {g.bars.length} ks × {g.selectedBarLen / 1000} m
                          </td>
                          <td className="py-2 px-2 text-right">{formatNum(g.buyMeters, 1)} m</td>
                          <td className="py-2 px-2 text-right font-bold">{formatNum(g.buyKg, 1)} kg</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-50 font-extrabold border-t-2 border-slate-800">
                      <td colSpan={2} className="py-2 px-2">CELKEM K NÁKUPU</td>
                      <td className="py-2 px-2 text-center">{planData.totalBars} ks tyčí</td>
                      <td className="py-2 px-2 text-right">{formatNum(planData.groups.reduce((s, g) => s + g.buyMeters, 0), 1)} m</td>
                      <td className="py-2 px-2 text-right">{formatNum(planData.totalBuyKg, 1)} kg</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(reportTab === 'all' || reportTab === 'workshop') && (
            <div className={`bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 p-3.5 sm:p-5 print:p-0 shadow-xs print:shadow-none ${reportTab === 'all' ? 'print-break-before' : ''}`}>
              <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Printer className="w-4 h-4 text-slate-600" />
                    Tisk A4 ({printOrientation === 'landscape' ? 'na šířku' : 'na výšku'})
                  </button>

                  <div className="inline-flex bg-slate-100 border border-slate-200 p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPrintOrientation('portrait')}
                      className={`h-8 px-2.5 rounded-lg text-xs font-bold transition ${printOrientation === 'portrait' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      A4 na výšku
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintOrientation('landscape')}
                      className={`h-8 px-2.5 rounded-lg text-xs font-bold transition ${printOrientation === 'landscape' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      A4 na šířku
                    </button>
                  </div>
                </div>

                <div className="inline-flex bg-slate-100 border border-slate-200 p-0.5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setWorkshopMode('grouped')}
                    className={`h-8 px-3 rounded-lg text-xs font-bold transition ${workshopMode === 'grouped' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    Sloučené kusy
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkshopMode('single')}
                    className={`h-8 px-3 rounded-lg text-xs font-bold transition ${workshopMode === 'single' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    Po 1 ks
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 mb-2 border-b-2 border-slate-900">
                <div className="flex items-baseline gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-600">ROZPISKA ŘEZÁNÍ</span>
                  <span className="text-lg font-black text-slate-950">{orderNumber}</span>
                </div>
                <span className="text-xs font-semibold text-slate-600">{todayStr}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border-t-[1.5px] border-b-[1.5px] border-slate-900 bg-white" style={{ fontSize: adaptivePrintSizing.fontSize }}>
                  <thead>
                    <tr className="border-b-[1.5px] border-slate-900 text-[10.5px] font-extrabold uppercase tracking-wide text-slate-700">
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">TYČ</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">VYK.</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">POL.</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">KS</th>
                      <th className="py-1.5 px-2 text-center whitespace-nowrap border-r border-slate-200">MATERIÁL – DÉLKA (MM)</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">MAT.</th>
                      {planData.hasAnyAngle && <th className="py-1.5 px-2 text-center whitespace-nowrap border-r border-slate-200">DETAIL</th>}
                      {planData.hasAnyNote && <th className="py-1.5 px-2 text-left whitespace-nowrap border-r border-slate-200">POZNÁMKA</th>}
                      <th className="py-1.5 px-1.5 text-right whitespace-nowrap border-r border-slate-200">HMOTNOST</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap">OK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planData.flatRows.map((r, idx) => {
                      const prev = idx > 0 ? planData.flatRows[idx - 1] : null;
                      const isNewMaterialGroup = prev && (prev.material !== r.material || prev.profile !== r.profile);
                      const mInfo = MATERIAL_MAP[r.material] || MATERIAL_MAP.S235JR;
                      const isChecked = Boolean(checkedRows[r.rowKey]);

                      return (
                        <tr key={r.rowKey} className={`border-b border-slate-300 ${isNewMaterialGroup ? 'border-t-2 border-t-slate-700' : ''} ${isChecked ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                          <td className="text-center font-extrabold whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>{r.tyc}</td>
                          <td className="text-center whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>{r.vyk}</td>
                          <td className="text-center font-bold whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>{r.pol}</td>
                          <td className="text-center font-extrabold whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>{r.ks}</td>
                          <td className="text-center whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>
                            <span className="font-semibold">{r.profile}</span>
                            <span className="mx-1.5 text-slate-400">–</span>
                            <span className="font-black text-[1.06em]">{r.length}</span>
                          </td>
                          <td className="text-center font-extrabold whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>
                            <span className="inline-block px-1 pb-0.5 border-b-[2.5px] leading-tight" style={{ borderBottomColor: mInfo.printUnderline }}>
                              {mInfo.shortLabel}
                            </span>
                          </td>
                          {planData.hasAnyAngle && (
                            <td className="text-center whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>
                              {r.angleNote ? (
                                <div className="inline-flex items-center justify-center gap-1.5">
                                  <span className="font-bold text-[0.92em] min-w-[34px] text-right">{r.angleNote}</span>
                                  <AngleSvgPreview angleNote={r.angleNote} profile={r.profile} profileOrient={r.profileOrient} />
                                </div>
                              ) : null}
                            </td>
                          )}
                          {planData.hasAnyNote && (
                            <td className="text-left whitespace-nowrap border-r border-slate-200 text-slate-700" style={{ padding: adaptivePrintSizing.cellPad }}>{r.note}</td>
                          )}
                          <td className="text-right font-semibold whitespace-nowrap border-r border-slate-200" style={{ padding: adaptivePrintSizing.cellPad }}>{formatNum(r.rowKg, 1)} kg</td>
                          <td className="text-center whitespace-nowrap" style={{ padding: adaptivePrintSizing.cellPad }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => setCheckedRows((prevMap) => ({ ...prevMap, [r.rowKey]: !prevMap[r.rowKey] }))}
                              className="w-4 h-4 accent-slate-900 cursor-pointer align-middle"
                            />
                          </td>
                        </tr>
                      );
                    })}

                    <tr className="border-t-[1.5px] border-slate-900 bg-slate-50 font-extrabold text-slate-900">
                      <td colSpan={3} className="py-1.5 px-2 text-center whitespace-nowrap">CELKEM</td>
                      <td className="py-1.5 px-1.5 text-center whitespace-nowrap">{planData.totalPieces}</td>
                      <td colSpan={2 + (planData.hasAnyAngle ? 1 : 0) + (planData.hasAnyNote ? 1 : 0)} className="py-1.5 px-2 text-left font-semibold text-slate-600 whitespace-nowrap">
                        Délky = vnější rozměr L max
                      </td>
                      <td className="py-1.5 px-1.5 text-right whitespace-nowrap">{formatNum(planData.totalNetKg, 1)} kg</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(reportTab === 'all' || reportTab === 'economy') && (
            <div className={`bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 p-4 sm:p-6 print:p-0 shadow-xs print:shadow-none ${reportTab === 'all' ? 'print-break-before' : ''}`}>
              <div className="flex items-baseline justify-between border-b-2 border-slate-900 pb-2 mb-4">
                <div className="flex items-baseline gap-3">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Ekonomika zakázky</span>
                  <span className="text-lg font-black text-slate-900">{orderNumber}</span>
                </div>
                <span className="text-xs font-semibold text-slate-500">{todayStr}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Materiál</div>
                  <div className="text-base font-black text-slate-900 mt-0.5">{formatMoney(planData.totalMaterialCost)}</div>
                  <div className="text-[11px] text-slate-500">{formatNum(planData.totalBuyKg, 1)} kg</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Řezání</div>
                  <div className="text-base font-black text-slate-900 mt-0.5">{formatMoney(planData.totalCutCost)}</div>
                  <div className="text-[11px] text-slate-500">{planData.totalCuts}× řez</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Využití materiálu</div>
                  <div className="text-base font-black text-emerald-700 mt-0.5">
                    {planData.totalBuyKg > 0 ? `${formatNum((planData.totalNetKg / planData.totalBuyKg) * 100, 1)} %` : '0 %'}
                  </div>
                  <div className="text-[11px] text-slate-500">Šrot: {formatNum(planData.totalScrapKg, 1)} kg</div>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-amber-800">Celkem odhad</div>
                  <div className="text-base font-black text-amber-950 mt-0.5">{formatMoney(planData.grandTotalCost)}</div>
                  <div className="text-[11px] text-amber-800">bez DPH</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {isCncModalOpen && (
          <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-amber-500" />
                  <h3 className="text-base font-extrabold text-slate-900">Export řezného plánu pro CNC</h3>
                </div>
                <button type="button" onClick={() => setIsCncModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
              </div>
              <p className="text-xs text-slate-600">Vyberte formát souboru pro přenos na automatickou pilu nebo do dílenského PC:</p>
              <div className="grid grid-cols-1 gap-2">
                <button type="button" onClick={() => exportCncFile('csv')} className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2">
                  <FileSpreadsheet className="w-4 h-4" />
                  Stáhnout CSV (Excel / pily Bomar, Pilous)
                </button>
                <button type="button" onClick={() => exportCncFile('txt')} className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs inline-flex items-center justify-center gap-2">
                  <FileText className="w-4 h-4" />
                  Stáhnout TXT (přehledový seznam řezů)
                </button>
                <button type="button" onClick={() => exportCncFile('json')} className="h-10 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs inline-flex items-center justify-center gap-2">
                  <Cpu className="w-4 h-4" />
                  Stáhnout JSON (datová integrace)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================================================
  // RENDER: HLAVNÍ EDITOR A ŘEZNÝ PLÁN
  // ==========================================================================

  const hasStockRemnants = planData.totalRemnantPieces > 0;
  const hasAnyGroups = planData.groups.length > 0;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      {toastMsg && (
        <div className="no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-lg">
          <div className="rounded-xl bg-emerald-700 text-white shadow-lg border border-emerald-500/40 px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <Check className="w-4 h-4 shrink-0" />
              <span className="truncate">{toastMsg}</span>
            </span>
            <button type="button" onClick={() => setToastMsg('')} className="text-emerald-200 hover:text-white shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <input ref={photoInputRef} type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
      <input ref={pdfInputRef} type="file" accept=".pdf,application/pdf" multiple onChange={handlePdfUpload} className="hidden" />
      <input ref={excelInputRef} type="file" accept=".xlsx,.xls,.ods,.csv" onChange={handleExcelUpload} className="hidden" />
      <input ref={dxfInputRef} type="file" accept=".dxf" onChange={handleDxfUpload} className="hidden" />

      <datalist id="rikvan-profiles-list">
        {Object.keys(STEEL_PROFILES).map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <div className="max-w-5xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {/* 1. HORNÍ KARTA – HLAVIČKA & IMPORTY */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-slate-900 flex items-center justify-center shrink-0 shadow-xs">
                <svg viewBox="0 0 36 36" className="w-7 h-7">
                  <path d="M9 8h18M9 28h18M18 8v20" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
                  <line x1="10" y1="22" x2="26" y2="14" stroke="#f97316" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-black text-slate-950 truncate">RIKVAN Řezný Plán</h1>
                <p className="text-xs text-slate-500 truncate">Import PDF / Excel / AutoCAD (DXF), sumárum a propojení se Skladem</p>
              </div>
            </div>

            <button
              type="button"
              disabled={isPdfGenerating}
              onClick={() => handleDownloadOrSharePdf('share')}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              {isPdfGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
              Sdílet
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button type="button" disabled={isLoadingAi} onClick={() => photoInputRef.current?.click()} className="h-11 px-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition">
              <Camera className="w-4 h-4 shrink-0" />
              <span>Z fotek (i více)</span>
            </button>
            <button type="button" disabled={isLoadingAi} onClick={() => pdfInputRef.current?.click()} className="h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition">
              <FileText className="w-4 h-4 shrink-0" />
              <span>Z PDF</span>
            </button>
            <button type="button" disabled={isLoadingAi} onClick={() => excelInputRef.current?.click()} className="h-11 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Z Excelu</span>
            </button>
            <button type="button" disabled={isLoadingAi} onClick={() => dxfInputRef.current?.click()} className="h-11 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition">
              <Compass className="w-4 h-4 shrink-0 text-amber-400" />
              <span>AutoCAD (DXF)</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-slate-600">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={appendImport} onChange={(e) => setAppendImport(e.target.checked)} className="w-4 h-4 rounded accent-indigo-600" />
              <span>Připojovat další fotky / listy k seznamu (nemazat stávající)</span>
            </label>
            <span className="text-[11px] text-slate-400">V galerii lze vybrat i 6+ fotek najednou</span>
          </div>

          {isLoadingAi && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-xs font-bold text-indigo-800 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{loadingMsg || 'Analyzuji dokument...'}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
              <button type="button" onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-800"><X className="w-4 h-4" /></button>
            </div>
          )}
        </div>

        {/* 2. NASTAVENÍ ZAKÁZKY, PILY A CEN */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-4">
          <div className="flex items-center gap-2 text-slate-900">
            <Sliders className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-extrabold">Nastavení zakázky, pily a cen</h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 sm:w-36 shrink-0">
              Číslo zakázky
            </label>
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="ZAK-2026"
              className="flex-1 h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-extrabold text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                  <Scissors className="w-3.5 h-3.5 text-slate-500" />
                  Parametry pily a skladu
                </span>
                <span className="text-[11px] text-slate-400 font-semibold">v mm</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { label: 'PROŘEZ', val: kerf, set: setKerf },
                  { label: 'OŘEZ ČELA', val: trim, set: setTrim },
                  { label: 'PŘÍDAVEK', val: extra, set: setExtra },
                  { label: 'SVĚRÁK', val: clamp, set: setClamp },
                  { label: 'SKLAD OD', val: stockMin, set: setStockMin },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">{f.label}</label>
                    <div className="relative">
                      <input type="number" value={f.val} onChange={(e) => f.set(e.target.value)} className="w-full h-9 pl-2.5 pr-8 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold">mm</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={enforceClamp} onChange={(e) => setEnforceClamp(e.target.checked)} className="w-4 h-4 rounded accent-indigo-600" />
                  <span>Hlídat svěrák v plánu</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={addReserve} onChange={(e) => setAddReserve(e.target.checked)} className="w-4 h-4 rounded accent-indigo-600" />
                  <span>Přidat rezervu (+1 nejdelší kus)</span>
                </label>
              </div>
            </div>

            <div className="rounded-2xl bg-amber-50/70 border border-amber-300/80 p-3.5 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-900">
                    <Coins className="w-3.5 h-3.5 text-amber-600" />
                    Ceník materiálu a řezání
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200/70 text-[10px] font-bold text-amber-900">Kč / kg • Kč / řez</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'TYČ 6 M', val: price6m, set: setPrice6m, unit: 'Kč/kg' },
                    { label: 'TYČ 12 M', val: price12m, set: setPrice12m, unit: 'Kč/kg' },
                    { label: 'TYČ 15 M', val: price15m, set: setPrice15m, unit: 'Kč/kg' },
                    { label: '1 ŘEZ', val: priceCut, set: setPriceCut, unit: 'Kč' },
                  ].map((f) => (
                    <div key={f.label}>
                      <label className="block text-[10px] font-extrabold uppercase text-amber-900/80 mb-1">{f.label}</label>
                      <div className="relative">
                        <input type="number" value={f.val} onChange={(e) => f.set(e.target.value)} className="w-full h-9 pl-2.5 pr-12 rounded-xl bg-white border border-amber-200 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400" />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-amber-700 font-bold">{f.unit}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-amber-200/90">
                <span className="text-xs font-bold text-amber-950">Odhad celkové ceny zakázky:</span>
                <span className="text-base font-black text-slate-950">{formatMoney(planData.grandTotalCost)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. EDITOR POŽADOVANÝCH KUSŮ */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-extrabold text-slate-900">Požadované kusy ({items.length})</h2>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={addItem} className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
                <Plus className="w-4 h-4" />
                Přidat kus
              </button>
              <button type="button" onClick={clearItems} className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition">
                <RotateCcw className="w-3.5 h-3.5" />
                Vymazat
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Seznam je prázdný. Nahrajte výkres/Excel nahoře nebo klikněte na <strong>+ Přidat kus</strong>.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const matInfo = MATERIAL_MAP[item.material] || MATERIAL_MAP.S235JR;
                const orientOptions = getProfileOrientations(item.profile);
                const activeOrient = resolveProfileOrient(item.profile, item.profileOrient);

                return (
                  <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">#{idx + 1} Délka</label>
                        <input type="number" value={item.length} onChange={(e) => updateItem(item.id, 'length', e.target.value)} className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-sm font-black text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                      </div>
                      <div className="col-span-3 sm:col-span-2">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Počet</label>
                        <input type="number" min="1" value={item.qty} onChange={(e) => updateItem(item.id, 'qty', e.target.value)} className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-sm font-extrabold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                      </div>
                      <div className="col-span-5 sm:col-span-7">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Profil</label>
                        <input type="text" list="rikvan-profiles-list" value={item.profile} onChange={(e) => updateItem(item.id, 'profile', e.target.value)} placeholder="např. IPE 140, Tr. Ø 60,3 x 4" className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                      </div>
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Druh materiálu</label>
                        <select value={item.material} onChange={(e) => updateItem(item.id, 'material', e.target.value)} className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                          {MATERIALS.map((m) => (
                            <option key={m.id} value={m.id}>{m.label}</option>
                          ))}
                        </select>
                      </div>
                      <button type="button" onClick={() => removeItem(item.id)} title="Odebrat položku" className="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 transition">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input type="text" value={item.drawing} onChange={(e) => updateItem(item.id, 'drawing', e.target.value)} placeholder="Výkres" className="col-span-4 h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800" />
                      <input type="text" value={item.position} onChange={(e) => updateItem(item.id, 'position', e.target.value)} placeholder="Poz." className="col-span-4 h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-center text-slate-800" />
                      <div className="col-span-4">
                        <span className={`w-full h-8 px-2 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center truncate ${matInfo.badgeClass}`}>
                          {matInfo.shortLabel}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {['°', '/', '\\', '//', '\\\\', '/\\', '\\/', 'Ø Díra'].map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() => appendAngleToken(item.id, tok)}
                            className={`h-7 px-2 rounded-lg text-[11px] font-bold border transition ${
                              tok === 'Ø Díra' ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tok}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input type="text" value={item.angleNote} onChange={(e) => updateItem(item.id, 'angleNote', e.target.value)} placeholder="Úhel (např. 45° // 45°)" className="h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900" />
                        <input type="text" value={item.note} onChange={(e) => updateItem(item.id, 'note', e.target.value)} placeholder="Poznámka (např. Zabrousit, EN10216-5)" className="h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800" />
                      </div>
                    </div>

                    {item.angleNote && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase text-slate-400">Náhled (půdorys):</span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px]">{item.angleNote}</span>
                          <AngleSvgPreview angleNote={item.angleNote} profile={item.profile} profileOrient={activeOrient} large />
                        </div>

                        {orientOptions.length > 1 ? (
                          <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 border border-slate-200 p-0.5 rounded-lg">
                            {orientOptions.map((ori) => (
                              <button
                                key={ori.id}
                                type="button"
                                onClick={() => updateItem(item.id, 'profileOrient', ori.id)}
                                className={`h-6 px-2 rounded-md text-[11px] font-bold transition ${
                                  activeOrient === ori.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {ori.label}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600">
                            {orientOptions[0]?.label}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. SOUHRNNÝ PRUH */}
        <div className="rounded-2xl bg-slate-200/70 border border-slate-300/80 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">K nákupu</div>
            <div className="text-sm sm:text-base font-black text-slate-900 mt-0.5">{planData.totalBars} tyčí • {formatNum(planData.totalBuyKg, 1)} kg</div>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Čistá váha</div>
            <div className="text-sm sm:text-base font-black text-emerald-700 mt-0.5">{formatNum(planData.totalNetKg, 1)} kg</div>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Sklad / Šrot</div>
            <div className="text-sm sm:text-base font-black mt-0.5">
              <span className="text-emerald-700">{formatNum(planData.totalStockKg, 1)}</span>
              <span className="text-slate-400 mx-1">/</span>
              <span className="text-rose-600">{formatNum(planData.totalScrapKg, 1)} kg</span>
            </div>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Počet řezů</div>
            <div className="text-sm sm:text-base font-black text-amber-700 mt-0.5">{planData.totalCuts}× ({formatMoney(planData.totalCutCost)})</div>
          </div>
        </div>

        {/* 5. SUMÁRUM PRO NÁKUP */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Sumárum pro nákup (Objednávka tyčí)</h2>
                <p className="text-[11px] text-slate-500">Změna délky 6 / 12 / 15 m níže se ihned promítne sem</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={copyOrderSummary} className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
                {copiedOrder ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedOrder ? 'Zkopírováno' : 'Kopírovat'}
              </button>
              <button type="button" onClick={exportOrderCsv} className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition">
                <Download className="w-3.5 h-3.5" />
                Excel CSV
              </button>
              <button
                type="button"
                onClick={() => { setReportTab('workshop'); setViewMode('report'); }}
                className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Printer className="w-3.5 h-3.5" />
                Dílenská rozpiska A4 / PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-400">
                  <th className="py-2 px-2 text-left">Profil & Jakost</th>
                  <th className="py-2 px-2 text-center">Objednat tyčí</th>
                  <th className="py-2 px-2 text-right">Celkem m</th>
                  <th className="py-2 px-2 text-right">Hmotnost</th>
                </tr>
              </thead>
              <tbody>
                {planData.groups.map((g) => {
                  const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                  return (
                    <tr key={g.key} className="border-b border-slate-100">
                      <td className="py-2.5 px-2">
                        <div className="font-extrabold text-slate-900">{g.profile}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${mInfo.badgeClass}`}>
                            {mInfo.shortLabel}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Tyč {g.selectedBarLen / 1000} m{' '}
                            {g.getsExtra ? `(+${extra} mm přídavek)` : `(přesná délka ${g.selectedBarLen} mm)`}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-xs">
                          {g.bars.length} ks × {g.selectedBarLen / 1000} m
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-slate-700">{formatNum(g.buyMeters, 1)} m</td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-slate-900">{formatNum(g.buyKg, 1)} kg</td>
                    </tr>
                  );
                })}
                {planData.groups.length > 0 && (
                  <tr className="bg-slate-50 font-extrabold text-slate-900">
                    <td className="py-2.5 px-2">CELKEM K NÁKUPU</td>
                    <td colSpan={3} className="py-2.5 px-2 text-right text-emerald-700">
                      {planData.totalBars} ks tyčí • {formatNum(planData.totalBuyKg, 1)} kg
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 6. VÝSLEDKY ŘEZNÉHO PLÁNU + PŘÍMÁ SYNCHRONIZACE ÚBYTKŮ A ZBYTKŮ DO SKLADU */}
        <div className="space-y-3">
          <div className="bg-white rounded-2xl border-2 border-emerald-600/40 shadow-xs p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <CloudUpload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Řezný plán a přenos změn na Sklad (Disk Google)
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    Spotřeba: <strong>{planData.totalBars} ks tyčí</strong> · Použitelné zbytky (od {stockMin} mm):{' '}
                    <strong className="text-emerald-700">{planData.totalRemnantPieces} ks</strong>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!hasAnyGroups}
                  onClick={openStockSyncModal}
                  className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition shrink-0 ${
                    hasAnyGroups
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer'
                      : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Odeslat úbytky a zbytky na Sklad</span>
                </button>

                {hasStockRemnants && (
                  <button
                    type="button"
                    onClick={handleExportStockRemnants}
                    title="Záložní stažení JSON souboru se zbytky"
                    className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSON ({planData.totalRemnantPieces} ks)</span>
                  </button>
                )}
              </div>
            </div>

            {stockExportNotice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0">
                  <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span className="break-all">{stockExportNotice}</span>
                </span>
                <button type="button" onClick={() => setStockExportNotice('')} className="text-emerald-600 hover:text-emerald-900 shrink-0">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {planData.groups.map((g) => {
            const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
            return (
              <div key={g.key} className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <Layers className="w-4 h-4 text-slate-400" />
                    <span className="font-black text-slate-900 text-sm">{g.profile}</span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${mInfo.badgeClass}`}>
                      {mInfo.shortLabel}
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatNum(g.kgPerM, 2)} kg/m • {g.bars.length} tyčí ({formatNum(g.buyKg, 1)} kg)
                    </span>
                  </div>

                  <div className="inline-flex bg-slate-100 border border-slate-200 p-0.5 rounded-xl">
                    {[6000, 12000, 15000].map((lenOpt) => (
                      <button
                        key={lenOpt}
                        type="button"
                        onClick={() => setGroupBarLengths((prev) => ({ ...prev, [g.key]: lenOpt }))}
                        className={`h-7 px-2.5 rounded-lg text-xs font-bold transition ${
                          g.selectedBarLen === lenOpt ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lenOpt / 1000} m
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {g.bars.map((bar) => (
                    <div key={bar.index} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-extrabold text-slate-800">Tyč #{bar.index} ({bar.actualLength} mm)</span>
                        <span className={`font-bold ${bar.isStock ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {bar.isStock ? `Sklad: ${bar.leftover} mm` : `Odpad: ${bar.leftover} mm`}
                        </span>
                      </div>

                      <div className="w-full h-7 rounded-lg bg-slate-200 overflow-hidden flex border border-slate-300">
                        {toNum(trim, 0) > 0 && (
                          <div style={{ width: `${(toNum(trim, 0) / bar.actualLength) * 100}%` }} className="bg-amber-400 h-full shrink-0" title={`Ořez čela ${trim} mm`} />
                        )}
                        {bar.cuts.map((c, idx) => {
                          const pct = Math.min(100, (c.length / bar.actualLength) * 100);
                          return (
                            <div
                              key={idx}
                              style={{ width: `${pct}%` }}
                              className="h-full bg-indigo-700 border-r border-white/80 text-white text-[10px] font-extrabold flex items-center justify-center overflow-hidden px-0.5"
                              title={`Pol. ${c.position || idx + 1}: ${c.length} mm`}
                            >
                              {pct > 6 ? c.length : ''}
                            </div>
                          );
                        })}
                        {bar.leftover > 0 && (
                          <div
                            style={{ width: `${(bar.leftover / bar.actualLength) * 100}%` }}
                            className={`h-full flex items-center justify-center text-[10px] font-bold overflow-hidden ${
                              bar.isStock ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-800'
                            }`}
                          >
                            {bar.leftover / bar.actualLength > 0.08 ? bar.leftover : ''}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                        <span>Kusy: {bar.cuts.map((c) => `${c.length} mm`).join(' + ')}</span>
                        <span>Ořez čela: {trim} mm • Prořez: {kerf} mm ({bar.cutCount} řezů)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODÁLNÍ OKNO PRO POTVRZENÍ ODESLÁNÍ ÚBYTKŮ A ZBYTKŮ NA SKLAD */}
      {isStockSyncModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-lg w-full overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <CloudUpload className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-extrabold text-slate-950">Odeslat úbytky a zbytky na Sklad</h3>
              </div>
              <button type="button" onClick={() => setIsStockSyncModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
                <div className="font-bold text-slate-900">Zakázka: {orderNumber || 'ZAK-2026'}</div>

                <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={deductConsumedBars}
                    onChange={(e) => setDeductConsumedBars(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-600"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      1. Odečíst ze Skladu spotřebované tyče ({planData.totalBars} ks)
                    </div>
                    <div className="text-slate-600">
                      {planData.groups
                        .map((g) => `${g.bars.length}× ${g.profile} (${g.selectedBarLen} mm)`)
                        .join(', ')}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={addLeftoverRemnants}
                    onChange={(e) => setAddLeftoverRemnants(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-emerald-600"
                  />
                  <div>
                    <div className="font-bold text-emerald-800">
                      2. Přičíst na Sklad použitelné zbytky ({planData.totalRemnantPieces} ks)
                    </div>
                    <div className="text-slate-600">
                      {planData.stockRemnants.length > 0
                        ? planData.stockRemnants
                            .map((r) => `${r.pocetKs}× ${r.profil} – ${r.delkaMm} mm`)
                            .join(', ')
                        : 'Žádné zbytky nad limit skladu'}
                    </div>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Firemní PIN *</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={cloudPinInput}
                    onChange={(e) => setCloudPinInput(e.target.value)}
                    placeholder="Např. 1234"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Pracoviště / jméno</label>
                  <input
                    type="text"
                    value={cloudUserInput}
                    onChange={(e) => setCloudUserInput(e.target.value)}
                    placeholder="Např. Pila"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              {stockSyncError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                  {stockSyncError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSyncingStock}
                onClick={() => setIsStockSyncModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
              >
                Zrušit
              </button>
              <button
                type="button"
                disabled={isSyncingStock}
                onClick={executeDirectStockSync}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"
              >
                {isSyncingStock ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                <span>{isSyncingStock ? 'Ukládám na Disk Google...' : 'Potvrdit a uložit na Sklad'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
