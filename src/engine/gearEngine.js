/**
 * WoW: Forever Full-Pool Gear Optimizer & Acquisition Path Engine
 * - Pulls from ALL ~8,419 live acquirable items (drops, quests, vendors, Undermine Reals, crafted, chests, Phase 1 raids)
 * - Strictly filters by Class, Armor/Weapon Proficiency at exact Level, Faction, and Realistic Level Acquirability
 * - Scores dynamically using Spec Weights + Level Scaling + Race Racials + Edited Talent Modifiers
 * - Surfaces per-slot alternates across Acquisition Convenience tiers (Best Overall, Solo/Quest, Dungeon, Crafted/AH, Raid)
 */

import { CLASSES, RACES, getSpec } from './gameMeta.js';
import {
  buildCombatProfile, evaluateItemEffects, evaluateSetBonus, collectActiveSets,
} from './effectEngine.js';
import { getRecommendedAllocation, analyzeTalentModifiers } from './talentEngine.js';
import { getEffectiveEnchantingSkill, selectEnchantsForEquipment } from './enchantEngine.js';

export const GEAR_SLOTS = [
  { key: 'Head', label: 'Head', group: 'Armor', itemSlots: ['Head'] },
  { key: 'Neck', label: 'Neck', group: 'Accessories', itemSlots: ['Neck'] },
  { key: 'Shoulder', label: 'Shoulder', group: 'Armor', itemSlots: ['Shoulder'] },
  { key: 'Back', label: 'Back', group: 'Armor', itemSlots: ['Back'] },
  { key: 'Chest', label: 'Chest', group: 'Armor', itemSlots: ['Chest'] },
  { key: 'Wrist', label: 'Wrist', group: 'Armor', itemSlots: ['Wrist'] },
  { key: 'Hands', label: 'Hands', group: 'Armor', itemSlots: ['Hands'] },
  { key: 'Waist', label: 'Waist', group: 'Armor', itemSlots: ['Waist'] },
  { key: 'Legs', label: 'Legs', group: 'Armor', itemSlots: ['Legs'] },
  { key: 'Feet', label: 'Feet', group: 'Armor', itemSlots: ['Feet'] },
  { key: 'Finger1', label: 'Finger 1', group: 'Accessories', itemSlots: ['Finger'] },
  { key: 'Finger2', label: 'Finger 2', group: 'Accessories', itemSlots: ['Finger'] },
  { key: 'Trinket1', label: 'Trinket 1', group: 'Accessories', itemSlots: ['Trinket'] },
  { key: 'Trinket2', label: 'Trinket 2', group: 'Accessories', itemSlots: ['Trinket'] },
  { key: 'MainHand', label: 'Main Hand', group: 'Weapons', itemSlots: ['Main Hand', 'One-Hand', 'Two-Hand'] },
  { key: 'OffHand', label: 'Off Hand', group: 'Weapons', itemSlots: ['Off Hand', 'One-Hand', 'Shield', 'Held In Off-hand'] },
  { key: 'Ranged', label: 'Ranged / Relic', group: 'Weapons', itemSlots: ['Ranged', 'Thrown', 'Relic'] },
];

export const QUALITY_META = {
  1: { name: 'Common', color: '#ffffff', bg: 'rgba(255,255,255,0.06)' },
  2: { name: 'Uncommon', color: '#1eff00', bg: 'rgba(30,255,0,0.08)' },
  3: { name: 'Rare', color: '#3b9eff', bg: 'rgba(59,158,255,0.10)' },
  4: { name: 'Epic', color: '#c47dff', bg: 'rgba(163,53,238,0.12)' },
  5: { name: 'Legendary', color: '#ff8000', bg: 'rgba(255,128,0,0.13)' },
};

const DUNGEON_ZONES = new Set([
  'Ragefire Chasm','Hall of Thanes','Ruins of Lordaeron','Wailing Caverns',
  'The Deadmines','Shadowfang Keep','Stormwind Stockade','Blackfathom Deeps',
  'Excavation Site: Wetlands','City of Dalaran','Razorfen Kraul','Gnomeregan',
  'Scarlet Monastery','The Drowned City','Razorfen Downs',"Krol'dok Stronghold",
  'Uldaman','Zul\'Farrak','Maraudon','Alcaz Prison',"The Temple of Atal'Hakkar",
  'Sunken Temple','Blackrock Depths','Dire Maul','Blackrock Spire',
  'Blackmaw Hold','Scholomance','Stratholme',"Shaper's Terrace",
]);

export function getConvenienceMeta(score) {
  if (score >= 82) return { tier: 'easy', label: 'Easy · Solo / Guaranteed', short: 'Easy / Solo', cls: 'conv-easy' };
  if (score >= 62) return { tier: 'moderate', label: 'Moderate · Dungeon / Crafted', short: 'Moderate', cls: 'conv-mod' };
  if (score >= 40) return { tier: 'grind', label: 'Farm · Rep / Low Drop / BoP', short: 'Farm / Grind', cls: 'conv-grind' };
  return { tier: 'rare', label: 'High Effort · Raid / Rare RNG', short: 'Raid / Rare', cls: 'conv-rare' };
}

export function formatSourceLine(src) {
  if (!src) return 'Unknown source';
  const kindLabels = {
    quest: 'Quest',
    drop: 'Drop',
    vendor: 'Vendor',
    reals: 'Undermine Reals',
    crafted: 'Crafted',
    raid: 'Phase 1 Raid',
    pvp: 'PvP Honor',
    object: 'World Chest',
    container: 'Container',
  };
  const tag = kindLabels[src.k] || src.k;
  const parts = [`${tag}: ${src.n}`];
  if (src.z) parts.push(src.z);
  if (src.ch && (src.k === 'drop' || src.k === 'raid')) parts.push(`${src.ch}%`);
  if (src.ex && src.k === 'quest') parts.push(src.ex);
  else if (src.ex && src.k === 'vendor') parts.push(src.ex);
  return parts.join(' · ');
}

export const CRAFTING_PROFESSIONS = [
  { id: 'Blacksmithing', label: 'Blacksmithing', icon: 'trade_blacksmithing' },
  { id: 'Leatherworking', label: 'Leatherworking', icon: 'inv_misc_armorkit_17' },
  { id: 'Tailoring', label: 'Tailoring', icon: 'trade_tailoring' },
  { id: 'Engineering', label: 'Engineering', icon: 'trade_engineering' },
  { id: 'Enchanting', label: 'Enchanting', icon: 'trade_engraving' },
  { id: 'Alchemy', label: 'Alchemy', icon: 'trade_alchemy' },
];

export function isItemEquippable(item, classId, level, enabledProfessions = null) {
  const clsInfo = CLASSES[classId];
  if (!clsInfo) return false;
  if ((item.req || 0) > level) return false;
  if (item.cmask !== -1 && item.cmask !== 0 && (item.cmask & clsInfo.bit) === 0) return false;

  // Hide profession-locked equipment (e.g., Force Reactive Disk, Engineering goggles/trinkets) unless toggled on
  if (item.rp && enabledProfessions && !enabledProfessions.has(item.rp)) {
    return false;
  }

  if (item.cls === 'Armor') {
    const reqArmorLvl = clsInfo.armor[item.sub];
    if (reqArmorLvl === undefined || level < reqArmorLvl) return false;
    // Relics: ensure class matches specific relic subclass
    if (item.slot === 'Relic' && item.sub !== clsInfo.relicType) return false;
    return true;
  }

  if (item.cls === 'Weapon') {
    if (!clsInfo.weapons.has(item.sub)) return false;
    return true;
  }

  return false;
}

/**
 * Returns the best (most convenient) eligible source for this character's faction, class, level, and content/profession filters.
 * Returns null if the item cannot normally be acquired at this level/faction/content/profession setting.
 */
