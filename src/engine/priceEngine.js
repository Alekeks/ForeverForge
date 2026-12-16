// ============================================================================
// World of Warcraft: Forever — Vendor & Faction Auction House Price Engine
// Tracks live faction Auction House prices via Umbral Market's free Forever API
// (defaults to US servers, auto-synced to character faction, 1-hour house cache)
// with instant bundled US PvE snapshot fallback for offline / sandboxed mode.
// ============================================================================

export const UMBRAL_HOME = 'https://umbralmarket.com/forever';
export const UMBRAL_API_BASE = 'https://umbralmarket.com/api/forever/v1';

export const AH_REGIONS = [
  { id: 'us', label: 'US' },
  { id: 'eu', label: 'EU' },
];

export const AH_RULESETS = [
  { id: 'normal', label: 'PvE', defaultSet: 'B' },
  { id: 'pvp', label: 'PvP', defaultSet: 'A' },
  { id: 'rp', label: 'RP', defaultSet: 'D' },
  { id: 'rppvp', label: 'RP-PvP', defaultSet: 'E' },
];

const HOUSE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour (matches Umbral Market hourly scans)
const MIN_MANUAL_REFRESH_MS = 5 * 60 * 1000; // 5-minute floor for manual refresh clicks
const STORAGE_PREFIX = 'ff_ah_v1_';

const memoryHousesMeta = new Map(); // region -> { fetchedAt, sets }
const memoryPriceCache = new Map(); // `${region}:${ruleset}:${faction}` -> entry
const inflightFetches = new Map();  // key -> Promise<entry>

export function factionApiName(factionCode) {
  return factionCode === 'H' ? 'horde' : 'alliance';
}

export function factionDisplayName(factionCode) {
  return factionCode === 'H' ? 'Horde' : 'Alliance';
}

export function getRulesetLabel(rulesetId) {
  return AH_RULESETS.find((r) => r.id === rulesetId)?.label || 'PvE';
}

export function getMarketLabel(region, ruleset, factionCode) {
  return `${String(region || 'us').toUpperCase()} ${factionDisplayName(factionCode)} ${getRulesetLabel(ruleset)}`;
}

export function umbralItemUrl(itemId) {
  return `${UMBRAL_HOME}/item/${itemId}`;
}

// ============================================================================
// Authentic WoW Gold / Silver / Copper Coin Formatting
// ============================================================================
export function splitCopper(copper) {
  const c = Math.max(0, Math.round(Number(copper) || 0));
  const g = Math.floor(c / 10000);
  const s = Math.floor((c % 10000) / 100);
  const cp = c % 100;
  return { g, s, cp, total: c };
}

export function formatCopperText(copper, { compact = false } = {}) {
  const { g, s, cp, total } = splitCopper(copper);
  if (total <= 0) return '0c';
  const parts = [];
  if (g > 0) parts.push(`${g.toLocaleString()}g`);
  if (s > 0 || (g > 0 && (!compact || g < 100) && cp > 0)) {
    parts.push(`${g > 0 ? String(s).padStart(2, '0') : s}s`);
  }
  if (!compact || g < 10) {
    if (cp > 0 || parts.length === 0) {
      parts.push(`${(g > 0 || s > 0) ? String(cp).padStart(2, '0') : cp}c`);
    }
  }
  return parts.join(' ');
}

export function formatCopperHtml(copper, { compact = false } = {}) {
  const { g, s, cp, total } = splitCopper(copper);
  if (total <= 0) return '<span class="wow-money"><span class="coin-val">0</span><span class="coin-dot coin-c" title="Copper"></span></span>';

  const segs = [];
  if (g > 0) {
    segs.push(`<span class="coin-seg"><span class="coin-val coin-g-txt">${g.toLocaleString()}</span><span class="coin-dot coin-g" title="Gold"></span></span>`);
  }
  const showSilver = s > 0 || (g > 0 && cp > 0 && (!compact || g < 10));
  if (showSilver) {
    const sStr = g > 0 ? String(s).padStart(2, '0') : String(s);
    segs.push(`<span class="coin-seg"><span class="coin-val coin-s-txt">${sStr}</span><span class="coin-dot coin-s" title="Silver"></span></span>`);
  }
  const showCopper = (!compact || g < 10) && (cp > 0 || segs.length === 0);
  if (showCopper) {
    const cStr = (g > 0 || s > 0) ? String(cp).padStart(2, '0') : String(cp);
    segs.push(`<span class="coin-seg"><span class="coin-val coin-c-txt">${cStr}</span><span class="coin-dot coin-c" title="Copper"></span></span>`);
  }
  return `<span class="wow-money" aria-label="${formatCopperText(copper, { compact })}">${segs.join('')}</span>`;
}

