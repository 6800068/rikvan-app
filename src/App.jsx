import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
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
  AlertCircle,
  X,
  Package,
  Scissors,
  Layers,
  Loader2,
  CloudUpload,
  RefreshCw,
  Truck,
  Database,
  Lock,
  ClipboardList,
} from 'lucide-react';

// ============================================================================
// 0. NAPOJENÍ NA SPOLEČNÝ SKLAD NA DISKU GOOGLE
// ============================================================================
const GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxmanhh_aNM_JfbD5JCX9kiETUfBydD5KfN3LFPu9MuvDFdkEZ-3g-57qbAqIAcMVrMUA/exec';
const CLOUD_PIN_KEY = 'rikvan_sklad_cloud_pin_v1';
const CLOUD_USER_KEY = 'rikvan_sklad_cloud_user_v1';
const PRODUCTION_API_URL = 'https://rikvan-app.vercel.app/api/analyze';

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
  'L 80x80x6': 7.34,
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
  'Tr. Ø 60,3 x 3,6': 5.03,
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
    material: 'S235JR',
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
    profile: 'L 60x60x6',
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
    profile: 'Tr. Ø 88,9 x 4',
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

// ============================================================================
// 2. POMOCNÉ FUNKCE (VÁHA, PROFILY, PÁROVÁNÍ SE SKLADEM, OPTIMALIZACE)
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

// Normalizace názvu profilu pro spolehlivé párování mezi Řezným plánem a Skladem
function normalizeProfileKey(raw) {
  const s = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(nerez\)/g, '')
    .replace(/trubka|tr\.?|jekl|svarovany|bezesvy|plocha|ocel|kruhova|ctvercova|sestihran|ø|pl\.?/g, '')
    .replace(/[×*]/g, 'x')
    .replace(/,/g, '.')
    .replace(/\.0(?=\D|$)/g, '')
    .replace(/\s+/g, '');
  // Rozlišení prefixů jako upn -> u pro shodu s katalogem skladu (U 100 vs UPN 100)
  return s.replace(/^upn(?=\d)/, 'u').replace(/^ipn(?=\d)/, 'i');
}

function normalizeGradeGroup(raw) {
  const g = String(raw || '').toLowerCase().trim();
  if (g.includes('355')) return '355';
  if (g.includes('p235') || g.includes('p265') || g.includes('16mo3')) return 'pgh';
  if (g.includes('235')) return '235';
  if (
    g.includes('nerez') ||
    g.includes('1.43') ||
    g.includes('1.44') ||
    g.includes('1.45') ||
    g.includes('304') ||
    g.includes('316')
  ) {
    return 'nerez';
  }
  if (g.includes('corten') || g.includes('1.48') || g.includes('zar')) return 'zar';
  return g;
}

function getTransportHint(maxLenMm) {
  if (!maxLenMm || maxLenMm <= 0) return 'Není nutný nákup';
  if (maxLenMm <= 6000) return 'Max. 6 m – dodávka / běžné auto';
  if (maxLenMm <= 12000) return 'Max. 12 m – nákladní auto / návěs';
  return 'Max. 15 m – dlouhý návěs / speciální doprava';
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
      name: cleanName.toLowerCase().includes('jekl')
        ? cleanName
        : `Jekl svařovaný ${nums[0]}×${nums[1]}×${nums[2]}`,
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
  if (/(1\.48|ŽÁR|ZARU|310S|309|CORTEN)/.test(s)) return 'ZARUVZDORNA';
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

  let topLeft = 6,
    botLeft = 6,
    topRight = 74,
    botRight = 64;

  if (isParallel) {
    topLeft = 14;
    botLeft = 6;
    topRight = 74;
    botRight = 66;
  } else if (isBackParallel) {
    topLeft = 6;
    botLeft = 14;
    topRight = 66;
    botRight = 74;
  } else if (isTrapezoidA) {
    topLeft = 14;
    botLeft = 6;
    topRight = 66;
    botRight = 74;
  } else if (isTrapezoidV) {
    topLeft = 6;
    botLeft = 14;
    topRight = 74;
    botRight = 66;
  } else if (isSingleBackslash) {
    topLeft = 6;
    botLeft = 6;
    topRight = 64;
    botRight = 74;
  }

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
    case 'i-upright':
      lines.push(makeLine(10, 'dashed'), makeLine(14, 'dashed'));
      break;
    case 'i-flat':
      lines.push(makeLine(6.5, 'solid'), makeLine(17.5, 'solid'));
      break;
    case 'u-up':
      lines.push(makeLine(6.5, 'solid'), makeLine(17.5, 'solid'));
      break;
    case 'u-down':
      lines.push(makeLine(6.5, 'dashed'), makeLine(17.5, 'dashed'));
      break;
    case 'u-back':
      lines.push(makeLine(6.5, 'dashed'));
      break;
    case 'u-front':
      lines.push(makeLine(17.5, 'dashed'));
      break;
    case 'up-back':
      lines.push(makeLine(6.5, 'solid'));
      break;
    case 'up-front':
      lines.push(makeLine(17.5, 'solid'));
      break;
    case 'down-back':
      lines.push(makeLine(6.5, 'dashed'));
      break;
    case 'down-front':
      lines.push(makeLine(17.5, 'dashed'));
      break;
    case 't-down':
      lines.push(makeLine(10, 'dashed'), makeLine(14, 'dashed'));
      break;
    case 't-up':
      lines.push(makeLine(10, 'solid'), makeLine(14, 'solid'));
      break;
    case 'jekl-hollow':
      lines.push(makeLine(6.5, 'dashed'), makeLine(17.5, 'dashed'));
      break;
    case 'tube-axis':
      lines.push(makeLine(12, 'dashdot', 2.5));
      break;
    case 'tube-hollow':
      lines.push(makeLine(6.5, 'dashed'), makeLine(12, 'dashdot', 2.5), makeLine(17.5, 'dashed'));
      break;
    case 'round-axis':
      lines.push(makeLine(12, 'dashdot', 2.5));
      break;
    default:
      break;
  }

  return { topLeft, botLeft, topRight, botRight, hasLeftCut, hasRightCut, lines };
}