export function getBestEligibleSource(
  item,
  { classId, faction, level, includeDungeons, includeRaids, includePvp = false, enabledProfessions = null }
) {
  const className = CLASSES[classId].name;
  let best = null;
  let bestConv = -1;

  for (const s of item.src || []) {
    // Faction check
    if (s.f !== 'B' && s.f !== faction) continue;
    // Class-specific quest check
    if (s.cr && s.cr !== className) continue;

    // Content scope checks
    const isRaid = s.k === 'raid';
    const isPvp = s.k === 'pvp';
    const isDungeon = DUNGEON_ZONES.has(s.z) || s.k === 'reals';
    if (isRaid && (!includeRaids || level < 58)) continue;
    if (isPvp && !includePvp) continue;
    if (isDungeon && !includeDungeons) continue;
    if (s.k === 'reals' && level < 58) continue;

    // Hide BoP crafted equipment for professions the user has not selected
    if (s.k === 'crafted' && item.bop && enabledProfessions && !enabledProfessions.has(s.n)) {
      continue;
    }

    // Realistic Level Acquirability Check
    const minLvl = s.ml || item.req || item.lh || 1;
    const maxLvl = s.xl || minLvl;

    // Items with req === 0 (like Engineering goggles/trinkets or quest rewards) still cannot be realistically acquired far above charLevel
    if ((item.req || 0) === 0 && (item.ilvl || 0) > level + 10) {
      continue;
    }

    if (s.k === 'quest') {
      // Must meet quest pickup level AND quest level must be realistically completable (+3 levels)
      if (minLvl > level) continue;
      if (maxLvl > level + 3) continue;
    } else if (s.k === 'drop') {
      // If BoE world drop (non-dungeon), can be acquired via AH as long as req <= level (and mob not massively above level)
      if (!item.bop && !isDungeon) {
        if ((item.req || 0) > level) continue;
        if (minLvl > level + 6) continue;
      } else {
        // BoP / Dungeon boss drop: boss must be realistically killable at character level
        if (minLvl > level + 4) continue;
      }
    } else if (s.k === 'crafted') {
      if ((item.req || 0) > level) continue;
      if (minLvl > level + 3) continue;
    } else if (s.k === 'vendor' || s.k === 'pvp') {
      if ((item.req || 0) > level) continue;
      if (minLvl > level + 2) continue;
    } else if (s.k === 'object' || s.k === 'container') {
      if (minLvl > level + 4) continue;
    }

    let conv = s.c || 50;
    // Penalize opposite-faction capital dungeon (e.g., Horde running Stormwind Stockade, Alliance running RFC)
    if (s.opp === faction) {
      conv = Math.max(12, conv - 38);
    }
    // Slight convenience penalty when item's boss/quest is 2–4 levels above player (harder group/solo)
    if (maxLvl > level + 1 && s.k !== 'raid') {
      conv = Math.max(15, conv - (maxLvl - level) * 4);
    }

    if (conv > bestConv) {
      bestConv = conv;
      best = { ...s, effConv: Math.round(conv) };
    }
  }

  return best;
}

export function buildEffectiveWeights(classId, specId, raceId, level, talentMods) {
  const spec = getSpec(classId, specId);
  const race = RACES[raceId];
  const w = { ...spec.weights };

  // Apply edited talent stat-weight deltas
  for (const [k, delta] of Object.entries(talentMods?.weightDeltas || {})) {
    w[k] = (w[k] || 0) + delta;
  }

  // Racial tweaks (e.g., Human Spirit +10%)
  if (race?.mods?.spiritMult && w.spi) {
    w.spi = +(w.spi * race.mods.spiritMult).toFixed(2);
  }

  // Level-adaptive scaling: while leveling (< 52), Hit & Defense matter less than raw main stats/DPS/Stamina
  if (level < 52) {
    const endgameFactor = Math.max(0.35, (level - 10) / 45);
    if (w.hit) w.hit = +(w.hit * endgameFactor).toFixed(2);
    if (w.exp) w.exp = +(w.exp * endgameFactor).toFixed(2);
    if (w.def) w.def = +(w.def * Math.max(0.5, endgameFactor)).toFixed(2);
    w.sta = +((w.sta || 0.4) + 0.35).toFixed(2);
  }

  return w;
}

function scoreItemDetailed(item, weights, spec, level, slotRole = 'normal', hitValueMult = 1.0, combatProfile = null) {
  let score = 0;

  // Primary stats
  if (item.str) score += item.str * (weights.str || 0);
  if (item.agi) score += item.agi * (weights.agi || 0);
  if (item.sta) score += item.sta * (weights.sta || 0);
  if (item.int) score += item.int * (weights.int || 0);
  if (item.spi) score += item.spi * (weights.spi || 0);

  // Armor (important for tanks, minor survivability tiebreaker for everyone else)
  if (item.arm) {
    const armW = weights.arm || 0.008;
    score += item.arm * armW;
  }

  // Attack Power / Ranged AP / Feral AP
  if (item.ap) score += item.ap * (weights.ap || 0);
  if (item.rap) score += item.rap * (weights.rap || 0);
  if (item.fap && (spec.id === 'feral_cat' || spec.id === 'feral_bear')) {
    score += item.fap * (weights.fap || 1.0);
  }

  // Spell Power / Healing Power / School Power (WoW: Forever unified SP & 3:1 healing/damage)
  if (item.sp) score += item.sp * (weights.sp || 0);
  if (item.heal) score += item.heal * (weights.heal || 0);
  if (item.sd) score += item.sd * (weights.sd || 0);
  for (const sk of ['fsp', 'frsp', 'ssp', 'nsp', 'asp', 'hsp']) {
    if (item[sk] && weights[sk]) score += item[sk] * weights[sk];
  }

  // Unified Hit / Crit / Expertise / Haste
  if (item.hit) score += item.hit * (weights.hit || 0) * hitValueMult;
  if (item.crit) score += item.crit * (weights.crit || 0);
  if (item.exp) score += item.exp * (weights.exp || 0);
  if (item.haste) score += item.haste * (weights.haste || 0);

  // Tank stats & MP5
  if (item.def) score += item.def * (weights.def || 0);
  if (item.dodge) score += item.dodge * (weights.dodge || 0);
  if (item.parry) score += item.parry * (weights.parry || 0);
  if (item.blk) score += item.blk * (weights.blk || 0);
  if (item.bv) score += item.bv * (weights.bv || 0);
  if (item.mp5) score += item.mp5 * (weights.mp5 || 0);

  // Weapon DPS & Speed logic
  if (item.cls === 'Weapon' && item.dps) {
    if (slotRole === 'ranged') {
      if (spec.roleKey === 'ranged') {
        score += item.dps * (weights.rdps || 16);
        if (spec.slowWeapon && item.spd >= 2.7) score += (item.spd - 2.4) * 18;
      } else if (item.sub === 'Wand') {
        score += item.dps * (level < 55 ? 2.2 : 0.45);
      } else {
        score += item.dps * 0.15;
      }
    } else if (slotRole === 'offhand') {
      score += item.dps * (weights.dps || 0) * 0.55;
      if (spec.roleKey === 'melee' && item.spd && item.spd <= 1.9) {
        score += 10;
      }
    } else {
      const isFeral = spec.id === 'feral_cat' || spec.id === 'feral_bear';
      if (isFeral) {
        score += item.dps * (level < 40 ? 1.8 : 0.4);
      } else if (spec.roleKey === 'caster' || spec.roleKey === 'healer') {
        score += item.dps * (level < 25 ? 0.5 : 0.05);
      } else {
        score += item.dps * (weights.dps || 0);
        // Slow top-end weapon bonus (amplified for Enhancement Shaman Windfury/Stormstrike!)
        if (spec.slowWeapon && item.spd) {
          const idealSpd = item.slot === 'Two-Hand' ? 3.3 : 2.5;
          const wfMult = combatProfile?.extraAttackRate >= 0.35 ? 1.35 : 1.0;
          if (item.spd >= idealSpd) score += (item.spd - idealSpd + 0.3) * 22 * wfMult;
        }
      }
    }
  }

  // Sophisticated Effect, Proc, Extra-Attack, Shield Block & Reflect Evaluation
  const effectRole = slotRole === 'offhand' ? 'oh' : slotRole;
  const effectEval = evaluateItemEffects(item, combatProfile, weights, effectRole);
  score += effectEval.powerBonus;

  if (item.fx) {
    const fl = item.fx.toLowerCase();
    if (fl.includes('feral combat skill') && (spec.id === 'feral_cat' || spec.id === 'feral_bear')) score += 45;
    if (fl.includes('healing received') && spec.roleKey === 'tank') score += 26;
    if (fl.includes('holy strike') && spec.id === 'retribution') score += 28;
    if (fl.includes('stormstrike') && spec.id === 'enhancement') score += 28;
    if (fl.includes('legendary')) score += 70;
  }

  // Relic slot baseline value so class relics always rank cleanly when present
  if (item.slot === 'Relic') {
    score += item.ilvl * 1.4 + (item.q || 1) * 10;
  }

  // Tiny item-level & armor-proficiency tiebreaker so equal-stat gear favors proper armor type & higher ilvl
  if (item.cls === 'Armor' && item.sub === spec.armorPref && level >= 40) {
    score += spec.roleKey === 'tank' ? 14 : 2.5;
  }
  score += (item.ilvl || 0) * 0.08;

  return {
    power: +Math.max(0.1, score).toFixed(2),
    effectEval,
  };
}

