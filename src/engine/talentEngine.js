/**
 * WoW: Forever Talent Tree Engine
 * - Enforces authentic 7-row talent rules (5 pts per tier, prereq locks, level-based budget)
 * - Scales recommended presets cleanly to any character level (1–60)
 * - Extracts live mechanical stat & gearing modifiers from the player's edited talent choices
 */

export function getMaxTalentPoints(level) {
  return Math.max(0, Math.min(51, Math.floor(level) - 9));
}

export function talentKey(treeIdx, r, c) {
  return `${treeIdx}-${r}-${c}`;
}

export function getTreePoints(alloc, treeIdx) {
  let sum = 0;
  for (const [k, v] of Object.entries(alloc)) {
    if (v > 0 && k.startsWith(`${treeIdx}-`)) sum += v;
  }
  return sum;
}

export function getTotalPoints(alloc) {
  let sum = 0;
  for (const v of Object.values(alloc)) sum += v || 0;
  return sum;
}

export function getRowPoints(alloc, treeIdx, maxRowInclusive) {
  let sum = 0;
  for (const [k, v] of Object.entries(alloc)) {
    if (!v) continue;
    const [ti, r] = k.split('-').map(Number);
    if (ti === treeIdx && r <= maxRowInclusive) sum += v;
  }
  return sum;
}

export function getRecommendedAllocation(classTalents, specId, level) {
  const budget = getMaxTalentPoints(level);
  const order = classTalents?.presets?.[specId] || [];
  const alloc = {};
  for (let i = 0; i < Math.min(budget, order.length); i++) {
    const k = order[i];
    alloc[k] = (alloc[k] || 0) + 1;
  }
  return alloc;
}

export function canAddTalent(trees, alloc, treeIdx, tal, maxBudget) {
  const total = getTotalPoints(alloc);
  if (total >= maxBudget) return false;
  const k = talentKey(treeIdx, tal.r, tal.c);
  const cur = alloc[k] || 0;
  if (cur >= tal.max) return false;
  if (getTreePoints(alloc, treeIdx) < tal.r * 5) return false;
  if (tal.pre) {
    const [pr, pc] = tal.pre;
    const preTal = trees[treeIdx].talents.find((t) => t.r === pr && t.c === pc);
    if (preTal) {
      const pk = talentKey(treeIdx, pr, pc);
      if ((alloc[pk] || 0) < preTal.max) return false;
    }
  }
  return true;
}

export function canRemoveTalent(trees, alloc, treeIdx, tal) {
  const k = talentKey(treeIdx, tal.r, tal.c);
  const cur = alloc[k] || 0;
  if (cur <= 0) return false;

  // Check if any dependent talent requires this node
  for (const other of trees[treeIdx].talents) {
    if (other.pre && other.pre[0] === tal.r && other.pre[1] === tal.c) {
      const ok = talentKey(treeIdx, other.r, other.c);
      if ((alloc[ok] || 0) > 0) return false;
    }
  }

  // Simulate removing 1 point and verify all higher rows still satisfy row * 5
  const next = { ...alloc, [k]: cur - 1 };
  let maxActiveRow = 0;
  for (const other of trees[treeIdx].talents) {
    const ok = talentKey(treeIdx, other.r, other.c);
    if ((next[ok] || 0) > 0 && other.r > maxActiveRow) {
      maxActiveRow = other.r;
    }
  }
  for (let row = 1; row <= maxActiveRow; row++) {
    const hasInRow = trees[treeIdx].talents.some(
      (t) => t.r === row && (next[talentKey(treeIdx, t.r, t.c)] || 0) > 0
    );
    if (hasInRow && getRowPoints(next, treeIdx, row - 1) < row * 5) {
      return false;
    }
  }
  return true;
}

export function formatTalentDesc(tal, rank) {
  if (!tal) return '';
  if (Array.isArray(tal.rdescs) && tal.rdescs.length > 0) {
    const idx = Math.max(0, Math.min((rank || 1) - 1, tal.rdescs.length - 1));
    return tal.rdescs[idx] || tal.desc || '';
  }
  if (!tal.desc) return '';
  const idx = Math.max(0, Math.min((rank || 1) - 1, (tal.ranks?.length || 1) - 1));
  const vals = tal.ranks?.[idx] || [];
  let text = tal.desc;
  vals.forEach((v, i) => {
    text = text.replaceAll(`{${i}}`, String(v));
  });
  return text;
}

