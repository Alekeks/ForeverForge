import './styles.css';
import {
  CLASSES, CLASS_ORDER, RACES, SPECS, LEVEL_MILESTONES, FOREVER_SYSTEMS_GUIDE,
  getSpec, getRacesForClass,
} from './engine/gameMeta.js';
import {
  getMaxTalentPoints, talentKey, getTreePoints, getTotalPoints,
  getRecommendedAllocation, canAddTalent, canRemoveTalent,
  formatTalentDesc, analyzeTalentModifiers,
} from './engine/talentEngine.js';
import {
  GEAR_SLOTS, QUALITY_META, CRAFTING_PROFESSIONS, getConvenienceMeta, formatSourceLine,
  generateGearPlan, computeStatOverview, buildAcquisitionRoadmap, recommendProfessions,
} from './engine/gearEngine.js';
import { getEnchantingTierLabel } from './engine/enchantEngine.js';
import {
  CLASS_ICONS, RACE_ICONS, FACTION_ICONS, SPEC_ICONS, EMPTY_SLOT_ICONS,
  wowIconUrl, fallbackIconUri, renderWowIcon,
} from './ui/wowIcons.js';
import {
  UMBRAL_HOME, AH_REGIONS, AH_RULESETS, getMarketLabel,
  formatCopperHtml, formatScanAge, getCachedHousePrices,
  fetchFactionAhPrices, getItemPricing, computeEquippedCostSummary,
} from './engine/priceEngine.js';
import {
  defaultUpdaterState, formatBytes, fetchUpdaterStatus,
  triggerUpdateCheck, triggerUpdateInstall, saveUpdaterConfig,
} from './engine/updaterClient.js';

// ============================================================================
// Application State
// ============================================================================
const state = {
  items: [],
  talents: {},
  sets: {},
  loaded: false,

  step: 1, // 1 = Character Forge, 2 = Talent Architect, 3 = Gear Path & Stat Foundry
  classId: 'paladin',
  specId: 'retribution',
  raceId: 'undead',
  level: 60,

  talentAlloc: {},
  talentsCustomized: false,

  convenienceBias: 0.35,
  includeDungeons: true,
  includeRaids: true,
  includePvp: false,
  // Enabled crafting professions for BoP & profession-required gear (no 2-profession cap!)
  enabledProfessions: new Set(),
  // Enchanting skill slider (1–300 when Enchanting is selected; auto 300 at Lv 60 even if unselected!)
  enchantingLevel: 300,
  enchantingLevelCustomized: false,
  enchantOverrides: {},

  // Faction Auction House tracker (defaults to US PvE, auto-synced to character faction)
  ahRegion: 'us',
  ahRuleset: 'normal',
  ahBundled: null,
  ahEntry: null,
  ahLoading: false,

  // Desktop self-updater state
  updater: defaultUpdaterState(),
  updaterModalOpen: false,
  updaterBannerDismissed: false,
  updaterBusy: false,
  updaterError: '',

  gearPlan: null,
  lastStats: null,
  equipped: {},
  inspectedSlot: null,
  foundryTab: 'slots', // 'slots' | 'roadmap' | 'guide'
  ownedItems: new Set(),
};

// Map item ID -> item record for fast authentic GameTooltip hover lookups
const itemById = new Map();
const knownBoeIds = new Set();

// ============================================================================
// Utility Helpers
// ============================================================================
function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getLevelUnlockSummary(classId, level) {
  const budget = getMaxTalentPoints(level);
  const notes = [];
  if (level >= 10) notes.push(`${budget} talent points available`);
  else notes.push('Talents unlock at level 10');
  if (level >= 40) notes.push('Dual Spec unlocked');
  if ((classId === 'warrior' || classId === 'paladin') && level >= 40) notes.push('Plate Armor unlocked');
  if ((classId === 'hunter' || classId === 'shaman') && level >= 40) notes.push('Mail Armor unlocked');
  if (level >= 58) notes.push('Undermine Reals & Phase 1 Raids available');
  return notes.join(' · ');
}

function summarizeItemStats(it) {
  const pills = [];
  if (it.dps) pills.push(`${it.dps} DPS` + (it.spd ? ` (${it.spd}s)` : ''));
  if (it.str) pills.push(`+${it.str} Str`);
  if (it.agi) pills.push(`+${it.agi} Agi`);
  if (it.sta) pills.push(`+${it.sta} Sta`);
  if (it.int) pills.push(`+${it.int} Int`);
  if (it.spi) pills.push(`+${it.spi} Spi`);
  if (it.ap) pills.push(`+${it.ap} AP`);
  if (it.rap) pills.push(`+${it.rap} RAP`);
  if (it.fap) pills.push(`+${it.fap} Feral AP`);
  if (it.sp) pills.push(`+${it.sp} SP`);
  if (it.heal) pills.push(`+${it.heal} Heal`);
  if (it.sd && !it.sp) pills.push(`+${it.sd} Spell Dmg`);
  if (it.fsp) pills.push(`+${it.fsp} Fire`);
  if (it.frsp) pills.push(`+${it.frsp} Frost`);
  if (it.ssp) pills.push(`+${it.ssp} Shadow`);
  if (it.nsp) pills.push(`+${it.nsp} Nature`);
  if (it.asp) pills.push(`+${it.asp} Arcane`);
  if (it.hit) pills.push(`+${it.hit}% Hit`);
  if (it.crit) pills.push(`+${it.crit}% Crit`);
  if (it.exp) pills.push(`+${it.exp}% Exp`);
  if (it.haste) pills.push(`+${it.haste}% Haste`);
  if (it.def) pills.push(`+${it.def} Def`);
  if (it.dodge) pills.push(`+${it.dodge}% Dodge`);
  if (it.parry) pills.push(`+${it.parry}% Parry`);
  if (it.blk) pills.push(`+${it.blk}% Block`);
  if (it.bv) pills.push(it.slot === 'Shield' ? `${it.bv} Block` : `+${it.bv} Blk Val`);
  if (it.mp5) pills.push(`+${it.mp5} MP5`);
  if (it.arm && (it.slot === 'Shield' || pills.length < 2)) pills.push(`${it.arm} Armor`);
  return pills;
}

function computeStatDiff(candidateItem, currentItem) {
  if (!candidateItem || !currentItem || candidateItem.id === currentItem.id) return [];
  const fields = [
    ['dps', 'DPS', 1], ['str', 'Str', 0], ['agi', 'Agi', 0], ['sta', 'Sta', 0],
    ['int', 'Int', 0], ['spi', 'Spi', 0], ['ap', 'AP', 0], ['rap', 'RAP', 0],
    ['sp', 'SP', 0], ['heal', 'Heal', 0], ['sd', 'Dmg', 0],
    ['hit', '% Hit', 1], ['crit', '% Crit', 1], ['exp', '% Exp', 1],
    ['haste', '% Haste', 1], ['def', 'Def', 0], ['dodge', '% Dodge', 1],
    ['parry', '% Parry', 1], ['blk', '% Block', 1], ['bv', 'Blk Val', 0], ['mp5', 'MP5', 0],
  ];
  const diffs = [];
  for (const [k, label, dec] of fields) {
    const d = (candidateItem[k] || 0) - (currentItem[k] || 0);
    if (Math.abs(d) >= 0.05) {
      const formatted = dec ? d.toFixed(1).replace(/\.0$/, '') : Math.round(d);
      diffs.push({
        positive: d > 0,
        text: `${d > 0 ? '+' : ''}${formatted}${label.startsWith('%') ? label : ' ' + label}`,
      });
    }
  }
  return diffs.slice(0, 7);
}

function getBiasLabel(val) {
  if (val <= 0.15) return 'Pure BiS';
  if (val <= 0.45) return 'Balanced';
  if (val <= 0.75) return 'Convenient';
  return 'Solo / Easy';
}

function resetTalentsToRecommended() {
  const ct = state.talents[state.classId];
  state.talentAlloc = getRecommendedAllocation(ct, state.specId, state.level);
  state.talentsCustomized = false;
}

function syncTalentsForLevel(level) {
  const budget = getMaxTalentPoints(level);
  if (!state.talentsCustomized) {
    resetTalentsToRecommended();
  } else if (getTotalPoints(state.talentAlloc) > budget) {
    // If the user dragged level below their custom spent points, rescale cleanly to recommended
    resetTalentsToRecommended();
  }
}

function runGearGeneration(preserveOverrides = false) {
  const ct = state.talents[state.classId];
  const tmods = analyzeTalentModifiers(state.classId, state.specId, ct?.trees, state.talentAlloc);
  const plan = generateGearPlan(state.items, {
    classId: state.classId,
    specId: state.specId,
    raceId: state.raceId,
    level: state.level,
    includeDungeons: state.includeDungeons,
    includeRaids: state.includeRaids,
    includePvp: state.includePvp,
    convenienceBias: state.convenienceBias,
    enabledProfessions: state.enabledProfessions,
    enchantingLevel: state.enchantingLevel,
  }, tmods, state.sets);

  state.gearPlan = plan;
  const nextEquipped = {};
  for (const sl of GEAR_SLOTS) {
    const sp = plan.slotPlans[sl.key];
    if (preserveOverrides && state.equipped[sl.key]?.item) {
      const prevId = state.equipped[sl.key].item.id;
      const stillExists = sp?.options?.find((o) => o.item.id === prevId);
      nextEquipped[sl.key] = stillExists || sp?.selected || null;
    } else {
      nextEquipped[sl.key] = sp?.selected || null;
    }
  }
  state.equipped = nextEquipped;
}

function getCurrentFactionCode() {
  return RACES[state.raceId]?.faction === 'H' ? 'H' : 'A';
}

function getActiveMarketLabel() {
  return getMarketLabel(state.ahRegion, state.ahRuleset, getCurrentFactionCode());
}

function patchAhUiInPlace() {
  if (state.step !== 3) return;
  const marketSpan = document.getElementById('step3-market-label');
  if (marketSpan) marketSpan.textContent = getActiveMarketLabel();
  const barSlot = document.getElementById('ah-market-bar-slot');
  if (barSlot) {
    barSlot.innerHTML = renderAhMarketBar();
    bindAhMarketBarEvents();
  }
  const region = document.getElementById('foundry-live-region');
  if (region && state.gearPlan) {
    region.innerHTML = renderFoundryLiveContent();
    bindFoundryLiveEvents();
  }
}

async function syncFactionAhPrices(forceRefresh = false) {
  const factionCode = getCurrentFactionCode();
  const targetRegion = state.ahRegion;
  const targetRuleset = state.ahRuleset;

  // Instantly show cached or bundled US snapshot data while live sync runs
  const immediate = getCachedHousePrices(targetRegion, targetRuleset, factionCode, state.ahBundled);
  state.ahEntry = immediate;

  if (!forceRefresh && immediate && immediate.source === 'live') {
    state.ahLoading = false;
    patchAhUiInPlace();
    return;
  }

  state.ahLoading = true;
  patchAhUiInPlace();

  const fresh = await fetchFactionAhPrices({
    region: targetRegion,
    ruleset: targetRuleset,
    factionCode,
    knownBoeIds,
    bundledSnapshot: state.ahBundled,
    forceRefresh,
  });

  // Only apply if user is still viewing the same region/ruleset/faction
  if (
    state.ahRegion === targetRegion &&
    state.ahRuleset === targetRuleset &&
    getCurrentFactionCode() === factionCode
  ) {
    state.ahEntry = fresh;
    state.ahLoading = false;
    patchAhUiInPlace();
  }
}

function renderPriceChips(item, { compact = true, showUnlisted = false } = {}) {
  const p = getItemPricing(item, state.ahEntry);
  const chips = [];
  if (p.vendorCopper > 0) {
    chips.push(
      `<span class="price-chip price-vendor" title="Buyable from Vendor"><span class="price-tag">Vendor</span>${formatCopperHtml(p.vendorCopper, { compact })}</span>`
    );
  }
  if (p.realsCost > 0) {
    chips.push(
      `<span class="price-chip price-reals" title="Pix Xizzix in Booty Bay"><span class="price-tag">Reals</span><strong>${p.realsCost}</strong></span>`
    );
  }
  if (p.isTradeable) {
    if (p.ahMinCopper > 0) {
      chips.push(
        `<span class="price-chip price-ah" title="${esc(getActiveMarketLabel())} lowest buyout${p.ahQty ? ` (${p.ahQty} listed)` : ''} · Data by Umbral Market"><span class="price-tag">AH</span>${formatCopperHtml(p.ahMinCopper, { compact })}${p.ahQty > 0 ? `<span class="price-qty">${p.ahQty}×</span>` : ''}</span>`
      );
    } else if (p.ahMktCopper > 0) {
      chips.push(
        `<span class="price-chip price-ah" title="${esc(getActiveMarketLabel())} recent market value (0 currently listed) · Data by Umbral Market"><span class="price-tag">AH ~</span>${formatCopperHtml(p.ahMktCopper, { compact })}</span>`
      );
    } else if (showUnlisted) {
      chips.push(
        `<span class="price-chip price-unlisted" title="${esc(getActiveMarketLabel())}">AH: None listed</span>`
      );
    }
  }
  return chips.join('');
}