export function scoreItem(item, weights, spec, level, slotRole = 'normal', hitValueMult = 1.0, combatProfile = null) {
  return scoreItemDetailed(item, weights, spec, level, slotRole, hitValueMult, combatProfile).power;
}

/**
 * Combines raw item Power Score with Acquisition Convenience according to user's convenienceBias (0 = Pure BiS, 1 = Max Convenience).
 */
function blendedRankScore(powerScore, maxPowerScore, convenience, convenienceBias) {
  const normPower = maxPowerScore > 0 ? powerScore / maxPowerScore : 0;
  const normConv = (convenience || 50) / 100;
  // Even at high convenience bias, power remains dominant so we never recommend garbage gear
  const convWeight = convenienceBias * 0.36;
  return normPower * (1 - convWeight) + normConv * convWeight;
}

/**
 * Selects a curated, diverse list of alternates for a slot so the user ALWAYS sees:
 *  - #1 Pure BiS (highest raw power)
 *  - Best Easy / Solo / Quest option (convenience >= 82, at least 65% of BiS power)
 *  - Best Dungeon / Undermine Reals option
 *  - Best Crafted / AH BoE option
 *  - Top overall runner-ups
 */
function curateSlotOptions(scoredList, convenienceBias, maxOptions = 8) {
  if (!scoredList.length) return { selected: null, options: [], maxPower: 0 };

  // Sort by pure power first
  const byPower = [...scoredList].sort((a, b) => b.power - a.power || b.source.effConv - a.source.effConv);
  const maxPower = byPower[0].power;
  const bisId = byPower[0].item.id;

  // Compute pctOfBis and blended score for every candidate
  const enriched = byPower.map((entry) => {
    const pctOfBis = maxPower > 0 ? Math.min(100, Math.round((entry.power / maxPower) * 100)) : 100;
    const blended = blendedRankScore(entry.power, maxPower, entry.source.effConv, convenienceBias);
    return { ...entry, pctOfBis, blended, badges: [] };
  });

  // Pick the default selected item using convenienceBias (must still be >= 75% of BiS power!)
  const viableForDefault = enriched.filter((e) => e.pctOfBis >= (convenienceBias > 0.6 ? 72 : 82));
  const sortedForDefault = [...(viableForDefault.length ? viableForDefault : enriched)].sort(
    (a, b) => b.blended - a.blended || b.power - a.power
  );
  const selected = sortedForDefault[0];

  // Build curated options list (deduplicated by item id)
  const picked = [];
  const seen = new Set();
  const addPick = (entry, badge) => {
    if (!entry) return;
    if (seen.has(entry.item.id)) {
      const existing = picked.find((p) => p.item.id === entry.item.id);
      if (existing && badge && !existing.badges.includes(badge)) existing.badges.push(badge);
      return;
    }
    const clone = { ...entry, badges: badge ? [badge] : [] };
    picked.push(clone);
    seen.add(entry.item.id);
  };

  // 1. Pure BiS
  addPick(enriched[0], 'Best in Slot');
  // 2. Currently selected (if different from Pure BiS)
  if (selected.item.id !== bisId) {
    addPick(selected, 'Recommended Fit');
  }
  // 3. Best Easy / Solo / Guaranteed Quest or Vendor (>= 60% of BiS)
  const bestEasy = enriched.find((e) => e.source.effConv >= 82 && e.pctOfBis >= 58);
  addPick(bestEasy, 'Easiest / Solo');

  // 4. Best Guaranteed Quest Reward
  const bestQuest = enriched.find((e) => e.source.k === 'quest' && e.pctOfBis >= 55);
  addPick(bestQuest, 'Quest Reward');

  // 5. Best Undermine Reals Deterministic Vendor (at 60)
  const bestReals = enriched.find((e) => e.source.k === 'reals' && e.pctOfBis >= 65);
  addPick(bestReals, 'Undermine Reals');

  // 6. Best Crafted / AH Buyable BoE
  const bestCraftOrAH = enriched.find(
    (e) => (e.source.k === 'crafted' || (!e.item.bop && e.source.effConv >= 50)) && e.pctOfBis >= 60
  );
  addPick(bestCraftOrAH, 'Crafted / AH');

  // 7. Best Dungeon Drop
  const bestDungeon = enriched.find((e) => e.source.k === 'drop' && DUNGEON_ZONES.has(e.source.z) && e.pctOfBis >= 60);
  addPick(bestDungeon, 'Dungeon Drop');

  // Fill remaining slots with top runner-ups by blended score across ALL eligible items
  const allByBlended = [...enriched].sort((a, b) => b.blended - a.blended || b.power - a.power);
  for (const e of allByBlended) {
    if (picked.length >= maxOptions) break;
    addPick(e, null);
  }

  // Sort curated options: Pure BiS first, then descending power
  picked.sort((a, b) => {
    if (a.item.id === bisId) return -1;
    if (b.item.id === bisId) return 1;
    return b.power - a.power;
  });

  const finalSelected = picked.find((p) => p.item.id === selected.item.id) || picked[0];
  return { selected: finalSelected, options: picked, maxPower };
}

/**
 * Multi-slot Set Bonus Optimizer:
 * Scans all live WoW: Forever item sets present in the eligible slot pools and upgrades
 * slot selections whenever activating a 2pc/3pc/4pc/5pc/6pc/8pc set bonus yields a net
 * convenience-adjusted power gain over the per-slot tradeoffs (never breaking a higher-value set).
 */