export function formatScanAge(unixSec) {
  if (!unixSec) return '';
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - Number(unixSec));
  if (diffSec < 90) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const d = new Date(Number(unixSec) * 1000);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ============================================================================
// Umbral Market Row Indexing & Caching
// ============================================================================
function indexUmbralResponse(data, knownBoeIds) {
  const fields = data?.fields || [];
  const idxId = fields.includes('id') ? fields.indexOf('id') : 0;
  const idxBkey = fields.includes('bkey') ? fields.indexOf('bkey') : 1;
  const idxMinp = fields.includes('minp') ? fields.indexOf('minp') : 10;
  const idxMkt = fields.includes('mkt') ? fields.indexOf('mkt') : 11;
  const idxQty = fields.includes('qty') ? fields.indexOf('qty') : 13;

  const plain = {};
  const variants = new Map();

  for (const row of data?.rows || []) {
    const id = row[idxId];
    if (knownBoeIds && !knownBoeIds.has(id)) continue;
    const minp = Math.round(Number(row[idxMinp]) || 0);
    const mkt = Math.round(Number(row[idxMkt]) || 0);
    const qty = Math.round(Number(row[idxQty]) || 0);
    if (minp <= 0 && mkt <= 0) continue;

    const bkey = row[idxBkey] || '';
    const sid = String(id);
    if (bkey === '') {
      plain[sid] = [minp, mkt, qty];
    } else {
      let arr = variants.get(sid);
      if (!arr) {
        arr = [];
        variants.set(sid, arr);
      }
      arr.push([minp, mkt, qty]);
    }
  }

  for (const [sid, list] of variants.entries()) {
    if (plain[sid]) continue;
    let bestMin = 0;
    const mkts = [];
    let totalQty = 0;
    for (const [minp, mkt, qty] of list) {
      if (minp > 0 && (bestMin === 0 || minp < bestMin)) bestMin = minp;
      if (mkt > 0) mkts.push(mkt);
      totalQty += qty;
    }
    mkts.sort((a, b) => a - b);
    const medMkt = mkts.length ? mkts[Math.floor(mkts.length / 2)] : bestMin;
    plain[sid] = [bestMin, medMkt, totalQty];
  }

  return plain;
}

function readLocalCache(cacheKey) {
  try {
    const raw = window.localStorage?.getItem(STORAGE_PREFIX + cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !parsed.prices) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalCache(cacheKey, entry) {
  try {
    window.localStorage?.setItem(STORAGE_PREFIX + cacheKey, JSON.stringify({
      region: entry.region,
      ruleset: entry.ruleset,
      faction: entry.faction,
      label: entry.label,
      set: entry.set,
      ts: entry.ts,
      scanned: entry.scanned,
      fetchedAt: entry.fetchedAt,
      source: entry.source,
      prices: entry.prices,
    }));
  } catch {
    // Storage quota or sandboxed iframe — memory cache still works
  }
}

export function buildBundledEntry(bundledSnapshot, factionCode) {
  if (!bundledSnapshot) return null;
  const fKey = factionCode === 'H' ? 'H' : 'A';
  const prices = bundledSnapshot[fKey];
  if (!prices) return null;
  return {
    region: bundledSnapshot.region || 'us',
    ruleset: bundledSnapshot.ruleset || 'normal',
    faction: fKey,
    label: bundledSnapshot.label || 'PvE',
    set: bundledSnapshot.set || 'B',
    ts: bundledSnapshot.ts || 0,
    scanned: bundledSnapshot.scanned?.[fKey] || bundledSnapshot.ts || 0,
    fetchedAt: 0,
    source: 'snapshot',
    itemCount: Object.keys(prices).length,
    prices,
  };
}

async function resolveSetLetter(region, ruleset) {
  const cached = memoryHousesMeta.get(region);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < HOUSE_CACHE_TTL_MS) {
    const found = cached.sets.find((s) => s.ruleset === ruleset && !s.empty);
    if (found?.set) return found.set;
  }

  try {
    const res = await fetch(`${UMBRAL_API_BASE}/houses?region=${encodeURIComponent(region)}`, {
      mode: 'cors',
      credentials: 'omit',
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.sets)) {
        memoryHousesMeta.set(region, { fetchedAt: now, sets: json.sets });
        const found = json.sets.find((s) => s.ruleset === ruleset && !s.empty);
        if (found?.set) return found.set;
        if (json.default_set) return json.default_set;
      }
    }
  } catch {
    // Fall through to well-known default set letter
  }
  return AH_RULESETS.find((r) => r.id === ruleset)?.defaultSet || 'B';
}