// ============================================================================
// Authentic In-Game WoW Floating Tooltip (Talents + Items)
// ============================================================================
let tooltipEl = null;
function ensureTooltip() {
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'floating-tooltip';
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

function positionTooltip(ev) {
  if (!tooltipEl || !tooltipEl.classList.contains('visible')) return;
  const pad = 16;
  const rect = tooltipEl.getBoundingClientRect();
  let x = ev.clientX + pad;
  let y = ev.clientY + pad;
  if (x + rect.width > window.innerWidth - 10) x = ev.clientX - rect.width - pad;
  if (y + rect.height > window.innerHeight - 10) y = window.innerHeight - rect.height - 10;
  tooltipEl.style.left = `${Math.max(10, x)}px`;
  tooltipEl.style.top = `${Math.max(10, y)}px`;
}

function hideTooltip() {
  if (tooltipEl) tooltipEl.classList.remove('visible');
}

function showTalentTooltip(ev, treeIdx, tal) {
  const tt = ensureTooltip();
  const k = talentKey(treeIdx, tal.r, tal.c);
  const rank = state.talentAlloc[k] || 0;
  const currentDesc = formatTalentDesc(tal, Math.max(1, rank));
  const nextDesc = rank > 0 && rank < tal.max ? formatTalentDesc(tal, rank + 1) : null;
  const isGold = tal.max === 1 && (tal.r === 2 || tal.r === 3 || tal.r === 4 || tal.r === 6);

  tt.innerHTML = `
    <div class="tt-wow-name" style="color:#ffffff">${esc(tal.name)}${isGold ? ' <span style="color:var(--wow-yellow)">★</span>' : ''}</div>
    <div class="tt-wow-white">Rank ${rank}/${tal.max}</div>
    <div class="tt-wow-muted" style="margin-bottom:6px">Requires ${tal.r * 5} points in tree</div>
    <div class="tt-wow-yellow">${esc(currentDesc || 'Core WoW: Forever talent.')}</div>
    ${nextDesc ? `<div class="tt-wow-green" style="margin-top:7px">Next rank (${rank + 1}/${tal.max}): ${esc(nextDesc)}</div>` : ''}
    <div class="tt-wow-muted" style="margin-top:7px">Left-click to learn · Right-click to unlearn</div>
  `;
  tt.classList.add('visible');
  positionTooltip(ev);
}

function getEquippedCountForSet(sid) {
  if (!sid) return 0;
  const mhIs2H = state.equipped?.MainHand?.item?.slot === 'Two-Hand';
  let count = 0;
  for (const [k, entry] of Object.entries(state.equipped || {})) {
    if (k === 'OffHand' && mhIs2H) continue;
    if (entry?.item?.sid === sid) count += 1;
  }
  return count;
}

function showItemTooltip(ev, item, source, effectEval = null, enchantObj = null) {
  if (!item) return;
  const tt = ensureTooltip();
  const qm = QUALITY_META[item.q] || QUALITY_META[1];
  const pricing = getItemPricing(item, state.ahEntry);
  const marketLabel = getActiveMarketLabel();

  const whiteStats = [];
  if (item.arm) whiteStats.push(`${item.arm} Armor`);
  if (item.slot === 'Shield' && item.bv) whiteStats.push(`${item.bv} Block`);
  if (item.str) whiteStats.push(`+${item.str} Strength`);
  if (item.agi) whiteStats.push(`+${item.agi} Agility`);
  if (item.sta) whiteStats.push(`+${item.sta} Stamina`);
  if (item.int) whiteStats.push(`+${item.int} Intellect`);
  if (item.spi) whiteStats.push(`+${item.spi} Spirit`);

  const greenEquips = [];
  if (item.hit) greenEquips.push(`Equip: Improves your chance to hit by ${item.hit}%.`);
  if (item.crit) greenEquips.push(`Equip: Improves your chance to get a critical strike by ${item.crit}%.`);
  if (item.exp) greenEquips.push(`Equip: Increases your Expertise by ${item.exp}%.`);
  if (item.haste) greenEquips.push(`Equip: Increases your Haste by ${item.haste}%.`);
  if (item.ap) greenEquips.push(`Equip: +${item.ap} Attack Power.`);
  if (item.rap) greenEquips.push(`Equip: +${item.rap} Ranged Attack Power.`);
  if (item.fap) greenEquips.push(`Equip: +${item.fap} Attack Power in Cat, Bear, and Dire Bear forms.`);
  if (item.sp) greenEquips.push(`Equip: Increases damage and healing done by magical spells by up to ${item.sp}.`);
  if (item.heal) greenEquips.push(`Equip: Increases healing done by spells by up to ${item.heal}${item.sd ? ` and spell damage by up to ${item.sd}` : ''}.`);
  else if (item.sd) greenEquips.push(`Equip: Increases damage done by spells by up to ${item.sd}.`);
  if (item.def) greenEquips.push(`Equip: Increased Defense +${item.def}.`);
  if (item.dodge) greenEquips.push(`Equip: Increases your chance to dodge by ${item.dodge}%.`);
  if (item.parry) greenEquips.push(`Equip: Increases your chance to parry by ${item.parry}%.`);
  if (item.blk) greenEquips.push(`Equip: Increases your chance to block with a shield by ${item.blk}%.`);
  if (item.bv && item.slot !== 'Shield') greenEquips.push(`Equip: Increases the block value of your shield by ${item.bv}.`);
  if (item.mp5) greenEquips.push(`Equip: Restores ${item.mp5} mana per 5 sec.`);

  if (item.fx) {
    const fl = item.fx.toLowerCase();
    const isSpecialFx =
      fl.includes('use:') ||
      fl.includes('chance on') ||
      fl.includes('chance when') ||
      fl.includes('when struck') ||
      fl.includes('when you block') ||
      fl.includes('when the shield blocks') ||
      fl.includes('every time you block') ||
      fl.includes('reflect') ||
      !greenEquips.length;
    if (isSpecialFx) {
      for (const part of item.fx.split('|').map((p) => p.trim()).filter(Boolean)) {
        if (!greenEquips.includes(part)) greenEquips.push(part);
      }
    }
  }

  // Active Enchant & Recipe Source Block
  let enchantBlock = '';
  if (enchantObj) {
    enchantBlock = `
      <div class="tt-wow-green" style="margin-top:4px">✦ ${esc(enchantObj.effectText)}${enchantObj.evalTag ? ` (${esc(enchantObj.evalTag)})` : ''}</div>
      <div class="tt-wow-ench-src">
        <div><strong>${esc(enchantObj.fullName)}</strong> · Enchanting ${enchantObj.skill}</div>
        <div class="tt-wow-ench-loc">${esc(enchantObj.sourceText)}</div>
      </div>
    `;
  }

  // Evaluated Combat Effect Impact (Procs, Extra Attacks, Shield Reflect, Block Procs)
  let effectBlock = '';
  if (effectEval?.tags?.length) {
    effectBlock = `
      <div class="tt-wow-eval">
        <span class="tt-wow-eval-lbl">ForeverForge Eval:</span>
        <span>${esc(effectEval.tags.join(' · '))}</span>
      </div>
    `;
  }

  // Authentic Classic WoW Item Set Section
  let setBlock = '';
  const setDef = item.sid ? state.sets[item.sid] : null;
  if (setDef) {
    const eqCount = getEquippedCountForSet(item.sid);
    setBlock = `
      <div class="tt-wow-set">
        <div class="tt-wow-set-title">${esc(setDef.name)} (${eqCount}/${setDef.pieces.length})</div>
        ${(setDef.bonuses || []).map((b) => {
          const isAct = eqCount >= b.c;
          return `<div class="${isAct ? 'tt-wow-green' : 'tt-wow-muted'}">(${b.c}) Set: ${esc(b.desc)}</div>`;
        }).join('')}
      </div>
    `;
  }

  let priceBlock = '';
  if (pricing.hasAnyPrice || pricing.isTradeable) {
    const rows = [];
    if (pricing.vendorCopper > 0) {
      rows.push(`<div class="tt-price-row"><span>Vendor Price:</span>${formatCopperHtml(pricing.vendorCopper)}</div>`);
    }
    if (pricing.realsCost > 0) {
      rows.push(`<div class="tt-price-row"><span>Vendor Cost:</span><span class="tt-wow-yellow">${pricing.realsCost} Tarnished Undermine Reals</span></div>`);
    }
    if (pricing.isTradeable) {
      if (pricing.ahMinCopper > 0) {
        rows.push(`<div class="tt-price-row"><span>AH (${esc(marketLabel)}):</span>${formatCopperHtml(pricing.ahMinCopper)}</div>`);
        if (pricing.ahMktCopper > 0) {
          rows.push(`<div class="tt-price-row tt-price-sub"><span>Market Value (${pricing.ahQty} listed):</span>${formatCopperHtml(pricing.ahMktCopper)}</div>`);
        }
      } else if (pricing.ahMktCopper > 0) {
        rows.push(`<div class="tt-price-row"><span>AH Market (${esc(marketLabel)}):</span>${formatCopperHtml(pricing.ahMktCopper)}</div>`);
        rows.push(`<div class="tt-wow-muted">0 currently listed on AH</div>`);
      } else {
        rows.push(`<div class="tt-price-row tt-price-sub"><span>AH (${esc(marketLabel)}):</span><span>No current listings</span></div>`);
      }
      rows.push(`<div class="tt-price-credit">Data by Umbral Market</div>`);
    }
    priceBlock = `<div class="tt-wow-prices">${rows.join('')}</div>`;
  }

  tt.innerHTML = `
    <div class="tt-wow-name" style="color:${qm.color}">${esc(item.name)}</div>
    <div class="tt-wow-ilvl">Item Level ${item.ilvl}</div>
    <div class="tt-wow-bind">${item.bop ? 'Binds when picked up' : 'Binds when equipped'}</div>
    ${item.uniq ? '<div class="tt-wow-bind">Unique</div>' : ''}
    <div class="tt-wow-split">
      <span>${esc(item.slot)}</span>
      <span>${esc(item.sub)}</span>
    </div>
    ${item.dps ? `
      <div class="tt-wow-split">
        <span>(${item.dps} damage per second)</span>
        <span>${item.spd ? `Speed ${Number(item.spd).toFixed(2)}` : ''}</span>
      </div>
    ` : ''}
    ${whiteStats.map((l) => `<div class="tt-wow-white">${esc(l)}</div>`).join('')}
    ${item.req ? `<div class="tt-wow-white" style="margin-top:3px">Requires Level ${item.req}</div>` : ''}
    ${item.rp ? `<div class="tt-wow-white">Requires ${esc(item.rp)}</div>` : ''}
    ${greenEquips.map((l) => `<div class="tt-wow-green">${esc(l)}</div>`).join('')}
    ${enchantBlock}
    ${effectBlock}
    ${setBlock}
    ${source ? `<div class="tt-wow-src">${esc(formatSourceLine(source))}</div>` : ''}
    ${priceBlock}
  `;
  tt.classList.add('visible');
  positionTooltip(ev);
}

// ============================================================================
// Desktop Auto-Updater UI (Topbar Pill, Banner, & Update Manager Modal)
// ============================================================================
let updaterPollTimer = null;

function stopUpdaterPolling() {
  if (updaterPollTimer) {
    clearTimeout(updaterPollTimer);
    updaterPollTimer = null;
  }
}

function scheduleUpdaterPoll(delayMs = 300) {
  stopUpdaterPolling();
  updaterPollTimer = setTimeout(async () => {
    updaterPollTimer = null;
    const st = await fetchUpdaterStatus();
    state.updater = st;
    patchUpdaterUiInPlace();
    if (st.desktopMode && (st.progress?.active || st.check?.status === 'checking' || st.progress?.phase === 'restarting')) {
      scheduleUpdaterPoll(st.progress?.active ? 250 : 600);
    }
  }, delayMs);
}

async function initDesktopUpdater() {
  const st = await fetchUpdaterStatus();
  state.updater = st;
  patchUpdaterUiInPlace();
  if (!st.desktopMode) return;
  // Wait briefly for main.go's background startup check to settle (or trigger if idle & autoCheck on)
  if (st.check?.status === 'checking' || st.progress?.active) {
    scheduleUpdaterPoll(500);
  } else if (st.autoCheck && st.check?.status === 'idle') {
    scheduleUpdaterPoll(1100);
  }
}

function patchUpdaterUiInPlace() {
  const pillSlot = document.getElementById('updater-pill-slot');
  if (pillSlot) pillSlot.innerHTML = renderUpdaterPill();
  const bannerSlot = document.getElementById('updater-banner-slot');
  if (bannerSlot) bannerSlot.innerHTML = renderUpdaterBanner();
  const modalSlot = document.getElementById('updater-modal-slot');
  if (modalSlot) modalSlot.innerHTML = renderUpdaterModal();
  bindUpdaterEvents();
}

function renderUpdaterPill() {
  const u = state.updater;
  const chk = u.check || {};
  const prog = u.progress || {};
  const ver = u.currentVersion || 'v1.3.0';

  if (prog.active || prog.phase === 'restarting') {
    const label = prog.phase === 'downloading'
      ? `Updating ${prog.percent || 0}%`
      : prog.phase === 'verifying'
        ? 'Verifying…'
        : prog.phase === 'restarting'
          ? 'Restarting…'
          : 'Installing…';
    return `
      <button type="button" class="ver-pill updating" id="btn-open-updater" title="View update progress">
        <span class="ver-dot"></span>
        <span>${label}</span>
      </button>
    `;
  }
  if (chk.status === 'update_available' && chk.latestVersion) {
    return `
      <button type="button" class="ver-pill has-update" id="btn-open-updater" title="New version ${esc(chk.latestVersion)} available — click to install">
        <span class="ver-dot"></span>
        <span>⬆ Update ${esc(chk.latestVersion)}</span>
      </button>
    `;
  }
  if (chk.status === 'checking' || state.updaterBusy) {
    return `
      <button type="button" class="ver-pill checking" id="btn-open-updater" title="Checking GitHub Releases for updates…">
        <span class="ver-dot"></span>
        <span>${esc(ver)} · Checking…</span>
      </button>
    `;
  }
  if (u.desktopMode && (chk.status === 'auth_required' || chk.status === 'auth_invalid')) {
    return `
      <button type="button" class="ver-pill needs-auth" id="btn-open-updater" title="Private GitHub repo — click to enable automatic one-click updates">
        <span class="ver-dot"></span>
        <span>${esc(ver)} · Updates</span>
      </button>
    `;
  }
  const okCls = chk.status === 'up_to_date' ? 'up-to-date' : '';
  return `
    <button type="button" class="ver-pill ${okCls}" id="btn-open-updater" title="${u.desktopMode ? 'Check for ForeverForge updates' : 'ForeverForge version & desktop updater info'}">
      <span class="ver-dot"></span>
      <span>${esc(ver)}</span>
    </button>
  `;
}

function renderUpdaterBanner() {
  const u = state.updater;
  if (!u.desktopMode) return '';
  const chk = u.check || {};
  const prog = u.progress || {};

  if (prog.active || prog.phase === 'restarting') {
    const dlStr = prog.totalBytes > 0
      ? `${formatBytes(prog.downloadedBytes)} / ${formatBytes(prog.totalBytes)} (${prog.percent}%)`
      : `${prog.percent || 0}%`;
    return `
      <div class="update-banner installing">
        <div class="update-banner-left">
          <span class="update-badge">UPDATING</span>
          <strong>${esc(prog.message || 'Installing ForeverForge update…')}</strong>
          ${prog.phase === 'downloading' ? `<span class="update-meta">${esc(dlStr)}</span>` : ''}
        </div>
        <div class="update-progress-track">
          <div class="update-progress-fill" style="width:${Math.max(4, prog.percent || 0)}%"></div>
        </div>
      </div>
    `;
  }

  if (chk.status === 'update_available' && !state.updaterBannerDismissed) {
    const sizeTxt = chk.assetSize ? ` (${formatBytes(chk.assetSize)})` : '';
    return `
      <div class="update-banner">
        <div class="update-banner-left">
          <span class="update-badge">NEW VERSION</span>
          <span><strong>ForeverForge ${esc(chk.latestVersion)}</strong> is available${esc(sizeTxt)} — you are on ${esc(u.currentVersion)}.</span>
        </div>
        <div class="update-banner-actions">
          <button type="button" class="btn btn-primary btn-xs" id="btn-banner-install">Download &amp; Install</button>
          <button type="button" class="btn btn-secondary btn-xs" id="btn-banner-details">Details</button>
          <button type="button" class="update-dismiss-btn" id="btn-banner-dismiss" title="Dismiss banner">✕</button>
        </div>
      </div>
    `;
  }

  return '';
}

function renderUpdaterModal() {
  if (!state.updaterModalOpen) return '';
  const u = state.updater;
  const chk = u.check || {};
  const prog = u.progress || {};
  const needsAuth = chk.status === 'auth_required' || chk.status === 'auth_invalid';

  const tokenSourceLabel = u.tokenSource === 'saved'
    ? 'Saved token (local config)'
    : u.tokenSource === 'gh-cli'
      ? 'Auto-detected via GitHub CLI (gh)'
      : u.tokenSource === 'env'
        ? 'Environment variable'
        : 'None (public access only)';

  let statusChip = `<span class="upd-status-chip">Ready</span>`;
  if (prog.active || prog.phase === 'restarting') {
    statusChip = `<span class="upd-status-chip installing">${esc(prog.phase)}</span>`;
  } else if (chk.status === 'update_available') {
    statusChip = `<span class="upd-status-chip avail">Update Available</span>`;
  } else if (chk.status === 'up_to_date') {
    statusChip = `<span class="upd-status-chip ok">✓ Up to Date</span>`;
  } else if (chk.status === 'checking' || state.updaterBusy) {
    statusChip = `<span class="upd-status-chip checking">Checking…</span>`;
  } else if (needsAuth) {
    statusChip = `<span class="upd-status-chip warn">Private Repo Auth Needed</span>`;
  } else if (chk.status === 'error') {
    statusChip = `<span class="upd-status-chip err">Check Failed</span>`;
  }

  return `
    <div class="modal-backdrop" id="updater-modal-backdrop">
      <div class="modal-panel" role="dialog" aria-label="ForeverForge Software Updates">
        <div class="modal-head">
          <div>
            <h2>ForeverForge Updates</h2>
            <div style="font-size:12px;color:var(--text-secondary)">Repository: <a href="${esc(u.repoUrl)}" target="_blank" rel="noopener">${esc(u.repo)} ↗</a></div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-close-updater">Close ✕</button>
        </div>

        <div class="modal-body">
          <div class="upd-version-row">
            <div class="upd-ver-box">
              <div class="upd-ver-lbl">Installed Version</div>
              <div class="upd-ver-val">${esc(u.currentVersion)}</div>
            </div>
            <div class="upd-ver-box">
              <div class="upd-ver-lbl">Latest Release</div>
              <div class="upd-ver-val">${esc(chk.latestVersion || (u.desktopMode ? '—' : u.currentVersion))}</div>
            </div>
            <div class="upd-ver-box">
              <div class="upd-ver-lbl">Status</div>
              <div style="margin-top:3px">${statusChip}</div>
            </div>
          </div>

          ${!u.desktopMode ? `
            <div class="upd-notice">
              <strong>Browser / Preview Mode:</strong> Automatic one-click downloading and self-replacing runs inside the Windows <code>ForeverForge.exe</code> desktop application. Download the latest release from GitHub to enable in-app auto-updates.
            </div>
          ` : `
            ${chk.message ? `<div class="upd-message ${needsAuth ? 'warn' : chk.status === 'error' ? 'err' : ''}">${esc(chk.message)}</div>` : ''}
            ${state.updaterError ? `<div class="upd-message err">${esc(state.updaterError)}</div>` : ''}
            ${prog.phase === 'error' && prog.message ? `<div class="upd-message err">${esc(prog.message)}</div>` : ''}

            ${(prog.active || prog.phase === 'restarting') ? `
              <div class="upd-progress-card">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px">
                  <strong>${esc(prog.message || 'Updating…')}</strong>
                  <span style="font-family:var(--font-mono);color:var(--wow-yellow)">${prog.percent || 0}%</span>
                </div>
                <div class="update-progress-track" style="max-width:100%">
                  <div class="update-progress-fill" style="width:${Math.max(4, prog.percent || 0)}%"></div>
                </div>
                ${prog.totalBytes > 0 ? `<div style="font-size:11px;color:var(--text-muted);margin-top:5px;font-family:var(--font-mono)">${formatBytes(prog.downloadedBytes)} / ${formatBytes(prog.totalBytes)}</div>` : ''}
              </div>
            ` : ''}

            ${chk.status === 'update_available' && !prog.active ? `
              <div class="upd-release-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                  <strong style="color:var(--gold-bright)">${esc(chk.releaseName || `ForeverForge ${chk.latestVersion}`)}</strong>
                  <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">
                    ${chk.assetSize ? formatBytes(chk.assetSize) : ''}${chk.hasChecksum ? ' · SHA-256 Verified' : ''}
                  </span>
                </div>
                ${chk.releaseNotes ? `<pre class="upd-notes">${esc(chk.releaseNotes)}</pre>` : `<div style="font-size:12px;color:var(--text-secondary)">Ready to download, verify, replace <code>ForeverForge.exe</code>, and restart automatically.</div>`}
                <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
                  <button type="button" class="btn btn-primary btn-sm" id="btn-modal-install">Download, Verify &amp; Restart</button>
                  <a href="${esc(chk.releaseUrl || u.releasesUrl)}" target="_blank" rel="noopener" style="font-size:12px">View Release on GitHub ↗</a>
                </div>
              </div>
            ` : ''}

            <div class="upd-controls-row">
              <label class="toggle-check">
                <input type="checkbox" id="chk-auto-update" ${u.autoCheck ? 'checked' : ''} />
                Automatically check for updates on launch
              </label>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-modal-check" ${(state.updaterBusy || prog.active) ? 'disabled' : ''}>
                ${(state.updaterBusy || chk.status === 'checking') ? 'Checking…' : '↻ Check for Updates Now'}
              </button>
            </div>

            <details class="upd-auth-box" ${needsAuth ? 'open' : ''}>
              <summary>
                <span>Private GitHub Repository Access</span>
                <span style="font-family:var(--font-mono);font-size:11px;color:${u.hasToken ? 'var(--wow-green)' : 'var(--text-muted)'}">${esc(tokenSourceLabel)}</span>
              </summary>
              <div class="upd-auth-body">
                <p>Because <code>${esc(u.repo)}</code> is a private repository, GitHub requires read-only authentication to check and download releases automatically. You have three options:</p>
                <ol>
                  <li>Paste a Fine-Grained GitHub Token with <strong>Contents: Read</strong> access on <code>${esc(u.repo)}</code> below (saved locally only in <code>%APPDATA%\\ForeverForge\\config.json</code>), <strong>or</strong></li>
                  <li>Run <code>gh auth login</code> on your PC (ForeverForge detects it automatically), <strong>or</strong></li>
                  <li>Make <code>${esc(u.repo)}</code> public on GitHub for zero-token updates.</li>
                </ol>
                <div class="upd-token-form">
                  <input type="password" id="input-gh-token" class="upd-token-input" placeholder="github_pat_... (stored locally on this PC only)" autocomplete="off" />
                  <button type="button" class="btn btn-primary btn-sm" id="btn-save-gh-token" ${state.updaterBusy ? 'disabled' : ''}>Save &amp; Check</button>
                  ${u.tokenSource === 'saved' ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-clear-gh-token">Clear</button>` : ''}
                </div>
              </div>
            </details>
          `}

          <div class="modal-foot">
            <a href="${esc(u.releasesUrl)}" target="_blank" rel="noopener" style="font-size:12px">Open GitHub Releases ↗</a>
            <span style="font-size:11px;color:var(--text-muted)">In-place atomic upgrade · SHA-256 verified</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindUpdaterEvents() {
  const openBtn = document.getElementById('btn-open-updater');
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      state.updaterModalOpen = true;
      state.updaterError = '';
      patchUpdaterUiInPlace();
    });
  }

  const bannerDetails = document.getElementById('btn-banner-details');
  if (bannerDetails) {
    bannerDetails.addEventListener('click', () => {
      state.updaterModalOpen = true;
      state.updaterError = '';
      patchUpdaterUiInPlace();
    });
  }

  const bannerDismiss = document.getElementById('btn-banner-dismiss');
  if (bannerDismiss) {
    bannerDismiss.addEventListener('click', () => {
      state.updaterBannerDismissed = true;
      patchUpdaterUiInPlace();
    });
  }

  const startInstallHandler = async () => {
    if (state.updaterBusy) return;
    state.updaterError = '';
    try {
      const next = await triggerUpdateInstall();
      state.updater = next;
      patchUpdaterUiInPlace();
      scheduleUpdaterPoll(250);
    } catch (err) {
      state.updaterError = err?.message || 'Could not start update';
      patchUpdaterUiInPlace();
    }
  };

  const bannerInstall = document.getElementById('btn-banner-install');
  if (bannerInstall) bannerInstall.addEventListener('click', startInstallHandler);

  const modalInstall = document.getElementById('btn-modal-install');
  if (modalInstall) modalInstall.addEventListener('click', startInstallHandler);

  const closeModal = () => {
    state.updaterModalOpen = false;
    state.updaterError = '';
    patchUpdaterUiInPlace();
  };

  const closeBtn = document.getElementById('btn-close-updater');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);

  const backdrop = document.getElementById('updater-modal-backdrop');
  if (backdrop) {
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeModal();
    });
  }

  const checkBtn = document.getElementById('btn-modal-check');
  if (checkBtn) {
    checkBtn.addEventListener('click', async () => {
      state.updaterBusy = true;
      state.updaterError = '';
      state.updaterBannerDismissed = false;
      patchUpdaterUiInPlace();
      try {
        state.updater = await triggerUpdateCheck();
      } catch (err) {
        state.updaterError = err?.message || 'Update check failed';
      } finally {
        state.updaterBusy = false;
        patchUpdaterUiInPlace();
      }
    });
  }

  const autoChk = document.getElementById('chk-auto-update');
  if (autoChk) {
    autoChk.addEventListener('change', async (e) => {
      try {
        state.updater = await saveUpdaterConfig({ autoCheck: e.target.checked });
        patchUpdaterUiInPlace();
      } catch (err) {
        state.updaterError = err?.message || 'Could not save auto-check preference';
        patchUpdaterUiInPlace();
      }
    });
  }

  const saveTokBtn = document.getElementById('btn-save-gh-token');
  if (saveTokBtn) {
    saveTokBtn.addEventListener('click', async () => {
      const inp = document.getElementById('input-gh-token');
      const val = (inp?.value || '').trim();
      if (!val) {
        state.updaterError = 'Please paste a GitHub token first.';
        patchUpdaterUiInPlace();
        return;
      }
      state.updaterBusy = true;
      state.updaterError = '';
      state.updaterBannerDismissed = false;
      patchUpdaterUiInPlace();
      try {
        state.updater = await saveUpdaterConfig({ githubToken: val });
      } catch (err) {
        state.updaterError = err?.message || 'Failed to save token';
      } finally {
        state.updaterBusy = false;
        patchUpdaterUiInPlace();
      }
    });
  }

  const clearTokBtn = document.getElementById('btn-clear-gh-token');
  if (clearTokBtn) {
    clearTokBtn.addEventListener('click', async () => {
      state.updaterBusy = true;
      state.updaterError = '';
      patchUpdaterUiInPlace();
      try {
        state.updater = await saveUpdaterConfig({ clearToken: true });
      } catch (err) {
        state.updaterError = err?.message || 'Failed to clear token';
      } finally {
        state.updaterBusy = false;
        patchUpdaterUiInPlace();
      }
    });
  }
}

// ============================================================================
// Renderers
// ============================================================================
function renderTopbar() {
  const cls = CLASSES[state.classId];
  const spec = getSpec(state.classId, state.specId);
  const race = RACES[state.raceId];
  const hasGear = !!state.gearPlan;

  return `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <div class="brand-mark">FF</div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <div class="brand-title">ForeverForge</div>
              <span id="updater-pill-slot">${renderUpdaterPill()}</span>
            </div>
            <div class="brand-sub">WoW: Forever · Build 1.60.1.71427 (Dec 15 Hotfixes) · ${state.items.length.toLocaleString()} live items</div>
          </div>
        </div>

        <nav class="stepper" aria-label="Planner steps">
          <button class="step-btn ${state.step === 1 ? 'active' : 'done'}" data-nav-step="1">
            <span class="step-num">1</span>
            <span class="step-label">Character Forge</span>
          </button>
          <button class="step-btn ${state.step === 2 ? 'active' : state.step > 2 ? 'done' : ''}" data-nav-step="2">
            <span class="step-num">2</span>
            <span class="step-label">Talent Architect</span>
          </button>
          <button class="step-btn ${state.step === 3 ? 'active' : ''}" data-nav-step="3">
            <span class="step-num">3</span>
            <span class="step-label">${hasGear ? 'Character &amp; Gear' : 'Generate Gear'}</span>
          </button>
        </nav>

        <div class="char-pill-group">
          <div class="char-pill">
            ${renderWowIcon(CLASS_ICONS[state.classId], { size: 26, borderColor: cls.color, alt: cls.name, fallbackLabel: cls.name })}
            <span class="char-pill-lvl" id="topbar-char-lvl">Lv ${state.level}</span>
            <span class="char-pill-name">${esc(race.name)} <strong style="color:${cls.color}">${esc(spec.name)} ${esc(cls.name)}</strong></span>
          </div>
          <div class="global-level-ctrl" title="Drag to change character level on any screen (1–60)">
            <label class="global-level-lbl" for="global-level-slider">Level</label>
            <input id="global-level-slider" class="range-input range-compact" type="range" min="1" max="60" step="1" value="${state.level}" aria-label="Character Level" />
            <span class="global-level-val" id="global-level-val">${state.level}</span>
          </div>
        </div>
      </div>
    </header>
  `;
}

function renderStep1Forge() {
  const specs = SPECS[state.classId];
  const validRaces = getRacesForClass(state.classId);
  const allianceRaces = validRaces.filter((r) => r.faction === 'A');
  const hordeRaces = validRaces.filter((r) => r.faction === 'H');
  const selectedRace = RACES[state.raceId];
  const budget = getMaxTalentPoints(state.level);

  return `
    <div class="page-head">
      <div>
        <h1>Character Forge</h1>
        <p>Select your World of Warcraft: Forever class, specialization, race, and level. Drag the level slider smoothly to preview unlocks, armor proficiencies, and talent budgets at any level 1–60.</p>
      </div>
      <button class="btn btn-primary" id="btn-to-talents">
        Configure Talents (${budget} pts) →
      </button>
    </div>

    <div class="forge-grid">
      <div class="panel">
        <div class="panel-title">
          <span>1. Class &amp; Specialization</span>
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">9 Classes · 28 Playable Specs</span>
        </div>

        <div class="class-grid">
          ${CLASS_ORDER.map((cid) => {
            const c = CLASSES[cid];
            const armorTop = c.armor.Plate ? 'Plate (40+)' : c.armor.Mail ? 'Mail (40+)' : c.armor.Leather ? 'Leather' : 'Cloth';
            return `
              <button class="class-card ${cid === state.classId ? 'selected' : ''}" style="--cls-color:${c.color}" data-pick-class="${cid}">
                ${renderWowIcon(CLASS_ICONS[cid], { size: 38, borderColor: cid === state.classId ? c.color : '#68593c', alt: c.name, fallbackLabel: c.name })}
                <div class="class-card-body">
                  <span class="class-card-name">${esc(c.name)}</span>
                  <span class="class-card-meta">${armorTop} · ${c.resource}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="spec-list">
          ${specs.map((sp) => {
            const sIcon = SPEC_ICONS[`${state.classId}:${sp.id}`] || CLASS_ICONS[state.classId];
            return `
              <button class="spec-card ${sp.id === state.specId ? 'selected' : ''}" data-pick-spec="${sp.id}">
                <div class="spec-head-row">
                  ${renderWowIcon(sIcon, { size: 36, borderColor: sp.id === state.specId ? '#f2cf78' : '#68593c', alt: sp.name, fallbackLabel: sp.name })}
                  <div class="spec-top">
                    <span class="spec-name">${esc(sp.name)}</span>
                    <span class="role-tag">${esc(sp.role)}</span>
                  </div>
                </div>
                <div class="spec-note">${esc(sp.metaNote)}</div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>2. Race &amp; Level</span>
          <span style="display:inline-flex;align-items:center;gap:6px;font-family:var(--font-mono);font-size:11px;color:${selectedRace.faction === 'A' ? 'var(--alliance)' : 'var(--horde)'}">
            ${renderWowIcon(FACTION_ICONS[selectedRace.faction], { size: 18, borderColor: selectedRace.faction === 'A' ? '#4c8bf5' : '#e05252', alt: selectedRace.factionName, fallbackLabel: selectedRace.faction })}
            ${selectedRace.factionName}
          </span>
        </div>

        ${allianceRaces.length ? `
          <div class="faction-group">
            <div class="faction-label alliance">
              ${renderWowIcon(FACTION_ICONS.A, { size: 18, borderColor: '#4c8bf5', alt: 'Alliance', fallbackLabel: 'A' })}
              Alliance
            </div>
            <div class="race-grid">
              ${allianceRaces.map((r) => {
                const isNew = r.newCombos.includes(state.classId);
                return `
                  <button class="race-btn ${r.id === state.raceId ? 'selected' : ''}" data-pick-race="${r.id}">
                    ${renderWowIcon(RACE_ICONS[r.id], { size: 32, borderColor: r.id === state.raceId ? '#f2cf78' : '#4a628a', alt: r.name, fallbackLabel: r.name })}
                    <div class="race-btn-info">
                      <span class="race-btn-name">${esc(r.name)}</span>
                      ${r.isNewRace ? '<span class="new-badge">NEW RACE</span>' : isNew ? '<span class="new-badge">NEW COMBO</span>' : ''}
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${hordeRaces.length ? `
          <div class="faction-group">
            <div class="faction-label horde">
              ${renderWowIcon(FACTION_ICONS.H, { size: 18, borderColor: '#e05252', alt: 'Horde', fallbackLabel: 'H' })}
              Horde
            </div>
            <div class="race-grid">
              ${hordeRaces.map((r) => {
                const isNew = r.newCombos.includes(state.classId);
                return `
                  <button class="race-btn ${r.id === state.raceId ? 'selected' : ''}" data-pick-race="${r.id}">
                    ${renderWowIcon(RACE_ICONS[r.id], { size: 32, borderColor: r.id === state.raceId ? '#f2cf78' : '#8a4646', alt: r.name, fallbackLabel: r.name })}
                    <div class="race-btn-info">
                      <span class="race-btn-name">${esc(r.name)}</span>
                      ${r.isNewRace ? '<span class="new-badge">NEW RACE</span>' : isNew ? '<span class="new-badge">NEW COMBO</span>' : ''}
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="racial-box">
          <div class="racial-box-head">
            <span>${esc(selectedRace.name)} Racials (Forever Rework)</span>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">2 Passive · 2 Active</span>
          </div>
          <div class="racial-list">
            ${selectedRace.passives.map((p) => `
              <div class="racial-item"><span class="racial-kind">Passive</span><strong>${esc(p.name)}:</strong> ${esc(p.text)}</div>
            `).join('')}
            ${selectedRace.actives.map((a) => `
              <div class="racial-item"><span class="racial-kind">Active</span><strong>${esc(a.name)}:</strong> ${esc(a.text)}</div>
            `).join('')}
          </div>
        </div>

        <div class="level-card">
          <div class="level-header">
            <div>
              <div style="font-size:11.5px;color:var(--gold-bright);text-transform:uppercase;letter-spacing:0.06em;font-weight:700">Character Level (Drag Slider)</div>
              <div class="level-unlocks" id="level-unlocks-readout">${esc(getLevelUnlockSummary(state.classId, state.level))}</div>
            </div>
            <div class="level-big" id="level-big-readout">Lv ${state.level}</div>
          </div>
          <input id="level-slider" class="range-input" type="range" min="1" max="60" value="${state.level}" />
          <div class="milestone-row">
            ${LEVEL_MILESTONES.map((m) => `
              <button class="chip-btn ${state.level === m.lvl ? 'active' : ''}" data-pick-level="${m.lvl}" title="${esc(m.label)}">
                Lv ${m.lvl}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="forge-footer">
          <div style="font-size:12px;color:var(--text-secondary)">
            Next: Review &amp; customize your recommended <strong>${esc(getSpec(state.classId, state.specId).name)}</strong> talents.
          </div>
          <button class="btn btn-primary" id="btn-to-talents-bottom">
            Open Talent Architect →
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderStep2TalentsContent() {
  const cls = CLASSES[state.classId];
  const spec = getSpec(state.classId, state.specId);
  const ct = state.talents[state.classId];
  const trees = ct.trees;
  const budget = getMaxTalentPoints(state.level);
  const spent = getTotalPoints(state.talentAlloc);
  const remaining = Math.max(0, budget - spent);
  const t0 = getTreePoints(state.talentAlloc, 0);
  const t1 = getTreePoints(state.talentAlloc, 1);
  const t2 = getTreePoints(state.talentAlloc, 2);
  const tmods = analyzeTalentModifiers(state.classId, state.specId, trees, state.talentAlloc);

  // Representative icon for each tree header
  const treeHeaderIcons = SPECS[state.classId].slice(0, 3).map((s) => SPEC_ICONS[`${state.classId}:${s.id}`] || CLASS_ICONS[state.classId]);

  return `
    <div class="page-head">
      <div>
        <h1>Talent Architect — <span style="color:${cls.color}">${esc(spec.name)} ${esc(cls.name)}</span></h1>
        <p>Authentic World of Warcraft: Forever 7-row talent trees pre-filled for Level ${state.level} (${budget} pts). Hover any icon for full rank tooltips, left-click to learn, right-click or click <code style="font-family:var(--font-mono)">−</code> to unlearn.</p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-secondary" data-nav-step="1">← Back to Character</button>
        <button class="btn btn-primary" id="btn-submit-talents">Submit Talents &amp; Generate Gear →</button>
      </div>
    </div>

    <div class="talent-toolbar">
      <div class="talent-budget">
        <span class="points-pill">${spent} / ${budget} Points Spent${remaining > 0 ? ` (${remaining} left)` : ''}</span>
        <span class="split-readout">${esc(trees[0].name)} ${t0} / ${esc(trees[1].name)} ${t1} / ${esc(trees[2].name)} ${t2}</span>
        ${state.level < 10 ? `<span style="font-size:12px;color:var(--wow-yellow)">Talent points begin at Level 10 — you can submit immediately for Level ${state.level} gear.</span>` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-secondary btn-sm" id="btn-restore-talents">Restore Recommended</button>
        <button class="btn btn-secondary btn-sm" id="btn-clear-talents">Clear All</button>
      </div>
    </div>

    <div class="synergy-bar">
      <span class="synergy-label">Active Gear Synergies</span>
      ${tmods.synergies.length
        ? tmods.synergies.map((s) => `<span class="synergy-pill">${esc(s)}</span>`).join('')
        : `<span style="color:var(--text-muted)">Allocate key talents (hit, crit, weapon spec, or stat scaling) to dynamically tune gear recommendations.</span>`
      }
    </div>

    <div class="trees-grid">
      ${trees.map((tree, ti) => {
        const treePts = getTreePoints(state.talentAlloc, ti);
        const byPos = {};
        for (const tal of tree.talents) byPos[`${tal.r}-${tal.c}`] = tal;

        let matrixHtml = '';
        for (let r = 0; r < 7; r++) {
          const gate = r * 5;
          const isMilestoneRow = r === 2 || r === 3 || r === 4 || r === 6;
          const gateLabel = r === 3 ? '15★' : String(gate);
          matrixHtml += `<div class="row-gate ${treePts >= gate ? 'unlocked' : ''} ${isMilestoneRow ? 'milestone' : ''}" title="${gate} points in ${esc(tree.name)} required">${gateLabel}</div>`;
          for (let c = 0; c < 4; c++) {
            const tal = byPos[`${r}-${c}`];
            if (!tal) {
              matrixHtml += `<div class="tal-slot"></div>`;
              continue;
            }
            const k = talentKey(ti, r, c);
            const cur = state.talentAlloc[k] || 0;
            const addOk = canAddTalent(trees, state.talentAlloc, ti, tal, budget);
            const remOk = canRemoveTalent(trees, state.talentAlloc, ti, tal);
            const isGold = tal.max === 1 && (r === 2 || r === 3 || r === 4 || r === 6);
            const clsList = ['tal-node'];
            if (cur >= tal.max) clsList.push('maxed');
            else if (cur > 0) clsList.push('active');
            else if (addOk) clsList.push('avail');
            else clsList.push('locked');

            const icUrl = wowIconUrl(tal.ic, 'large');
            const fbUrl = fallbackIconUri(tal.name, cur >= tal.max ? '#ffd100' : cur > 0 ? '#1eff00' : '#9c7a35');

            matrixHtml += `
              <div class="tal-slot">
                <div class="${clsList.join(' ')}" id="tal-node-${ti}-${r}-${c}" data-tal-tree="${ti}" data-tal-r="${r}" data-tal-c="${c}">
                  <img src="${icUrl}" alt="${esc(tal.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fbUrl}'" />
                  ${isGold ? `<span class="tal-gold-star" title="Gold-Medal Talent Milestone">★</span>` : ''}
                  ${remOk ? `<button type="button" class="tal-minus" data-tal-minus="${ti}-${r}-${c}" title="Unlearn 1 rank">−</button>` : ''}
                  <span class="tal-rank">${cur}/${tal.max}</span>
                </div>
              </div>
            `;
          }
        }

        const bgStyle = tree.bg ? `background-image:url('${esc(tree.bg)}')` : '';

        return `
          <section class="tree-panel">
            <div class="tree-head">
              <div class="tree-head-left">
                ${renderWowIcon(treeHeaderIcons[ti], { size: 28, borderColor: '#c99c3e', alt: tree.name, fallbackLabel: tree.name })}
                <span class="tree-name">${esc(tree.name)}</span>
              </div>
              <span class="tree-pts">${treePts} pts</span>
            </div>
            <div class="tree-canvas" id="tree-canvas-${ti}" style="${bgStyle}">
              <svg class="tree-arrows" id="tree-arrows-${ti}"></svg>
              <div class="tree-matrix">${matrixHtml}</div>
            </div>
          </section>
        `;
      }).join('')}
    </div>

    <div class="forge-footer" style="margin-top:22px">
      <div style="font-size:12.5px;color:var(--text-secondary)">
        ★ Gold-medal 1-point milestones sit at 11, <strong>16 (new in Forever)</strong>, 21, and 31 points. Prerequisite arrows glow gold when unlocked.
      </div>
      <button class="btn btn-primary" id="btn-submit-talents-bottom">
        Submit Talents &amp; Generate Gear Path →
      </button>
    </div>
  `;
}

function renderStep2Talents() {
  return `<div id="talents-live-region">${renderStep2TalentsContent()}</div>`;
}

function drawTalentArrows() {
  const ct = state.talents[state.classId];
  if (!ct) return;
  ct.trees.forEach((tree, ti) => {
    const canvas = document.getElementById(`tree-canvas-${ti}`);
    const svg = document.getElementById(`tree-arrows-${ti}`);
    if (!canvas || !svg) return;
    const cRect = canvas.getBoundingClientRect();
    let paths = '';
    for (const tal of tree.talents) {
      if (!tal.pre) continue;
      const [pr, pc] = tal.pre;
      const fromEl = document.getElementById(`tal-node-${ti}-${pr}-${pc}`);
      const toEl = document.getElementById(`tal-node-${ti}-${tal.r}-${tal.c}`);
      if (!fromEl || !toEl) continue;
      const f = fromEl.getBoundingClientRect();
      const t = toEl.getBoundingClientRect();
      const x1 = f.left - cRect.left + f.width / 2;
      const y1 = f.top - cRect.top + f.height / 2;
      const x2 = t.left - cRect.left + t.width / 2;
      const y2 = t.top - cRect.top + t.height / 2;

      const preTal = tree.talents.find((x) => x.r === pr && x.c === pc);
      const unlocked = preTal && (state.talentAlloc[talentKey(ti, pr, pc)] || 0) >= preTal.max;
      const stroke = unlocked ? '#f2cf78' : 'rgba(180, 185, 195, 0.35)';

      if (Math.abs(x1 - x2) < 4) {
        paths += `<line x1="${x1}" y1="${y1 + 24}" x2="${x2}" y2="${y2 - 26}" stroke="${stroke}" stroke-width="3" stroke-linecap="round" />`;
      } else {
        paths += `<path d="M ${x1} ${y1} L ${x2} ${y1} L ${x2} ${y2 - 26}" fill="none" stroke="${stroke}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />`;
      }
      paths += `<polygon points="${x2 - 5},${y2 - 30} ${x2 + 5},${y2 - 30} ${x2},${y2 - 22}" fill="${stroke}" />`;
    }
    svg.innerHTML = paths;
  });
}

function renderPaperdollSlot(slotKey, size = 44) {
  const sl = GEAR_SLOTS.find((s) => s.key === slotKey);
  const entry = state.equipped[slotKey];
  const mhIs2H = state.equipped.MainHand?.item?.slot === 'Two-Hand';
  const isLocked = slotKey === 'OffHand' && mhIs2H;
  const it = !isLocked ? entry?.item : null;
  const iconName = it?.ic || EMPTY_SLOT_ICONS[slotKey] || 'inv_misc_questionmark';
  const activeCls = state.inspectedSlot === slotKey ? 'active-inspect' : '';

  return `
    <button
      type="button"
      class="paperdoll-slot-btn ${activeCls} ${!it ? 'empty' : ''}"
      ${!isLocked && it ? `data-inspect-slot="${slotKey}" data-hover-item="${it.id}" data-hover-slot="${slotKey}"` : `title="${esc(sl.label)}${isLocked ? ' (Occupied by 2H)' : ' (Empty)'}"`}
    >
      ${renderWowIcon(iconName, {
        size,
        quality: it ? it.q : 0,
        borderColor: !it ? '#3d424d' : '',
        alt: it ? it.name : sl.label,
        fallbackLabel: sl.label,
      })}
    </button>
  `;
}

function renderStatSidebar(stats, tmods) {
  const cls = CLASSES[state.classId];
  const spec = getSpec(state.classId, state.specId);
  const race = RACES[state.raceId];

  const hitPctBar = stats.hitCapTarget > 0 ? Math.min(100, Math.round((stats.hit / stats.hitCapTarget) * 100)) : 100;
  const expPctBar = stats.expCapTarget > 0 ? Math.min(100, Math.round((stats.exp / stats.expCapTarget) * 100)) : 0;
  const resClass = cls.resource === 'Rage' ? 'rage' : cls.resource === 'Energy' ? 'energy' : 'mana';
  const resVal = cls.resource === 'Mana' ? stats.mana.toLocaleString() : '100';

  const leftSlots = ['Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist'];
  const rightSlots = ['Hands', 'Waist', 'Legs', 'Feet', 'Finger1', 'Finger2', 'Trinket1', 'Trinket2'];

  return `
    <aside class="stat-sidebar">
      <div class="wow-char-frame">
        <div class="wow-char-header">
          <div class="portrait-wrap">
            ${renderWowIcon(CLASS_ICONS[state.classId], { size: 46, borderColor: cls.color, alt: cls.name, fallbackLabel: cls.name })}
            <span class="portrait-lvl">${state.level}</span>
          </div>
          <div style="min-width:0;flex:1">
            <div style="font-family:var(--font-display);font-weight:700;font-size:15px;color:${cls.color};line-height:1.2">
              ${esc(spec.name)} ${esc(cls.name)}
            </div>
            <div style="font-size:11.5px;color:var(--text-secondary);display:flex;align-items:center;gap:6px;margin-top:2px">
              ${renderWowIcon(FACTION_ICONS[race.faction], { size: 15, borderColor: race.faction === 'A' ? '#4c8bf5' : '#e05252', alt: race.factionName, fallbackLabel: race.faction })}
              <span>${esc(race.name)} · ${race.factionName}</span>
            </div>
          </div>
          ${renderWowIcon(SPEC_ICONS[`${state.classId}:${spec.id}`] || CLASS_ICONS[state.classId], { size: 32, borderColor: '#c99c3e', alt: spec.name, fallbackLabel: spec.name })}
        </div>

        <div class="wow-char-bars">
          <div class="wow-bar">
            <div class="wow-bar-fill hp"></div>
            <div class="wow-bar-text"><span>Health</span><span>${stats.hp.toLocaleString()}</span></div>
          </div>
          <div class="wow-bar">
            <div class="wow-bar-fill ${resClass}"></div>
            <div class="wow-bar-text"><span>${cls.resource}</span><span>${resVal}</span></div>
          </div>
        </div>

        <div class="paperdoll-stage">
          <div class="paperdoll-grid">
            <div class="paperdoll-col">
              ${leftSlots.map((k) => renderPaperdollSlot(k, 42)).join('')}
            </div>

            <div class="paperdoll-center">
              <div class="summary-kpis">
                <div class="kpi-box">
                  <div class="kpi-val">${stats.avgIlvl}</div>
                  <div class="kpi-lbl">Avg iLvl</div>
                </div>
                <div class="kpi-box">
                  <div class="kpi-val">${stats.avgConvenience}%</div>
                  <div class="kpi-lbl">Avg Ease</div>
                </div>
                <div class="kpi-box">
                  <div class="kpi-val">${state.gearPlan.eligibleCount.toLocaleString()}</div>
                  <div class="kpi-lbl">Pool</div>
                </div>
              </div>

              <div class="cap-list">
                ${stats.hitCapTarget > 0 ? `
                  <div>
                    <div class="cap-row-top">
                      <span>Unified Hit</span>
                      <strong>${stats.hit}% / ${stats.hitCapTarget}% ${stats.hit >= stats.hitCapTarget ? '✓' : ''}</strong>
                    </div>
                    <div class="cap-bar"><div class="cap-fill ${stats.hit >= stats.hitCapTarget ? 'capped' : ''}" style="width:${hitPctBar}%"></div></div>
                    <div class="cap-sub">Gear ${+(stats.gearHit - (stats.setHit || 0)).toFixed(2)}%${stats.setHit ? ` + Set ${stats.setHit}%` : ''} + Tal ${stats.talentHit}%${stats.racialHit ? ` + Race ${stats.racialHit}%` : ''}</div>
                  </div>
                ` : ''}

                <div>
                  <div class="cap-row-top">
                    <span>Unified Crit</span>
                    <strong>${stats.crit}%</strong>
                  </div>
                  <div class="cap-bar"><div class="cap-fill" style="width:${Math.min(100, Math.round(stats.crit * 2.5))}%"></div></div>
                  <div class="cap-sub">Gear ${+(stats.gearCrit - (stats.setCrit || 0)).toFixed(2)}%${stats.setCrit ? ` + Set ${stats.setCrit}%` : ''} + Tal ${stats.talentCrit}%${stats.racialCrit ? ` + Race ${stats.racialCrit}%` : ''} + Base</div>
                </div>

                ${stats.expCapTarget > 0 ? `
                  <div>
                    <div class="cap-row-top">
                      <span>Expertise</span>
                      <strong>${stats.exp}% / ${stats.expCapTarget}% ${stats.exp >= stats.expCapTarget ? '✓' : ''}</strong>
                    </div>
                    <div class="cap-bar"><div class="cap-fill ${stats.exp >= stats.expCapTarget ? 'capped' : ''}" style="width:${expPctBar}%"></div></div>
                  </div>
                ` : ''}
              </div>

              <div style="text-align:center;font-size:10.5px;color:var(--text-muted)">
                Hover any icon for WoW Tooltip · Click to swap
              </div>
            </div>

            <div class="paperdoll-col">
              ${rightSlots.map((k) => renderPaperdollSlot(k, 42)).join('')}
            </div>
          </div>

          <div class="paperdoll-weapons">
            <div class="paperdoll-wep-wrap">
              ${renderPaperdollSlot('MainHand', 46)}
              <span class="paperdoll-wep-lbl">Main Hand</span>
            </div>
            <div class="paperdoll-wep-wrap">
              ${renderPaperdollSlot('OffHand', 46)}
              <span class="paperdoll-wep-lbl">Off Hand</span>
            </div>
            <div class="paperdoll-wep-wrap">
              ${renderPaperdollSlot('Ranged', 46)}
              <span class="paperdoll-wep-lbl">${cls.relicType || (cls.rangedType === 'wand' ? 'Wand' : 'Ranged')}</span>
            </div>
          </div>
        </div>

        <div class="wow-char-stats-body">
          ${(() => {
            const cost = computeEquippedCostSummary(state.equipped, state.ahEntry, state.ownedItems);
            const hasRemainingDiff = state.ownedItems.size > 0 && cost.remainingGoldCopper !== cost.totalGoldCopper;
            return `
              <div class="cost-summary-box">
                <div class="cost-summary-head">
                  <span>Est. Buyable Gear Cost</span>
                  <span class="cost-market-tag">${esc(getActiveMarketLabel())}</span>
                </div>
                <div class="cost-summary-main">
                  ${cost.totalGoldCopper > 0
                    ? formatCopperHtml(cost.totalGoldCopper)
                    : `<span class="cost-zero">0g (All drops / quests)</span>`
                  }
                  ${cost.totalReals > 0 ? `<span class="price-chip price-reals"><span class="price-tag">Reals</span><strong>${cost.totalReals}</strong></span>` : ''}
                </div>
                <div class="cost-summary-sub">
                  ${cost.buyableCount > 0
                    ? `${cost.vendorCount ? `${cost.vendorCount} Vendor (${formatCopperHtml(cost.vendorCopper, { compact: true })})` : ''}${cost.vendorCount && cost.ahCount ? ' · ' : ''}${cost.ahCount ? `${cost.ahCount} AH (${formatCopperHtml(cost.ahCopper, { compact: true })})` : ''}`
                    : 'No vendor or AH buyout items in current set'
                  }
                </div>
                ${hasRemainingDiff ? `<div class="cost-summary-rem">Unowned remaining: ${formatCopperHtml(cost.remainingGoldCopper)}</div>` : ''}
              </div>
            `;
          })()}

          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--gold);margin-bottom:5px">Base Attributes</div>
          <div class="stat-grid">
            <div class="stat-line"><span>Strength</span><span>${stats.str}${stats.gearStr ? `<span class="stat-sub-gear">+${stats.gearStr}</span>` : ''}</span></div>
            <div class="stat-line"><span>Agility</span><span>${stats.agi}${stats.gearAgi ? `<span class="stat-sub-gear">+${stats.gearAgi}</span>` : ''}</span></div>
            <div class="stat-line"><span>Stamina</span><span>${stats.sta}${stats.gearSta ? `<span class="stat-sub-gear">+${stats.gearSta}</span>` : ''}</span></div>
            <div class="stat-line"><span>Intellect</span><span>${stats.int}${stats.gearInt ? `<span class="stat-sub-gear">+${stats.gearInt}</span>` : ''}</span></div>
            <div class="stat-line"><span>Spirit</span><span>${stats.spi}${stats.gearSpi ? `<span class="stat-sub-gear">+${stats.gearSpi}</span>` : ''}</span></div>
            <div class="stat-line"><span>Armor</span><span>${stats.armor.toLocaleString()}</span></div>
          </div>

          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--gold);margin:11px 0 5px">Combat &amp; Spell</div>
          <div class="stat-grid">
            ${(spec.roleKey === 'melee' || spec.roleKey === 'tank') ? `<div class="stat-line"><span>Melee AP</span><span>${stats.meleeAp}</span></div>` : ''}
            ${spec.roleKey === 'ranged' ? `<div class="stat-line"><span>Ranged AP</span><span>${stats.rangedAp}</span></div>` : ''}
            ${(spec.roleKey === 'caster' || spec.roleKey === 'healer' || stats.spellPower > 0) ? `<div class="stat-line"><span>Spell Power</span><span>+${stats.spellPower}</span></div>` : ''}
            ${(spec.roleKey === 'healer' || stats.healingPower > stats.spellPower) ? `<div class="stat-line"><span>Healing</span><span>+${stats.healingPower}</span></div>` : ''}
            ${stats.mhDps > 0 ? `<div class="stat-line"><span>MH DPS</span><span>${stats.mhDps}</span></div>` : ''}
            ${stats.ohDps > 0 ? `<div class="stat-line"><span>OH DPS</span><span>${stats.ohDps}</span></div>` : ''}
            ${stats.rDps > 0 ? `<div class="stat-line"><span>Ranged DPS</span><span>${stats.rDps}</span></div>` : ''}
            ${stats.procDps > 0.4 ? `<div class="stat-line stat-highlight" title="Estimated extra DPS from weapon chance-on-hit effects, extra-attack procs, and set procs (scaled by class cadence &amp; Windfury/Flurry)"><span>Proc DPS</span><span>+${stats.procDps}</span></div>` : ''}
            ${stats.reflectDps > 0.4 ? `<div class="stat-line stat-highlight" title="Estimated threat &amp; reflect DPS from On-Block and When-Struck shield effects (amplified by Holy Shield / Redoubt active block)"><span>Reflect DPS</span><span>+${stats.reflectDps}</span></div>` : ''}
            ${stats.haste > 0 ? `<div class="stat-line"><span>Haste</span><span>${stats.haste}%</span></div>` : ''}
            ${(spec.roleKey === 'healer' || spec.roleKey === 'caster' || stats.mp5 > 0) ? `<div class="stat-line"><span>MP5</span><span>${stats.mp5}</span></div>` : ''}
            ${spec.roleKey === 'tank' ? `
              <div class="stat-line"><span>Defense</span><span>${stats.defense}</span></div>
              <div class="stat-line"><span>Dodge</span><span>${stats.dodge}%</span></div>
              <div class="stat-line"><span>Parry</span><span>${stats.parry}%</span></div>
              <div class="stat-line"><span>Passive Block</span><span>${stats.block}%</span></div>
            ` : stats.hasShield ? `
              <div class="stat-line"><span>Passive Block</span><span>${stats.block}%</span></div>
            ` : ''}
            ${(stats.hasShield && stats.activeBlock > stats.block) ? `
              <div class="stat-line stat-highlight" title="Effective combat block rate including active talents (Holy Shield / Redoubt / Shield Block) and shield block procs"><span>Active Block</span><span>${stats.activeBlock}%</span></div>
            ` : ''}
            ${(stats.hasShield && stats.effectiveBv > 0) ? `
              <div class="stat-line stat-highlight" title="Total damage blocked per block: (Strength / 20 + Shield Block ${stats.bv}) × Shield Spec"><span>Block Value</span><span>${stats.effectiveBv}</span></div>
            ` : ''}
          </div>

          ${(() => {
            const activeEnchEntries = Object.entries(stats.enchants || {}).filter(([, v]) => v?.selected);
            if (!activeEnchEntries.length) return '';
            const modeLabel = stats.enchantMode === 'level60'
              ? 'Lv 60 Auto · 300/300'
              : `Skill ${stats.effectiveEnchantSkill}/300`;
            return `
              <div class="active-enchants-box">
                <div class="active-enchants-head">
                  <span>✦ Active Enchants (${activeEnchEntries.length})</span>
                  <span class="active-enchants-mode">${esc(modeLabel)}</span>
                </div>
                <div class="active-enchants-list">
                  ${activeEnchEntries.map(([slotKey, v]) => {
                    const slObj = GEAR_SLOTS.find((s) => s.key === slotKey);
                    return `<div class="active-ench-line"><span>${esc(slObj?.label || slotKey)}</span><strong>${esc(v.selected.name)}</strong></div>`;
                  }).join('')}
                </div>
              </div>
            `;
          })()}

          ${(() => {
            const shownSets = (stats.activeSets || []).filter((s) => s.activeCount > 0);
            if (!shownSets.length) return '';
            return `
              <div class="active-sets-box">
                <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--wow-green);margin-bottom:6px">Active Item Set Bonuses</div>
                ${shownSets.map((s) => `
                  <div class="active-set-card">
                    <div class="active-set-head">
                      <span>${esc(s.name)}</span>
                      <span class="active-set-count">${s.equippedCount}/${s.totalPieces}</span>
                    </div>
                    ${s.bonuses.filter((b) => b.active).map((b) => `
                      <div class="active-set-line">(${b.c}) Set: ${esc(b.desc)}</div>
                    `).join('')}
                  </div>
                `).join('')}
              </div>
            `;
          })()}

          ${tmods.synergies.length ? `
            <div style="margin-top:11px;padding-top:9px;border-top:1px solid var(--border-muted)">
              <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--gold);margin-bottom:5px">Active Talent Effects</div>
              <div style="display:flex;flex-wrap:wrap;gap:4px">
                ${tmods.synergies.map((s) => `<span class="stat-pill" style="color:var(--wow-yellow)">${esc(s)}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    </aside>
  `;
}

function renderSlotCards(stats) {
  const groups = ['Armor', 'Accessories', 'Weapons'];
  const mhIs2H = state.equipped.MainHand?.item?.slot === 'Two-Hand';

  return groups.map((grp) => {
    const slots = GEAR_SLOTS.filter((s) => s.group === grp);
    return `
      <section class="slot-section">
        <h2 class="slot-section-title">${grp}</h2>
        <div class="slots-grid">
          ${slots.map((sl) => {
            const sp = state.gearPlan.slotPlans[sl.key];
            const entry = state.equipped[sl.key];

            if (sl.key === 'OffHand' && mhIs2H) {
              return `
                <div class="slot-card locked-2h">
                  <div class="slot-card-top">
                    <span class="slot-label">${sl.label}</span>
                    <span class="role-tag">Occupied by 2H</span>
                  </div>
                  <div class="item-header-row">
                    ${renderWowIcon(EMPTY_SLOT_ICONS.OffHand, { size: 40, borderColor: '#3d424d', alt: 'Off Hand', fallbackLabel: 'OH' })}
                    <div style="font-size:12.5px;color:var(--text-secondary)">Main Hand is equipped with a Two-Handed weapon.</div>
                  </div>
                </div>
              `;
            }

            if (!entry?.item) {
              return `
                <div class="slot-card locked-2h">
                  <div class="slot-card-top">
                    <span class="slot-label">${sl.label}</span>
                    <span class="role-tag">No eligible item</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--text-muted)">No equippable item available at Level ${state.level} with current filters.</div>
                </div>
              `;
            }

            const it = entry.item;
            const qm = QUALITY_META[it.q] || QUALITY_META[1];
            const conv = getConvenienceMeta(entry.source.effConv);
            const pills = summarizeItemStats(it).slice(0, 5);
            const altCount = Math.max(0, (sp?.options?.length || 1) - 1);
            const priceHtml = renderPriceChips(it, { compact: true, showUnlisted: false });
            const setDef = it.sid ? state.sets[it.sid] : null;
            const setCount = setDef ? getEquippedCountForSet(it.sid) : 0;
            const setHasActive = setDef ? setDef.bonuses.some((b) => setCount >= b.c) : false;
            const effectTags = (entry.effectEval?.tags || []).slice(0, 2);
            const ench = stats?.enchants?.[sl.key]?.selected || null;

            return `
              <button class="slot-card ${state.inspectedSlot === sl.key ? 'active-inspect' : ''}" data-inspect-slot="${sl.key}" data-hover-item="${it.id}" data-hover-slot="${sl.key}">
                <div class="slot-card-top">
                  <span class="slot-label">${sl.label}</span>
                  <span class="conv-badge ${conv.cls}" title="${conv.label}">Ease ${entry.source.effConv}% · ${conv.short}</span>
                </div>
                <div class="item-header-row">
                  ${renderWowIcon(it.ic, { size: 42, quality: it.q, alt: it.name, fallbackLabel: sl.label })}
                  <div class="item-header-text">
                    <div class="item-name" style="color:${qm.color}">${esc(it.name)}</div>
                    <div class="item-meta-line">
                      <span>iLvl ${it.ilvl}</span>
                      <span>${it.req ? `Req ${it.req}` : 'No Req'}</span>
                      <span>${esc(it.sub)}</span>
                      <span>${it.bop ? 'BoP' : 'BoE'}</span>
                    </div>
                  </div>
                </div>
                <div class="item-stats-pills">
                  ${pills.map((p) => `<span class="stat-pill">${esc(p)}</span>`).join('')}
                </div>
                ${(setDef || effectTags.length) ? `
                  <div class="item-effect-row">
                    ${setDef ? `<span class="set-chip ${setHasActive ? 'active' : ''}">${esc(setDef.name)} (${setCount}/${setDef.pieces.length})</span>` : ''}
                    ${effectTags.map((t) => `<span class="effect-chip">${esc(t)}</span>`).join('')}
                  </div>
                ` : ''}
                ${ench ? `
                  <div class="slot-enchant-line" title="${esc(`${ench.fullName} (Enchanting ${ench.skill}) — ${ench.sourceText}`)}">
                    <span class="slot-enchant-name">✦ ${esc(ench.name)}</span>
                    <span class="slot-enchant-skill">Ench ${ench.skill}</span>
                  </div>
                ` : ''}
                <div class="item-src-line">${esc(formatSourceLine(entry.source))}</div>
                ${priceHtml ? `<div class="item-price-row">${priceHtml}</div>` : ''}
                <div class="slot-card-foot">
                  <span>${entry.pctOfBis}% of Slot BiS</span>
                  <span>${altCount > 0 ? `Compare ${altCount} alternate${altCount === 1 ? '' : 's'} →` : 'Inspect details →'}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }).join('');
}

function renderRoadmapView(stats) {
  const phases = buildAcquisitionRoadmap(state.equipped);
  const totalCount = phases.reduce((acc, p) => acc + p.rows.length, 0);
  const ownedCount = phases.reduce((acc, p) => acc + p.rows.filter((r) => state.ownedItems.has(r.item.id)).length, 0);
  const cost = computeEquippedCostSummary(state.equipped, state.ahEntry, state.ownedItems);

  // Collect active enchants across equipped slots for the Enchanting Formulas Checklist
  const enchantRows = [];
  for (const sl of GEAR_SLOTS) {
    const eEntry = stats?.enchants?.[sl.key]?.selected;
    if (!eEntry) continue;
    enchantRows.push({ slotLabel: sl.label, slotKey: sl.key, ench: eEntry });
  }

  return `
    <div class="panel" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div>
        <div class="panel-title" style="margin-bottom:4px;border:none;padding:0">Personal Gear Acquisition Roadmap</div>
        <div style="font-size:12.5px;color:var(--text-secondary)">Ordered from easiest guaranteed quests &amp; vendors up through dungeons, Undermine Reals, and Phase 1 raids. Check items off as you acquire them.</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        ${cost.remainingGoldCopper > 0 ? `<div class="roadmap-cost-pill"><span>Est. Buyable:</span>${formatCopperHtml(cost.remainingGoldCopper)}</div>` : ''}
        <div class="points-pill">${ownedCount} / ${totalCount} Acquired</div>
      </div>
    </div>

    ${phases.map((phase) => `
      <section class="roadmap-phase">
        <h3>
          <span>${esc(phase.title)}</span>
          <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-muted)">${phase.rows.length} item${phase.rows.length === 1 ? '' : 's'}</span>
        </h3>
        ${phase.rows.map((r) => {
          const qm = QUALITY_META[r.item.q] || QUALITY_META[1];
          const conv = getConvenienceMeta(r.source.effConv);
          const isOwned = state.ownedItems.has(r.item.id);
          const pricing = getItemPricing(r.item, state.ahEntry);
          const priceHtml = renderPriceChips(r.item, { compact: true, showUnlisted: false });
          return `
            <div class="roadmap-row ${isOwned ? 'owned' : ''}" data-hover-item="${r.item.id}" data-hover-slot="${r.slotKey}">
              <input type="checkbox" ${isOwned ? 'checked' : ''} data-toggle-owned="${r.item.id}" aria-label="Mark ${esc(r.item.name)} acquired" />
              <span class="slot-label">${esc(r.slotLabel)}</span>
              <div style="display:flex;align-items:center;gap:9px;min-width:0">
                ${renderWowIcon(r.item.ic, { size: 32, quality: r.item.q, alt: r.item.name, fallbackLabel: r.slotLabel })}
                <div style="min-width:0">
                  <a href="https://www.wowhead.com/forever/item=${r.item.id}" target="_blank" rel="noopener" style="color:${qm.color};font-weight:700">${esc(r.item.name)}</a>
                  <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono)">iLvl ${r.item.ilvl} · ${esc(r.item.sub)}${pricing.ahUrl ? ` · <a href="${pricing.ahUrl}" target="_blank" rel="noopener" style="color:var(--gold)">AH ↗</a>` : ''}</div>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px">
                <div style="color:var(--text-secondary);font-size:12px">${esc(formatSourceLine(r.source))}</div>
                ${priceHtml ? `<div class="item-price-row">${priceHtml}</div>` : ''}
              </div>
              <div style="text-align:right">
                <span class="conv-badge ${conv.cls}">Ease ${r.source.effConv}%</span>
              </div>
            </div>
          `;
        }).join('')}
      </section>
    `).join('')}

    ${enchantRows.length ? `
      <section class="roadmap-phase roadmap-enchants">
        <h3>
          <span>✦ Enchanting Formulas &amp; Recipe Sources (Skill ≤ ${stats.effectiveEnchantSkill})</span>
          <span style="font-family:var(--font-mono);font-size:12px;color:#c9a0ff">${enchantRows.length} enchanted slot${enchantRows.length === 1 ? '' : 's'}</span>
        </h3>
        ${enchantRows.map(({ slotLabel, ench }) => `
          <div class="roadmap-ench-row">
            <span class="slot-label">${esc(slotLabel)}</span>
            <div style="display:flex;align-items:center;gap:9px;min-width:0">
              ${renderWowIcon('trade_engraving', { size: 28, borderColor: '#a370f7', alt: ench.fullName, fallbackLabel: 'EN' })}
              <div style="min-width:0">
                <div style="font-weight:700;color:#d9c2ff">
                  ${ench.formulaId
                    ? `<a href="https://www.wowhead.com/forever/item=${ench.formulaId}" target="_blank" rel="noopener" style="color:#d9c2ff">${esc(ench.fullName)} ↗</a>`
                    : esc(ench.fullName)
                  }
                </div>
                <div style="font-size:11.5px;color:var(--wow-green)">${esc(ench.effectText)}${ench.evalTag ? ` · ${esc(ench.evalTag)}` : ''}</div>
              </div>
            </div>
            <div style="font-size:12px;color:var(--text-secondary)">${esc(ench.sourceText)}</div>
            <div style="text-align:right">
              <span class="ench-skill-badge">Skill ${ench.skill}</span>
            </div>
          </div>
        `).join('')}
      </section>
    ` : ''}
  `;
}

function renderSystemsGuideView() {
  return `
    <div class="guide-grid">
      ${FOREVER_SYSTEMS_GUIDE.map((g) => `
        <article class="guide-card">
          <h3>${esc(g.title)}</h3>
          <p>${esc(g.body)}</p>
        </article>
      `).join('')}
    </div>
  `;
}

function renderSlotDrawer(stats) {
  if (!state.inspectedSlot || !state.gearPlan) return '';
  const sl = GEAR_SLOTS.find((s) => s.key === state.inspectedSlot);
  const sp = state.gearPlan.slotPlans[state.inspectedSlot];
  const currentEntry = state.equipped[state.inspectedSlot];
  if (!sl || !sp) return '';
  const marketLabel = getActiveMarketLabel();
  const slotEnch = stats?.enchants?.[sl.key] || null;

  return `
    <div class="drawer-backdrop" id="drawer-backdrop">
      <div class="drawer-panel" role="dialog" aria-label="${esc(sl.label)} options">
        <div class="drawer-head">
          <div>
            <h2>${esc(sl.label)} — Alternates &amp; Paths</h2>
            <div style="font-size:12px;color:var(--text-secondary)">Compare stat power, combat procs, set bonuses, enchants, acquisition ease, and live ${esc(marketLabel)} prices. <a href="${UMBRAL_HOME}" target="_blank" rel="noopener" style="color:var(--gold)">Data by Umbral Market ↗</a></div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-close-drawer">Close ✕</button>
        </div>
        <div class="drawer-body">
          ${slotEnch ? (() => {
            const sel = slotEnch.selected;
            const modeTag = stats.enchantMode === 'level60'
              ? 'Lv 60 Full Enchants (300/300)'
              : `Your Enchanting Skill: ${stats.effectiveEnchantSkill}/300`;
            return `
              <div class="drawer-enchant-box">
                <div class="drawer-enchant-head">
                  <div style="display:flex;align-items:center;gap:8px">
                    ${renderWowIcon('trade_engraving', { size: 28, borderColor: '#a370f7', alt: sel.fullName, fallbackLabel: 'EN' })}
                    <div>
                      <div class="drawer-enchant-title">✦ ${esc(sel.fullName)}</div>
                      <div class="drawer-enchant-sub">${esc(sel.effectText)}${sel.evalTag ? ` · ${esc(sel.evalTag)}` : ''}</div>
                    </div>
                  </div>
                  <span class="ench-skill-badge" title="${esc(modeTag)}">Req Skill ${sel.skill}</span>
                </div>
                <div class="drawer-enchant-src">
                  <div><strong>Recipe Source:</strong> ${esc(sel.sourceText)}</div>
                  ${sel.formulaId ? `<a href="https://www.wowhead.com/forever/item=${sel.formulaId}" target="_blank" rel="noopener" style="font-size:11.5px;color:#c9a0ff;white-space:nowrap">Formula on Wowhead ↗</a>` : ''}
                </div>
                ${slotEnch.options.length > 1 ? `
                  <div class="drawer-enchant-alts">
                    <span class="drawer-enchant-alts-lbl">Eligible Enchants (≤ ${stats.effectiveEnchantSkill}):</span>
                    ${slotEnch.options.map((optE) => `
                      <button
                        type="button"
                        class="ench-opt-btn ${optE.id === sel.id ? 'active' : ''}"
                        data-pick-enchant-slot="${sl.key}"
                        data-pick-enchant-id="${optE.id}"
                        title="${esc(`${optE.fullName} (Skill ${optE.skill}) — ${optE.sourceText}`)}"
                      >${esc(optE.name)} <span class="ench-opt-sk">(${optE.skill})</span></button>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          })() : ''}

          ${sp.options.map((opt) => {
            const it = opt.item;
            const qm = QUALITY_META[it.q] || QUALITY_META[1];
            const conv = getConvenienceMeta(opt.source.effConv);
            const isEquipped = currentEntry?.item?.id === it.id;
            const pills = summarizeItemStats(it);
            const diffs = computeStatDiff(it, currentEntry?.item);
            const pricing = getItemPricing(it, state.ahEntry);
            const priceHtml = renderPriceChips(it, { compact: false, showUnlisted: true });
            const effectTags = opt.effectEval?.tags || [];
            const setDef = it.sid ? state.sets[it.sid] : null;
            const setCount = setDef ? getEquippedCountForSet(it.sid) : 0;

            // Detect Set Bonus activation or breakage on swap
            const setHints = [];
            if (!isEquipped) {
              if (setDef && currentEntry?.item?.sid !== it.sid) {
                const nextCount = setCount + 1;
                for (const b of setDef.bonuses || []) {
                  if (setCount < b.c && nextCount >= b.c) {
                    setHints.push({ kind: 'gain', text: `✦ Activates ${setDef.name} (${b.c}pc): ${b.desc}` });
                  }
                }
              }
              const curSid = currentEntry?.item?.sid;
              if (curSid && curSid !== it.sid && state.sets[curSid]) {
                const curDef = state.sets[curSid];
                const curCnt = getEquippedCountForSet(curSid);
                for (const b of curDef.bonuses || []) {
                  if (curCnt >= b.c && curCnt - 1 < b.c) {
                    setHints.push({ kind: 'loss', text: `⚠ Breaks ${curDef.name} (${b.c}pc): ${b.desc}` });
                  }
                }
              }
            }

            return `
              <div class="alt-card ${isEquipped ? 'is-equipped' : ''}" data-hover-item="${it.id}" data-hover-slot="${sl.key}">
                <div class="alt-top">
                  <div style="display:flex;align-items:flex-start;gap:11px;min-width:0;flex:1">
                    ${renderWowIcon(it.ic, { size: 44, quality: it.q, alt: it.name, fallbackLabel: sl.label })}
                    <div style="min-width:0;flex:1">
                      <div class="alt-badges">
                        ${isEquipped ? '<span class="alt-tag tag-equipped">Equipped</span>' : ''}
                        ${(opt.badges || []).map((b) => `<span class="alt-tag ${b.startsWith('Set Bonus') ? 'tag-set' : ''}">${esc(b)}</span>`).join('')}
                        ${setDef ? `<span class="alt-tag tag-set">${esc(setDef.name)} (${setCount}/${setDef.pieces.length})</span>` : ''}
                      </div>
                      <div class="item-name" style="color:${qm.color};font-size:15px">${esc(it.name)}</div>
                      <div class="item-meta-line">
                        <span>iLvl ${it.ilvl}</span>
                        <span>${it.req ? `Req Lv ${it.req}` : 'No Req Lvl'}</span>
                        <span>${esc(it.sub)}</span>
                        <span>${it.bop ? 'Binds on Pickup' : 'Binds on Equip (AH)'}</span>
                      </div>
                    </div>
                  </div>
                  <span class="conv-badge ${conv.cls}">Ease ${opt.source.effConv}%</span>
                </div>

                <div class="alt-metrics">
                  <span style="color:var(--wow-yellow)"><strong>${opt.pctOfBis}%</strong> of Slot BiS</span>
                  <span style="color:var(--text-muted)">·</span>
                  <span style="color:var(--text-secondary)">${conv.label}</span>
                </div>

                <div class="item-stats-pills">
                  ${pills.map((p) => `<span class="stat-pill">${esc(p)}</span>`).join('')}
                </div>

                ${effectTags.length ? `
                  <div class="item-effect-row" style="margin-top:6px">
                    ${effectTags.map((t) => `<span class="effect-chip">${esc(t)}</span>`).join('')}
                  </div>
                ` : ''}

                ${setHints.length ? `
                  <div class="alt-set-hints">
                    ${setHints.map((h) => `<div class="alt-set-hint ${h.kind}">${esc(h.text)}</div>`).join('')}
                  </div>
                ` : ''}

                ${it.fx ? `<div class="alt-fx">${esc(it.fx)}</div>` : ''}

                ${diffs.length ? `
                  <div class="alt-diff">
                    <span style="color:var(--text-muted)">vs Equipped:</span>
                    ${diffs.map((d) => `<span class="${d.positive ? 'diff-pos' : 'diff-neg'}">${esc(d.text)}</span>`).join('')}
                  </div>
                ` : ''}

                ${priceHtml ? `
                  <div class="alt-price-strip">
                    <div class="item-price-row">${priceHtml}</div>
                    ${pricing.isTradeable && pricing.ahMinCopper > 0 && pricing.ahMktCopper > 0
                      ? `<div class="alt-price-mkt">Market Avg: ${formatCopperHtml(pricing.ahMktCopper)} · ${pricing.ahQty} listed on ${esc(marketLabel)}</div>`
                      : ''
                    }
                  </div>
                ` : ''}

                <div class="alt-sources">
                  <div><strong>Best Path:</strong> ${esc(formatSourceLine(opt.source))}</div>
                  ${(it.src || []).filter((s) => s.n !== opt.source.n && (s.f === 'B' || s.f === RACES[state.raceId].faction)).slice(0, 2).map((s) => `
                    <div style="font-size:11.5px;color:var(--text-muted)">Also via: ${esc(formatSourceLine(s))}</div>
                  `).join('')}
                </div>

                <div class="alt-actions">
                  <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
                    ${it.id < 900000
                      ? `<a href="https://www.wowhead.com/forever/item=${it.id}" target="_blank" rel="noopener" style="font-size:12px">Wowhead Forever ↗</a>`
                      : `<span style="font-size:11.5px;color:var(--text-muted)">WoW: Forever Phase 1 Raid Drop</span>`
                    }
                    ${pricing.ahUrl
                      ? `<a href="${pricing.ahUrl}" target="_blank" rel="noopener" style="font-size:12px;color:var(--gold-bright)">Umbral Market AH ↗</a>`
                      : ''
                    }
                  </div>
                  ${isEquipped
                    ? `<span style="font-size:12px;color:var(--wow-green);font-weight:600">✓ Equipped in Plan</span>`
                    : `<button class="btn btn-primary btn-sm" data-equip-slot="${sl.key}" data-equip-id="${it.id}">Equip This Option</button>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderAhMarketBar() {
  const race = RACES[state.raceId];
  const fCode = getCurrentFactionCode();
  const entry = state.ahEntry;
  const ageStr = entry?.scanned ? formatScanAge(entry.scanned) : '';

  let statusHtml = '';
  if (state.ahLoading) {
    statusHtml = `<span class="ah-status-pill syncing"><span class="ah-dot"></span>Syncing ${esc(getActiveMarketLabel())}…</span>`;
  } else if (entry?.source === 'live') {
    statusHtml = `<span class="ah-status-pill live" title="Live hourly scan from Umbral Market"><span class="ah-dot"></span>Live · ${entry.itemCount.toLocaleString()} items${ageStr ? ` · ${esc(ageStr)}` : ''}</span>`;
  } else if (entry?.source === 'snapshot') {
    statusHtml = `<span class="ah-status-pill snap" title="Bundled US PvE Auction House snapshot"><span class="ah-dot"></span>US Snapshot · ${entry.itemCount.toLocaleString()} items</span>`;
  } else {
    statusHtml = `<span class="ah-status-pill offline"><span class="ah-dot"></span>AH Offline</span>`;
  }

  return `
    <div class="ah-market-bar">
      <div class="ah-market-left">
        <div class="ah-faction-badge ${fCode === 'A' ? 'alliance' : 'horde'}" title="Automatically tracks your character's faction Auction House">
          ${renderWowIcon(FACTION_ICONS[fCode], { size: 18, borderColor: fCode === 'A' ? '#4c8bf5' : '#e05252', alt: race.factionName, fallbackLabel: fCode })}
          <span><strong>${race.factionName} AH</strong></span>
        </div>

        <div class="ah-seg-group" role="group" aria-label="Auction House Region">
          ${AH_REGIONS.map((reg) => `
            <button type="button" class="ah-seg-btn ${state.ahRegion === reg.id ? 'active' : ''}" data-ah-region="${reg.id}">${reg.label}</button>
          `).join('')}
        </div>

        <select id="ah-ruleset-select" class="ah-select" aria-label="Server Type">
          ${AH_RULESETS.map((rs) => `
            <option value="${rs.id}" ${state.ahRuleset === rs.id ? 'selected' : ''}>${rs.label} Realms</option>
          `).join('')}
        </select>

        ${statusHtml}
      </div>

      <div class="ah-market-right">
        <button type="button" class="btn btn-secondary btn-xs" id="btn-refresh-ah" ${state.ahLoading ? 'disabled' : ''}>
          ${state.ahLoading ? 'Refreshing…' : '↻ Refresh AH'}
        </button>
        <a class="umbral-credit" href="${UMBRAL_HOME}" target="_blank" rel="noopener">
          Data by Umbral Market ↗
        </a>
      </div>
    </div>
  `;
}

function renderFoundryLiveContent() {
  const ct = state.talents[state.classId];
  const tmods = analyzeTalentModifiers(state.classId, state.specId, ct?.trees, state.talentAlloc);
  const stats = computeStatOverview(state.equipped, {
    classId: state.classId,
    specId: state.specId,
    raceId: state.raceId,
    level: state.level,
    enabledProfessions: state.enabledProfessions,
    enchantingLevel: state.enchantingLevel,
    enchantOverrides: state.enchantOverrides,
  }, tmods, state.sets);
  state.lastStats = stats;

  return `
    <div class="foundry-layout">
      ${renderStatSidebar(stats, tmods)}
      <main>
        ${state.foundryTab === 'slots' ? renderSlotCards(stats) : state.foundryTab === 'roadmap' ? renderRoadmapView(stats) : renderSystemsGuideView()}
      </main>
    </div>
    ${renderSlotDrawer(stats)}
  `;
}

function renderProfessionFilterBar() {
  const activeCount = state.enabledProfessions.size;
  const totalCount = CRAFTING_PROFESSIONS.length;
  const rec = recommendProfessions(state.items, {
    classId: state.classId,
    specId: state.specId,
    raceId: state.raceId,
    level: state.level,
    includeDungeons: state.includeDungeons,
    includeRaids: state.includeRaids,
    includePvp: state.includePvp,
  }, state.talents);

  const hasExactTop2 =
    rec.gold && rec.silver &&
    state.enabledProfessions.size === 2 &&
    state.enabledProfessions.has(rec.gold) &&
    state.enabledProfessions.has(rec.silver);

  const hasEnchanting = state.enabledProfessions.has('Enchanting');
  const enchMilestones = [75, 150, 225, 300];

  return `
    <div class="prof-filter-bar">
      <div class="prof-filter-head">
        <div class="prof-filter-title">
          <strong>Professions</strong>
          <span class="prof-filter-hint">BoP &amp; profession-required gear · toggle any (no 2-prof limit)</span>
          ${rec.gold && rec.silver ? `
            <span class="prof-rec-legend" title="Evaluated for your spec from Level ${state.level} through Level 60">
              <span class="prof-star gold">★</span> ${esc(rec.gold)}
              <span class="prof-rec-sep">·</span>
              <span class="prof-star silver">★</span> ${esc(rec.silver)}
              <span class="prof-rec-scope">(Lv ${state.level}→60)</span>
            </span>
          ` : ''}
        </div>
        <div class="prof-filter-actions">
          <span class="prof-count-pill">${activeCount} / ${totalCount}</span>
          ${rec.gold && rec.silver ? `
            <button type="button" class="btn btn-secondary btn-xs" id="btn-prof-top2" ${hasExactTop2 ? 'disabled' : ''} title="Select your #1 Gold (${esc(rec.gold)}) and #2 Silver (${esc(rec.silver)}) recommended professions">Top 2 ★</button>
          ` : ''}
          <button type="button" class="btn btn-secondary btn-xs" id="btn-prof-all" ${activeCount === totalCount ? 'disabled' : ''}>All</button>
          <button type="button" class="btn btn-secondary btn-xs" id="btn-prof-none" ${activeCount === 0 ? 'disabled' : ''}>None</button>
        </div>
      </div>
      <div class="prof-chip-list">
        ${CRAFTING_PROFESSIONS.map((p) => {
          const active = state.enabledProfessions.has(p.id);
          const info = rec.byId[p.id];
          const star = info?.star || null; // 'gold' | 'silver' | null
          const starHtml = star === 'gold'
            ? `<span class="prof-star gold" title="#1 Most Recommended Profession (to Lv 60)" aria-label="Gold Star: Most Recommended">★</span>`
            : star === 'silver'
              ? `<span class="prof-star silver" title="#2 Runner-Up Profession (to Lv 60)" aria-label="Silver Star: Second Most Recommended">★</span>`
              : '';
          const toggleHint = active
            ? `Currently ON (showing ${p.label} BoP & required gear). Click to hide.`
            : `Currently OFF (hiding ${p.label} BoP & required gear). Click to include.`;
          const tooltipText = info?.reason ? `${info.reason}\n${toggleHint}` : toggleHint;

          return `
            <button
              type="button"
              class="prof-chip ${active ? 'active' : ''} ${star ? `prof-rec-${star}` : ''}"
              data-toggle-prof="${p.id}"
              ${star ? `data-prof-star="${star}"` : ''}
              aria-pressed="${active ? 'true' : 'false'}"
              title="${esc(tooltipText)}"
            >
              ${renderWowIcon(p.icon, { size: 18, borderColor: active ? '#f2cf78' : star === 'gold' ? '#d4a64a' : star === 'silver' ? '#9ba8bc' : '#4a5060', alt: p.label, fallbackLabel: p.label })}
              <span>${esc(p.label)}</span>
              ${starHtml}
              <span class="prof-check">${active ? '✓' : '+'}</span>
            </button>
          `;
        }).join('')}
      </div>
      ${hasEnchanting ? `
        <div class="enchant-skill-row" id="enchant-skill-row">
          <div class="enchant-skill-left">
            ${renderWowIcon('trade_engraving', { size: 20, borderColor: '#a370f7', alt: 'Enchanting', fallbackLabel: 'EN' })}
            <label for="enchanting-level-slider" class="enchant-skill-lbl">Enchanting Skill</label>
            <span class="ench-tier-pill" id="ench-tier-readout">${esc(getEnchantingTierLabel(state.enchantingLevel))}</span>
          </div>
          <div class="enchant-skill-slider-wrap">
            <input
              id="enchanting-level-slider"
              class="range-input range-ench"
              type="range"
              min="1"
              max="300"
              step="1"
              value="${state.enchantingLevel}"
              aria-label="Enchanting Skill Level"
            />
            <span class="ench-level-readout" id="ench-level-readout">${state.enchantingLevel} / 300</span>
          </div>
          <div class="enchant-skill-milestones" role="group" aria-label="Enchanting Skill Milestones">
            ${enchMilestones.map((m) => `
              <button
                type="button"
                class="ench-mile-btn ${state.enchantingLevel === m ? 'active' : ''}"
                data-pick-ench-lvl="${m}"
                title="Set Enchanting skill to ${m} (${getEnchantingTierLabel(m)})"
              >${m}</button>
            `).join('')}
          </div>
        </div>
      ` : state.level >= 60 ? `
        <div class="enchant-auto60-bar" id="enchant-auto60-bar">
          ${renderWowIcon('trade_engraving', { size: 18, borderColor: '#a370f7', alt: 'Enchanting', fallbackLabel: 'EN' })}
          <span><strong>✦ Level 60 Endgame Enchants Active (300/300)</strong> — Full Artisan enchants &amp; recipe sources are included automatically at Level 60. Select <em>Enchanting</em> above to cap to a lower skill level.</span>
        </div>
      ` : ''}
    </div>
  `;
}

function renderStep3Foundry() {
  if (!state.gearPlan) runGearGeneration(false);
  const cls = CLASSES[state.classId];
  const spec = getSpec(state.classId, state.specId);
  const race = RACES[state.raceId];

  return `
    <div class="page-head">
      <div>
        <h1>Character &amp; Gear Path — <span id="step3-title-lvl">Lv ${state.level}</span> ${esc(race.name)} <span style="color:${cls.color}">${esc(spec.name)} ${esc(cls.name)}</span></h1>
        <p>Evaluated <strong id="step3-eligible-count">${state.gearPlan.eligibleCount.toLocaleString()}</strong> equippable, ${race.factionName}-accessible items obtainable at <span id="step3-sub-lvl">Level ${state.level}</span>. Tracking set bonuses, weapon procs, shield block/reflect, and <strong id="step3-market-label">${esc(getActiveMarketLabel())}</strong> Auction House prices.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-secondary btn-sm" data-nav-step="2">← Edit Talents</button>
        <button class="btn btn-secondary btn-sm" data-nav-step="1">Change Character</button>
      </div>
    </div>

    <div class="gear-controls">
      <div class="control-group">
        <div class="bias-wrap">
          <label for="bias-slider">Priority:</label>
          <input id="bias-slider" class="range-input" type="range" min="0" max="1" step="0.02" value="${state.convenienceBias}" />
          <span class="bias-tag" id="bias-tag-readout">${getBiasLabel(state.convenienceBias)}</span>
        </div>

        <label class="toggle-check">
          <input type="checkbox" id="chk-dungeons" ${state.includeDungeons ? 'checked' : ''} />
          5-Man Dungeons &amp; Reals
        </label>

        <label class="toggle-check" id="chk-raids-label" style="${state.level < 58 ? 'opacity:0.45' : ''}" title="${state.level < 58 ? 'Unlocks at level 58–60' : 'Barrow Deeps (10p), Hyjal Summit (20p), Onyxia (40p)'}">
          <input type="checkbox" id="chk-raids" ${state.includeRaids && state.level >= 58 ? 'checked' : ''} ${state.level < 58 ? 'disabled' : ''} />
          Phase 1 Raids
        </label>

        <label class="toggle-check">
          <input type="checkbox" id="chk-pvp" ${state.includePvp ? 'checked' : ''} />
          PvP Honor Gear
        </label>
      </div>

      <div class="subtabs">
        <button class="subtab-btn ${state.foundryTab === 'slots' ? 'active' : ''}" data-foundry-tab="slots">Equipment &amp; Alternates</button>
        <button class="subtab-btn ${state.foundryTab === 'roadmap' ? 'active' : ''}" data-foundry-tab="roadmap">Acquisition Roadmap</button>
        <button class="subtab-btn ${state.foundryTab === 'guide' ? 'active' : ''}" data-foundry-tab="guide">Forever Meta Guide</button>
      </div>
    </div>

    <div id="prof-filter-bar-slot">
      ${renderProfessionFilterBar()}
    </div>

    <div id="ah-market-bar-slot">
      ${renderAhMarketBar()}
    </div>

    <div id="foundry-live-region">
      ${renderFoundryLiveContent()}
    </div>
  `;
}

// ============================================================================
// Master Render & Event Binding
// ============================================================================
function render() {
  const root = document.getElementById('app');
  if (!state.loaded) return;

  hideTooltip();
  root.innerHTML = `
    <div class="shell">
      ${renderTopbar()}
      <div id="updater-banner-slot">${renderUpdaterBanner()}</div>
      ${state.step === 1 ? renderStep1Forge() : state.step === 2 ? renderStep2Talents() : renderStep3Foundry()}
    </div>
    <div id="updater-modal-slot">${renderUpdaterModal()}</div>
  `;
  bindEvents();
  bindUpdaterEvents();
  if (state.step === 2) {
    requestAnimationFrame(drawTalentArrows);
  }
}

function bindFoundryLiveEvents() {
  const region = document.getElementById('foundry-live-region');
  if (!region) return;

  region.querySelectorAll('[data-inspect-slot]').forEach((card) => {
    card.addEventListener('click', () => {
      state.inspectedSlot = card.dataset.inspectSlot;
      region.innerHTML = renderFoundryLiveContent();
      bindFoundryLiveEvents();
    });
  });

  // Authentic WoW Item GameTooltip hover across Paperdoll, Slot Cards, Alternates, & Roadmap
  region.querySelectorAll('[data-hover-item]').forEach((el) => {
    const id = Number(el.dataset.hoverItem);
    const slotKey = el.dataset.hoverSlot;
    const item = itemById.get(id);
    if (!item) return;

    el.addEventListener('mouseenter', (ev) => {
      const spOpt = state.gearPlan?.slotPlans?.[slotKey]?.options?.find((o) => o.item.id === id);
      const src = spOpt?.source || state.equipped?.[slotKey]?.source || item.src?.[0];
      const effEval = spOpt?.effectEval || (state.equipped?.[slotKey]?.item?.id === id ? state.equipped[slotKey].effectEval : null);
      const isEquippedItem = state.equipped?.[slotKey]?.item?.id === id;
      const enchObj = isEquippedItem ? (state.lastStats?.enchants?.[slotKey]?.selected || null) : null;
      showItemTooltip(ev, item, src, effEval, enchObj);
    });
    el.addEventListener('mousemove', positionTooltip);
    el.addEventListener('mouseleave', hideTooltip);
  });

  const backdrop = document.getElementById('drawer-backdrop');
  if (backdrop) {
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) {
        state.inspectedSlot = null;
        hideTooltip();
        region.innerHTML = renderFoundryLiveContent();
        bindFoundryLiveEvents();
      }
    });
  }

  const closeBtn = document.getElementById('btn-close-drawer');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      state.inspectedSlot = null;
      hideTooltip();
      region.innerHTML = renderFoundryLiveContent();
      bindFoundryLiveEvents();
    });
  }

  region.querySelectorAll('[data-pick-enchant-slot]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const slotKey = btn.dataset.pickEnchantSlot;
      const enchantId = btn.dataset.pickEnchantId;
      if (slotKey && enchantId) {
        state.enchantOverrides[slotKey] = enchantId;
        hideTooltip();
        region.innerHTML = renderFoundryLiveContent();
        bindFoundryLiveEvents();
      }
    });
  });

  region.querySelectorAll('[data-equip-slot]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const slotKey = btn.dataset.equipSlot;
      const itemId = Number(btn.dataset.equipId);
      const opt = state.gearPlan?.slotPlans?.[slotKey]?.options?.find((o) => o.item.id === itemId);
      if (opt) {
        state.equipped[slotKey] = opt;
        if (slotKey === 'MainHand' && opt.item.slot !== 'Two-Hand' && !state.equipped.OffHand) {
          state.equipped.OffHand = state.gearPlan?.slotPlans?.OffHand?.options?.[0] || null;
        }
        hideTooltip();
        region.innerHTML = renderFoundryLiveContent();
        bindFoundryLiveEvents();
      }
    });
  });

  region.querySelectorAll('[data-toggle-owned]').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const id = Number(chk.dataset.toggleOwned);
      if (e.target.checked) state.ownedItems.add(id);
      else state.ownedItems.delete(id);
      region.innerHTML = renderFoundryLiveContent();
      bindFoundryLiveEvents();
    });
  });
}