function optimizeSetBonuses(slotPlans, slotPools, setsData, combatProfile, weights, convenienceBias) {
  if (!setsData || Object.keys(setsData).length === 0) return;

  const convWeight = convenienceBias * 0.36;
  const effScore = (entry, maxP) => {
    if (!entry) return 0;
    const p = entry.power || 0;
    const convBonus = ((entry.source?.effConv || 50) / 100) * Math.max(10, maxP || 10);
    return p * (1 - convWeight) + convBonus * convWeight;
  };

  const getEquippedMap = () => {
    const map = {};
    for (const [k, plan] of Object.entries(slotPlans)) {
      if (plan?.selected) map[k] = plan.selected;
    }
    return map;
  };

  // Up to 3 greedy passes so complementary sets (e.g. Devilsaur 2pc + Dal'Rend 2pc) can both activate!
  for (let pass = 0; pass < 3; pass++) {
    const curEquipped = getEquippedMap();
    const curSetPower = collectActiveSets(curEquipped, setsData, combatProfile, weights).totalSetPower;
    const mhIs2H = curEquipped.MainHand?.item?.slot === 'Two-Hand';

    let bestUpgrade = null;

    for (const [sid, setDef] of Object.entries(setsData)) {
      if (!setDef?.bonuses?.length) continue;

      // Find the best eligible candidate for this set in each slot
      const bySlotCand = [];
      const seenItemIds = new Set();

      // Check whether this set itself contains a MainHand piece (allows unlocking OffHand from 2H, e.g. Dal'Rend's)
      const setHasMh = (slotPools.MainHand || []).some((e) => e.item.sid === sid && e.item.slot !== 'Two-Hand');

      for (const [slotKey, pool] of Object.entries(slotPools)) {
        if (!pool?.length || !slotPlans[slotKey]) continue;
        if (slotKey === 'OffHand' && mhIs2H && !setHasMh) continue;

        const maxP = slotPlans[slotKey].maxPower || 1;
        const setCands = pool.filter((e) => e.item.sid === sid && !seenItemIds.has(e.item.id));
        if (!setCands.length) continue;

        // Pick best candidate in this slot by convenience-adjusted score
        setCands.sort((a, b) => effScore(b, maxP) - effScore(a, maxP));
        const cand = setCands[0];

        // Guardrail: never equip a severely outdated piece (< 48% of slot BiS power)
        const pctOfBis = maxP > 0 ? Math.min(100, Math.round((cand.power / maxP) * 100)) : 100;
        if (pctOfBis < 48) continue;

        seenItemIds.add(cand.item.id);
        const cur = slotPlans[slotKey].selected;
        const alreadyEquipped = cur?.item?.id === cand.item.id;
        const tradeoff = alreadyEquipped ? 0 : Math.max(0, effScore(cur, maxP) - effScore(cand, maxP));
        bySlotCand.push({ slotKey, cand, maxP, pctOfBis, tradeoff, alreadyEquipped });
      }

      if (bySlotCand.length < 2) continue;

      // Sort cheapest-to-adopt slots first (already-equipped pieces have 0 tradeoff)
      bySlotCand.sort((a, b) => a.tradeoff - b.tradeoff);

      // Unique bonus thresholds in this set
      const thresholds = [...new Set(setDef.bonuses.map((b) => b.c))].sort((a, b) => a - b);
      for (const k of thresholds) {
        if (k > bySlotCand.length) continue;
        const chosen = bySlotCand.slice(0, k);
        // Skip if all k pieces are already equipped
        if (chosen.every((c) => c.alreadyEquipped)) continue;

        // Build trial equipment map and evaluate exact delta across ALL active sets
        const trialEquipped = { ...curEquipped };
        let totalTradeoff = 0;
        for (const c of chosen) {
          trialEquipped[c.slotKey] = c.cand;
          totalTradeoff += c.tradeoff;
        }

        // If swapping in a 1H MainHand + OffHand combo from a 2H, include OffHand swap cleanly
        const newSetPower = collectActiveSets(trialEquipped, setsData, combatProfile, weights).totalSetPower;
        const deltaSetPower = (newSetPower - curSetPower) * (1 - convWeight);
        const netGain = deltaSetPower - totalTradeoff;

        if (netGain > 1.5 && (!bestUpgrade || netGain > bestUpgrade.netGain)) {
          bestUpgrade = { sid, setDef, k, chosen, netGain };
        }
      }
    }

    if (!bestUpgrade) break;

    // Apply winning set upgrade to slotPlans
    const badgeLabel = `Set Bonus (${bestUpgrade.k}pc)`;
    for (const { slotKey, cand, maxP, pctOfBis } of bestUpgrade.chosen) {
      const plan = slotPlans[slotKey];
      const existing = plan.options.find((o) => o.item.id === cand.item.id);
      if (existing) {
        if (!existing.badges.includes(badgeLabel)) existing.badges.push(badgeLabel);
        plan.selected = existing;
      } else {
        const blended = blendedRankScore(cand.power, maxP, cand.source.effConv, convenienceBias);
        const newOpt = { ...cand, pctOfBis, blended, badges: [badgeLabel] };
        plan.options.push(newOpt);
        plan.options.sort((a, b) => {
          if (a.badges.includes('Best in Slot')) return -1;
          if (b.badges.includes('Best in Slot')) return 1;
          return b.power - a.power;
        });
        plan.selected = newOpt;
      }
      if (slotKey === 'MainHand' && cand.item.slot !== 'Two-Hand' && slotPlans.OffHand) {
        slotPlans.OffHand.lockedByTwoHand = false;
      }
    }
  }
}

/**
 * Main entry point: generates the complete 17-slot WoW: Forever gear plan + alternates for every slot,
 * incorporating combat cadence (Shaman Windfury/Stormstrike, Prot Paladin Holy Shield/Redoubt),
 * weapon procs, shield block/reflect effects, and multi-slot set bonus optimization.
 */