export function getCachedHousePrices(region, ruleset, factionCode, bundledSnapshot) {
  const fKey = factionCode === 'H' ? 'H' : 'A';
  const cacheKey = `${region}:${ruleset}:${fKey}`;
  const mem = memoryPriceCache.get(cacheKey);
  if (mem) return mem;

  const ls = readLocalCache(cacheKey);
  if (ls && Date.now() - ls.fetchedAt < HOUSE_CACHE_TTL_MS) {
    const entry = { ...ls, itemCount: Object.keys(ls.prices).length };
    memoryPriceCache.set(cacheKey, entry);
    return entry;
  }

  if (region === 'us' && ruleset === 'normal' && bundledSnapshot) {
    return buildBundledEntry(bundledSnapshot, fKey);
  }
  return null;
}

export async function fetchFactionAhPrices({
  region = 'us',
  ruleset = 'normal',
  factionCode = 'A',
  knownBoeIds = null,
  bundledSnapshot = null,
  forceRefresh = false,
}) {
  const fKey = factionCode === 'H' ? 'H' : 'A';
  const cacheKey = `${region}:${ruleset}:${fKey}`;
  const now = Date.now();

  // Check memory cache (1 hour TTL, or 5 min cooldown on manual refresh)
  const mem = memoryPriceCache.get(cacheKey);
  if (mem && mem.source === 'live') {
    const age = now - mem.fetchedAt;
    if ((!forceRefresh && age < HOUSE_CACHE_TTL_MS) || (forceRefresh && age < MIN_MANUAL_REFRESH_MS)) {
      return mem;
    }
  }

  // Check localStorage cache
  if (!forceRefresh) {
    const ls = readLocalCache(cacheKey);
    if (ls && now - ls.fetchedAt < HOUSE_CACHE_TTL_MS) {
      const entry = { ...ls, itemCount: Object.keys(ls.prices).length };
      memoryPriceCache.set(cacheKey, entry);
      return entry;
    }
  }

  if (inflightFetches.has(cacheKey)) {
    return inflightFetches.get(cacheKey);
  }

  const job = (async () => {
    try {
      const setLetter = await resolveSetLetter(region, ruleset);
      const apiFaction = factionApiName(fKey);
      const url = `${UMBRAL_API_BASE}/items?region=${encodeURIComponent(region)}&set=${encodeURIComponent(setLetter)}&faction=${encodeURIComponent(apiFaction)}`;
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error(`Umbral Market HTTP ${res.status}`);
      const json = await res.json();
      const prices = indexUmbralResponse(json, knownBoeIds);
      const entry = {
        region,
        ruleset,
        faction: fKey,
        label: json.label || getRulesetLabel(ruleset),
        set: setLetter,
        ts: Number(json.ts) || Math.floor(Date.now() / 1000),
        scanned: Number(json.scanned) || Number(json.ts) || Math.floor(Date.now() / 1000),
        fetchedAt: Date.now(),
        source: 'live',
        itemCount: Object.keys(prices).length,
        prices,
      };
      memoryPriceCache.set(cacheKey, entry);
      writeLocalCache(cacheKey, entry);
      return entry;
    } catch (err) {
      // Graceful fallback to bundled US PvE snapshot when offline or CSP-restricted
      if (region === 'us' && ruleset === 'normal' && bundledSnapshot) {
        const snap = buildBundledEntry(bundledSnapshot, fKey);
        if (snap) {
          snap.fallbackReason = err?.message || 'Offline';
          return snap;
        }
      }
      // If we still have a stale cached copy in memory/localStorage, return it with stale marker
      if (mem) return { ...mem, fallbackReason: err?.message || 'Offline' };
      const staleLs = readLocalCache(cacheKey);
      if (staleLs) {
        return { ...staleLs, itemCount: Object.keys(staleLs.prices).length, fallbackReason: err?.message || 'Offline' };
      }
      return {
        region,
        ruleset,
        faction: fKey,
        label: getRulesetLabel(ruleset),
        set: AH_RULESETS.find((r) => r.id === ruleset)?.defaultSet || 'B',
        ts: 0,
        scanned: 0,
        fetchedAt: 0,
        source: 'unavailable',
        error: err?.message || 'Could not reach Umbral Market',
        itemCount: 0,
        prices: {},
      };
    } finally {
      inflightFetches.delete(cacheKey);
    }
  })();

  inflightFetches.set(cacheKey, job);
  return job;
}