function bindAhMarketBarEvents() {
  const slot = document.getElementById('ah-market-bar-slot');
  if (!slot) return;

  slot.querySelectorAll('[data-ah-region]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const reg = btn.dataset.ahRegion;
      if (reg === state.ahRegion) return;
      state.ahRegion = reg;
      syncFactionAhPrices(false);
    });
  });

  const sel = slot.querySelector('#ah-ruleset-select');
  if (sel) {
    sel.addEventListener('change', (e) => {
      state.ahRuleset = e.target.value;
      syncFactionAhPrices(false);
    });
  }

  const refreshBtn = slot.querySelector('#btn-refresh-ah');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      syncFactionAhPrices(true);
    });
  }
}

function refreshStep3FoundryInPlace(refreshProfBar = false) {
  state.inspectedSlot = null;
  hideTooltip();
  runGearGeneration(false);
  const eligEl = document.getElementById('step3-eligible-count');
  if (eligEl && state.gearPlan) eligEl.textContent = state.gearPlan.eligibleCount.toLocaleString();
  if (refreshProfBar) {
    const profSlot = document.getElementById('prof-filter-bar-slot');
    if (profSlot) {
      profSlot.innerHTML = renderProfessionFilterBar();
      bindProfessionFilterEvents();
    }
  }
  const region = document.getElementById('foundry-live-region');
  if (region) {
    region.innerHTML = renderFoundryLiveContent();
    bindFoundryLiveEvents();
  }
}