export function generateGearPlan(allItems, config, talentMods, setsData = {}) {
  const {
    classId, specId, raceId, level,
    includeDungeons, includeRaids, includePvp = false,
    convenienceBias = 0.35,
    enabledProfessions = null,
  } = config;
  const profSet = enabledProfessions
    ? (enabledProfessions instanceof Set ? enabledProfessions : new Set(enabledProfessions))
    : null;
  const clsInfo = CLASSES[classId];
  const raceInfo = RACES[raceId];
  const spec = getSpec(classId, specId);
  const faction = raceInfo.faction;

  const weights = buildEffectiveWeights(classId, specId, raceId, level, talentMods);
  const combatProfile = buildCombatProfile(classId, specId, spec, level, talentMods);

  // Determine effective weapon style from spec + edited talents + level
  let weaponStyle = talentMods?.weaponOverride || spec.weaponStyle;
  const canDualWield = level >= clsInfo.dualWieldLevel;
  if ((weaponStyle === 'dw' || weaponStyle === 'dw_dagger' || weaponStyle === 'dw_sword') && !canDualWield) {
    weaponStyle = classId === 'rogue' ? '1h_only' : '2h';
  }

  // Step 1: Filter ENTIRE ~8,241 item pool to strictly eligible & acquirable items
  const eligible = [];
  for (const item of allItems) {
    if (!isItemEquippable(item, classId, level, profSet)) continue;
    const bestSrc = getBestEligibleSource(item, {
      classId, faction, level, includeDungeons, includeRaids, includePvp, enabledProfessions: profSet,
    });
    if (!bestSrc) continue;
    eligible.push({ item, source: bestSrc });
  }

  // Bucket by item.slot
  const bySlot = {};
  for (const entry of eligible) {
    const sl = entry.item.slot;
    if (!bySlot[sl]) bySlot[sl] = [];
    bySlot[sl].push(entry);
  }

  const slotPlans = {};
  const slotPools = {};
  const usedUniqueIds = new Set();

  // Helper to score & curate a simple armor/accessory slot
  const solveSingleSlot = (slotKey, itemSlots, slotRole = 'normal', filterFn = null) => {
    const pool = [];
    for (const s of itemSlots) {
      for (const e of bySlot[s] || []) {
        if (e.item.uniq && usedUniqueIds.has(e.item.id)) continue;
        if (filterFn && !filterFn(e.item)) continue;
        const { power, effectEval } = scoreItemDetailed(e.item, weights, spec, level, slotRole, 1.0, combatProfile);
        pool.push({ ...e, power, effectEval });
      }
    }
    slotPools[slotKey] = pool;
    const plan = curateSlotOptions(pool, convenienceBias, 8);
    if (plan.selected?.item?.uniq) usedUniqueIds.add(plan.selected.item.id);
    slotPlans[slotKey] = plan;
  };

  // Armor & Neck/Back
  for (const k of ['Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet']) {
    solveSingleSlot(k, [k]);
  }

  // Rings (Finger1, Finger2 — avoid duplicate Unique rings!)
  solveSingleSlot('Finger1', ['Finger']);
  solveSingleSlot('Finger2', ['Finger'], 'normal', (it) => {
    const f1 = slotPlans.Finger1?.selected?.item;
    if (!f1) return true;
    if (it.uniq && it.id === f1.id) return false;
    return it.id !== f1.id;
  });

  // Trinkets (Trinket1, Trinket2)
  solveSingleSlot('Trinket1', ['Trinket']);
  solveSingleSlot('Trinket2', ['Trinket'], 'normal', (it) => {
    const t1 = slotPlans.Trinket1?.selected?.item;
    if (!t1) return true;
    return it.id !== t1.id;
  });

  // Ranged / Relic slot
  if (clsInfo.relicType) {
    solveSingleSlot('Ranged', ['Relic'], 'ranged', (it) => it.sub === clsInfo.relicType);
  } else if (clsInfo.rangedType === 'wand') {
    solveSingleSlot('Ranged', ['Ranged'], 'ranged', (it) => it.sub === 'Wand');
  } else if (clsInfo.rangedType === 'weapon') {
    solveSingleSlot('Ranged', ['Ranged', 'Thrown'], 'ranged');
  } else {
    slotPlans.Ranged = { selected: null, options: [], maxPower: 0 };
  }

  // Weapons: Smart 2H vs Dual-Wield vs 1H + Shield/Off-hand resolution!
  const scorePool = (slots, role, filterFn = null) => {
    const arr = [];
    for (const s of slots) {
      for (const e of bySlot[s] || []) {
        if (filterFn && !filterFn(e.item)) continue;
        const { power, effectEval } = scoreItemDetailed(e.item, weights, spec, level, role, 1.0, combatProfile);
        arr.push({ ...e, power, effectEval });
      }
    }
    return arr;
  };

  if (weaponStyle === '1h_shield') {
    const mhPool = scorePool(['Main Hand', 'One-Hand'], 'mainhand');
    const shPool = scorePool(['Shield', 'Held In Off-hand'], 'offhand', (it) =>
      spec.roleKey === 'tank' ? it.slot === 'Shield' : true
    );
    slotPools.MainHand = mhPool;
    slotPools.OffHand = shPool;
    slotPlans.MainHand = curateSlotOptions(mhPool, convenienceBias, 8);
    slotPlans.OffHand = curateSlotOptions(shPool, convenienceBias, 8);
  } else if (weaponStyle === 'dw' || weaponStyle === 'dw_dagger' || weaponStyle === 'dw_sword') {
    const mhFilter = weaponStyle === 'dw_dagger' ? (it) => it.sub === 'Dagger' : null;
    let mhPool = scorePool(['Main Hand', 'One-Hand'], 'mainhand', mhFilter);
    if (!mhPool.length) mhPool = scorePool(['Main Hand', 'One-Hand'], 'mainhand');
    slotPools.MainHand = mhPool;
    slotPlans.MainHand = curateSlotOptions(mhPool, convenienceBias, 8);
    const mhId = slotPlans.MainHand?.selected?.item?.id;
    const mhUniq = slotPlans.MainHand?.selected?.item?.uniq;
    const ohPool = scorePool(['Off Hand', 'One-Hand'], 'offhand', (it) => {
      if (mhUniq && it.id === mhId) return false;
      if (weaponStyle === 'dw_dagger' && classId === 'rogue' && level >= 20) return it.sub === 'Dagger' || it.sub === 'One-Handed Sword';
      return true;
    });
    slotPools.OffHand = ohPool;
    slotPlans.OffHand = curateSlotOptions(ohPool, convenienceBias, 8);
  } else if (weaponStyle === '1h_only') {
    const mhPool = scorePool(['Main Hand', 'One-Hand'], 'mainhand');
    slotPools.MainHand = mhPool;
    slotPlans.MainHand = curateSlotOptions(mhPool, convenienceBias, 8);
    slotPlans.OffHand = { selected: null, options: [], maxPower: 0 };
  } else if (weaponStyle === '2h' || weaponStyle === '2h_feral') {
    const twoHPool = scorePool(['Two-Hand'], 'mainhand');
    slotPools.MainHand = twoHPool;
    slotPlans.MainHand = curateSlotOptions(twoHPool, convenienceBias, 8);
    slotPlans.OffHand = { selected: null, options: [], maxPower: 0, lockedByTwoHand: true };
  } else {
    // 'caster' or 'ranged_2h': compare best 2H (Staff/Polearm/2H) vs best 1H + Off-Hand/Shield!
    const twoHPool = scorePool(['Two-Hand'], 'mainhand');
    const mhPool = scorePool(['Main Hand', 'One-Hand'], 'mainhand');
    const ohSlots = clsInfo.armor.Shield
      ? ['Held In Off-hand', 'Shield']
      : canDualWield
        ? ['Off Hand', 'One-Hand']
        : ['Held In Off-hand'];
    const ohPool = scorePool(ohSlots, 'offhand');

    const twoHPlan = curateSlotOptions(twoHPool, convenienceBias, 8);
    const mhPlan = curateSlotOptions(mhPool, convenienceBias, 8);
    const mhId = mhPlan.selected?.item?.id;
    const mhUniq = mhPlan.selected?.item?.uniq;
    const filteredOh = ohPool.filter((e) => !(mhUniq && e.item.id === mhId));
    const ohPlan = curateSlotOptions(filteredOh, convenienceBias, 8);

    const { skill: effEnchSkill } = getEffectiveEnchantingSkill(config);
    let twoHScore = twoHPlan.selected?.power || 0;
    let comboScore = (mhPlan.selected?.power || 0) + (ohPlan.selected?.power || 0);
    if (effEnchSkill > 0) {
      if (twoHPlan.selected) {
        twoHScore += selectEnchantsForEquipment(
          { MainHand: twoHPlan.selected },
          { faction, effectiveSkill: effEnchSkill },
          weights,
          combatProfile
        ).totalPower;
      }
      if (mhPlan.selected) {
        comboScore += selectEnchantsForEquipment(
          { MainHand: mhPlan.selected, OffHand: ohPlan.selected },
          { faction, effectiveSkill: effEnchSkill },
          weights,
          combatProfile
        ).totalPower;
      }
    }

    slotPools.MainHand = [...mhPool, ...twoHPool];
    slotPools.OffHand = filteredOh;

    if (comboScore > twoHScore * 1.02 && mhPlan.selected) {
      const mergedMH = curateSlotOptions([...mhPool, ...twoHPool], convenienceBias, 8);
      mergedMH.selected = mhPlan.selected;
      slotPlans.MainHand = mergedMH;
      slotPlans.OffHand = ohPlan;
    } else {
      const mergedMH = curateSlotOptions([...twoHPool, ...mhPool], convenienceBias, 8);
      mergedMH.selected = twoHPlan.selected || mergedMH.selected;
      slotPlans.MainHand = mergedMH;
      slotPlans.OffHand = { ...ohPlan, lockedByTwoHand: slotPlans.MainHand?.selected?.item?.slot === 'Two-Hand' };
    }
  }

  // Step 2: Multi-slot Set Bonus Optimizer (Devilsaur, Dal'Rend's, Shadowcraft, Lightforge, Elements, etc.)
  optimizeSetBonuses(slotPlans, slotPools, setsData, combatProfile, weights, convenienceBias);

  return {
    eligibleCount: eligible.length,
    weaponStyle,
    weights,
    combatProfile,
    slotPlans,
  };
}

/**
 * Computes the complete live Character Stat Overview for the currently selected 17-slot gear set,
 * including base level stats, reworked WoW: Forever racials, active talent bonuses,
 * active Item Set bonuses, active Enchantments (by Enchanting skill or full 300 at Lv 60),
 * weapon/trinket proc DPS, shield reflect DPS, active block %, and effective block value!
 */