// ============================================================================
// Per-Item & Full-Set Pricing Evaluation
// ============================================================================
export function getItemPricing(item, ahEntry) {
  if (!item) {
    return {
      vendorCopper: 0,
      realsCost: 0,
      isTradeable: false,
      ahMinCopper: 0,
      ahMktCopper: 0,
      ahQty: 0,
      ahUrl: null,
      bestGoldCopper: 0,
      bestGoldKind: null,
      hasAnyPrice: false,
    };
  }

  const srcs = item.src || [];
  const hasVendor = srcs.some((s) => s.k === 'vendor');
  const vendorCopper = hasVendor && item.bp > 0 ? item.bp : 0;

  const realsSrc = srcs.find((s) => s.k === 'reals' && s.rc > 0);
  const realsCost = realsSrc ? realsSrc.rc : 0;

  const isTradeable = !item.bop && item.id < 900000;
  const ahTuple = isTradeable && ahEntry?.prices ? ahEntry.prices[String(item.id)] : null;
  const ahMinCopper = ahTuple ? (ahTuple[0] || 0) : 0;
  const ahMktCopper = ahTuple ? (ahTuple[1] || 0) : 0;
  const ahQty = ahTuple ? (ahTuple[2] || 0) : 0;
  const ahUrl = isTradeable ? umbralItemUrl(item.id) : null;

  let bestGoldCopper = 0;
  let bestGoldKind = null;
  if (vendorCopper > 0 && ahMinCopper > 0) {
    if (vendorCopper <= ahMinCopper) {
      bestGoldCopper = vendorCopper;
      bestGoldKind = 'vendor';
    } else {
      bestGoldCopper = ahMinCopper;
      bestGoldKind = 'ah';
    }
  } else if (vendorCopper > 0) {
    bestGoldCopper = vendorCopper;
    bestGoldKind = 'vendor';
  } else if (ahMinCopper > 0) {
    bestGoldCopper = ahMinCopper;
    bestGoldKind = 'ah';
  } else if (ahMktCopper > 0) {
    bestGoldCopper = ahMktCopper;
    bestGoldKind = 'ah';
  }

  return {
    vendorCopper,
    realsCost,
    isTradeable,
    ahMinCopper,
    ahMktCopper,
    ahQty,
    ahUrl,
    bestGoldCopper,
    bestGoldKind,
    hasAnyPrice: vendorCopper > 0 || realsCost > 0 || ahMinCopper > 0 || ahMktCopper > 0,
  };
}

export function computeEquippedCostSummary(equipped, ahEntry, ownedItems = new Set()) {
  const mhIs2H = equipped?.MainHand?.item?.slot === 'Two-Hand';
  let totalGoldCopper = 0;
  let remainingGoldCopper = 0;
  let vendorCopper = 0;
  let ahCopper = 0;
  let vendorCount = 0;
  let ahCount = 0;
  let totalReals = 0;
  let remainingReals = 0;
  let buyableCount = 0;

  for (const [slotKey, entry] of Object.entries(equipped || {})) {
    if (slotKey === 'OffHand' && mhIs2H) continue;
    const item = entry?.item;
    if (!item) continue;
    const p = getItemPricing(item, ahEntry);
    const isOwned = ownedItems.has(item.id);

    if (p.bestGoldCopper > 0) {
      totalGoldCopper += p.bestGoldCopper;
      if (!isOwned) remainingGoldCopper += p.bestGoldCopper;
      buyableCount += 1;
      if (p.bestGoldKind === 'vendor') {
        vendorCopper += p.bestGoldCopper;
        vendorCount += 1;
      } else {
        ahCopper += p.bestGoldCopper;
        ahCount += 1;
      }
    }
    if (p.realsCost > 0) {
      totalReals += p.realsCost;
      if (!isOwned) remainingReals += p.realsCost;
    }
  }

  return {
    totalGoldCopper,
    remainingGoldCopper,
    vendorCopper,
    ahCopper,
    vendorCount,
    ahCount,
    totalReals,
    remainingReals,
    buyableCount,
  };
}