function bindProfessionFilterEvents() {
  const slot = document.getElementById('prof-filter-bar-slot');
  if (!slot) return;

  const ensureDefaultEnchantSkill = () => {
    if (state.enabledProfessions.has('Enchanting') && !state.enchantingLevelCustomized) {
      state.enchantingLevel = state.level >= 60 ? 300 : Math.min(300, Math.max(1, state.level * 5));
    }
  };

  const repatchBarAndGear = () => {
    slot.innerHTML = renderProfessionFilterBar();
    bindProfessionFilterEvents();
    refreshStep3FoundryInPlace(false);
  };

  slot.querySelectorAll('[data-toggle-prof]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.toggleProf;
      if (state.enabledProfessions.has(pid)) {
        state.enabledProfessions.delete(pid);
      } else {
        state.enabledProfessions.add(pid);
        if (pid === 'Enchanting') ensureDefaultEnchantSkill();
      }
      repatchBarAndGear();
    });
  });

  const btnTop2 = slot.querySelector('#btn-prof-top2');
  if (btnTop2) {
    btnTop2.addEventListener('click', () => {
      const rec = recommendProfessions(state.items, {
        classId: state.classId,
        specId: state.specId,
        raceId: state.raceId,
        level: state.level,
        includeDungeons: state.includeDungeons,
        includeRaids: state.includeRaids,
        includePvp: state.includePvp,
      }, state.talents);
      state.enabledProfessions.clear();
      if (rec.gold) state.enabledProfessions.add(rec.gold);
      if (rec.silver) state.enabledProfessions.add(rec.silver);
      ensureDefaultEnchantSkill();
      repatchBarAndGear();
    });
  }

  const btnAll = slot.querySelector('#btn-prof-all');
  if (btnAll) {
    btnAll.addEventListener('click', () => {
      for (const p of CRAFTING_PROFESSIONS) state.enabledProfessions.add(p.id);
      ensureDefaultEnchantSkill();
      repatchBarAndGear();
    });
  }

  const btnNone = slot.querySelector('#btn-prof-none');
  if (btnNone) {
    btnNone.addEventListener('click', () => {
      state.enabledProfessions.clear();
      repatchBarAndGear();
    });
  }

  // Smooth continuous dragging for Enchanting Skill Slider (NEVER unmounts #prof-filter-bar-slot while dragging!)
  let enchRaf = null;
  const applyEnchantSkillLive = (val, syncSlider = false) => {
    const clamped = Math.max(1, Math.min(300, Math.round(val)));
    state.enchantingLevel = clamped;
    state.enchantingLevelCustomized = true;
    const slider = slot.querySelector('#enchanting-level-slider');
    if (syncSlider && slider && Number(slider.value) !== clamped) slider.value = String(clamped);
    const readout = slot.querySelector('#ench-level-readout');
    if (readout) readout.textContent = `${clamped} / 300`;
    const tierEl = slot.querySelector('#ench-tier-readout');
    if (tierEl) tierEl.textContent = getEnchantingTierLabel(clamped);
    slot.querySelectorAll('[data-pick-ench-lvl]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.pickEnchLvl) === clamped);
    });
    if (enchRaf) cancelAnimationFrame(enchRaf);
    enchRaf = requestAnimationFrame(() => {
      enchRaf = null;
      refreshStep3FoundryInPlace(false);
    });
  };

  const enchSlider = slot.querySelector('#enchanting-level-slider');
  if (enchSlider) {
    enchSlider.addEventListener('input', (e) => applyEnchantSkillLive(Number(e.target.value), false));
    enchSlider.addEventListener('change', (e) => applyEnchantSkillLive(Number(e.target.value), false));
  }

  slot.querySelectorAll('[data-pick-ench-lvl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyEnchantSkillLive(Number(btn.dataset.pickEnchLvl), true);
    });
  });
}