export function computeStatOverview(equippedMap, config, talentMods, setsData = {}) {
  const { classId, specId, raceId, level } = config;
  const clsInfo = CLASSES[classId];
  const raceInfo = RACES[raceId];
  const spec = getSpec(classId, specId);
  const weights = buildEffectiveWeights(classId, specId, raceId, level, talentMods);
  const combatProfile = buildCombatProfile(classId, specId, spec, level, talentMods);

  const lvlScale = (0.18 + 0.82 * ((level - 1) / 59));
  const base = clsInfo.baseStats60;

  const gear = {
    str: 0, agi: 0, sta: 0, int: 0, spi: 0,
    arm: 0, ap: 0, rap: 0, fap: 0,
    sp: 0, sd: 0, heal: 0,
    hit: 0, crit: 0, exp: 0, haste: 0,
    def: 0, dodge: 0, parry: 0, blk: 0, bv: 0, mp5: 0,
    mhDps: 0, ohDps: 0, rDps: 0,
    ilvlSum: 0, ilvlCount: 0, convSum: 0, convCount: 0,
    totalPower: 0,
  };

  let procDps = 0;
  let reflectDps = 0;
  let mitigationDps = 0;
  let extraBlockPct = 0;

  const mainHandIs2H = equippedMap.MainHand?.item?.slot === 'Two-Hand';

  for (const [slotKey, entry] of Object.entries(equippedMap)) {
    if (!entry?.item) continue;
    if (slotKey === 'OffHand' && mainHandIs2H) continue;
    const it = entry.item;

    gear.str += it.str || 0;
    gear.agi += it.agi || 0;
    gear.sta += it.sta || 0;
    gear.int += it.int || 0;
    gear.spi += it.spi || 0;
    gear.arm += it.arm || 0;
    gear.ap += it.ap || 0;
    gear.rap += it.rap || 0;
    gear.fap += it.fap || 0;
    gear.sp += it.sp || 0;
    gear.sd += it.sd || 0;
    gear.heal += it.heal || 0;
    gear.hit += it.hit || 0;
    gear.crit += it.crit || 0;
    gear.exp += it.exp || 0;
    gear.haste += it.haste || 0;
    gear.def += it.def || 0;
    gear.dodge += it.dodge || 0;
    gear.parry += it.parry || 0;
    gear.blk += it.blk || 0;
    gear.bv += it.bv || 0;
    gear.mp5 += it.mp5 || 0;

    if (slotKey === 'MainHand' && it.dps) gear.mhDps = it.dps;
    if (slotKey === 'OffHand' && it.dps) gear.ohDps = it.dps;
    if (slotKey === 'Ranged' && it.dps) gear.rDps = it.dps;

    if (it.ilvl) { gear.ilvlSum += it.ilvl; gear.ilvlCount += 1; }
    if (entry.source?.effConv) { gear.convSum += entry.source.effConv; gear.convCount += 1; }
    gear.totalPower += entry.power || 0;

    // Accumulate evaluated weapon/trinket/shield effects (procs, reflect, block procs)
    const slotRole = slotKey === 'MainHand' ? 'mainhand' : slotKey === 'OffHand' ? 'offhand' : slotKey === 'Ranged' ? 'ranged' : 'normal';
    const eff = entry.effectEval || evaluateItemEffects(it, combatProfile, weights, slotRole);
    procDps += eff.procDps || 0;
    reflectDps += eff.reflectDps || 0;
    mitigationDps += eff.mitigationDps || 0;
    extraBlockPct += eff.extraBlockPct || 0;
  }

  // Evaluate Active Item Set Bonuses and fold them directly into character stats!
  const { activeSets, totalBonusStats, totalSetProcDps, totalSetPower } = collectActiveSets(
    equippedMap,
    setsData,
    combatProfile,
    weights
  );
  procDps += totalSetProcDps || 0;
  gear.totalPower += totalSetPower || 0;

  const setHit = +(totalBonusStats.hit || 0);
  const setCrit = +(totalBonusStats.crit || 0);
  gear.str += totalBonusStats.str || 0;
  gear.agi += totalBonusStats.agi || 0;
  gear.sta += totalBonusStats.sta || 0;
  gear.int += totalBonusStats.int || 0;
  gear.spi += totalBonusStats.spi || 0;
  gear.arm += totalBonusStats.arm || 0;
  gear.ap += totalBonusStats.ap || 0;
  gear.rap += totalBonusStats.rap || 0;
  gear.sp += totalBonusStats.sp || 0;
  gear.sd += totalBonusStats.sd || 0;
  gear.heal += totalBonusStats.heal || 0;
  gear.hit += setHit;
  gear.crit += setCrit;
  gear.exp += totalBonusStats.exp || 0;
  gear.haste += totalBonusStats.haste || 0;
  gear.def += totalBonusStats.def || 0;
  gear.dodge += totalBonusStats.dodge || 0;
  gear.parry += totalBonusStats.parry || 0;
  gear.blk += totalBonusStats.blk || 0;
  gear.bv += totalBonusStats.bv || 0;
  gear.mp5 += totalBonusStats.mp5 || 0;

  // Evaluate Active Enchantments (by user's Enchanting skill slider, OR full 300 automatically at Lv 60!)
  const { skill: effectiveEnchantSkill, mode: enchantMode } = getEffectiveEnchantingSkill(config);
  const enchantPlan = selectEnchantsForEquipment(
    equippedMap,
    {
      faction: raceInfo?.faction || 'A',
      effectiveSkill: effectiveEnchantSkill,
      overrides: config.enchantOverrides || {},
    },
    weights,
    combatProfile
  );
  procDps += enchantPlan.totalProcDps || 0;
  gear.totalPower += enchantPlan.totalPower || 0;

  const es = enchantPlan.totalStats || {};
  gear.str += es.str || 0;
  gear.agi += es.agi || 0;
  gear.sta += es.sta || 0;
  gear.int += es.int || 0;
  gear.spi += es.spi || 0;
  gear.arm += es.arm || 0;
  gear.ap += es.ap || 0;
  gear.sp += es.sp || 0;
  gear.sd += es.sd || 0;
  gear.heal += es.heal || 0;
  gear.hit += es.hit || 0;
  gear.crit += es.crit || 0;
  gear.haste += es.haste || 0;
  gear.def += es.def || 0;
  gear.blk += es.blk || 0;
  gear.mp5 += es.mp5 || 0;

  const totalStr = Math.round(base.str * lvlScale) + gear.str;
  const totalAgi = Math.round(base.agi * lvlScale) + gear.agi;
  const totalSta = Math.round(base.sta * lvlScale) + gear.sta;
  const totalInt = Math.round(base.int * lvlScale) + gear.int;
  const rawSpi = Math.round(base.spi * lvlScale) + gear.spi;
  const totalSpi = Math.round(rawSpi * (raceInfo.mods.spiritMult || 1));

  // Derived Combat Stats (WoW: Forever Dec 1 hotfix: 15 HP per Stamina above 20)
  const staHp = Math.min(20, totalSta) + Math.max(0, totalSta - 20) * 15;
  const baseHp = Math.round(base.hp * lvlScale) + staHp;
  const totalHp = Math.round(baseHp * (raceInfo.mods.hpMult || 1));
  const baseMana = base.mana > 0 ? Math.round(base.mana * lvlScale) + totalInt * 15 : 0;
  const totalMana = Math.round(baseMana * (raceInfo.mods.manaMult || 1));

  let meleeAp = level * 3 + gear.ap;
  if (classId === 'warrior' || classId === 'paladin' || classId === 'shaman') {
    meleeAp += totalStr * 2;
  } else if (classId === 'rogue' || classId === 'hunter') {
    meleeAp += totalStr + totalAgi;
  } else if (classId === 'druid') {
    meleeAp += totalStr * 2 + (specId === 'feral_cat' ? totalAgi : 0) + gear.fap;
  } else {
    meleeAp += totalStr;
  }
  const rangedAp = level * 2 + totalAgi * 2 + gear.ap + gear.rap;

  const spellPower = gear.sp + gear.sd;
  const healingPower = gear.sp + gear.heal;

  // Hit & Crit & Expertise & Haste (Unified in WoW: Forever!)
  const racialHit = raceInfo.mods.hitPct || 0;
  const talentHit = talentMods?.hitPct || 0;
  const totalHit = +(gear.hit + racialHit + talentHit).toFixed(2);

  const racialCrit = raceInfo.mods.critPct || 0;
  const talentCrit = talentMods?.critPct || 0;
  const agiToCrit = spec.roleKey === 'melee' || spec.roleKey === 'ranged' || spec.roleKey === 'tank'
    ? totalAgi / (classId === 'hunter' ? 53 : classId === 'rogue' ? 29 : 20)
    : 0;
  const intToCrit = spec.roleKey === 'caster' || spec.roleKey === 'healer'
    ? totalInt / 59.5 + 3.5
    : 0;
  const totalCrit = +(gear.crit + racialCrit + talentCrit + agiToCrit + intToCrit).toFixed(2);

  const totalExp = +gear.exp.toFixed(2);
  const totalHaste = +(gear.haste + (raceInfo.mods.hastePct || 0)).toFixed(2);
  const totalDefense = level * 5 + gear.def + (talentMods?.defense || 0);
  const totalDodge = +(gear.dodge + (raceInfo.mods.dodgePct || 0) + (talentMods?.dodgePct || 0) + totalAgi / 20).toFixed(2);
  const totalParry = +(gear.parry + (talentMods?.parryPct || 0) + (classId === 'warrior' || classId === 'paladin' || classId === 'rogue' || classId === 'hunter' ? 5 : 0)).toFixed(2);

  const hasShield = !mainHandIs2H && equippedMap.OffHand?.item?.slot === 'Shield';
  const passiveBlock = hasShield ? +(gear.blk + (talentMods?.blockPct || 0) + 5).toFixed(2) : 0;
  const activeBlockBonus = hasShield ? (talentMods?.activeBlockPct || 0) + extraBlockPct : 0;
  const activeBlock = hasShield ? +Math.min(95, passiveBlock + activeBlockBonus).toFixed(2) : 0;
  const effectiveBv = hasShield
    ? Math.round((Math.floor(totalStr / 20) + gear.bv) * (talentMods?.blockValueMult || 1))
    : 0;

  // Target caps adjusted for level (at 60 = raid boss target; leveling = same-level/+1 mob target)
  const hitCapTarget = level >= 58 ? spec.hitCap : (spec.roleKey === 'caster' ? 4 : spec.roleKey === 'healer' ? 0 : 5);
  const expCapTarget = level >= 58 ? spec.expCap : (spec.expCap > 0 ? 3 : 0);

  return {
    str: totalStr, agi: totalAgi, sta: totalSta, int: totalInt, spi: totalSpi,
    gearStr: gear.str, gearAgi: gear.agi, gearSta: gear.sta, gearInt: gear.int, gearSpi: gear.spi,
    armor: gear.arm + totalAgi * 2,
    hp: totalHp, mana: totalMana,
    meleeAp, rangedAp, spellPower, healingPower,
    hit: totalHit, gearHit: +gear.hit.toFixed(2), setHit: +setHit.toFixed(2), racialHit, talentHit, hitCapTarget,
    crit: totalCrit, gearCrit: +gear.crit.toFixed(2), setCrit: +setCrit.toFixed(2), racialCrit, talentCrit,
    exp: totalExp, expCapTarget,
    haste: totalHaste,
    defense: totalDefense, dodge: totalDodge, parry: totalParry,
    hasShield,
    block: passiveBlock,
    activeBlock,
    extraBlockPct: +extraBlockPct.toFixed(1),
    bv: gear.bv,
    effectiveBv,
    mp5: gear.mp5,
    mhDps: gear.mhDps, ohDps: gear.ohDps, rDps: gear.rDps,
    procDps: +procDps.toFixed(1),
    reflectDps: +reflectDps.toFixed(1),
    mitigationDps: +mitigationDps.toFixed(1),
    activeSets,
    enchants: enchantPlan.bySlot,
    effectiveEnchantSkill,
    enchantMode,
    combatProfile,
    avgIlvl: gear.ilvlCount ? +(gear.ilvlSum / gear.ilvlCount).toFixed(1) : 0,
    avgConvenience: gear.convCount ? Math.round(gear.convSum / gear.convCount) : 0,
    totalPower: Math.round(gear.totalPower),
  };
}