/**
 * Inspects the user's ACTUAL edited talent points and computes:
 * - Passive hit/crit/dodge/defense/armor bonuses from talents
 * - Dynamic stat-weight adjustments (e.g., Champion of the Light, Mental Dexterity, Careful Aim)
 * - Weapon style overrides (e.g., 2H vs Dual Wield vs Shield vs Daggers)
 * - Clear human-readable synergy pills for the UI
 */
export function analyzeTalentModifiers(classId, specId, trees, alloc) {
  const mods = {
    hitPct: 0,
    critPct: 0,
    dodgePct: 0,
    parryPct: 0,
    blockPct: 0,
    activeBlockPct: 0,
    blockValueMult: 1,
    defense: 0,
    weaponOverride: null, // '2h' | 'dw' | 'dw_dagger' | '1h_shield' | null
    weightDeltas: {},
    synergies: [],
    combat: {
      extraAttackRate: 0,   // extra attacks per melee hit (e.g. Sword Spec, Reckoning)
      hasteMult: 1,         // talent melee/spell speed multiplier (e.g. Flurry)
      instantHitsPerSec: 0, // class/talent instant strikes per sec (e.g. Stormstrike, Crusader Strike)
      holyShield: 0,
      redoubt: 0,
      shieldSpec: 0,
      shieldsworn: 0,
      unsealedWrath: 0,
    },
  };

  if (!trees) return mods;

  const getRankByName = (pattern) => {
    const rx = pattern instanceof RegExp ? pattern : new RegExp(`^${pattern}$`, 'i');
    for (let ti = 0; ti < trees.length; ti++) {
      for (const tal of trees[ti].talents) {
        if (rx.test(tal.name)) {
          const pts = alloc[talentKey(ti, tal.r, tal.c)] || 0;
          if (pts > 0) return { pts, tal, ti };
        }
      }
    }
    return { pts: 0, tal: null, ti: -1 };
  };

  const addWeight = (stat, delta) => {
    mods.weightDeltas[stat] = (mods.weightDeltas[stat] || 0) + delta;
  };

  // --- WARRIOR ---
  if (classId === 'warrior') {
    const cruelty = getRankByName(/^Cruelty$/i);
    if (cruelty.pts) {
      mods.critPct += cruelty.pts;
      mods.synergies.push(`Cruelty (+${cruelty.pts}% Crit)`);
    }
    const flurry = getRankByName(/^Flurry$/i);
    if (flurry.pts) {
      mods.combat.hasteMult += flurry.pts * 0.04; // average uptime-weighted melee haste
      mods.synergies.push(`Flurry (+${flurry.pts * 5}% Haste on crit)`);
    }
    const swordSpec = getRankByName(/Sword Specialization|Weaponmaster/i);
    if (swordSpec.pts) {
      mods.combat.extraAttackRate += swordSpec.pts * 0.01;
      mods.synergies.push(`${swordSpec.tal.name} (+${swordSpec.pts}% Extra Attack)`);
    }
    const twoH = getRankByName(/Two-Handed Weapon Specialization/i);
    const dwSpec = getRankByName(/Dual Wield Specialization/i);
    const shieldSpec = getRankByName(/^Shield Specialization$/i);
    const shieldSlam = getRankByName(/^Shield Slam$/i);
    if (shieldSpec.pts) {
      mods.blockPct += shieldSpec.pts;
      mods.combat.shieldSpec = shieldSpec.pts;
    }
    if ((shieldSlam.pts || shieldSpec.pts) && getTreePoints(alloc, 2) >= 15) {
      mods.weaponOverride = '1h_shield';
      mods.activeBlockPct += 22; // Shield Block active uptime contribution
      if (shieldSlam.pts) {
        addWeight('bv', 1.4); // Shield Slam scales directly with Shield Block Value
        mods.synergies.push('Shield Slam (Block Value → Threat & DPS)');
      } else {
        mods.synergies.push('Shield Talents → 1H + Shield');
      }
    } else if (dwSpec.pts >= 2 && getTreePoints(alloc, 1) >= getTreePoints(alloc, 0)) {
      mods.weaponOverride = 'dw';
      mods.synergies.push('Dual Wield Spec → Dual 1H Weapons');
    } else if (twoH.pts >= 2) {
      mods.weaponOverride = '2h';
      mods.synergies.push('2H Weapon Spec → Slow Two-Hander');
    }
    const antic = getRankByName(/Anticipation/i);
    if (antic.pts) {
      mods.defense += antic.pts * 2;
      mods.synergies.push(`Anticipation (+${antic.pts * 2} Defense)`);
    }
    const defl = getRankByName(/^Deflection$/i);
    if (defl.pts) mods.parryPct += defl.pts;
  }

  // --- PALADIN ---
  if (classId === 'paladin') {
    const prec = getRankByName(/Divine Precision|^Precision$/i);
    if (prec.pts) {
      const bonus = prec.pts * (prec.tal.max === 2 ? 4 : 1);
      mods.hitPct += Math.min(bonus, 8);
      mods.synergies.push(`${prec.tal.name} (+${Math.min(bonus, 8)}% Hit)`);
    }
    const conv = getRankByName(/^Conviction$|Holy Power/i);
    if (conv.pts) {
      mods.critPct += conv.pts;
      mods.synergies.push(`${conv.tal.name} (+${conv.pts}% Crit)`);
    }
    const champ = getRankByName(/Champion of the Light/i);
    if (champ.pts) {
      const pct = champ.pts * 12;
      addWeight('int', champ.pts * 0.28);
      mods.synergies.push(`Champion of the Light (${pct}% Int → Spell Power)`);
    }
    const unw = getRankByName(/^Unsealed Wrath$/i);
    if (unw.pts) {
      mods.combat.unsealedWrath = 1;
      mods.combat.instantHitsPerSec += 0.12;
    }
    const reck = getRankByName(/^Reckoning$/i);
    if (reck.pts) {
      mods.combat.extraAttackRate += reck.pts * 0.025;
      mods.synergies.push(`Reckoning (Extra Attacks when struck)`);
    }
    const redoubt = getRankByName(/^Redoubt$/i);
    if (redoubt.pts) {
      mods.combat.redoubt = redoubt.pts;
      const effRedoubt = Math.round(redoubt.pts * 2.4 * 10) / 10; // up to +12% effective avg block from +30% proc
      mods.activeBlockPct += effRedoubt;
      mods.synergies.push(`Redoubt (+${redoubt.pts * 6}% Block proc)`);
    }
    const pShieldSpec = getRankByName(/^Shield Specialization$/i);
    if (pShieldSpec.pts) {
      mods.combat.shieldSpec = pShieldSpec.pts;
      mods.blockValueMult += pShieldSpec.pts * 0.15; // +15/30% Shield Block Value!
      addWeight('bv', pShieldSpec.pts * 0.75);
      mods.synergies.push(`Shield Spec (+${pShieldSpec.pts * 15}% Block Value)`);
    }
    const holyShield = getRankByName(/^Holy Shield$/i);
    if (holyShield.pts) {
      mods.combat.holyShield = holyShield.pts;
      mods.activeBlockPct += 24; // +30% Block Chance during Holy Shield (~80% uptime)
      addWeight('blk', 2.4);
      addWeight('bv', 1.1);
      mods.synergies.push('Holy Shield (+30% Block & Holy Reflect)');
    }
    const shieldsworn = getRankByName(/^Shieldsworn$/i);
    if (shieldsworn.pts) {
      mods.combat.shieldsworn = 1;
      mods.blockPct += 4;
      addWeight('bv', 1.0);
      addWeight('blk', 1.8);
      mods.synergies.push('Shieldsworn (Block Threat & Mitigation)');
    }
    const twoH = getRankByName(/Two-Handed Weapon Specialization/i);
    if (getTreePoints(alloc, 1) >= 15 && (holyShield.pts || pShieldSpec.pts || redoubt.pts)) {
      mods.weaponOverride = '1h_shield';
      if (!holyShield.pts) mods.synergies.push('Protection Talents → 1H + Shield');
    } else if (twoH.pts >= 2) {
      mods.weaponOverride = '2h';
      mods.synergies.push('2H Spec → Slow Two-Hander');
    }
    const antic = getRankByName(/Anticipation/i);
    if (antic.pts) mods.defense += antic.pts * 2;
  }

  // --- HUNTER ---
  if (classId === 'hunter') {
    const sure = getRankByName(/Surefooted/i);
    if (sure.pts) {
      mods.hitPct += sure.pts;
      mods.synergies.push(`Surefooted (+${sure.pts}% Hit)`);
    }
    const lethal = getRankByName(/Lethal Shots/i);
    if (lethal.pts) {
      mods.critPct += lethal.pts;
      mods.synergies.push(`Lethal Shots (+${lethal.pts}% Crit)`);
    }
    const killer = getRankByName(/Killer Instinct/i);
    if (killer.pts) mods.critPct += killer.pts;
    const careful = getRankByName(/Careful Aim/i);
    if (careful.pts) {
      addWeight('int', careful.pts * 0.35);
      mods.synergies.push('Careful Aim (Intellect → Ranged AP)');
    }
    const lRef = getRankByName(/Lightning Reflexes/i);
    if (lRef.pts) {
      addWeight('agi', lRef.pts * 0.14);
      mods.synergies.push(`Lightning Reflexes (+${lRef.pts * 3}% Agility scaling)`);
    }
    const lacerate = getRankByName(/Lacerating Strikes|Savage Strikes/i);
    if (lacerate.pts && getTreePoints(alloc, 2) >= 20) {
      addWeight('dps', 4.5);
      mods.synergies.push('Survival Melee Weaving → Melee Weapon DPS Boosted');
    }
  }

  // --- ROGUE ---
  if (classId === 'rogue') {
    const prec = getRankByName(/^Precision$/i);
    if (prec.pts) {
      mods.hitPct += prec.pts;
      mods.synergies.push(`Precision (+${prec.pts}% Hit)`);
    }
    const wexp = getRankByName(/^Weapon Expertise$/i);
    if (wexp.pts) {
      const expBonus = wexp.pts >= 2 ? 5 : 3;
      mods.synergies.push(`Weapon Expertise (+${expBonus}% Expertise)`);
    }
    const malice = getRankByName(/^Malice$/i);
    if (malice.pts) {
      mods.critPct += malice.pts;
      mods.synergies.push(`Malice (+${malice.pts}% Crit)`);
    }
    const swordSpec = getRankByName(/Sword Specialization/i);
    if (swordSpec.pts) {
      mods.combat.extraAttackRate += swordSpec.pts * 0.01;
      mods.synergies.push(`Sword Spec (+${swordSpec.pts}% Extra Attack)`);
    }
    const dagger = getRankByName(/Mutilate|Improved Backstab|Opportunity|Dagger Specialization/i);
    if (dagger.pts && (getTreePoints(alloc, 0) >= 15 || getTreePoints(alloc, 2) >= 15)) {
      mods.weaponOverride = 'dw_dagger';
      mods.synergies.push(`${dagger.tal.name} → Prioritizes Daggers`);
    } else if (getTreePoints(alloc, 1) >= 15) {
      mods.weaponOverride = 'dw_sword';
      mods.synergies.push('Combat Tree → Slow MH Sword/Mace/Fist');
    }
  }

  // --- PRIEST ---
  if (classId === 'priest') {
    const sf = getRankByName(/Shadow Focus/i);
    if (sf.pts) {
      mods.hitPct += sf.pts * 2;
      mods.synergies.push(`Shadow Focus (+${sf.pts * 2}% Shadow Hit)`);
    }
    const hs = getRankByName(/Holy Specialization/i);
    if (hs.pts) {
      mods.critPct += hs.pts;
      mods.synergies.push(`Holy Spec (+${hs.pts}% Holy Crit)`);
    }
    const sg = getRankByName(/Spiritual Guidance/i);
    if (sg.pts) {
      addWeight('spi', sg.pts * 0.25);
      mods.synergies.push('Spiritual Guidance (Spirit → Spell/Heal Power)');
    }
  }

  // --- SHAMAN ---
  if (classId === 'shaman') {
    const prec = getRankByName(/Tidal Focus|Nature's Guidance|^Precision$/i);
    if (prec.pts) {
      const bonus = prec.tal.name === 'Precision' ? prec.pts * 2 : prec.pts;
      mods.hitPct += bonus;
      mods.synergies.push(`${prec.tal.name} (+${bonus}% Hit)`);
    }
    const mw = getRankByName(/^Maelstrom Weapon$/i);
    if (mw.pts) {
      const spellHit = [0, 1, 3, 5, 7, 9][Math.min(5, mw.pts)] || 0;
      mods.synergies.push(`Maelstrom Weapon (+${spellHit}% Spell Hit)`);
    }
    const cot = getRankByName(/Call of Thunder|Tidal Mastery|Thundering Strikes/i);
    if (cot.pts) {
      const bonus = cot.tal.name === 'Call of Thunder' ? 5 : cot.pts;
      mods.critPct += bonus;
      mods.synergies.push(`${cot.tal.name} (+${bonus}% Crit)`);
    }
    const flurry = getRankByName(/^Flurry$/i);
    if (flurry.pts) {
      mods.combat.hasteMult += flurry.pts * 0.045;
      mods.synergies.push(`Flurry (+${flurry.pts * 6}% Attack Speed)`);
    }
    const stormstrike = getRankByName(/^Stormstrike$/i);
    if (stormstrike.pts) {
      mods.combat.instantHitsPerSec += 0.12; // Stormstrike extra melee swing + Nature debuff
      mods.synergies.push('Stormstrike + Windfury Extra Attacks');
    }
    const md = getRankByName(/Mental Dexterity/i);
    if (md.pts) {
      addWeight('int', md.pts * 0.2);
      mods.synergies.push(`Mental Dexterity (${md.pts * 50}% Int → Attack Power)`);
    }
    const twoH = getRankByName(/Two-Handed Axes and Maces|Stormstrike/i);
    if (twoH.pts && getTreePoints(alloc, 1) >= 15) {
      mods.weaponOverride = '2h';
      mods.combat.extraAttackRate += 0.40; // Windfury Weapon (20% for 2 extra attacks!)
      if (!stormstrike.pts) mods.synergies.push('Enhancement → Heavy 2H + Windfury');
    }
  }

  // --- MAGE ---
  if (classId === 'mage') {
    const ep = getRankByName(/^Precision$|Elemental Precision/i);
    if (ep.pts) {
      mods.hitPct += ep.pts * 2;
      mods.synergies.push(`${ep.tal.name} (+${ep.pts * 2}% Spell Hit)`);
    }
    const cm = getRankByName(/Critical Mass|Arcane Instability/i);
    if (cm.pts) {
      const bonus = cm.tal.name === 'Critical Mass' ? cm.pts * 2 : cm.pts;
      mods.critPct += bonus;
      mods.synergies.push(`${cm.tal.name} (+${bonus}% Crit)`);
    }
    const ab = getRankByName(/Arcane Blast|Arcane Mind/i);
    if (ab.pts && getTreePoints(alloc, 0) >= 11) {
      addWeight('int', 0.45);
      mods.synergies.push('Arcane Blast → Boosted Intellect Scaling');
    }
  }

  // --- WARLOCK ---
  if (classId === 'warlock') {
    const sup = getRankByName(/Suppression/i);
    if (sup.pts) {
      mods.hitPct += sup.pts * 2;
      mods.synergies.push(`Suppression (+${sup.pts * 2}% Affliction Hit)`);
    }
    const dev = getRankByName(/Devastation/i);
    if (dev.pts) {
      mods.critPct += dev.pts;
      mods.synergies.push(`Devastation (+${dev.pts}% Destruction Crit)`);
    }
    const dEm = getRankByName(/Demonic Embrace/i);
    if (dEm.pts) {
      addWeight('sta', dEm.pts * 0.15);
      mods.synergies.push('Demonic Embrace (+Stamina Scaling)');
    }
  }

  // --- DRUID ---
  if (classId === 'druid') {
    const thick = getRankByName(/Thick Hide|Feral Instinct/i);
    if (thick.pts && specId === 'feral_bear') {
      addWeight('arm', 0.08);
      mods.synergies.push('Bear Mitigation Talents → Bonus Armor Valued');
    }
    const lotp = getRankByName(/Leader of the Pack|Moonkin Form/i);
    if (lotp.pts) {
      mods.critPct += 3;
      mods.synergies.push(`${lotp.tal.name} (+3% Aura Crit)`);
    }
    const bop = getRankByName(/Balance of Power/i);
    if (bop.pts) {
      mods.hitPct += bop.pts * 2;
      mods.synergies.push(`Balance of Power (+${bop.pts * 2}% Spell Hit)`);
    }
    const bloom = getRankByName(/Bloom|Gift of Nature/i);
    if (bloom.pts && getTreePoints(alloc, 2) >= 20) {
      addWeight('spi', 0.35);
      mods.synergies.push('Restoration HoTs / Bloom → Spirit & Crit Boosted');
    }
  }

  return mods;
}