function bindStep2TalentEvents() {
  const region = document.getElementById('talents-live-region');
  if (!region) return;
  const ct = state.talents[state.classId];
  const trees = ct.trees;
  const budget = getMaxTalentPoints(state.level);

  const repatchTalentsInPlace = () => {
    hideTooltip();
    region.innerHTML = renderStep2TalentsContent();
    bindStep2TalentEvents();
    requestAnimationFrame(drawTalentArrows);
  };

  region.querySelectorAll('[data-nav-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.navStep);
      if (target === 3) runGearGeneration(false);
      state.step = target;
      state.inspectedSlot = null;
      render();
      if (target === 3) syncFactionAhPrices(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  region.querySelectorAll('.tal-node').forEach((node) => {
    const ti = Number(node.dataset.talTree);
    const r = Number(node.dataset.talR);
    const c = Number(node.dataset.talC);
    const tal = trees[ti].talents.find((t) => t.r === r && t.c === c);
    if (!tal) return;

    node.addEventListener('mouseenter', (ev) => showTalentTooltip(ev, ti, tal));
    node.addEventListener('mousemove', positionTooltip);
    node.addEventListener('mouseleave', hideTooltip);

    node.addEventListener('click', (ev) => {
      if (ev.target.closest('.tal-minus')) return;
      if (canAddTalent(trees, state.talentAlloc, ti, tal, budget)) {
        const k = talentKey(ti, r, c);
        state.talentAlloc[k] = (state.talentAlloc[k] || 0) + 1;
        state.talentsCustomized = true;
        repatchTalentsInPlace();
      }
    });

    node.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      if (canRemoveTalent(trees, state.talentAlloc, ti, tal)) {
        const k = talentKey(ti, r, c);
        state.talentAlloc[k] = Math.max(0, (state.talentAlloc[k] || 0) - 1);
        state.talentsCustomized = true;
        repatchTalentsInPlace();
      }
    });
  });

  region.querySelectorAll('[data-tal-minus]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const [ti, r, c] = btn.dataset.talMinus.split('-').map(Number);
      const tal = trees[ti].talents.find((t) => t.r === r && t.c === c);
      if (tal && canRemoveTalent(trees, state.talentAlloc, ti, tal)) {
        const k = talentKey(ti, r, c);
        state.talentAlloc[k] = Math.max(0, (state.talentAlloc[k] || 0) - 1);
        state.talentsCustomized = true;
        repatchTalentsInPlace();
      }
    });
  });

  const btnRestore = region.querySelector('#btn-restore-talents');
  if (btnRestore) btnRestore.addEventListener('click', () => { resetTalentsToRecommended(); repatchTalentsInPlace(); });

  const btnClear = region.querySelector('#btn-clear-talents');
  if (btnClear) btnClear.addEventListener('click', () => { state.talentAlloc = {}; state.talentsCustomized = true; repatchTalentsInPlace(); });

  ['btn-submit-talents', 'btn-submit-talents-bottom'].forEach((id) => {
    const el = region.querySelector(`#${id}`);
    if (el) el.addEventListener('click', () => {
      runGearGeneration(false);
      state.step = 3;
      state.inspectedSlot = null;
      render();
      syncFactionAhPrices(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function bindEvents() {
  // Topbar step navigation
  document.querySelectorAll('.topbar [data-nav-step], .page-head [data-nav-step]').forEach((btn) => {
    if (btn.closest('#talents-live-region')) return;
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.navStep);
      if (target === 3) runGearGeneration(false);
      state.step = target;
      state.inspectedSlot = null;
      render();
      if (target === 3) syncFactionAhPrices(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Unified Smooth Continuous Level Slider Handler (works across ALL 3 screens without ever unmounting sliders!)
  let globalLevelRaf = null;
  const applyLevelChangeLive = (val, source = 'global') => {
    state.level = val;
    if (!state.enchantingLevelCustomized) {
      state.enchantingLevel = val >= 60 ? 300 : Math.min(300, Math.max(1, val * 5));
    }
    syncTalentsForLevel(val);
    state.gearPlan = null;

    // 1. Always update persistent Topbar readouts + keep both sliders in sync
    const pillLvl = document.getElementById('topbar-char-lvl');
    if (pillLvl) pillLvl.textContent = `Lv ${val}`;
    const globVal = document.getElementById('global-level-val');
    if (globVal) globVal.textContent = String(val);
    if (source !== 'global') {
      const gSlider = document.getElementById('global-level-slider');
      if (gSlider && Number(gSlider.value) !== val) gSlider.value = String(val);
    }

    // 2. Step 1 (Character Forge) in-place DOM updates
    if (state.step === 1) {
      if (source !== 'step1') {
        const s1Slider = document.getElementById('level-slider');
        if (s1Slider && Number(s1Slider.value) !== val) s1Slider.value = String(val);
      }
      const big = document.getElementById('level-big-readout');
      if (big) big.textContent = `Lv ${val}`;
      const unlocks = document.getElementById('level-unlocks-readout');
      if (unlocks) unlocks.textContent = getLevelUnlockSummary(state.classId, val);
      const cta = document.getElementById('btn-to-talents');
      if (cta) cta.textContent = `Configure Talents (${getMaxTalentPoints(val)} pts) →`;
      document.querySelectorAll('[data-pick-level]').forEach((chip) => {
        chip.classList.toggle('active', Number(chip.dataset.pickLevel) === val);
      });
      return;
    }

    // 3. Step 2 (Talent Architect) live RAF repatch of #talents-live-region
    if (state.step === 2) {
      if (globalLevelRaf) cancelAnimationFrame(globalLevelRaf);
      globalLevelRaf = requestAnimationFrame(() => {
        globalLevelRaf = null;
        const region = document.getElementById('talents-live-region');
        if (region) {
          hideTooltip();
          region.innerHTML = renderStep2TalentsContent();
          bindStep2TalentEvents();
          drawTalentArrows();
        }
      });
      return;
    }

    // 4. Step 3 (Character & Gear Foundry) live RAF repatch of #foundry-live-region + header
    if (state.step === 3) {
      const hLvl = document.getElementById('step3-title-lvl');
      if (hLvl) hLvl.textContent = `Lv ${val}`;
      const subLvl = document.getElementById('step3-sub-lvl');
      if (subLvl) subLvl.textContent = `Level ${val}`;
      const chkRaids = document.getElementById('chk-raids');
      const chkRaidsLbl = document.getElementById('chk-raids-label');
      if (chkRaids) {
        chkRaids.disabled = val < 58;
        chkRaids.checked = state.includeRaids && val >= 58;
      }
      if (chkRaidsLbl) {
        chkRaidsLbl.style.opacity = val < 58 ? '0.45' : '';
        chkRaidsLbl.title = val < 58 ? 'Unlocks at level 58–60' : 'Barrow Deeps (10p), Hyjal Summit (20p), Onyxia (40p)';
      }

      if (globalLevelRaf) cancelAnimationFrame(globalLevelRaf);
      globalLevelRaf = requestAnimationFrame(() => {
        globalLevelRaf = null;
        refreshStep3FoundryInPlace(true);
      });
    }
  };

  const globalLvlSlider = document.getElementById('global-level-slider');
  if (globalLvlSlider) {
    globalLvlSlider.addEventListener('input', (e) => applyLevelChangeLive(Number(e.target.value), 'global'));
    globalLvlSlider.addEventListener('change', (e) => applyLevelChangeLive(Number(e.target.value), 'global'));
  }

  // Step 1 controls
  document.querySelectorAll('[data-pick-class]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.pickClass;
      if (cid === state.classId) return;
      const prevFaction = getCurrentFactionCode();
      state.classId = cid;
      state.specId = SPECS[cid][0].id;
      const validRaces = getRacesForClass(cid);
      if (!validRaces.some((r) => r.id === state.raceId)) {
        state.raceId = validRaces[0].id;
      }
      resetTalentsToRecommended();
      state.enchantOverrides = {};
      state.gearPlan = null;
      render();
      if (getCurrentFactionCode() !== prevFaction) syncFactionAhPrices(false);
    });
  });

  document.querySelectorAll('[data-pick-spec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.specId = btn.dataset.pickSpec;
      resetTalentsToRecommended();
      state.enchantOverrides = {};
      state.gearPlan = null;
      render();
    });
  });

  document.querySelectorAll('[data-pick-race]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prevFaction = getCurrentFactionCode();
      state.raceId = btn.dataset.pickRace;
      state.gearPlan = null;
      render();
      if (getCurrentFactionCode() !== prevFaction) syncFactionAhPrices(false);
    });
  });

  // Smooth continuous dragging for Step 1 Level Slider (synced with global level slider!)
  const lvlSlider = document.getElementById('level-slider');
  if (lvlSlider) {
    lvlSlider.addEventListener('input', (e) => applyLevelChangeLive(Number(e.target.value), 'step1'));
    lvlSlider.addEventListener('change', (e) => applyLevelChangeLive(Number(e.target.value), 'step1'));
  }

  document.querySelectorAll('[data-pick-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.pickLevel);
      applyLevelChangeLive(val, 'chip');
    });
  });

  ['btn-to-talents', 'btn-to-talents-bottom'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => {
      state.step = 2;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Step 2 talent interactions
  if (state.step === 2) {
    bindStep2TalentEvents();
  }

  // Step 3 Gear Foundry controls
  if (state.step === 3) {
    // Smooth continuous dragging for Priority Slider (only updates #foundry-live-region, NEVER destroys slider!)
    const biasSlider = document.getElementById('bias-slider');
    if (biasSlider) {
      let rafId = null;
      const updateBiasLive = (val) => {
        state.convenienceBias = val;
        const tag = document.getElementById('bias-tag-readout');
        if (tag) tag.textContent = getBiasLabel(val);
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          refreshStep3FoundryInPlace(false);
        });
      };
      biasSlider.addEventListener('input', (e) => updateBiasLive(Number(e.target.value)));
      biasSlider.addEventListener('change', (e) => updateBiasLive(Number(e.target.value)));
    }

    const chkD = document.getElementById('chk-dungeons');
    if (chkD) chkD.addEventListener('change', (e) => { state.includeDungeons = e.target.checked; refreshStep3FoundryInPlace(true); });

    const chkR = document.getElementById('chk-raids');
    if (chkR) chkR.addEventListener('change', (e) => { state.includeRaids = e.target.checked; refreshStep3FoundryInPlace(true); });

    const chkP = document.getElementById('chk-pvp');
    if (chkP) chkP.addEventListener('change', (e) => { state.includePvp = e.target.checked; refreshStep3FoundryInPlace(true); });

    document.querySelectorAll('[data-foundry-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.foundryTab = btn.dataset.foundryTab;
        document.querySelectorAll('[data-foundry-tab]').forEach((b) => {
          b.classList.toggle('active', b.dataset.foundryTab === state.foundryTab);
        });
        const region = document.getElementById('foundry-live-region');
        if (region) {
          region.innerHTML = renderFoundryLiveContent();
          bindFoundryLiveEvents();
        }
      });
    });

    bindProfessionFilterEvents();
    bindAhMarketBarEvents();
    bindFoundryLiveEvents();
  }
}