/**
 * Groups the currently selected gear set into an actionable Step-by-Step Acquisition Roadmap!
 */
export function buildAcquisitionRoadmap(equippedMap) {
  const groups = {
    'Guaranteed Quests & Vendors': [],
    'Crafted & Auction House BoEs': [],
    '5-Man Dungeons & Undermine Reals': [],
    'Open World Drops & Farms': [],
    'Phase 1 Raids (Hyjal / Barrow Deeps / Onyxia)': [],
  };

  const mainHandIs2H = equippedMap.MainHand?.item?.slot === 'Two-Hand';

  for (const slotDef of GEAR_SLOTS) {
    const entry = equippedMap[slotDef.key];
    if (!entry?.item) continue;
    if (slotDef.key === 'OffHand' && mainHandIs2H) continue;

    const s = entry.source;
    const row = { slotLabel: slotDef.label, slotKey: slotDef.key, ...entry };

    if (s.k === 'raid') {
      groups['Phase 1 Raids (Hyjal / Barrow Deeps / Onyxia)'].push(row);
    } else if (s.k === 'reals' || (DUNGEON_ZONES.has(s.z) && s.k !== 'quest') || (s.k === 'quest' && DUNGEON_ZONES.has(s.z))) {
      groups['5-Man Dungeons & Undermine Reals'].push(row);
    } else if (s.k === 'quest' || s.k === 'vendor' || s.k === 'pvp') {
      groups['Guaranteed Quests & Vendors'].push(row);
    } else if (s.k === 'crafted' || (!entry.item.bop && s.k === 'drop')) {
      groups['Crafted & Auction House BoEs'].push(row);
    } else {
      groups['Open World Drops & Farms'].push(row);
    }
  }

  return Object.entries(groups)
    .filter(([, rows]) => rows.length > 0)
    .map(([title, rows]) => ({
      title,
      rows: rows.sort((a, b) => (b.source.effConv || 0) - (a.source.effConv || 0)),
    }));
}

// ============================================================================
// Forward-to-60 Profession Recommender (Gold Star #1 & Silver Star #2)
// ============================================================================
const profRecCache = new Map();
let lockedProfCacheItemsRef = null;
let lockedProfByIdCache = new Map();

function getLockedProfIndex(allItems) {
  if (lockedProfCacheItemsRef === allItems) return lockedProfByIdCache;
  const map = new Map();
  for (const it of allItems) {
    if (it.rp) {
      map.set(it.id, it.rp);
    } else if (it.bop) {
      const srcs = it.src || [];
      const crafted = srcs.find((s) => s.k === 'crafted');
      if (crafted && !srcs.some((s) => s.k !== 'crafted')) {
        map.set(it.id, crafted.n);
      }
    }
  }
  lockedProfCacheItemsRef = allItems;
  lockedProfByIdCache = map;
  return map;
}

function mapItemToEquipSlotForRec(it, clsInfo, spec, weaponStyle) {
  const sl = it.slot;
  if (sl === 'Thrown') {
    if (clsInfo.id === 'hunter') return null;
    return 'Ranged';
  }
  if (sl === 'Relic') {
    const fl = (it.fx || '').toLowerCase();
    // Avoid crediting Feral-only idols (e.g. Rip/Shred/Rake) to Balance or Restoration Druids
    if (clsInfo.id === 'druid' && (spec.roleKey === 'caster' || spec.roleKey === 'healer')) {
      if (/\b(rip|shred|rake|claw|swipe|maul|ferocious bite)\b/.test(fl)) return null;
    }
    return 'Ranged';
  }
  if (sl === 'Ranged') return 'Ranged';
  if (sl === 'Shield') {
    if (spec.roleKey === 'tank' || weaponStyle === '1h_shield' || weaponStyle === 'caster') return 'OffHand';
    return null;
  }
  if (sl === 'Held In Off-hand') {
    if (spec.roleKey === 'caster' || spec.roleKey === 'healer') return 'OffHand';
    return null;
  }
  if (sl === 'Two-Hand') {
    if (weaponStyle === '2h' || weaponStyle === '2h_feral' || weaponStyle === 'caster' || weaponStyle === 'ranged_2h') {
      return 'MainHand';
    }
    return null;
  }
  if (sl === 'Main Hand' || sl === 'One-Hand') {
    if (weaponStyle === '2h' || weaponStyle === '2h_feral') return null;
    return 'MainHand';
  }
  if (sl === 'Off Hand') {
    if (weaponStyle === 'dw' || weaponStyle === 'dw_dagger' || weaponStyle === 'dw_sword') return 'OffHand';
    return null;
  }
  return sl;
}