function loadExternalScript(src, globalCheck) {
  return new Promise((resolve, reject) => {
    if (globalCheck && globalCheck()) {
      resolve();
      return;
    }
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
  let colMap = {
    length: -1,
    qty: -1,
    profile: -1,
    material: -1,
    drawing: -1,
    position: -1,
    angleNote: -1,
    note: -1,
  };

  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const row = matrix[r] || [];
    const normalized = row.map((c) =>
      String(c || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    );
    const candidate = { ...colMap };
    normalized.forEach((cell, idx) => {
      if (!cell) return;
      if (candidate.length < 0 && /(delka|length|rozmer|mm|l\s*\()/.test(cell)) candidate.length = idx;
      else if (candidate.qty < 0 && /(pocet|kus|ks|qty|mnozstvi)/.test(cell)) candidate.qty = idx;
      else if (candidate.profile < 0 && /(profil|polozka|nazev|rozmer profilu|dimenze|trubk)/.test(cell))
        candidate.profile = idx;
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

// ============================================================================
// 3. OPTIMALIZÁTOR: PŘIŘAZENÍ ZE SKLADU + RENTABILNÍ NÁKUP (6 / 12 / 15 M)
// ============================================================================

function packCutsOnCommercialLength(cuts, profileName, materialId, barLengthMm, settings) {
  const kerf = Math.max(0, toNum(settings.kerf, 2));
  const trim = Math.max(0, toNum(settings.trim, 50));
  const extra = Math.max(0, toNum(settings.extra, 100));
  const clamp = Math.max(0, toNum(settings.clamp, 80));
  const stockMin = Math.max(0, toNum(settings.stockMin, 1000));
  const enforceClamp = Boolean(settings.enforceClamp);

  const getsExtra = profileGetsAllowance(profileName, materialId);
  const actualBarLen = barLengthMm + (getsExtra ? extra : 0);
  const usableStart = actualBarLen - trim - (enforceClamp ? clamp : 0);

  const sortedCuts = [...cuts].sort((a, b) => b.length - a.length);
  const bars = [];

  sortedCuts.forEach((cut) => {
    let bestIdx = -1;
    let bestRemAfter = Infinity;

    // Best-Fit Decreasing pro co nejmenší ztráty a odpad
    for (let b = 0; b < bars.length; b++) {
      const bar = bars[b];
      const needed = cut.length + kerf;
      if (bar.remaining >= needed) {
        const remAfter = bar.remaining - needed;
        if (remAfter < bestRemAfter) {
          bestRemAfter = remAfter;
          bestIdx = b;
        }
      }
    }

    if (bestIdx >= 0) {
      const bar = bars[bestIdx];
      bar.cuts.push(cut);
      bar.remaining -= cut.length + kerf;
      bar.usedLength += cut.length;
      bar.cutCount += 1;
    } else {
      const effectiveUsable = Math.max(usableStart, cut.length);
      const remaining = Math.max(0, effectiveUsable - cut.length - (cut.length < effectiveUsable ? kerf : 0));
      bars.push({
        source: 'buy',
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

  const finalized = bars.map((bar, idx) => {
    const leftover = Math.max(0, Math.round(bar.remaining + (enforceClamp ? clamp : 0)));
    const isStock = leftover >= stockMin;
    return {
      ...bar,
      index: idx + 1,
      leftover,
      isStock,
      scrap: isStock ? 0 : leftover,
      stock: isStock ? leftover : 0,
    };
  });

  const totalBuyMm = finalized.length * barLengthMm;
  const totalUsedMm = finalized.reduce((s, b) => s + b.usedLength, 0);
  const totalScrapMm = finalized.reduce((s, b) => s + b.scrap, 0);
  const totalStockMm = finalized.reduce((s, b) => s + b.stock, 0);
  const oversizeCount = finalized.filter((b) => b.oversizeWarning).length;
  const scrapPct = totalBuyMm > 0 ? (totalScrapMm / totalBuyMm) * 100 : 0;
  const utilPct = totalBuyMm > 0 ? (totalUsedMm / totalBuyMm) * 100 : 0;

  return {
    barLengthMm,
    bars: finalized,
    barCount: finalized.length,
    totalBuyMm,
    totalUsedMm,
    totalScrapMm,
    totalStockMm,
    scrapPct,
    utilPct,
    oversizeCount,
  };
}

// Výběr nejúspornější obchodní délky (6 m / 12 m / 15 m) bez Kč – dle odpadu, nákupu metrů, počtu kusů a dopravy
function evaluateCommercialOptions(unmatchedCuts, profileName, materialId, settings) {
  if (!unmatchedCuts || unmatchedCuts.length === 0) {
    return { options: [], recommendedLength: 6000, reason: 'Vše pokryto ze skladu' };
  }

  const lengths = [6000, 12000, 15000];
  const options = lengths.map((len) => packCutsOnCommercialLength(unmatchedCuts, profileName, materialId, len, settings));

  const valid = options.filter((o) => o.oversizeCount === 0);
  const pool = valid.length > 0 ? valid : options;

  // Skóre rentability (čím nižší, tím výhodnější):
  // 1) Odpad (šrot) má nejvyšší váhu – chceme co nejmenší ztrátu materiálu
  // 2) Celkové nakoupené metry (abychom zbytečně nekupovali dlouhou tyč, když stačí kratší)
  // 3) Dopravní penalizace za 12 m a 15 m (pokud 6 m vyjde srovnatelně, vyhraje 6 m pro snazší dopravu a manipulaci)
  const scored = pool.map((o) => {
    const transportFactor = o.barLengthMm === 6000 ? 0 : o.barLengthMm === 12000 ? 220 : 650;
    const score = o.totalScrapMm * 1.8 + o.totalBuyMm * 0.25 + o.barCount * 80 + transportFactor;
    return { ...o, score };
  });

  scored.sort((a, b) => a.score - b.score);
  const best = scored[0];

  let reason = `Nejúspornější (${best.barCount} ks, odpad ${formatNum(best.scrapPct, 1)} %)`;
  if (best.barLengthMm === 6000) {
    reason = `Úsporné + snadná doprava (${best.barCount} ks × 6 m, odpad ${formatNum(best.scrapPct, 1)} %)`;
  } else if (best.barLengthMm === 12000) {
    reason = `Méně tyčí a odpadu (${best.barCount} ks × 12 m, odpad ${formatNum(best.scrapPct, 1)} %)`;
  } else {
    reason = `Nutné pro dlouhé kusy / nejnižší odpad (${best.barCount} ks × 15 m)`;
  }

  return {
    options,
    recommendedLength: best.barLengthMm,
    reason,
  };
}

// Přiřazení řezů nejprve na dostupné kusy ze Skladu (preferuje využití existujících zbytků)
function allocateFromCloudStock(allCuts, availableStockBars, settings) {
  const kerf = Math.max(0, toNum(settings.kerf, 2));
  const trim = Math.max(0, toNum(settings.trim, 50));
  const clamp = Math.max(0, toNum(settings.clamp, 80));
  const stockMin = Math.max(0, toNum(settings.stockMin, 1000));
  const enforceClamp = Boolean(settings.enforceClamp);

  if (!availableStockBars || availableStockBars.length === 0) {
    return { usedStockBars: [], unmatchedCuts: [...allCuts] };
  }

  // Kopie skladu: seřadíme od nejkratších po nejdelší, abychom přednostně spotřebovali zbytky
  const unusedPool = availableStockBars
    .map((b, idx) => ({ ...b, poolIdx: idx }))
    .sort((a, b) => a.lengthMm - b.lengthMm);

  const openedBars = [];
  const unmatchedCuts = [];

  const sortedCuts = [...allCuts].sort((a, b) => b.length - a.length);

  sortedCuts.forEach((cut) => {
    // 1. Zkusíme vložit do již načaté skladové tyče (Best Fit)
    let bestOpenIdx = -1;
    let bestRem = Infinity;
    for (let i = 0; i < openedBars.length; i++) {
      const bar = openedBars[i];
      const needed = cut.length + kerf;
      if (bar.remaining >= needed) {
        const remAfter = bar.remaining - needed;
        if (remAfter < bestRem) {
          bestRem = remAfter;
          bestOpenIdx = i;
        }
      }
    }

    if (bestOpenIdx >= 0) {
      const bar = openedBars[bestOpenIdx];
      bar.cuts.push(cut);
      bar.remaining -= cut.length + kerf;
      bar.usedLength += cut.length;
      bar.cutCount += 1;
      return;
    }

    // 2. Zkusíme vzít nejkratší nepoužitou skladovou tyč, na kterou se tento kus vejde
    const minNeededBarLen = cut.length + trim + (enforceClamp ? clamp : 0);
    let chosenPoolIdx = unusedPool.findIndex((b) => b.lengthMm >= minNeededBarLen);
    // Pokud přesný kus bez ořezu čela přesně sedí (např. zbytek přesné délky)
    if (chosenPoolIdx < 0 && trim > 0) {
      chosenPoolIdx = unusedPool.findIndex((b) => b.lengthMm >= cut.length + (enforceClamp ? clamp : 0));
    }

    if (chosenPoolIdx >= 0) {
      const stockBar = unusedPool.splice(chosenPoolIdx, 1)[0];
      const appliedTrim = stockBar.lengthMm >= cut.length + trim + (enforceClamp ? clamp : 0) ? trim : 0;
      const usable = stockBar.lengthMm - appliedTrim - (enforceClamp ? clamp : 0);
      const remaining = Math.max(0, usable - cut.length - (cut.length < usable ? kerf : 0));

      openedBars.push({
        source: 'stock',
        stockCardId: stockBar.cardId,
        stockCardName: stockBar.cardName,
        stockGrade: stockBar.grade,
        originalLengthMm: stockBar.lengthMm,
        nominalLength: stockBar.lengthMm,
        actualLength: stockBar.lengthMm,
        appliedTrim,
        cuts: [cut],
        usedLength: cut.length,
        remaining,
        cutCount: appliedTrim > 0 ? 2 : 1,
        oversizeWarning: false,
      });
      return;
    }

    // 3. Na skladě není vhodný kus -> jde k nákupu
    unmatchedCuts.push(cut);
  });

  const usedStockBars = openedBars.map((bar, idx) => {
    const leftover = Math.max(0, Math.round(bar.remaining + (enforceClamp ? clamp : 0)));
    const isStock = leftover >= stockMin;
    const stockReturnedMm = isStock ? leftover : 0;
    const scrapMm = isStock ? 0 : leftover;
    // Čistý odpis ze skladu v mm = původní délka tyče mínus použitelný zbytek vrácený zpět do regálu
    const netDeductedMm = Math.max(0, bar.originalLengthMm - stockReturnedMm);

    return {
      ...bar,
      index: idx + 1,
      leftover,
      isStock,
      scrap: scrapMm,
      stock: stockReturnedMm,
      netDeductedMm,
    };
  });

  return { usedStockBars, unmatchedCuts };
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
// 4. HLAVNÍ APLIKACE RIKVAN ŘEZNÝ PLÁN (OPERATIVNÍ PLÁNOVÁNÍ + SKLAD)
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

  // Volba obchodní délky nákupu na skupinu: 'auto' | 6000 | 12000 | 15000
  const [groupBarLengths, setGroupBarLengths] = useState({});
  const [useCloudStockInPlan, setUseCloudStockInPlan] = useState(true);

  // Živý stav cloudového Skladu (čtení při startu / po importu, zápis AŽ po potvrzení tlačítkem)
  const [cloudStockData, setCloudStockData] = useState([]);
  const [cloudVersion, setCloudVersion] = useState(0);
  const [cloudStatus, setCloudStatus] = useState('idle'); // idle | loading | connected | needs_pin | error
  const [cloudStatusMsg, setCloudStatusMsg] = useState('');
  const [cloudLastChecked, setCloudLastChecked] = useState('');

  // Připojení / PIN modal (pro načtení skladu)
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [cloudPinInput, setCloudPinInput] = useState('');
  const [cloudUserInput, setCloudUserInput] = useState('');
  const [pinModalError, setPinModalError] = useState('');

  // Potvrzovací modal pro ruční odepsání ze Skladu na Disku Google
  const [isDeductModalOpen, setIsDeductModalOpen] = useState(false);
  const [deductStockBarsOpt, setDeductStockBarsOpt] = useState(true);
  const [returnStockRemnantsOpt, setReturnStockRemnantsOpt] = useState(true);
  const [addBoughtRemnantsOpt, setAddBoughtRemnantsOpt] = useState(false);
  const [isSyncingStock, setIsSyncingStock] = useState(false);
  const [stockSyncError, setStockSyncError] = useState('');

  // Aktivní náhled v editoru: 'plan' | 'withdrawals' | 'purchase'
  const [activePreviewTab, setActivePreviewTab] = useState('withdrawals');

  const [appendImport, setAppendImport] = useState(false);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [stockSyncNotice, setStockSyncNotice] = useState('');

  const [viewMode, setViewMode] = useState('editor'); // 'editor' | 'report'
  const [reportTab, setReportTab] = useState('workshop'); // 'all' | 'withdrawals' | 'purchase' | 'workshop'
  const [workshopMode, setWorkshopMode] = useState('grouped');
  const [printOrientation, setPrintOrientation] = useState('portrait');
  const [checkedRows, setCheckedRows] = useState({});
  const [copiedType, setCopiedType] = useState('');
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
    }, 5500);
  };

  // Načtení aktuálního skladu z Disku Google (POUZE ČTENÍ – nic neodepisuje!)
  const fetchCloudStock = useCallback(async (overridePin = null, silent = false) => {
    const pin = String(overridePin ?? localStorage.getItem(CLOUD_PIN_KEY) ?? '').trim();
    if (!pin) {
      setCloudStatus('needs_pin');
      setCloudStatusMsg('Zadejte firemní PIN pro živou kontrolu Skladu');
      return false;
    }

    setCloudStatus('loading');
    setCloudStatusMsg('Kontroluji stav Skladu na Disku Google...');

    try {
      const url = `${GOOGLE_SCRIPT_URL}?pin=${encodeURIComponent(pin)}&_t=${Date.now()}`;
      const resp = await fetch(url, { method: 'GET', redirect: 'follow' });
      const json = await resp.json();

      if (!json.ok) {
        setCloudStatus('error');
        setCloudStatusMsg(json.error || 'Neplatný firemní PIN.');
        return false;
      }

      const list = json.data && Array.isArray(json.data.stockData) ? json.data.stockData : [];
      const ver = Number(json.version || json.data?.version) || 0;
      setCloudStockData(list);
      setCloudVersion(ver);
      setCloudStatus('connected');
      const nowTime = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
      setCloudLastChecked(nowTime);
      setCloudStatusMsg(`Sklad načten (${list.length} karet · v${ver} · ${nowTime})`);
      if (!silent) {
        showToast(`Aktuální Sklad načten z Disku Google (${list.length} karet).`);
      }
      return true;
    } catch (err) {
      setCloudStatus('error');
      setCloudStatusMsg(`Chyba spojení se Skladem: ${err.message}`);
      return false;
    }
  }, []);

  // Automatická kontrola Skladu při otevření aplikace (jen čtení)
  useEffect(() => {
    const savedPin = (localStorage.getItem(CLOUD_PIN_KEY) || '').trim();
    setCloudPinInput(savedPin);
    setCloudUserInput((localStorage.getItem(CLOUD_USER_KEY) || 'Plánování').trim());
    if (savedPin) {
      fetchCloudStock(savedPin, true);
    } else {
      setCloudStatus('needs_pin');
      setCloudStatusMsg('Zadejte firemní PIN pro živou kontrolu Skladu');
    }
  }, [fetchCloudStock]);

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

  // ==========================================================================
  // VÝPOČET CELÉHO OPERATIVNÍHO PLÁNU (SKLAD vs. NÁKUP + VÁHY + DOPRAVA)
  // ==========================================================================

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
    const itemCoverage = {}; // itemId -> { totalQty, fromStock, toBuy }
    items.forEach((it) => {
      itemCoverage[it.id] = { totalQty: Math.max(0, Math.round(toNum(it.qty, 0))), fromStock: 0, toBuy: 0 };
    });

    const groups = [];
    let totalStockBarsUsed = 0;
    let totalStockGrossMeters = 0;
    let totalStockNetDeductMeters = 0;
    let totalStockNetDeductKg = 0;
    let totalStockRemnantsReturnCount = 0;
    let totalStockRemnantsReturnMeters = 0;

    let totalBuyBars = 0;
    let totalBuyMeters = 0;
    let totalBuyKg = 0;
    let maxBuyBarLengthMm = 0;

    let totalNetKg = 0;
    let totalRemnantKg = 0;
    let totalScrapKg = 0;
    let totalCuts = 0;

    groupMap.forEach((grp) => {
      const kgPerM = estimateKgPerMeter(grp.profile, grp.material);

      // Sestavíme všechny požadované řezy této skupiny
      const cuts = [];
      let maxLenItem = null;
      let maxLenVal = 0;
      grp.items.forEach((item) => {
        const len = toNum(item.length, 0);
        const qty = Math.max(0, Math.round(toNum(item.qty, 0)));
        if (len <= 0 || qty <= 0) return;
        if (len > maxLenVal) {
          maxLenVal = len;
          maxLenItem = item;
        }
        for (let i = 0; i < qty; i++) {
          cuts.push({
            itemId: item.id,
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
          itemId: null,
          length: toNum(maxLenItem.length, 0),
          drawing: maxLenItem.drawing || 'REZ',
          position: 'REZ',
          angleNote: maxLenItem.angleNote || '',
          note: 'Rezervní kus (+1)',
          profileOrient: resolveProfileOrient(maxLenItem.profile, maxLenItem.profileOrient),
        });
      }

      // Najdeme odpovídající kusy v cloudovém Skladu
      const targetProfKey = normalizeProfileKey(grp.profile);
      const targetGradeGrp = normalizeGradeGroup(grp.material);
      const availableStockBars = [];
      let availableStockTotalMeters = 0;

      if (useCloudStockInPlan && Array.isArray(cloudStockData) && cloudStockData.length > 0) {
        cloudStockData.forEach((card) => {
          if (!card || card.calcType === 'fixed' || !Array.isArray(card.items)) return;
          const cProfKey = normalizeProfileKey(card.enProfile || card.name);
          const cGradeGrp = normalizeGradeGroup(card.grade);
          if (cProfKey === targetProfKey && cGradeGrp === targetGradeGrp) {
            card.items.forEach((row) => {
              const pcs = Math.max(0, Math.round(Number(row.pieces) || 0));
              const lenMm = Math.round(Number(row.lengthMm) || 0);
              if (pcs > 0 && lenMm > 0) {
                availableStockTotalMeters += (pcs * lenMm) / 1000;
                for (let k = 0; k < pcs; k++) {
                  availableStockBars.push({
                    cardId: card.id,
                    cardName: card.name || card.enProfile || grp.profile,
                    grade: card.grade || grp.material,
                    lengthMm: lenMm,
                  });
                }
              }
            });
          }
        });
      }

      // 1) Přiřadíme co nejvíce řezů na dostupné skladové tyče/zbytky
      const { usedStockBars, unmatchedCuts } = allocateFromCloudStock(cuts, availableStockBars, settings);

      // Zaznamenáme pokrytí zpět do položek (pro barevné štítky u kusů)
      usedStockBars.forEach((bar) => {
        bar.cuts.forEach((c) => {
          if (c.itemId && itemCoverage[c.itemId]) itemCoverage[c.itemId].fromStock += 1;
        });
      });
      unmatchedCuts.forEach((c) => {
        if (c.itemId && itemCoverage[c.itemId]) itemCoverage[c.itemId].toBuy += 1;
      });

      // 2) Pro chybějící řezy vyhodnotíme nejúspornější nákup (6 m / 12 m / 15 m)
      const commercialEval = evaluateCommercialOptions(unmatchedCuts, grp.profile, grp.material, settings);
      const userChoice = groupBarLengths[grp.key] || 'auto';
      const selectedBuyLen = userChoice === 'auto' ? commercialEval.recommendedLength : userChoice;
      const chosenBuyOption =
        commercialEval.options.find((o) => o.barLengthMm === selectedBuyLen) ||
        commercialEval.options[0] || {
          barLengthMm: selectedBuyLen,
          bars: [],
          barCount: 0,
          totalBuyMm: 0,
          totalScrapMm: 0,
          totalStockMm: 0,
          scrapPct: 0,
          utilPct: 0,
        };

      const buyBars = chosenBuyOption.bars.map((b, idx) => ({
        ...b,
        index: usedStockBars.length + idx + 1,
      }));

      const allBars = [...usedStockBars, ...buyBars];

      // Metriky odpisu ze skladu
      const stockGrossMeters = usedStockBars.reduce((s, b) => s + b.originalLengthMm / 1000, 0);
      const stockNetDeductMeters = usedStockBars.reduce((s, b) => s + b.netDeductedMm / 1000, 0);
      const stockNetDeductKg = stockNetDeductMeters * kgPerM;
      const stockReturnRemnants = usedStockBars.filter((b) => b.isStock && b.stock > 0);
      const stockReturnMeters = stockReturnRemnants.reduce((s, b) => s + b.stock / 1000, 0);

      // Metriky nákupu
      const buyMeters = buyBars.length * (selectedBuyLen / 1000);
      const buyKg = buyMeters * kgPerM;
      if (buyBars.length > 0 && selectedBuyLen > maxBuyBarLengthMm) {
        maxBuyBarLengthMm = selectedBuyLen;
      }

      // Celkové váhy & řezy
      const netMeters = allBars.reduce((s, b) => s + b.usedLength / 1000, 0);
      const netKg = netMeters * kgPerM;
      const remnantKg = allBars.reduce((s, b) => s + (b.stock / 1000) * kgPerM, 0);
      const scrapKg = allBars.reduce((s, b) => s + (b.scrap / 1000) * kgPerM, 0);
      const cutsCount = allBars.reduce((s, b) => s + b.cutCount, 0);

      // Souhrn skladových tyčí k výdeji (seskupený podle délky)
      const stockBarsByLen = new Map();
      usedStockBars.forEach((b) => {
        stockBarsByLen.set(b.originalLengthMm, (stockBarsByLen.get(b.originalLengthMm) || 0) + 1);
      });
      const stockTakeSummary = Array.from(stockBarsByLen.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([lenMm, count]) => `${count}× ${lenMm} mm`)
        .join(', ');

      totalStockBarsUsed += usedStockBars.length;
      totalStockGrossMeters += stockGrossMeters;
      totalStockNetDeductMeters += stockNetDeductMeters;
      totalStockNetDeductKg += stockNetDeductKg;
      totalStockRemnantsReturnCount += stockReturnRemnants.length;
      totalStockRemnantsReturnMeters += stockReturnMeters;

      totalBuyBars += buyBars.length;
      totalBuyMeters += buyMeters;
      totalBuyKg += buyKg;

      totalNetKg += netKg;
      totalRemnantKg += remnantKg;
      totalScrapKg += scrapKg;
      totalCuts += cutsCount;

      groups.push({
        ...grp,
        kgPerM,
        availableStockCount: availableStockBars.length,
        availableStockTotalMeters,
        usedStockBars,
        stockTakeSummary,
        stockGrossMeters,
        stockNetDeductMeters,
        stockNetDeductKg,
        stockReturnRemnants,
        stockReturnMeters,
        unmatchedCutsCount: unmatchedCuts.length,
        buyChoiceMode: userChoice,
        selectedBuyLen,
        commercialOptions: commercialEval.options,
        recommendedLength: commercialEval.recommendedLength,
        recommendedReason: commercialEval.reason,
        buyBars,
        buyMeters,
        buyKg,
        buyScrapPct: chosenBuyOption.scrapPct,
        bars: allBars,
        netKg,
        remnantKg,
        scrapKg,
        cutsCount,
        getsExtra: profileGetsAllowance(grp.profile, grp.material),
      });
    });

    // Seznamy odpisů a nákupů pro přehledové karty a tisk
    const withdrawalGroups = groups.filter((g) => g.usedStockBars.length > 0);
    const purchaseGroups = groups.filter((g) => g.buyBars.length > 0);

    // Zbytky z nakoupených tyčí vs. ze skladových tyčí
    const buildRemnantList = (sourceFilter) => {
      const map = new Map();
      groups.forEach((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        g.bars.forEach((bar) => {
          if (sourceFilter && bar.source !== sourceFilter) return;
          if (bar.isStock && bar.stock > 0) {
            const delkaMm = Math.round(bar.stock);
            const rKey = `${g.profile}||${mInfo.shortLabel}||${delkaMm}`;
            if (map.has(rKey)) {
              map.get(rKey).pocetKs += 1;
            } else {
              map.set(rKey, {
                profil: g.profile,
                materialId: g.material,
                jakost: mInfo.shortLabel,
                delkaMm,
                pocetKs: 1,
                kgPerM: g.kgPerM,
                zdrojovaTycMm: bar.nominalLength,
                source: bar.source,
              });
            }
          }
        });
      });
      return Array.from(map.values());
    };

    const stockSourceRemnants = buildRemnantList('stock');
    const buySourceRemnants = buildRemnantList('buy');
    const allRemnants = buildRemnantList(null);
    const totalAllRemnantPieces = allRemnants.reduce((s, r) => s + r.pocetKs, 0);
    const totalBuyRemnantPieces = buySourceRemnants.reduce((s, r) => s + r.pocetKs, 0);

    // Řádky pro dílenskou rozpisku A4
    const flatRows = [];
    groups.forEach((g) => {
      g.bars.forEach((bar) => {
        const sourceTag = bar.source === 'stock' ? 'SKLAD' : 'NÁKUP';
        if (workshopMode === 'single') {
          bar.cuts.forEach((cut, idx) => {
            const unitKg = (cut.length / 1000) * g.kgPerM;
            flatRows.push({
              rowKey: `${g.key}-b${bar.index}-s${idx}`,
              tyc: `#${bar.index}`,
              sourceTag,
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
                sourceTag,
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

    const totalMaterialWeightKg = totalStockNetDeductKg + totalBuyKg;
    const utilizationPct = totalMaterialWeightKg > 0 ? (totalNetKg / totalMaterialWeightKg) * 100 : 0;

    return {
      groups,
      withdrawalGroups,
      purchaseGroups,
      itemCoverage,
      flatRows,
      stockSourceRemnants,
      buySourceRemnants,
      allRemnants,
      totalAllRemnantPieces,
      totalBuyRemnantPieces,
      totalPieces,
      hasAnyAngle,
      hasAnyNote,
      totalStockBarsUsed,
      totalStockGrossMeters,
      totalStockNetDeductMeters,
      totalStockNetDeductKg,
      totalStockRemnantsReturnCount,
      totalStockRemnantsReturnMeters,
      totalBuyBars,
      totalBuyMeters,
      totalBuyKg,
      maxBuyBarLengthMm,
      transportHint: getTransportHint(maxBuyBarLengthMm),
      totalNetKg,
      totalRemnantKg,
      totalScrapKg,
      totalCuts,
      utilizationPct,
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
    groupBarLengths,
    workshopMode,
    cloudStockData,
    useCloudStockInPlan,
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
  // PŘIPOJENÍ PINU & RUČNÍ POTVRZENÍ ODPISU ZE SKLADU NA DISKU GOOGLE
  // ==========================================================================

  const openPinModal = () => {
    setCloudPinInput((localStorage.getItem(CLOUD_PIN_KEY) || '').trim());
    setCloudUserInput((localStorage.getItem(CLOUD_USER_KEY) || 'Plánování').trim());
    setPinModalError('');
    setIsPinModalOpen(true);
  };

  const handleSavePinAndConnect = async () => {
    const pin = String(cloudPinInput || '').trim();
    const user = String(cloudUserInput || 'Plánování').trim() || 'Plánování';
    if (!pin) {
      setPinModalError('Zadejte prosím firemní PIN.');
      return;
    }
    localStorage.setItem(CLOUD_PIN_KEY, pin);
    localStorage.setItem(CLOUD_USER_KEY, user);
    setPinModalError('');
    const ok = await fetchCloudStock(pin, false);
    if (ok) {
      setIsPinModalOpen(false);
    } else {
      setPinModalError('Neplatný firemní PIN nebo chyba spojení s Diskem Google.');
    }
  };

  const openDeductModal = () => {
    setCloudPinInput((localStorage.getItem(CLOUD_PIN_KEY) || '').trim());
    setCloudUserInput((localStorage.getItem(CLOUD_USER_KEY) || 'Pila / Plánování').trim());
    setStockSyncError('');
    setDeductStockBarsOpt(planData.totalStockBarsUsed > 0);
    setReturnStockRemnantsOpt(planData.totalStockRemnantsReturnCount > 0);
    setAddBoughtRemnantsOpt(planData.totalStockBarsUsed === 0 && planData.totalBuyRemnantPieces > 0);
    setIsDeductModalOpen(true);
  };

  const executeConfirmedStockDeduction = async () => {
    const pin = String(cloudPinInput || '').trim();
    const user = String(cloudUserInput || 'Pila').trim() || 'Pila';
    if (!pin) {
      setStockSyncError('Zadejte prosím firemní PIN.');
      return;
    }
    if (!deductStockBarsOpt && !addBoughtRemnantsOpt) {
      setStockSyncError('Vyberte alespoň jednu akci k provedení na Skladu.');
      return;
    }

    localStorage.setItem(CLOUD_PIN_KEY, pin);
    localStorage.setItem(CLOUD_USER_KEY, user);
    setIsSyncingStock(true);
    setStockSyncError('');

    try {
      // 1. Stáhneme čerstvý stav ze Skladu na Disku Google
      const getUrl = `${GOOGLE_SCRIPT_URL}?pin=${encodeURIComponent(pin)}&_t=${Date.now()}`;
      const getResp = await fetch(getUrl, { method: 'GET', redirect: 'follow' });
      const getJson = await getResp.json();

      if (!getJson.ok) {
        throw new Error(getJson.error || 'Neplatný PIN nebo chyba při čtení Skladu.');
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
      let deductedMetersTotal = 0;
      let returnedRemnantsCount = 0;
      let addedBoughtRemnantsCount = 0;

      // Pomocná funkce pro přidání zbytku na kartu
      const pushRemnantToStock = (profileName, materialId, kgPerM, remLenMm, remPcs, noteText, idxSalt) => {
        const targetProfKey = normalizeProfileKey(profileName);
        const targetGradeGrp = normalizeGradeGroup(materialId);

        let matchedCard = null;
        for (const card of currentStock) {
          if (card.calcType === 'fixed' || !Array.isArray(card.items)) continue;
          if (
            normalizeProfileKey(card.enProfile || card.name) === targetProfKey &&
            normalizeGradeGroup(card.grade) === targetGradeGrp
          ) {
            matchedCard = card;
            break;
          }
        }

        if (matchedCard) {
          const exactRow = matchedCard.items.find((r) => Math.round(Number(r.lengthMm)) === remLenMm);
          if (exactRow) exactRow.pieces = (Number(exactRow.pieces) || 0) + remPcs;
          else matchedCard.items.push({ pieces: remPcs, lengthMm: remLenMm });
          if (!matchedCard.note) matchedCard.note = noteText;
          else if (!matchedCard.note.includes(noteText)) matchedCard.note = `${matchedCard.note} | ${noteText}`;
        } else {
          const meta = mapToStockCardMeta(profileName, materialId, kgPerM);
          currentStock.push({
            id: `rem-${Date.now()}-${idxSalt}`,
            ...meta,
            purchaseDate: today,
            addedDate: today,
            note: noteText,
            items: [{ pieces: remPcs, lengthMm: remLenMm }],
          });
        }
      };

      // 2. Odepsání použitých skladových tyčí + vrácení jejich zbytků
      if (deductStockBarsOpt && planData.withdrawalGroups.length > 0) {
        let salt = 0;
        planData.withdrawalGroups.forEach((g) => {
          const targetProfKey = normalizeProfileKey(g.profile);
          const targetGradeGrp = normalizeGradeGroup(g.material);

          g.usedStockBars.forEach((bar) => {
            const targetLen = Math.round(bar.originalLengthMm);
            let deducted = false;

            // Hledáme přesnou kartu podle ID
            const byId = currentStock.find((c) => c.id === bar.stockCardId && Array.isArray(c.items));
            if (byId) {
              const row = byId.items.find((r) => Math.round(Number(r.lengthMm)) === targetLen && Number(r.pieces) > 0);
              if (row) {
                row.pieces -= 1;
                deducted = true;
              }
            }

            // Záložní shoda podle profilu, jakosti a délky
            if (!deducted) {
              for (const card of currentStock) {
                if (card.calcType === 'fixed' || !Array.isArray(card.items)) continue;
                if (
                  normalizeProfileKey(card.enProfile || card.name) === targetProfKey &&
                  normalizeGradeGroup(card.grade) === targetGradeGrp
                ) {
                  const row = card.items.find(
                    (r) => Math.round(Number(r.lengthMm)) === targetLen && Number(r.pieces) > 0
                  );
                  if (row) {
                    row.pieces -= 1;
                    deducted = true;
                    break;
                  }
                }
              }
            }

            if (deducted) {
              deductedBarsCount += 1;
              deductedMetersTotal += bar.netDeductedMm / 1000;

              if (returnStockRemnantsOpt && bar.isStock && bar.stock > 0) {
                salt += 1;
                pushRemnantToStock(
                  g.profile,
                  g.material,
                  g.kgPerM,
                  Math.round(bar.stock),
                  1,
                  `Zbytek po řezu: ${zakazkaLabel}`,
                  salt
                );
                returnedRemnantsCount += 1;
              }
            }
          });
        });

        // Odstranit prázdné řádky s 0 kusy a prázdné karty
        for (let i = currentStock.length - 1; i >= 0; i--) {
          const card = currentStock[i];
          if (card.calcType === 'fixed') continue;
          card.items = (card.items || []).filter((r) => Number(r.pieces) > 0 && Number(r.lengthMm) > 0);
          if (card.items.length === 0) currentStock.splice(i, 1);
        }
      }

      // 3. Volitelné přičtení zbytků z nově nakupovaných tyčí
      if (addBoughtRemnantsOpt && planData.buySourceRemnants.length > 0) {
        planData.buySourceRemnants.forEach((rem, idx) => {
          pushRemnantToStock(
            rem.profil,
            rem.materialId,
            rem.kgPerM,
            Math.round(rem.delkaMm),
            Math.round(rem.pocetKs),
            `Zbytek z nákupu: ${zakazkaLabel}`,
            1000 + idx
          );
          addedBoughtRemnantsCount += Math.round(rem.pocetKs);
        });
      }

      processedExports.push({
        exportId: `ODPIS-${zakazkaLabel}-${Date.now()}`,
        zakazka: zakazkaLabel,
        datumCas: new Date().toISOString(),
        importedAt: new Date().toLocaleString('cs-CZ'),
      });

      const actionParts = [];
      if (deductedBarsCount > 0) actionParts.push(`odpis ${formatNum(deductedMetersTotal, 2)} m (${deductedBarsCount} tyčí)`);
      if (returnedRemnantsCount > 0) actionParts.push(`+${returnedRemnantsCount} zb. ze skladu`);
      if (addedBoughtRemnantsCount > 0) actionParts.push(`+${addedBoughtRemnantsCount} zb. z nákupu`);
      const actionNote = `Řezný plán ${zakazkaLabel}: ${actionParts.join(', ') || 'úprava'}`;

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
        throw new Error(postJson.error || 'Chyba při ukládání odpisu na Disk Google.');
      }

      // Ihned aktualizujeme lokální stav Skladu v aplikaci
      setCloudStockData(currentStock);
      const newVer = Number(postJson.version) || serverVersion + 1;
      setCloudVersion(newVer);
      const nowTime = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
      setCloudLastChecked(nowTime);
      setCloudStatus('connected');
      setCloudStatusMsg(`Sklad aktualizován (${currentStock.length} karet · v${newVer} · ${nowTime})`);
      setIsDeductModalOpen(false);

      const summaryMsg = `Odepsáno ze Skladu (v${newVer}): ${actionParts.join(', ')}.`;
      setStockSyncNotice(summaryMsg);
      showToast(summaryMsg);
    } catch (err) {
      setStockSyncError(err.message || 'Nepodařilo se zapsat změny na Disk Google.');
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
    setStockSyncNotice('');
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

  // ==========================================================================
  // AI IMPORT Z FOTEK / PDF + EXCEL / DXF (s automatickou kontrolou Skladu)
  // ==========================================================================

  const extractItemsFromAiPayload = (aiJson) => {
    const rawText =
      aiJson?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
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
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      parsed = { error: bodyText };
    }
    if (!res.ok) throw new Error(parsed?.error || `Chyba serveru (${res.status}).`);
    return extractItemsFromAiPayload(parsed);
  };

  const refreshStockAfterImport = () => {
    const savedPin = (localStorage.getItem(CLOUD_PIN_KEY) || '').trim();
    if (savedPin) fetchCloudStock(savedPin, true);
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
        refreshStockAfterImport();
        showToast(`Načteno ${collected.length} položek z fotek a zkontrolováno proti Skladu.`);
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
        refreshStockAfterImport();
        showToast(`Načteno ${collected.length} položek z PDF a porovnáno se Skladem.`);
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
        refreshStockAfterImport();
        showToast(`Načteno ${imported.length} položek z Excelu a porovnáno se Skladem.`);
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
          let x1 = 0,
            y1 = 0,
            x2 = 0,
            y2 = 0;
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
      refreshStockAfterImport();
      showToast(`Načteno ${imported.length} unikátních délek z DXF.`);
    } catch (err) {
      setErrorMsg(err.message || 'Nepodařilo se přečíst DXF soubor.');
    }
  };

  // ==========================================================================
  // KOPÍROVÁNÍ A EXPORTY (VÝDEJKA ODPISŮ, OBJEDNÁVKA K NÁKUPU, CNC, PDF)
  // ==========================================================================

  const copyWithdrawalsSummary = async () => {
    const lines = [
      `VÝDEJKA / ODPIS ZE SKLADU – ${orderNumber}`,
      `Datum: ${new Date().toLocaleDateString('cs-CZ')}`,
      '----------------------------------------',
      ...planData.withdrawalGroups.map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        const retTxt =
          g.stockReturnRemnants.length > 0
            ? ` | zpět na sklad: ${g.stockReturnRemnants.map((b) => `${b.stock} mm`).join(', ')}`
            : '';
        return `• ${g.profile} (${mInfo.shortLabel}): vzít ${g.stockTakeSummary} → odpis ${formatNum(
          g.stockNetDeductMeters,
          2
        )} m (${formatNum(g.stockNetDeductKg, 1)} kg)${retTxt}`;
      }),
      '----------------------------------------',
      `CELKEM ODPIS: ${planData.totalStockBarsUsed} ks tyčí • ${formatNum(
        planData.totalStockNetDeductMeters,
        2
      )} m • ${formatNum(planData.totalStockNetDeductKg, 1)} kg`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedType('withdrawals');
      showToast('Přehled odpisů ze Skladu zkopírován do schránky.');
      setTimeout(() => setCopiedType(''), 2000);
    } catch {
      setErrorMsg('Kopírování do schránky prohlížeč zablokoval.');
    }
  };

  const copyPurchaseSummary = async () => {
    const lines = [
      `OBJEDNÁVKA K NÁKUPU (CHYBĚJÍCÍ MATERIÁL) – ${orderNumber}`,
      `Datum: ${new Date().toLocaleDateString('cs-CZ')}`,
      `Doprava: ${planData.transportHint}`,
      '----------------------------------------',
      ...planData.purchaseGroups.map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        return `• ${g.profile} (${mInfo.shortLabel}): ${g.buyBars.length} ks × ${
          g.selectedBuyLen / 1000
        } m (${formatNum(g.buyMeters, 1)} m / ${formatNum(g.buyKg, 1)} kg)`;
      }),
      '----------------------------------------',
      `CELKEM K NÁKUPU: ${planData.totalBuyBars} ks tyčí • ${formatNum(planData.totalBuyMeters, 1)} m • ${formatNum(
        planData.totalBuyKg,
        1
      )} kg (${formatNum(planData.totalBuyKg / 1000, 2)} t)`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedType('purchase');
      showToast('Objednávka chybějícího materiálu zkopírována.');
      setTimeout(() => setCopiedType(''), 2000);
    } catch {
      setErrorMsg('Kopírování do schránky prohlížeč zablokoval.');
    }
  };

  const exportPurchaseCsv = () => {
    const head = 'Zakazka;Profil;Jakost;ObjednatTyci_ks;DelkaTyce_m;Celkem_m;Hmotnost_kg;Doprava\n';
    const body = planData.purchaseGroups
      .map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        return `${orderNumber};${g.profile};${mInfo.shortLabel};${g.buyBars.length};${
          g.selectedBuyLen / 1000
        };${g.buyMeters.toFixed(2).replace('.', ',')};${g.buyKg.toFixed(1).replace('.', ',')};${getTransportHint(
          g.selectedBuyLen
        )}`;
      })
      .join('\n');
    downloadFile(`nakup-${sanitizeFilenamePart(orderNumber)}.csv`, '\uFEFF' + head + body, 'text/csv;charset=utf-8');
  };

  const exportCncFile = (format) => {
    const flatCuts = [];
    planData.groups.forEach((g) => {
      const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
      g.bars.forEach((b) => {
        b.cuts.forEach((c, idx) => {
          flatCuts.push({
            zakazka: orderNumber,
            zdroj: b.source === 'stock' ? 'SKLAD' : 'NAKUP',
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
      downloadFile(`cnc-plan-${sanitizeFilenamePart(orderNumber)}.json`, JSON.stringify(flatCuts, null, 2), 'application/json');
    } else if (format === 'csv') {
      const head = 'Zakazka;Zdroj;Profil;Jakost;Tyc;DelkaTyce_mm;Poradi;DelkaKusu_mm;Vykres;Pozice;Uhel;PolohaProfilu;Poznamka\n';
      const body = flatCuts
        .map(
          (r) =>
            `${r.zakazka};${r.zdroj};${r.profil};${r.jakost};${r.tycCislo};${r.delkaTyceMm};${r.rezPoradi};${r.delkaKusuMm};${r.vykres};${r.pozice};${r.uhel};${r.polohaProfilu};${r.poznamka}`
        )
        .join('\n');
      downloadFile(`cnc-plan-${sanitizeFilenamePart(orderNumber)}.csv`, '\uFEFF' + head + body, 'text/csv;charset=utf-8');
    } else {
      const lines = [
        `CNC ŘEZNÝ PLÁN – ${orderNumber}`,
        `Celkem řezů: ${planData.totalCuts} | Ze skladu: ${planData.totalStockBarsUsed} tyčí | K nákupu: ${planData.totalBuyBars} tyčí`,
        '====================================================',
        ...flatCuts.map(
          (r) =>
            `[${r.zdroj}] Tyč #${r.tycCislo} | ${r.profil} (${r.jakost}) | ${r.delkaKusuMm} mm | Pol. ${
              r.pozice || '-'
            } | ${r.uhel || '90°'} ${r.polohaProfilu ? `[${r.polohaProfilu}]` : ''} | ${r.poznamka}`
        ),
      ];
      downloadFile(`cnc-plan-${sanitizeFilenamePart(orderNumber)}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    }
    setIsCncModalOpen(false);
    showToast(`CNC soubor (${format.toUpperCase()}) byl stažen.`);
  };

  // ==========================================================================
  // GENERÁTOR PDF (ODPISY + NÁKUP + DÍLENSKÁ ROZPISKA A4)
  // ==========================================================================

  const buildPdfDocument = async (sectionOverride = null) => {
    const activeSection = sectionOverride || reportTab;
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
    const margin = 7;
    const contentW = pageW - margin * 2;
    const todayStr = new Date().toLocaleDateString('cs-CZ');

    const drawHeader = (title) => {
      doc.setFont(fontName, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(txt(title), margin, margin + 4.5);

      doc.setFontSize(13.5);
      doc.setTextColor(15, 23, 42);
      doc.text(txt(orderNumber || 'ZAKÁZKA'), margin + 52, margin + 4.5);

      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(txt(todayStr), pageW - margin, margin + 4.5, { align: 'right' });

      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.line(margin, margin + 6.5, pageW - margin, margin + 6.5);
    };

    let hasAddedPageContent = false;
    const startSection = (title) => {
      if (hasAddedPageContent) doc.addPage();
      hasAddedPageContent = true;
      drawHeader(title);
      return margin + 9.5;
    };

    // 1) ODPISY ZE SKLADU
    if (activeSection === 'all' || activeSection === 'withdrawals') {
      const startY = startSection('ODPIS ZE SKLADU (VÝDEJKA)');
      const body = planData.withdrawalGroups.map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        const ret =
          g.stockReturnRemnants.length > 0
            ? g.stockReturnRemnants.map((b) => `${b.stock} mm`).join(', ')
            : '0 mm (celé tyče)';
        return [
          txt(g.profile),
          txt(mInfo.shortLabel),
          txt(g.stockTakeSummary),
          txt(`${formatNum(g.stockNetDeductMeters, 2)} m`),
          txt(ret),
          txt(`${formatNum(g.stockNetDeductKg, 1)} kg`),
        ];
      });
      if (body.length === 0) {
        body.push([txt('Žádné položky nejsou k odpisu ze skladu.'), '', '', '', '', '']);
      } else {
        body.push([
          txt('CELKEM K ODPISU'),
          '',
          txt(`${planData.totalStockBarsUsed} ks tyčí`),
          txt(`${formatNum(planData.totalStockNetDeductMeters, 2)} m`),
          txt(`${planData.totalStockRemnantsReturnCount} ks zpět`),
          txt(`${formatNum(planData.totalStockNetDeductKg, 1)} kg`),
        ]);
      }

      doc.autoTable({
        startY,
        margin: { left: margin, right: margin, bottom: 10 },
        head: [[txt('PROFIL'), txt('JAKOST'), txt('VZÍT ZE SKLADU'), txt('ODPIS (M)'), txt('ZBYTKY ZPĚT'), txt('HMOTNOST')]],
        body,
        theme: 'grid',
        styles: { font: fontName, fontSize: 9.5, textColor: [15, 23, 42], lineColor: [203, 213, 225] },
        headStyles: { fillColor: [240, 253, 244], textColor: [22, 101, 52], fontStyle: 'bold', lineColor: [22, 163, 74] },
      });
    }

    // 2) K NÁKUPU
    if (activeSection === 'all' || activeSection === 'purchase') {
      const startY = startSection('OBJEDNÁVKA K NÁKUPU');
      doc.setFont(fontName, 'bold');
      doc.setFontSize(9);
      doc.setTextColor(154, 52, 18);
      doc.text(txt(`Doprava: ${planData.transportHint}`), margin, startY + 2);

      const body = planData.purchaseGroups.map((g) => {
        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
        return [
          txt(g.profile),
          txt(mInfo.shortLabel),
          txt(`${g.buyBars.length} ks × ${g.selectedBuyLen / 1000} m`),
          txt(`${formatNum(g.buyMeters, 1)} m`),
          txt(`${formatNum(g.buyScrapPct, 1)} %`),
          txt(`${formatNum(g.buyKg, 1)} kg`),
        ];
      });
      if (body.length === 0) {
        body.push([txt('Není nutné nic nakupovat – zakázka je plně pokryta ze Skladu.'), '', '', '', '', '']);
      } else {
        body.push([
          txt('CELKEM K NÁKUPU'),
          '',
          txt(`${planData.totalBuyBars} ks tyčí`),
          txt(`${formatNum(planData.totalBuyMeters, 1)} m`),
          '',
          txt(`${formatNum(planData.totalBuyKg, 1)} kg`),
        ]);
      }

      doc.autoTable({
        startY: startY + 5,
        margin: { left: margin, right: margin, bottom: 10 },
        head: [[txt('PROFIL'), txt('JAKOST'), txt('OBJEDNAT TYČÍ'), txt('CELKEM M'), txt('ODPAD'), txt('HMOTNOST')]],
        body,
        theme: 'grid',
        styles: { font: fontName, fontSize: 9.5, textColor: [15, 23, 42], lineColor: [203, 213, 225] },
        headStyles: { fillColor: [255, 247, 237], textColor: [154, 52, 18], fontStyle: 'bold', lineColor: [234, 88, 12] },
      });
    }

    // 3) DÍLENSKÁ ROZPISKA ŘEZÁNÍ
    if (activeSection === 'all' || activeSection === 'workshop') {
      const startY = startSection('ROZPISKA ŘEZÁNÍ – DÍLNA');
      const rows = planData.flatRows;
      const showDetail = planData.hasAnyAngle;
      const showNote = planData.hasAnyNote;

      const availH = pageH - 25;
      const idealRowH = availH / Math.max(1, rows.length + 2);
      let fontSize = 10;
      let cellPadV = 1.8;
      if (idealRowH < 4.8) { fontSize = 8.2; cellPadV = 0.85; }
      else if (idealRowH < 6.2) { fontSize = 9.0; cellPadV = 1.1; }
      else if (idealRowH < 8.0) { fontSize = 9.8; cellPadV = 1.5; }

      const columns = [
        { header: txt('ZDROJ'), key: 'src', align: 'center', w: 14 },
        { header: txt('TYČ'), key: 'tyc', align: 'center', w: 11 },
        { header: txt('VYK.'), key: 'vyk', align: 'center', w: 14 },
        { header: txt('POL.'), key: 'pol', align: 'center', w: 10 },
        { header: txt('KS'), key: 'ks', align: 'center', w: 9 },
        { header: txt('MATERIÁL – DÉLKA (MM)'), key: 'matLen', align: 'center', w: 0 },
        { header: txt('MAT.'), key: 'mat', align: 'center', w: 18 },
      ];
      if (showDetail) columns.push({ header: txt('DETAIL'), key: 'detail', align: 'center', w: isLandscape ? 40 : 32 });
      if (showNote) columns.push({ header: txt('POZNÁMKA'), key: 'note', align: 'left', w: isLandscape ? 40 : 28 });
      columns.push({ header: txt('HMOTNOST'), key: 'kg', align: 'right', w: 19 });
      columns.push({ header: txt('OK'), key: 'ok', align: 'center', w: 8 });

      const fixedSum = columns.reduce((s, c) => s + c.w, 0);
      const flexW = Math.max(38, contentW - fixedSum);
      const columnStyles = {};
      columns.forEach((c, idx) => {
        columnStyles[idx] = { halign: c.align, cellWidth: c.w === 0 ? flexW : c.w };
      });

      const matColIdx = columns.findIndex((c) => c.key === 'mat');
      const detailColIdx = columns.findIndex((c) => c.key === 'detail');
      const okColIdx = columns.findIndex((c) => c.key === 'ok');

      const bodyRows = rows.map((r) => {
        const mInfo = MATERIAL_MAP[r.material] || MATERIAL_MAP.S235JR;
        const cells = [
          txt(r.sourceTag),
          txt(r.tyc),
          txt(r.vyk),
          txt(r.pol),
          txt(String(r.ks)),
          txt(`${r.profile}  –  ${r.length}`),
          txt(mInfo.shortLabel),
        ];
        if (showDetail) cells.push('');
        if (showNote) cells.push(txt(r.note || ''));
        cells.push(txt(`${formatNum(r.rowKg, 1)} kg`));
        cells.push('');
        return cells;
      });

      bodyRows.push(
        columns.map((c) => {
          if (c.key === 'src') return txt('CELKEM');
          if (c.key === 'ks') return txt(String(planData.totalPieces));
          if (c.key === 'matLen') return txt('Délky = vnější rozměr L max');
          if (c.key === 'kg') return txt(`${formatNum(planData.totalNetKg, 1)} kg`);
          return '';
        })
      );

      doc.autoTable({
        startY,
        margin: { top: margin + 9.5, left: margin, right: margin, bottom: 9 },
        head: [columns.map((c) => c.header)],
        body: bodyRows,
        theme: 'grid',
        styles: {
          font: fontName,
          fontSize,
          cellPadding: { top: cellPadV, bottom: cellPadV, left: 1.4, right: 1.4 },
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
          fontSize: Math.max(7.4, fontSize - 1.1),
          lineColor: [15, 23, 42],
          lineWidth: 0.35,
        },
        columnStyles,
        didParseCell: (data) => {
          if (data.section === 'body') {
            const isTotal = data.row.index === rows.length;
            if (isTotal) {
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = [248, 250, 252];
              return;
            }
            const key = columns[data.column.index]?.key;
            if (key === 'src') {
              const r = rows[data.row.index];
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.textColor = r.sourceTag === 'SKLAD' ? [22, 101, 52] : [154, 52, 18];
            } else if (key === 'tyc' || key === 'pol' || key === 'ks' || key === 'mat' || key === 'matLen') {
              data.cell.styles.fontStyle = 'bold';
            }
          }
        },
        didDrawCell: (data) => {
          if (data.section !== 'body') return;
          const idx = data.row.index;
          if (idx === rows.length) return;
          const r = rows[idx];

          if (data.column.index === matColIdx) {
            const mInfo = MATERIAL_MAP[r.material] || MATERIAL_MAP.S235JR;
            const [rr, gg, bb] = mInfo.pdfRgb || [148, 163, 184];
            doc.setDrawColor(rr, gg, bb);
            doc.setLineWidth(0.7);
            const uy = data.cell.y + data.cell.height - 1.1;
            doc.line(data.cell.x + 2, uy, data.cell.x + data.cell.width - 2, uy);
          }

          if (detailColIdx >= 0 && data.column.index === detailColIdx && r.angleNote) {
            const geom = getAngleGeometry(r.angleNote, r.profile, r.profileOrient);
            if (geom) {
              const diagW = isLandscape ? 15 : 12.5;
              const diagH = Math.min(4.2, data.cell.height - 1.2);
              const ox = data.cell.x + data.cell.width - diagW - 1.2;
              const oy = data.cell.y + (data.cell.height - diagH) / 2;
              const sx = diagW / 80;
              const sy = diagH / 24;

              doc.setFont(fontName, 'bold');
              doc.setFontSize(Math.max(7.2, fontSize - 1));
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

              doc.setDrawColor(220, 38, 38);
              doc.setLineWidth(0.45);
              if (geom.hasLeftCut) doc.line(pTL[0], pTL[1], pBL[0], pBL[1]);
              if (geom.hasRightCut) doc.line(pTR[0], pTR[1], pBR[0], pBR[1]);
            }
          }

          if (data.column.index === okColIdx) {
            const boxSize = Math.min(3.3, data.cell.height - 1.5);
            const bx = data.cell.x + (data.cell.width - boxSize) / 2;
            const by = data.cell.y + (data.cell.height - boxSize) / 2;
            doc.setDrawColor(100, 116, 139);
            doc.setLineWidth(0.25);
            doc.rect(bx, by, boxSize, boxSize);
          }
        },
      });
    }

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont(fontName, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(txt(`RIKVAN Řezný Plán · Strana ${i} / ${pageCount}`), pageW - margin, pageH - 4, { align: 'right' });
    }

    return doc;
  };

  const handleDownloadOrSharePdf = async (mode = 'download', sectionOverride = null) => {
    if (planData.flatRows.length === 0) {
      setErrorMsg('Nejprve zadejte alespoň jednu položku k řezání.');
      return;
    }
    setIsPdfGenerating(true);
    setErrorMsg('');
    try {
      const doc = await buildPdfDocument(sectionOverride);
      const safeOrder = sanitizeFilenamePart(orderNumber || 'zakazka');
      const secSuffix = sectionOverride || reportTab;
      const fileName = `Rikvan_${secSuffix}_${safeOrder}.pdf`;
      const pdfBlob = doc.output('blob');
      const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

      if (mode === 'share' && navigator.share && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: `RIKVAN Plán ${orderNumber}`,
          text: `Zakázka ${orderNumber} · Sklad: ${formatNum(planData.totalStockNetDeductMeters, 2)} m · Nákup: ${
            planData.totalBuyBars
          } tyčí (${formatNum(planData.totalBuyKg, 1)} kg)`,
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

  // ==========================================================================
  // RENDER: REŽIM TISKU A4 / NÁHLEDY ODPISŮ, NÁKUPU A DÍLNY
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

            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              {[
                { id: 'all', label: 'Vše' },
                { id: 'withdrawals', label: 'Odpisy ze Skladu' },
                { id: 'purchase', label: 'K nákupu' },
                { id: 'workshop', label: 'Dílna' },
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
          {/* 1. ODPISY ZE SKLADU (VÝDEJKA) */}
          {(reportTab === 'all' || reportTab === 'withdrawals') && (
            <div className="bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 p-4 sm:p-6 print:p-0 shadow-xs print:shadow-none">
              <div className="flex items-baseline justify-between border-b-2 border-emerald-800 pb-2 mb-3">
                <div className="flex items-baseline gap-3">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                    Náhled odpisů ze Skladu (Výdejka)
                  </span>
                  <span className="text-lg font-black text-slate-900">{orderNumber}</span>
                </div>
                <span className="text-xs font-semibold text-slate-500">{todayStr}</span>
              </div>

              {planData.withdrawalGroups.length === 0 ? (
                <div className="py-6 text-center text-sm text-slate-500">
                  Z aktuálního Skladu nebyl k této zakázce přiřazen žádný materiál.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b-2 border-slate-800 text-[11px] uppercase text-slate-600">
                        <th className="py-2 px-2 text-left">Profil</th>
                        <th className="py-2 px-2 text-center">Jakost</th>
                        <th className="py-2 px-2 text-left">Vzít z regálu (tyče)</th>
                        <th className="py-2 px-2 text-right">Čistý odpis (m)</th>
                        <th className="py-2 px-2 text-left">Zbytky zpět na sklad</th>
                        <th className="py-2 px-2 text-right">Hmotnost odpisu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {planData.withdrawalGroups.map((g) => {
                        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                        return (
                          <tr key={g.key} className="border-b border-slate-200">
                            <td className="py-2 px-2 font-bold text-slate-900">{g.profile}</td>
                            <td className="py-2 px-2 text-center font-bold">
                              <span className="inline-block px-1 pb-0.5 border-b-2" style={{ borderBottomColor: mInfo.printUnderline }}>
                                {mInfo.shortLabel}
                              </span>
                            </td>
                            <td className="py-2 px-2 font-semibold text-slate-800">{g.stockTakeSummary}</td>
                            <td className="py-2 px-2 text-right font-black text-emerald-800">
                              {formatNum(g.stockNetDeductMeters, 2)} m
                            </td>
                            <td className="py-2 px-2 text-xs text-slate-600">
                              {g.stockReturnRemnants.length > 0
                                ? g.stockReturnRemnants.map((b) => `${b.stock} mm`).join(', ')
                                : '0 mm (celé tyče)'}
                            </td>
                            <td className="py-2 px-2 text-right font-bold">{formatNum(g.stockNetDeductKg, 1)} kg</td>
                          </tr>
                        );
                      })}
                      <tr className="bg-emerald-50 font-extrabold border-t-2 border-slate-800">
                        <td colSpan={2} className="py-2 px-2">CELKEM K ODPISU</td>
                        <td className="py-2 px-2">{planData.totalStockBarsUsed} ks tyčí</td>
                        <td className="py-2 px-2 text-right text-emerald-900">
                          {formatNum(planData.totalStockNetDeductMeters, 2)} m
                        </td>
                        <td className="py-2 px-2 text-xs">
                          {planData.totalStockRemnantsReturnCount} ks ({formatNum(planData.totalStockRemnantsReturnMeters, 2)} m)
                        </td>
                        <td className="py-2 px-2 text-right">{formatNum(planData.totalStockNetDeductKg, 1)} kg</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 2. K NÁKUPU */}
          {(reportTab === 'all' || reportTab === 'purchase') && (
            <div
              className={`bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 p-4 sm:p-6 print:p-0 shadow-xs print:shadow-none ${
                reportTab === 'all' ? 'print-break-before' : ''
              }`}
            >
              <div className="flex items-baseline justify-between border-b-2 border-amber-700 pb-2 mb-3">
                <div className="flex items-baseline gap-3">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                    Náhled k nákupu (Chybějící materiál)
                  </span>
                  <span className="text-lg font-black text-slate-900">{orderNumber}</span>
                </div>
                <span className="text-xs font-semibold text-slate-500">{todayStr}</span>
              </div>

              <div className="mb-3 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span>Doprava a logistika: {planData.transportHint}</span>
                <span>Celková hmotnost k nákupu: {formatNum(planData.totalBuyKg, 1)} kg ({formatNum(planData.totalBuyKg / 1000, 2)} t)</span>
              </div>

              {planData.purchaseGroups.length === 0 ? (
                <div className="py-6 text-center text-sm font-semibold text-emerald-700">
                  Není nutné nic nakupovat – veškerý materiál pro zakázku je skladem!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b-2 border-slate-800 text-[11px] uppercase text-slate-600">
                        <th className="py-2 px-2 text-left">Profil</th>
                        <th className="py-2 px-2 text-center">Jakost</th>
                        <th className="py-2 px-2 text-center">Objednat tyčí</th>
                        <th className="py-2 px-2 text-right">Celkem metrů</th>
                        <th className="py-2 px-2 text-right">Odpad</th>
                        <th className="py-2 px-2 text-right">Hmotnost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {planData.purchaseGroups.map((g) => {
                        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                        return (
                          <tr key={g.key} className="border-b border-slate-200">
                            <td className="py-2 px-2 font-bold text-slate-900">{g.profile}</td>
                            <td className="py-2 px-2 text-center font-bold">
                              <span className="inline-block px-1 pb-0.5 border-b-2" style={{ borderBottomColor: mInfo.printUnderline }}>
                                {mInfo.shortLabel}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-center font-extrabold text-amber-900">
                              {g.buyBars.length} ks × {g.selectedBuyLen / 1000} m
                            </td>
                            <td className="py-2 px-2 text-right">{formatNum(g.buyMeters, 1)} m</td>
                            <td className="py-2 px-2 text-right text-xs text-slate-600">{formatNum(g.buyScrapPct, 1)} %</td>
                            <td className="py-2 px-2 text-right font-bold">{formatNum(g.buyKg, 1)} kg</td>
                          </tr>
                        );
                      })}
                      <tr className="bg-amber-50 font-extrabold border-t-2 border-slate-800">
                        <td colSpan={2} className="py-2 px-2">CELKEM K NÁKUPU</td>
                        <td className="py-2 px-2 text-center">{planData.totalBuyBars} ks tyčí</td>
                        <td className="py-2 px-2 text-right">{formatNum(planData.totalBuyMeters, 1)} m</td>
                        <td />
                        <td className="py-2 px-2 text-right">{formatNum(planData.totalBuyKg, 1)} kg</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 3. DÍLENSKÁ ROZPISKA */}
          {(reportTab === 'all' || reportTab === 'workshop') && (
            <div
              className={`bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 p-3.5 sm:p-5 print:p-0 shadow-xs print:shadow-none ${
                reportTab === 'all' ? 'print-break-before' : ''
              }`}
            >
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
                      className={`h-8 px-2.5 rounded-lg text-xs font-bold transition ${
                        printOrientation === 'portrait' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      A4 na výšku
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintOrientation('landscape')}
                      className={`h-8 px-2.5 rounded-lg text-xs font-bold transition ${
                        printOrientation === 'landscape' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      A4 na šířku
                    </button>
                  </div>
                </div>

                <div className="inline-flex bg-slate-100 border border-slate-200 p-0.5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setWorkshopMode('grouped')}
                    className={`h-8 px-3 rounded-lg text-xs font-bold transition ${
                      workshopMode === 'grouped' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Sloučené kusy
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkshopMode('single')}
                    className={`h-8 px-3 rounded-lg text-xs font-bold transition ${
                      workshopMode === 'single' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Po 1 ks
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 mb-2 border-b-2 border-slate-900">
                <div className="flex items-baseline gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-600">
                    ROZPISKA ŘEZÁNÍ – DÍLNA
                  </span>
                  <span className="text-lg font-black text-slate-950">{orderNumber}</span>
                </div>
                <span className="text-xs font-semibold text-slate-600">{todayStr}</span>
              </div>

              <div className="overflow-x-auto">
                <table
                  className="w-full border-collapse border-t-[1.5px] border-b-[1.5px] border-slate-900 bg-white"
                  style={{ fontSize: adaptivePrintSizing.fontSize }}
                >
                  <thead>
                    <tr className="border-b-[1.5px] border-slate-900 text-[10.5px] font-extrabold uppercase tracking-wide text-slate-700">
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">ZDROJ</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">TYČ</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">VYK.</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">POL.</th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">KS</th>
                      <th className="py-1.5 px-2 text-center whitespace-nowrap border-r border-slate-200">
                        MATERIÁL – DÉLKA (MM)
                      </th>
                      <th className="py-1.5 px-1.5 text-center whitespace-nowrap border-r border-slate-200">MAT.</th>
                      {planData.hasAnyAngle && (
                        <th className="py-1.5 px-2 text-center whitespace-nowrap border-r border-slate-200">DETAIL</th>
                      )}
                      {planData.hasAnyNote && (
                        <th className="py-1.5 px-2 text-left whitespace-nowrap border-r border-slate-200">POZNÁMKA</th>
                      )}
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
                        <tr
                          key={r.rowKey}
                          className={`border-b border-slate-300 ${
                            isNewMaterialGroup ? 'border-t-2 border-t-slate-700' : ''
                          } ${isChecked ? 'text-slate-400 line-through' : 'text-slate-900'}`}
                        >
                          <td
                            className={`text-center font-black whitespace-nowrap border-r border-slate-200 text-[0.85em] ${
                              r.sourceTag === 'SKLAD' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            {r.sourceTag}
                          </td>
                          <td
                            className="text-center font-extrabold whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            {r.tyc}
                          </td>
                          <td
                            className="text-center whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            {r.vyk}
                          </td>
                          <td
                            className="text-center font-bold whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            {r.pol}
                          </td>
                          <td
                            className="text-center font-extrabold whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            {r.ks}
                          </td>
                          <td
                            className="text-center whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            <span className="font-semibold">{r.profile}</span>
                            <span className="mx-1.5 text-slate-400">–</span>
                            <span className="font-black text-[1.06em]">{r.length}</span>
                          </td>
                          <td
                            className="text-center font-extrabold whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            <span
                              className="inline-block px-1 pb-0.5 border-b-[2.5px] leading-tight"
                              style={{ borderBottomColor: mInfo.printUnderline }}
                            >
                              {mInfo.shortLabel}
                            </span>
                          </td>
                          {planData.hasAnyAngle && (
                            <td
                              className="text-center whitespace-nowrap border-r border-slate-200"
                              style={{ padding: adaptivePrintSizing.cellPad }}
                            >
                              {r.angleNote ? (
                                <div className="inline-flex items-center justify-center gap-1.5">
                                  <span className="font-bold text-[0.92em] min-w-[34px] text-right">{r.angleNote}</span>
                                  <AngleSvgPreview
                                    angleNote={r.angleNote}
                                    profile={r.profile}
                                    profileOrient={r.profileOrient}
                                  />
                                </div>
                              ) : null}
                            </td>
                          )}
                          {planData.hasAnyNote && (
                            <td
                              className="text-left whitespace-nowrap border-r border-slate-200 text-slate-700"
                              style={{ padding: adaptivePrintSizing.cellPad }}
                            >
                              {r.note}
                            </td>
                          )}
                          <td
                            className="text-right font-semibold whitespace-nowrap border-r border-slate-200"
                            style={{ padding: adaptivePrintSizing.cellPad }}
                          >
                            {formatNum(r.rowKg, 1)} kg
                          </td>
                          <td className="text-center whitespace-nowrap" style={{ padding: adaptivePrintSizing.cellPad }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setCheckedRows((prevMap) => ({ ...prevMap, [r.rowKey]: !prevMap[r.rowKey] }))
                              }
                              className="w-4 h-4 accent-slate-900 cursor-pointer align-middle"
                            />
                          </td>
                        </tr>
                      );
                    })}

                    <tr className="border-t-[1.5px] border-slate-900 bg-slate-50 font-extrabold text-slate-900">
                      <td colSpan={4} className="py-1.5 px-2 text-center whitespace-nowrap">
                        CELKEM
                      </td>
                      <td className="py-1.5 px-1.5 text-center whitespace-nowrap">{planData.totalPieces}</td>
                      <td
                        colSpan={2 + (planData.hasAnyAngle ? 1 : 0) + (planData.hasAnyNote ? 1 : 0)}
                        className="py-1.5 px-2 text-left font-semibold text-slate-600 whitespace-nowrap"
                      >
                        Délky = vnější rozměr L max
                      </td>
                      <td className="py-1.5 px-1.5 text-right whitespace-nowrap">
                        {formatNum(planData.totalNetKg, 1)} kg
                      </td>
                      <td />
                    </tr>
                  </tbody>
                </table>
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
                <button type="button" onClick={() => setIsCncModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-slate-600">Vyberte formát souboru pro přenos na automatickou pilu:</p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => exportCncFile('csv')}
                  className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Stáhnout CSV (Excel / pily Bomar, Pilous)
                </button>
                <button
                  type="button"
                  onClick={() => exportCncFile('txt')}
                  className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs inline-flex items-center justify-center gap-2"
                >
                  <FileText className="w-4 h-4" />
                  Stáhnout TXT (přehledový seznam řezů)
                </button>
                <button
                  type="button"
                  onClick={() => exportCncFile('json')}
                  className="h-10 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs inline-flex items-center justify-center gap-2"
                >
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
  // RENDER: HLAVNÍ OPERATIVNÍ EDITOR (BEZ CEN, SE SKLADEM, ODPISY A NÁKUPEM)
  // ==========================================================================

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
        {/* 1. HORNÍ KARTA – HLAVIČKA, ŽIVÝ SKLAD & IMPORTY */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-slate-900 flex items-center justify-center shrink-0 shadow-xs">
                <svg viewBox="0 0 36 36" className="w-7 h-7">
                  <path d="M9 8h18M9 28h18M18 8v20" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
                  <line x1="10" y1="22" x2="26" y2="14" stroke="#f97316" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-black text-slate-950 truncate">
                  RIKVAN Řezný Plán &amp; Sklad
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  Operativní plánování, živá kontrola Skladu, odpisy v m a rentabilní nákup (bez cen)
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isPdfGenerating}
              onClick={() => handleDownloadOrSharePdf('share', 'all')}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              {isPdfGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
              Sdílet PDF
            </button>
          </div>

          {/* Stav napojení na cloudový Sklad (pouze čtení – nic automaticky neodepisuje) */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
              cloudStatus === 'connected'
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : cloudStatus === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50/80 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 text-xs font-bold">
              <Database className="w-4 h-4 shrink-0" />
              <span className="truncate">{cloudStatusMsg || 'Připravuji kontrolu Skladu...'}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer bg-white/80 px-2.5 py-1 rounded-lg border border-slate-200/80">
                <input
                  type="checkbox"
                  checked={useCloudStockInPlan}
                  onChange={(e) => setUseCloudStockInPlan(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-600"
                />
                <span>Kontrolovat Sklad</span>
              </label>

              <button
                type="button"
                disabled={cloudStatus === 'loading'}
                onClick={() => (cloudStatus === 'needs_pin' ? openPinModal() : fetchCloudStock(null, false))}
                className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${cloudStatus === 'loading' ? 'animate-spin' : ''}`} />
                <span>Obnovit Sklad</span>
              </button>

              <button
                type="button"
                onClick={openPinModal}
                className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                <span>PIN</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              disabled={isLoadingAi}
              onClick={() => photoInputRef.current?.click()}
              className="h-11 px-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Z fotek (i více)</span>
            </button>
            <button
              type="button"
              disabled={isLoadingAi}
              onClick={() => pdfInputRef.current?.click()}
              className="h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Z PDF</span>
            </button>
            <button
              type="button"
              disabled={isLoadingAi}
              onClick={() => excelInputRef.current?.click()}
              className="h-11 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Z Excelu</span>
            </button>
            <button
              type="button"
              disabled={isLoadingAi}
              onClick={() => dxfInputRef.current?.click()}
              className="h-11 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <Compass className="w-4 h-4 shrink-0 text-amber-400" />
              <span>AutoCAD (DXF)</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-slate-600">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={appendImport}
                onChange={(e) => setAppendImport(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600"
              />
              <span>Připojovat další fotky / listy k seznamu (nemazat stávající)</span>
            </label>
            <span className="text-[11px] text-slate-400">Po načtení se automaticky porovná se Skladem (bez odepisování)</span>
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
              <button type="button" onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-800">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* 2. NASTAVENÍ ZAKÁZKY, PILY A LOGISTIKY (BEZ EKONOMIKY / KČ) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-900">
              <Sliders className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-extrabold">Parametry zakázky a pily</h2>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
              <Truck className="w-3.5 h-3.5 text-amber-600" />
              <span>{planData.transportHint}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4">
              <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-500 mb-1">
                Číslo zakázky
              </label>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="ZAK-2026"
                className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-extrabold text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-5 gap-2">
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
                    <input
                      type="number"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full h-9 pl-2.5 pr-7 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold">
                      mm
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-700 border-t border-slate-100">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enforceClamp}
                onChange={(e) => setEnforceClamp(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600"
              />
              <span>Hlídat svěrák v plánu</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={addReserve}
                onChange={(e) => setAddReserve(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600"
              />
              <span>Přidat rezervu (+1 nejdelší kus)</span>
            </label>
          </div>
        </div>

        {/* 3. OPERATIVNÍ SOUHRN (SKLAD vs. NÁKUP + VÁHY + ŘEZY + DOPRAVA) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-800">
              Ze Skladu (k odpisu)
            </div>
            <div className="text-base font-black text-emerald-950 mt-0.5">
              {formatNum(planData.totalStockNetDeductMeters, 2)} m · {planData.totalStockBarsUsed} tyčí
            </div>
            <div className="text-[11px] font-semibold text-emerald-800 mt-0.5">
              Váha odpisu: {formatNum(planData.totalStockNetDeductKg, 1)} kg
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800">
              Chybí – k nákupu
            </div>
            <div className="text-base font-black text-amber-950 mt-0.5">
              {planData.totalBuyBars} tyčí · {formatNum(planData.totalBuyMeters, 1)} m
            </div>
            <div className="text-[11px] font-semibold text-amber-800 mt-0.5">
              Váha nákupu: {formatNum(planData.totalBuyKg, 1)} kg
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
              Čistá váha dílců / Využití
            </div>
            <div className="text-base font-black text-slate-950 mt-0.5">
              {formatNum(planData.totalNetKg, 1)} kg ({formatNum(planData.utilizationPct, 1)} %)
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
              Zbytky: {formatNum(planData.totalRemnantKg, 1)} kg · Šrot: {formatNum(planData.totalScrapKg, 1)} kg
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
              Řezy a doprava
            </div>
            <div className="text-base font-black text-slate-950 mt-0.5">
              {planData.totalCuts}× řez · {planData.totalPieces} ks
            </div>
            <div className="text-[11px] font-semibold text-slate-600 mt-0.5 truncate" title={planData.transportHint}>
              {planData.transportHint}
            </div>
          </div>
        </div>

        {/* 4. NÁHLEDY: ODPISY ZE SKLADU | K NÁKUPU | NÁŘEZOVÝ PLÁN */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap bg-slate-200/70 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setActivePreviewTab('withdrawals')}
                className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition ${
                  activePreviewTab === 'withdrawals'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>Náhled odpisů ({planData.withdrawalGroups.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePreviewTab('purchase')}
                className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition ${
                  activePreviewTab === 'purchase'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Náhled k nákupu ({planData.purchaseGroups.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePreviewTab('plan')}
                className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition ${
                  activePreviewTab === 'plan'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <Scissors className="w-4 h-4" />
                <span>Řezné plány tyčí ({planData.groups.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setReportTab('workshop');
                setViewMode('report');
              }}
              className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Tisk A4 / Rozpiska dílna</span>
            </button>
          </div>

          {stockSyncNotice && (
            <div className="mx-4 mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                <span className="break-all">{stockSyncNotice}</span>
              </span>
              <button type="button" onClick={() => setStockSyncNotice('')} className="text-emerald-600 hover:text-emerald-900">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB A: NÁHLED ODPISŮ ZE SKLADU (V METRECH, KUSECH A KG) */}
          {activePreviewTab === 'withdrawals' && (
            <div className="p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Materiál nalezený na Skladu – připraveno k odpisu v metrech
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Nic se neodepisuje automaticky – Sklad na Disku Google se upraví až po kliknutí na tlačítko potvrzení.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={planData.withdrawalGroups.length === 0}
                    onClick={copyWithdrawalsSummary}
                    className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {copiedType === 'withdrawals' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedType === 'withdrawals' ? 'Zkopírováno' : 'Kopírovat výdejku'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={planData.withdrawalGroups.length === 0}
                    onClick={() => {
                      setReportTab('withdrawals');
                      setViewMode('report');
                    }}
                    className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Tisk / PDF odpisů</span>
                  </button>

                  <button
                    type="button"
                    disabled={planData.totalStockBarsUsed === 0 && planData.totalBuyRemnantPieces === 0}
                    onClick={openDeductModal}
                    className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>Odepsat ze Skladu na Disku</span>
                  </button>
                </div>
              </div>

              {planData.withdrawalGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    {cloudStatus !== 'connected'
                      ? 'Sklad zatím není načten – připojte se pomocí firemního PINu nahoře.'
                      : 'Žádný z profilů v této zakázce nebyl nalezen na Skladu v potřebné délce.'}
                  </div>
                  {cloudStatus !== 'connected' && (
                    <button
                      type="button"
                      onClick={openPinModal}
                      className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Zadat PIN a zkontrolovat Sklad
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-400">
                        <th className="py-2 px-2 text-left">Profil &amp; Jakost</th>
                        <th className="py-2 px-2 text-left">Vzít ze Skladu (tyče)</th>
                        <th className="py-2 px-2 text-right">Čistý odpis (m)</th>
                        <th className="py-2 px-2 text-left">Zbytek zpět na sklad</th>
                        <th className="py-2 px-2 text-right">Hmotnost odpisu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {planData.withdrawalGroups.map((g) => {
                        const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                        return (
                          <tr key={g.key} className="border-b border-slate-100">
                            <td className="py-2.5 px-2">
                              <div className="font-extrabold text-slate-900">{g.profile}</div>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${mInfo.badgeClass}`}>
                                  {mInfo.shortLabel}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  Na skladě celkem: {formatNum(g.availableStockTotalMeters, 1)} m
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 font-bold text-slate-800">{g.stockTakeSummary}</td>
                            <td className="py-2.5 px-2 text-right">
                              <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-black text-xs">
                                -{formatNum(g.stockNetDeductMeters, 2)} m
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-xs text-slate-600">
                              {g.stockReturnRemnants.length > 0 ? (
                                <span className="font-semibold text-emerald-700">
                                  +{g.stockReturnRemnants.map((b) => `${b.stock} mm`).join(', ')}
                                </span>
                              ) : (
                                <span className="text-slate-400">0 mm (spotřebováno celé)</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right font-extrabold text-slate-900">
                              {formatNum(g.stockNetDeductKg, 1)} kg
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-emerald-50/70 font-extrabold text-slate-900">
                        <td className="py-2.5 px-2">CELKEM K ODPISU ZE SKLADU</td>
                        <td className="py-2.5 px-2">{planData.totalStockBarsUsed} ks tyčí</td>
                        <td className="py-2.5 px-2 text-right text-emerald-800">
                          -{formatNum(planData.totalStockNetDeductMeters, 2)} m
                        </td>
                        <td className="py-2.5 px-2 text-xs text-emerald-800">
                          +{planData.totalStockRemnantsReturnCount} ks zbytků ({formatNum(planData.totalStockRemnantsReturnMeters, 2)} m)
                        </td>
                        <td className="py-2.5 px-2 text-right text-emerald-900">
                          {formatNum(planData.totalStockNetDeductKg, 1)} kg
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB B: NÁHLED K NÁKUPU (CHYBĚJÍCÍ MATERIÁL – 6 / 12 / 15 M, DOPRAVA, VÁHY) */}
          {activePreviewTab === 'purchase' && (
            <div className="p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Chybějící materiál k nákupu (rentabilní délky 6 / 12 / 15 m)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Automaticky navrženo dle minimálního odpadu, počtu kusů a dopravy (délku lze přepnout v tabulce).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={planData.purchaseGroups.length === 0}
                    onClick={copyPurchaseSummary}
                    className="h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {copiedType === 'purchase' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedType === 'purchase' ? 'Zkopírováno' : 'Kopírovat nákup'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={planData.purchaseGroups.length === 0}
                    onClick={exportPurchaseCsv}
                    className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel CSV</span>
                  </button>

                  <button
                    type="button"
                    disabled={planData.purchaseGroups.length === 0}
                    onClick={() => {
                      setReportTab('purchase');
                      setViewMode('report');
                    }}
                    className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Tisk / PDF nákupu</span>
                  </button>
                </div>
              </div>

              {planData.purchaseGroups.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-xs font-bold text-emerald-800">
                  Všechny položky zakázky jsou pokryty ze Skladu – není potřeba nic dokupovat!
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-950">
                      <Truck className="w-4 h-4 text-amber-700" />
                      <span>Doprava: {planData.transportHint}</span>
                    </span>
                    <span className="font-bold text-amber-900">
                      Celkem k nákupu: {planData.totalBuyBars} ks tyčí · {formatNum(planData.totalBuyMeters, 1)} m ·{' '}
                      {formatNum(planData.totalBuyKg, 1)} kg ({formatNum(planData.totalBuyKg / 1000, 2)} t)
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-400">
                          <th className="py-2 px-2 text-left">Profil &amp; Jakost</th>
                          <th className="py-2 px-2 text-left">Výběr délky tyče (rentabilita)</th>
                          <th className="py-2 px-2 text-center">Objednat</th>
                          <th className="py-2 px-2 text-right">Celkem m</th>
                          <th className="py-2 px-2 text-right">Hmotnost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planData.purchaseGroups.map((g) => {
                          const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                          return (
                            <tr key={g.key} className="border-b border-slate-100">
                              <td className="py-2.5 px-2">
                                <div className="font-extrabold text-slate-900">{g.profile}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${mInfo.badgeClass}`}>
                                    {mInfo.shortLabel}
                                  </span>
                                  <span className="text-[10px] text-slate-500">{g.recommendedReason}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="inline-flex flex-wrap bg-slate-100 border border-slate-200 p-0.5 rounded-xl gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => setGroupBarLengths((p) => ({ ...p, [g.key]: 'auto' }))}
                                    className={`h-7 px-2 rounded-lg text-[11px] font-bold transition ${
                                      g.buyChoiceMode === 'auto'
                                        ? 'bg-amber-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    Auto ({g.recommendedLength / 1000}m)
                                  </button>
                                  {g.commercialOptions.map((opt) => (
                                    <button
                                      key={opt.barLengthMm}
                                      type="button"
                                      disabled={opt.oversizeCount > 0}
                                      onClick={() =>
                                        setGroupBarLengths((p) => ({ ...p, [g.key]: opt.barLengthMm }))
                                      }
                                      title={
                                        opt.oversizeCount > 0
                                          ? 'Díl je delší než tato tyč'
                                          : `${opt.barCount} ks · odpad ${formatNum(opt.scrapPct, 1)} %`
                                      }
                                      className={`h-7 px-2 rounded-lg text-[11px] font-bold transition disabled:opacity-35 ${
                                        g.buyChoiceMode === opt.barLengthMm
                                          ? 'bg-indigo-600 text-white shadow-xs'
                                          : 'text-slate-600 hover:text-slate-900'
                                      }`}
                                    >
                                      {opt.barLengthMm / 1000}m ({opt.barCount}ks)
                                    </button>
                                  ))}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-extrabold text-xs whitespace-nowrap">
                                  {g.buyBars.length} ks × {g.selectedBuyLen / 1000} m
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-right font-semibold text-slate-700 whitespace-nowrap">
                                {formatNum(g.buyMeters, 1)} m
                              </td>
                              <td className="py-2.5 px-2 text-right font-extrabold text-slate-900 whitespace-nowrap">
                                {formatNum(g.buyKg, 1)} kg
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="bg-amber-50/70 font-extrabold text-slate-900">
                          <td colSpan={2} className="py-2.5 px-2">CELKEM K NÁKUPU</td>
                          <td className="py-2.5 px-2 text-center text-amber-900">{planData.totalBuyBars} ks tyčí</td>
                          <td className="py-2.5 px-2 text-right text-amber-900">{formatNum(planData.totalBuyMeters, 1)} m</td>
                          <td className="py-2.5 px-2 text-right text-amber-950">{formatNum(planData.totalBuyKg, 1)} kg</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB C: DETAILNÍ NÁŘEZOVÉ PLÁNY TYČÍ (SKLAD vs. NÁKUP) */}
          {activePreviewTab === 'plan' && (
            <div className="p-4 space-y-3">
              {planData.groups.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">Zadejte položky k řezání níže.</div>
              ) : (
                planData.groups.map((g) => {
                  const mInfo = MATERIAL_MAP[g.material] || MATERIAL_MAP.S235JR;
                  return (
                    <div key={g.key} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <div className="flex flex-wrap items-center gap-2">
                          <Layers className="w-4 h-4 text-slate-400" />
                          <span className="font-black text-slate-900 text-sm">{g.profile}</span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${mInfo.badgeClass}`}>
                            {mInfo.shortLabel}
                          </span>
                          <span className="text-xs text-slate-500">
                            {formatNum(g.kgPerM, 2)} kg/m · Sklad: <strong className="text-emerald-700">{g.usedStockBars.length} tyčí</strong> · Nákup:{' '}
                            <strong className="text-amber-700">{g.buyBars.length} tyčí</strong>
                          </span>
                        </div>

                        {g.buyBars.length > 0 && (
                          <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-xl">
                            {['auto', 6000, 12000, 15000].map((lenOpt) => (
                              <button
                                key={lenOpt}
                                type="button"
                                onClick={() => setGroupBarLengths((prev) => ({ ...prev, [g.key]: lenOpt }))}
                                className={`h-7 px-2 rounded-lg text-[11px] font-bold transition ${
                                  g.buyChoiceMode === lenOpt
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {lenOpt === 'auto' ? `Auto (${g.recommendedLength / 1000}m)` : `${lenOpt / 1000} m`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        {g.bars.map((bar) => {
                          const isFromStock = bar.source === 'stock';
                          return (
                            <div key={`${bar.source}-${bar.index}`} className="space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                      isFromStock
                                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                                    }`}
                                  >
                                    {isFromStock ? 'SKLAD' : 'NÁKUP'}
                                  </span>
                                  <span className="font-extrabold text-slate-800">
                                    Tyč #{bar.index} ({bar.actualLength} mm)
                                  </span>
                                  {isFromStock && (
                                    <span className="text-[11px] font-bold text-emerald-700">
                                      · odpis {formatNum(bar.netDeductedMm / 1000, 2)} m
                                    </span>
                                  )}
                                </div>
                                <span className={`font-bold ${bar.isStock ? 'text-emerald-700' : 'text-rose-600'}`}>
                                  {bar.isStock ? `Zbytek na sklad: ${bar.leftover} mm` : `Odpad: ${bar.leftover} mm`}
                                </span>
                              </div>

                              <div className="w-full h-7 rounded-lg bg-slate-200 overflow-hidden flex border border-slate-300">
                                {(isFromStock ? bar.appliedTrim : toNum(trim, 0)) > 0 && (
                                  <div
                                    style={{
                                      width: `${((isFromStock ? bar.appliedTrim : toNum(trim, 0)) / bar.actualLength) * 100}%`,
                                    }}
                                    className="bg-amber-400 h-full shrink-0"
                                    title={`Ořez čela ${isFromStock ? bar.appliedTrim : trim} mm`}
                                  />
                                )}
                                {bar.cuts.map((c, idx) => {
                                  const pct = Math.min(100, (c.length / bar.actualLength) * 100);
                                  return (
                                    <div
                                      key={idx}
                                      style={{ width: `${pct}%` }}
                                      className={`h-full border-r border-white/80 text-white text-[10px] font-extrabold flex items-center justify-center overflow-hidden px-0.5 ${
                                        isFromStock ? 'bg-emerald-700' : 'bg-indigo-700'
                                      }`}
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
                                <span>
                                  Prořez: {kerf} mm ({bar.cutCount} řezů)
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* 5. EDITOR POŽADOVANÝCH KUSŮ S OKAMŽITÝM ŠTÍTKEM SKLAD / NÁKUP */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-extrabold text-slate-900">Požadované kusy ({items.length})</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addItem}
                className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                Přidat kus
              </button>
              <button
                type="button"
                onClick={clearItems}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Vymazat
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Seznam je prázdný. Nahrajte výkres/PDF/Excel nahoře nebo klikněte na <strong>+ Přidat kus</strong>.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const matInfo = MATERIAL_MAP[item.material] || MATERIAL_MAP.S235JR;
                const orientOptions = getProfileOrientations(item.profile);
                const activeOrient = resolveProfileOrient(item.profile, item.profileOrient);
                const cov = planData.itemCoverage[item.id] || { totalQty: 0, fromStock: 0, toBuy: 0 };

                let statusBadge = null;
                if (cov.totalQty > 0) {
                  if (cov.toBuy === 0 && cov.fromStock > 0) {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-extrabold">
                        ✓ Skladem ({cov.fromStock}/{cov.totalQty} ks)
                      </span>
                    );
                  } else if (cov.fromStock > 0 && cov.toBuy > 0) {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold">
                        ◐ Sklad {cov.fromStock} ks / Nákup {cov.toBuy} ks
                      </span>
                    );
                  } else {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-full bg-orange-100 border border-orange-300 text-orange-900 text-[10px] font-extrabold">
                        🛒 K nákupu ({cov.toBuy} ks)
                      </span>
                    );
                  }
                }

                return (
                  <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-500">Položka #{idx + 1}</span>
                      <div className="flex items-center gap-1.5">
                        {statusBadge}
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${matInfo.badgeClass}`}>
                          {matInfo.shortLabel}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Délka (mm)</label>
                        <input
                          type="number"
                          value={item.length}
                          onChange={(e) => updateItem(item.id, 'length', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-sm font-black text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-2">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Počet</label>
                        <input
                          type="number"
                          min="1"
                          value={item.qty}
                          onChange={(e) => updateItem(item.id, 'qty', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-sm font-extrabold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-7">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Profil</label>
                        <input
                          type="text"
                          list="rikvan-profiles-list"
                          value={item.profile}
                          onChange={(e) => updateItem(item.id, 'profile', e.target.value)}
                          placeholder="např. IPE 140, Tr. Ø 60,3 x 4"
                          className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Druh materiálu</label>
                        <select
                          value={item.material}
                          onChange={(e) => updateItem(item.id, 'material', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {MATERIALS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        title="Odebrat položku"
                        className="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={item.drawing}
                        onChange={(e) => updateItem(item.id, 'drawing', e.target.value)}
                        placeholder="Výkres"
                        className="col-span-6 h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                      />
                      <input
                        type="text"
                        value={item.position}
                        onChange={(e) => updateItem(item.id, 'position', e.target.value)}
                        placeholder="Pozice"
                        className="col-span-6 h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-center text-slate-800"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {['°', '/', '\\', '//', '\\\\', '/\\', '\\/', 'Ø Díra'].map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() => appendAngleToken(item.id, tok)}
                            className={`h-7 px-2 rounded-lg text-[11px] font-bold border transition ${
                              tok === 'Ø Díra'
                                ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tok}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={item.angleNote}
                          onChange={(e) => updateItem(item.id, 'angleNote', e.target.value)}
                          placeholder="Úhel (např. 45° // 45°)"
                          className="h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900"
                        />
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) => updateItem(item.id, 'note', e.target.value)}
                          placeholder="Poznámka (např. Zabrousit, EN10216-5)"
                          className="h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800"
                        />
                      </div>
                    </div>

                    {item.angleNote && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase text-slate-400">Náhled:</span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px]">
                            {item.angleNote}
                          </span>
                          <AngleSvgPreview
                            angleNote={item.angleNote}
                            profile={item.profile}
                            profileOrient={activeOrient}
                            large
                          />
                        </div>

                        {orientOptions.length > 1 ? (
                          <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 border border-slate-200 p-0.5 rounded-lg">
                            {orientOptions.map((ori) => (
                              <button
                                key={ori.id}
                                type="button"
                                onClick={() => updateItem(item.id, 'profileOrient', ori.id)}
                                className={`h-6 px-2 rounded-md text-[11px] font-bold transition ${
                                  activeOrient === ori.id
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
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
      </div>

      {/* MODAL 1: ZADÁNÍ FIREMNÍHO PINU (POUZE PRO NAČTENÍ SKLADU) */}
      {isPinModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-md w-full overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-extrabold text-slate-950">Připojení ke Skladu (Disk Google)</h3>
              </div>
              <button type="button" onClick={() => setIsPinModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <p className="text-xs text-slate-600">
                Zadejte svůj <strong>firemní PIN</strong> (např. <code>1234rvsklad</code>). Aplikace načte aktuální stav Skladu pro kontrolu zakázek. Nic se samo neodepisuje.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Firemní PIN *</label>
                <input
                  type="password"
                  inputMode="text"
                  autoComplete="off"
                  value={cloudPinInput}
                  onChange={(e) => setCloudPinInput(e.target.value)}
                  placeholder="Zadejte firemní PIN"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Jméno / pracoviště</label>
                <input
                  type="text"
                  value={cloudUserInput}
                  onChange={(e) => setCloudUserInput(e.target.value)}
                  placeholder="Např. Plánování, Pila"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {pinModalError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                  {pinModalError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
              >
                Zrušit
              </button>
              <button
                type="button"
                disabled={cloudStatus === 'loading'}
                onClick={handleSavePinAndConnect}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"
              >
                {cloudStatus === 'loading' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>Připojit a načíst Sklad</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: RUČNÍ POTVRZENÍ ODPISU ZE SKLADU NA DISKU GOOGLE */}
      {isDeductModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-lg w-full overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <CloudUpload className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-extrabold text-slate-950">Potvrdit odpis ze Skladu</h3>
              </div>
              <button type="button" onClick={() => setIsDeductModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-xs">
                <div className="font-extrabold text-slate-900">Zakázka: {orderNumber || 'ZAK-2026'}</div>

                {planData.totalStockBarsUsed > 0 && (
                  <>
                    <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={deductStockBarsOpt}
                        onChange={(e) => setDeductStockBarsOpt(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-600"
                      />
                      <div>
                        <div className="font-bold text-slate-900">
                          Odepsat použité tyče ze Skladu ({planData.totalStockBarsUsed} tyčí · čistý odpis{' '}
                          {formatNum(planData.totalStockNetDeductMeters, 2)} m ·{' '}
                          {formatNum(planData.totalStockNetDeductKg, 1)} kg)
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          {planData.withdrawalGroups
                            .map((g) => `${g.profile}: ${g.stockTakeSummary}`)
                            .join(' | ')}
                        </div>
                      </div>
                    </label>

                    {planData.totalStockRemnantsReturnCount > 0 && deductStockBarsOpt && (
                      <label className="flex items-start gap-2.5 cursor-pointer pl-6">
                        <input
                          type="checkbox"
                          checked={returnStockRemnantsOpt}
                          onChange={(e) => setReturnStockRemnantsOpt(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-emerald-600"
                        />
                        <div>
                          <div className="font-bold text-emerald-800">
                            Vrátit použitelné zbytky z těchto tyčí zpět na Sklad ({planData.totalStockRemnantsReturnCount} ks ·{' '}
                            {formatNum(planData.totalStockRemnantsReturnMeters, 2)} m)
                          </div>
                        </div>
                      </label>
                    )}
                  </>
                )}

                {planData.totalBuyRemnantPieces > 0 && (
                  <label className="flex items-start gap-2.5 cursor-pointer pt-1 border-t border-slate-200">
                    <input
                      type="checkbox"
                      checked={addBoughtRemnantsOpt}
                      onChange={(e) => setAddBoughtRemnantsOpt(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold text-slate-900">
                        Přičíst i zbytky z nově kupovaných tyčí ({planData.totalBuyRemnantPieces} ks)
                      </div>
                      <div className="text-slate-500">
                        Zaškrtněte, jen pokud jste nakoupený materiál už fyzicky nařezali.
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Firemní PIN *</label>
                  <input
                    type="password"
                    inputMode="text"
                    autoComplete="off"
                    value={cloudPinInput}
                    onChange={(e) => setCloudPinInput(e.target.value)}
                    placeholder="Např. 1234rvsklad"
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
                onClick={() => setIsDeductModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
              >
                Zrušit
              </button>
              <button
                type="button"
                disabled={isSyncingStock}
                onClick={executeConfirmedStockDeduction}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"
              >
                {isSyncingStock ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                <span>{isSyncingStock ? 'Odepisuji na Disku...' : 'Potvrdit a odepsat ze Skladu'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