window.addEventListener('resize', () => {
  if (state.step === 2) drawTalentArrows();
});

// ============================================================================
// Bootstrap
// ============================================================================
async function boot() {
  try {
    const [itemsRes, talentsRes, setsRes, ahRes] = await Promise.all([
      fetch('/data/items.json'),
      fetch('/data/talents.json'),
      fetch('/data/sets.json').catch(() => null),
      fetch('/data/ah_prices.json').catch(() => null),
    ]);
    state.items = await itemsRes.json();
    state.talents = await talentsRes.json();
    if (setsRes && setsRes.ok) {
      try {
        state.sets = await setsRes.json();
      } catch {
        state.sets = {};
      }
    }
    if (ahRes && ahRes.ok) {
      try {
        state.ahBundled = await ahRes.json();
      } catch {
        state.ahBundled = null;
      }
    }
    itemById.clear();
    knownBoeIds.clear();
    for (const it of state.items) {
      itemById.set(it.id, it);
      if (!it.bop && it.id < 900000) knownBoeIds.add(it.id);
    }
    state.ahEntry = getCachedHousePrices(state.ahRegion, state.ahRuleset, getCurrentFactionCode(), state.ahBundled);
    state.loaded = true;
    resetTalentsToRecommended();
    render();
    // Pre-warm live US faction AH prices and desktop auto-updater in the background
    syncFactionAhPrices(false);
    initDesktopUpdater();
  } catch (err) {
    const root = document.getElementById('app');
    root.innerHTML = `<div class="boot-screen"><div class="boot-title">Failed to Load Data</div><div class="boot-sub">${esc(err.message)}</div></div>`;
  }
}

boot();