const PROF_SYNERGY_BLURBS = {
  Engineering: 'Goblin Sapper, Battle Chicken haste, explosives & gadgets',
  Blacksmithing: 'BoP plate/weapons, sharpening stones & endgame plate crafts',
  Tailoring: 'BoP class robes, spell-school cloth & endgame caster crafts',
  Leatherworking: 'BoP leather/mail gear, armor kits & Devilsaur/Stormshroud crafts',
  Enchanting: 'Heart of the Mountain trinkets, BoP relics/wands & self-enchanting',
  Alchemy: "Alchemist's Stone (+40% potions), flasks, elixirs & mana sustain",
};

/**
 * Evaluates all 6 crafting professions from the character's current level forward through Level 60,
 * combining actual BoP / profession-required gear power gains with WoW: Forever profession utility.
 * Awards a Gold Star (#1) to the top profession and a Silver Star (#2) to the runner-up.
 */
export function recommendProfessions(allItems, config, talentsData) {
  const {
    classId, specId, raceId, level,
    includeDungeons = true, includeRaids = false, includePvp = false,
  } = config;
  const clampedLvl = Math.max(1, Math.min(60, Math.floor(level || 60)));
  // Bucket checkpoints cleanly so dragging between nearby low levels stays super fast
  const lvlBucket = clampedLvl >= 58 ? 60 : clampedLvl >= 50 ? 50 : clampedLvl >= 40 ? 40 : clampedLvl >= 30 ? 30 : 20;
  const cacheKey = `${classId}|${specId}|${raceId}|${lvlBucket}|${includeDungeons ? 1 : 0}|${includeRaids ? 1 : 0}|${includePvp ? 1 : 0}`;
  if (profRecCache.has(cacheKey)) {
    return profRecCache.get(cacheKey);
  }

  const clsInfo = CLASSES[classId];
  const raceInfo = RACES[raceId];
  const spec = getSpec(classId, specId);
  const role = spec.roleKey;
  const faction = raceInfo?.faction || 'A';
  const profIds = CRAFTING_PROFESSIONS.map((p) => p.id);
  const lockedProfById = getLockedProfIndex(allItems);

  // Forward checkpoints from current level through 60 (always evaluates Level 60 endgame!)
  const cpSet = new Set([60]);
  if (lvlBucket < 58) cpSet.add(50);
  if (lvlBucket < 40) cpSet.add(35);
  const checkpoints = [...cpSet].sort((a, b) => a - b);

  // Pre-filter items equippable by this class at 60 (excluding trade tools)
  const classItems = allItems.filter(
    (it) => isItemEquippable(it, classId, 60, null) && !/blacksmith hammer|mining pick|skinning knife/i.test(it.name || '')
  );

  const scores = {};
  const bestItems = {};
  for (const pid of profIds) {
    scores[pid] = 0;
    bestItems[pid] = new Map();
  }

  const ct = talentsData?.[classId];

  for (const lvl of checkpoints) {
    const cpWeight = lvl >= 58 ? 1.0 : lvl >= 50 ? 0.5 : 0.25;
    const alloc = ct ? getRecommendedAllocation(ct, specId, lvl) : {};
    const tmods = ct ? analyzeTalentModifiers(classId, specId, ct.trees, alloc) : null;
    const weights = buildEffectiveWeights(classId, specId, raceId, lvl, tmods);
    const profile = buildCombatProfile(classId, specId, spec, lvl, tmods);
    const weaponStyle = tmods?.weaponOverride || spec.weaponStyle;

    const nonProfBest = {};
    const profBest = {};
    for (const pid of profIds) profBest[pid] = {};

    for (const it of classItems) {
      if ((it.req || 0) > lvl) continue;
      if (it.cls === 'Armor' && lvl < (clsInfo.armor[it.sub] ?? 99)) continue;
      const eqSlot = mapItemToEquipSlotForRec(it, clsInfo, spec, weaponStyle);
      if (!eqSlot) continue;

      const src = getBestEligibleSource(it, {
        classId, faction, level: lvl, includeDungeons, includeRaids, includePvp, enabledProfessions: null,
      });
      if (!src) continue;

      const slotRole = eqSlot === 'MainHand' ? 'mainhand' : eqSlot === 'OffHand' ? 'offhand' : eqSlot === 'Ranged' ? 'ranged' : 'normal';
      const pwr = scoreItem(it, weights, spec, lvl, slotRole, 1.0, profile);
      const lp = lockedProfById.get(it.id);

      if (!lp) {
        if (!nonProfBest[eqSlot] || pwr > nonProfBest[eqSlot]) nonProfBest[eqSlot] = pwr;
      } else if (profBest[lp]) {
        if (!profBest[lp][eqSlot] || pwr > profBest[lp][eqSlot].pwr) {
          profBest[lp][eqSlot] = { pwr, it };
        }
      }
    }

    for (const pid of profIds) {
      for (const [eqSlot, entry] of Object.entries(profBest[pid])) {
        const basePwr = Math.max(15, nonProfBest[eqSlot] || 15);
        const ratio = entry.pwr / basePwr;
        if (ratio >= 0.85 && entry.pwr >= 12) {
          const upgradeDelta = Math.max(0, entry.pwr - basePwr);
          const slotGain = (upgradeDelta / Math.max(40, basePwr)) * 85 + Math.min(1.05, ratio) * 10;
          scores[pid] += slotGain * cpWeight;
          const prev = bestItems[pid].get(entry.it.name) || 0;
          if (slotGain * cpWeight > prev) bestItems[pid].set(entry.it.name, slotGain * cpWeight);
        }
      }
    }
  }

  // Forward-to-60 WoW: Forever profession utility & raid/leveling synergy
  const synergy = {
    Engineering:
      role === 'tank' ? 36 : role === 'melee' ? 38 : role === 'ranged' ? 34 : role === 'caster' ? 26 : 14,
    Blacksmithing:
      clsInfo.armor.Plate ? (role === 'tank' ? 28 : role === 'melee' ? 30 : 12) : 0,
    Tailoring:
      classId === 'priest' || classId === 'mage' || classId === 'warlock' ? (role === 'healer' ? 28 : 26) : 0,
    Leatherworking:
      classId === 'rogue' || classId === 'hunter' || classId === 'druid' || classId === 'shaman'
        ? (role === 'melee' || role === 'ranged' ? 26 : role === 'tank' ? 24 : 18)
        : 0,
    Enchanting:
      (clsInfo.relicType ? 16 : 12) + (role === 'tank' ? 10 : role === 'caster' || role === 'healer' ? 11 : 6),
    Alchemy:
      role === 'healer' ? 25 : role === 'caster' ? 19 : clsInfo.resource === 'Mana' ? 15 : 10,
  };

  for (const pid of profIds) {
    scores[pid] += synergy[pid] || 0;
  }

  const ranked = profIds
    .map((pid) => ({
      id: pid,
      score: +scores[pid].toFixed(1),
      topItems: [...bestItems[pid].entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map((x) => x[0]),
    }))
    .sort((a, b) => b.score - a.score);

  const byId = {};
  ranked.forEach((entry, idx) => {
    const rank = idx + 1;
    const star = rank === 1 ? 'gold' : rank === 2 ? 'silver' : null;
    const itemStr = entry.topItems.length ? `Key unlocks: ${entry.topItems.join(', ')}. ` : '';
    const blurb = PROF_SYNERGY_BLURBS[entry.id] || '';
    const prefix = rank === 1 ? '★ #1 Most Recommended (to Lv 60): ' : rank === 2 ? '★ #2 Runner-Up (to Lv 60): ' : '';
    byId[entry.id] = {
      ...entry,
      rank,
      star,
      reason: `${prefix}${itemStr}${blurb}`.trim(),
    };
  });

  const result = {
    gold: ranked[0]?.id || null,
    silver: ranked[1]?.id || null,
    byId,
    ranked,
  };

  if (profRecCache.size > 64) profRecCache.clear();
  profRecCache.set(cacheKey, result);
  return result;
}
