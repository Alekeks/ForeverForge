// ============================================================================
// World of Warcraft: Forever — Sophisticated Effect, Proc, Block & Set Engine
// Evaluates:
//   1. Class/spec/talent combat cadence (Shaman Windfury + Stormstrike extra
//      attacks, Warrior/Rogue Sword Spec & instant strikes, Feral shapeshift
//      weapon-proc exclusion, Prot Paladin Holy Shield + Redoubt + Shieldsworn
//      active block chance & reflect synergy, Prot Warrior Shield Block & Slam)
//   2. Weapon chance-on-hit effects (extra attacks, direct damage bolts, DoTs,
//      temporary stat/haste procs, armor shred / spell vulnerability debuffs)
//   3. Shield Block Chance, inherent Block Value, and reactive On-Block /
//      When-Struck damage reflect & mitigation procs
//   4. On-Use trinkets/weapons & item set bonuses (both stat & proc bonuses)
// ============================================================================

/**
 * Builds a realistic combat cadence & defensive profile for the character's
 * class, spec, level, and active talent selections.
 */
export function buildCombatProfile(classId, specId, spec, level, talentMods) {
  const cm = talentMods?.combat || {};
  const roleKey = spec?.roleKey || 'melee';
  const isTank = roleKey === 'tank';
  const isMelee = roleKey === 'melee' || isTank;
  const isRanged = roleKey === 'ranged';
  const isCaster = roleKey === 'caster';
  const isHealer = roleKey === 'healer';
  const isFeral = classId === 'druid' && (specId === 'feral_cat' || specId === 'feral_bear');

  // Base instant-attack cadence per class/spec (yellow hits that can trigger procs)
  let instantHitsPerSec = cm.instantHitsPerSec || 0;
  let hasteMult = cm.hasteMult || 1.0;
  let extraAttackRate = cm.extraAttackRate || 0; // extra melee hits generated per melee hit

  if (classId === 'shaman' && specId === 'enhancement') {
    // Windfury Weapon unlocks at Lv 30: 20% chance for 2 extra swings (+0.40x extra hits!)
    if (level >= 30 && extraAttackRate < 0.40) extraAttackRate += 0.40;
    if (level >= 40 && instantHitsPerSec < 0.10) instantHitsPerSec += 0.10; // Stormstrike
  } else if (classId === 'warrior') {
    instantHitsPerSec += isTank ? 0.35 : 0.32; // BT/MS/WW/HS or Shield Slam/Revenge/HS
  } else if (classId === 'rogue') {
    instantHitsPerSec += 0.34; // SS/Mutilate/Backstab/Hemo + finishers
    hasteMult *= 1.24; // Slice and Dice sustained attack speed
  } else if (classId === 'paladin' && (specId === 'retribution' || specId === 'protection')) {
    instantHitsPerSec += specId === 'retribution' ? 0.24 : 0.18; // Crusader Strike + Seal triggers
  } else if (isFeral) {
    instantHitsPerSec += specId === 'feral_cat' ? 0.38 : 0.30;
  }

  // Average attack power & single-swing weapon damage estimate at current level
  const estAp = Math.round(level * (isMelee ? 15 : 8));
  const estSwingDmg = Math.max(12, Math.round((level * 3.8 + estAp / 14 * 2.6)));
  const castsPerSec = isCaster ? 0.56 : isHealer ? 0.50 : 0.18;

  // Defensive / Shield Block profile (especially Prot Paladin & Prot Warrior!)
  const usesShield = (talentMods?.weaponOverride === '1h_shield') || spec?.weaponStyle === '1h_shield';
  const basePassiveBlock = usesShield ? (5.0 + (talentMods?.blockPct || 0)) : 0;
  const activeBlockBonus = usesShield ? (talentMods?.activeBlockPct || (isTank ? 18 : 0)) : 0;
  const effectiveBlockChance = usesShield ? Math.min(82, basePassiveBlock + activeBlockBonus) : 0;
  const blockValueMult = talentMods?.blockValueMult || 1.0;

  // Incoming melee attacks per second (Prot Paladins excel in multi-mob & raid tanking)
  let hitsTakenPerSec = 0;
  if (isTank) {
    hitsTakenPerSec = (classId === 'paladin') ? 1.15 : 0.85;
  } else if (usesShield) {
    hitsTakenPerSec = 0.25;
  }

  // Approximate DPS value of 1 point of our internal scoring scale
  // At level 60, Melee DPS weight ~ 7.0–9.0, Tank DPS/Threat ~ 3.5, Caster SP ~ 1.85
  return {
    classId,
    specId,
    roleKey,
    level,
    isTank,
    isMelee,
    isRanged,
    isCaster,
    isHealer,
    isFeral,
    usesShield,
    // Druids in Cat/Bear form do NOT trigger weapon "Chance on hit:" procs in Classic/Forever
    canTriggerWeaponProcs: isMelee && !isFeral,
    instantHitsPerSec,
    hasteMult,
    extraAttackRate,
    estSwingDmg,
    castsPerSec,
    basePassiveBlock,
    activeBlockBonus,
    effectiveBlockChance, // e.g. ~42–55% for Prot Paladin with Holy Shield + Redoubt!
    blockValueMult,
    hitsTakenPerSec,
    holyShieldActive: (cm.holyShield || 0) > 0,
    redoubtActive: (cm.redoubt || 0) > 0,
    shieldswornActive: (cm.shieldsworn || 0) > 0,
  };
}

/**
 * Estimates effective melee hits/sec for a specific weapon (or general melee for trinkets/armor).
 */
function estimateHitsPerSec(item, profile, slotRole = 'normal') {
  const spd = item?.spd || (profile.classId === 'rogue' ? 2.2 : 2.8);
  const baseSwings = (1 / Math.max(1.1, spd)) * profile.hasteMult;
  let hits = baseSwings;

  if (slotRole === 'oh' || slotRole === 'offhand') {
    // Off-hand weapons mostly proc on OH white swings (and Mutilate/WW)
    hits = baseSwings * 0.88 + (profile.specId === 'assassination' ? 0.20 : 0.04);
  } else {
    hits = baseSwings + profile.instantHitsPerSec;
  }

  // Extra attacks (Shaman Windfury 20% for 2 swings, Sword Spec, Reckoning) multiply proc triggers!
  return hits * (1 + profile.extraAttackRate);
}

/**
 * Converts a temporary stat gain (or set bonus stat object) into raw score using weights.
 */
export function scoreStatBundle(statsObj, weights) {
  if (!statsObj) return 0;
  let s = 0;
  s += (statsObj.str || 0) * (weights.str || 0);
  s += (statsObj.agi || 0) * (weights.agi || 0);
  s += (statsObj.sta || 0) * (weights.sta || 0);
  s += (statsObj.int || 0) * (weights.int || 0);
  s += (statsObj.spi || 0) * (weights.spi || 0);
  s += (statsObj.arm || 0) * (weights.arm || 0);
  s += (statsObj.ap || 0) * (weights.ap || 0);
  s += (statsObj.ap_sit || 0) * (weights.ap || 0) * 0.35; // situational AP vs Undead/Humanoids
  s += (statsObj.rap || 0) * (weights.rap || 0);
  s += (statsObj.sp || 0) * (weights.sp || 0);
  s += (statsObj.sd || 0) * (weights.sd || 0);
  s += (statsObj.heal || 0) * (weights.heal || 0);
  s += (statsObj.hit || 0) * (weights.hit || 0);
  s += (statsObj.crit || 0) * (weights.crit || 0);
  s += (statsObj.exp || 0) * (weights.exp || 0);
  s += (statsObj.haste || 0) * (weights.haste || 0);
  s += (statsObj.def || 0) * (weights.def || 0);
  s += (statsObj.dodge || 0) * (weights.dodge || 0);
  s += (statsObj.parry || 0) * (weights.parry || 0);
  s += (statsObj.blk || 0) * (weights.blk || 0);
  s += (statsObj.bv || 0) * (weights.bv || 0);
  s += (statsObj.mp5 || 0) * (weights.mp5 || 0);
  s += (statsObj.mp5_cast || 0) * (weights.mp5 || 0) * 0.65;
  s += (statsObj.res || 0) * (weights.sta || 0.25) * 0.55;
  s += (statsObj.wsk || 0) * ((weights.hit || 0) * 0.38 + (weights.exp || 0) * 0.35);

  for (const sk of ['fsp', 'frsp', 'ssp', 'nsp', 'asp', 'hsp']) {
    if (statsObj[sk]) s += statsObj[sk] * (weights[sk] || (weights.sd || 0) * 0.35);
  }
  return s;
}

/**
 * Evaluates an item's special `fx` text (Chance on hit, Extra attacks, Shield reflect/block procs,
 * On-Use effects, Spell procs) into concrete DPS, Threat/Reflect DPS, Effective Block %,
 * Effective Stats, Score Power Bonus, and readable UI tags.
 */
export function evaluateItemEffects(item, profile, weights, slotRole = 'normal') {
  const res = {
    powerBonus: 0,
    procDps: 0,
    reflectDps: 0,
    mitigationDps: 0,
    extraBlockPct: 0,
    effectiveStats: {},
    tags: [],
  };

  if (!item || !profile) return res;

  const isWeapon = item.cls === 'Weapon';
  const isShield = item.slot === 'Shield';
  const fx = item.fx || '';
  const fl = fx.toLowerCase();
  const dpsWeight = Math.max(2.6, weights.dps || (profile.isTank ? 4.2 : profile.isCaster ? 5.0 : 7.5));

  // ------------------------------------------------------------------------
  // 1. SHIELD INHERENT BLOCK VALUE & ACTIVE BLOCK SYNERGY (Prot Pal / War!)
  // ------------------------------------------------------------------------
  if (isShield && profile.usesShield) {
    const bv = item.bv || 0;
    const itemBlk = item.blk || 0;
    // Effective block rate using this shield (includes Prot Paladin Holy Shield + Redoubt!)
    const effBlkPct = Math.min(85, profile.effectiveBlockChance + itemBlk);
    const effBv = bv * profile.blockValueMult;

    // Damage mitigated per second from blocking with this shield
    const blockMitDps = profile.hitsTakenPerSec * (effBlkPct / 100) * effBv;
    res.mitigationDps += blockMitDps;

    // Reward high active-block synergy (Prot Paladin / Warrior get much more out of BV & Block%!)
    if (profile.isTank) {
      const activeSynergyBonus =
        itemBlk * (profile.holyShieldActive ? 2.4 : 1.1) +
        (effBv * (effBlkPct / 100) * 0.32);
      res.powerBonus += activeSynergyBonus;
    }
  }

  if (!fx) return res;

  // Split multi-effect items ("|")
  const clauses = fx.split('|').map((c) => c.trim()).filter(Boolean);
  const meleeHits = estimateHitsPerSec(item, profile, slotRole);

  // Known iconic WoW: Forever items whose tooltip hides exact numbers or PPM
  const nameLower = (item.name || '').toLowerCase();

  for (const clause of clauses) {
    const cl = clause.toLowerCase();

    // Skip plain passive "Equip: +X ..." lines that were already parsed into numeric fields
    const isPlainStatLine =
      cl.startsWith('equip:') &&
      !cl.includes('chance') &&
      !cl.includes('when struck') &&
      !cl.includes('when you block') &&
      !cl.includes('when the shield blocks') &&
      !cl.includes('every time you block') &&
      !cl.includes('on hit') &&
      !cl.includes('on melee') &&
      !cl.includes('on spell') &&
      !cl.includes('reflect') &&
      !cl.includes('deals ') &&
      !cl.includes('attacker');
    if (isPlainStatLine) continue;

    // ----------------------------------------------------------------------
    // 2. EXTRA ATTACK PROCS (Ironfoe, Thrash Blade, Flurry Axe, Hand of Justice)
    // ----------------------------------------------------------------------
    if (
      /\b(?:extra|additional)\s+attacks?(?!\s+power)\b/.test(cl) &&
      (profile.isMelee) &&
      (!isWeapon || profile.canTriggerWeaponProcs)
    ) {
      // Detect how many extra attacks (Ironfoe = 2, others = 1)
      const countMatch = cl.match(/(\d+)\s+extra attack/);
      const extraAttacks = countMatch ? Number(countMatch[1]) : 1;

      // Realistic proc chance per melee hit (Ironfoe ~4.5% PPM ~1.1, Thrash Blade ~5%, Flurry Axe ~4%, HoJ 2%)
      let procChance = 0.04;
      const pctM = cl.match(/(\d+(?:\.\d+)?)%\s*chance/);
      if (pctM) {
        procChance = Number(pctM[1]) / 100;
      } else if (nameLower.includes('hand of justice')) {
        procChance = 0.02;
      } else if (nameLower.includes('ironfoe')) {
        procChance = 0.045;
      } else if (nameLower.includes('thrash blade')) {
        procChance = 0.05;
      } else if (nameLower.includes('flurry axe')) {
        procChance = 0.045;
      }

      // Shaman Windfury / Stormstrike & Warrior/Rogue extra swings increase proc triggers!
      const extraSwingsPerSec = meleeHits * procChance * extraAttacks;
      const swingDmg = item.dps && item.spd
        ? Math.max(profile.estSwingDmg, item.dps * item.spd * 1.35)
        : profile.estSwingDmg;
      const bonusDps = extraSwingsPerSec * swingDmg;

      res.procDps += bonusDps;
      res.powerBonus += bonusDps * dpsWeight * 0.92;
      res.tags.push(`Extra Attack: +${bonusDps.toFixed(1)} DPS`);
      continue;
    }

    // ----------------------------------------------------------------------
    // 3. ON-BLOCK & WHEN-STRUCK SHIELD / GEAR REFLECT & BLOCK PROCS
    // ----------------------------------------------------------------------
    const isOnBlock =
      cl.includes('when you block') ||
      cl.includes('when the shield blocks') ||
      cl.includes('every time you block');
    const isWhenStruck = cl.includes('when struck');

    if (isOnBlock || isWhenStruck) {
      const effBlkFrac = Math.min(0.85, (profile.effectiveBlockChance + (item.blk || 0)) / 100);

      // 3a. Temporary Block Chance proc (e.g. Argent Defender: +18% block for 10s when struck!)
      const blkProcM = cl.match(/increase(?:s)? your chance to block by (\d+)%\s*for\s*(\d+)\s*sec/);
      if (blkProcM && profile.usesShield) {
        const blkGain = Number(blkProcM[1]);
        const dur = Number(blkProcM[2]);
        const trigChance = 0.06; // ~6% when struck
        const uptime = 1 - Math.exp(-profile.hitsTakenPerSec * trigChance * dur);
        const effBlkGain = Math.round(blkGain * uptime * 10) / 10;
        res.extraBlockPct += effBlkGain;
        res.effectiveStats.blk = (res.effectiveStats.blk || 0) + effBlkGain;
        res.powerBonus += effBlkGain * (weights.blk || 4.0) * (profile.holyShieldActive ? 1.35 : 1.0);
        res.tags.push(`Block Proc: +${effBlkGain.toFixed(1)}% Eff. Block`);
        continue;
      }

      // 3b. On-Block Reflect Damage (Force Reactive Disk, Crest of Retribution, Bulwark of Lost Seasons!)
      if (isOnBlock && profile.usesShield) {
        let dmgPerBlock = 0;
        let isAoE = cl.includes('all nearby') || cl.includes('nearby enemies');
        const rangeM = cl.match(/(\d+)\s*(?:to|-)\s*(\d+)\s*[a-z]*\s*damage/);
        const flatM = cl.match(/(?:deals?|inflicting?|causing?)\s*(\d+)\s*[a-z]*\s*damage/);
        if (rangeM) {
          dmgPerBlock = (Number(rangeM[1]) + Number(rangeM[2])) / 2;
        } else if (flatM) {
          dmgPerBlock = Number(flatM[1]);
        } else if (nameLower.includes('force reactive disk')) {
          dmgPerBlock = 45; // iconic AoE electric shock on block (~35-55 Nature to all nearby enemies!)
          isAoE = true;
        } else if (nameLower.includes('bulwark of lost seasons')) {
          dmgPerBlock = 58; // Phase 1 Hyjal raid reflect shield
        } else {
          dmgPerBlock = Math.max(15, Math.round((item.ilvl || 50) * 0.55));
        }

        // Prot Paladin's Holy Shield + Redoubt (~45-55% block rate!) makes On-Block shields shine!
        const aoeTargetMult = isAoE ? (profile.classId === 'paladin' ? 2.2 : 1.8) : 1.0;
        const blocksPerSec = profile.hitsTakenPerSec * Math.max(0.12, effBlkFrac);
        const reflectDps = blocksPerSec * dmgPerBlock * aoeTargetMult;

        res.reflectDps += reflectDps;
        // Reflect damage directly generates Threat (especially massive for Prot Paladins!)
        const threatWeight = profile.isTank ? (profile.classId === 'paladin' ? 3.2 : 2.3) : 0.7;
        res.powerBonus += reflectDps * threatWeight;
        res.tags.push(`On-Block Reflect: +${reflectDps.toFixed(1)} DPS`);
        continue;
      }

      // 3c. When-Struck Life Steal / Fire AoE / Reflect (Skullflame Shield, Grand Marshal's Aegis, Naglering)
      if (isWhenStruck && (profile.isTank || profile.usesShield)) {
        const pctM = cl.match(/(\d+(?:\.\d+)?)%\s*chance/);
        const procPct = pctM ? Number(pctM[1]) / 100 : 0.05;

        // Life steal when struck (Skullflame Shield 3% for 270 life!)
        const stealM = cl.match(/stealing?\s*(\d+)\s*life/);
        if (stealM) {
          const amt = Number(stealM[1]);
          const hps = profile.hitsTakenPerSec * procPct * amt;
          res.reflectDps += hps;
          res.mitigationDps += hps;
          res.powerBonus += hps * (profile.isTank ? 4.4 : 1.2);
          res.tags.push(`Life Drain: +${hps.toFixed(1)} DPS/HPS`);
          continue;
        }

        // Armor / Absorb proc when struck (Wall of the Dead, Thick Obsidian)
        const armM = cl.match(/increasing armor by (\d+)\s*for\s*(\d+)\s*sec/);
        if (armM) {
          const armVal = Number(armM[1]);
          const dur = Number(armM[2]);
          const uptime = 1 - Math.exp(-profile.hitsTakenPerSec * procPct * dur);
          const effArm = Math.round(armVal * uptime);
          res.effectiveStats.arm = (res.effectiveStats.arm || 0) + effArm;
          res.powerBonus += effArm * (weights.arm || 0.08);
          res.tags.push(`Armor Proc: +${effArm} Avg Armor`);
          continue;
        }

        // Damage reflect when struck (Grand Marshal's Aegis, Skullflame AoE, Naglering)
        const dmgM = cl.match(/(?:dealing|inflicting|deals)\s*(\d+)(?:\s*to\s*(\d+))?\s*[a-z]*\s*damage/);
        if (dmgM) {
          const dmg = dmgM[2] ? (Number(dmgM[1]) + Number(dmgM[2])) / 2 : Number(dmgM[1]);
          const isAoE = cl.includes('all targets') || cl.includes('all nearby');
          const rdps = profile.hitsTakenPerSec * procPct * dmg * (isAoE ? 2.0 : 1.0);
          res.reflectDps += rdps;
          res.powerBonus += rdps * (profile.isTank ? 3.0 : 0.8);
          res.tags.push(`Reflect: +${rdps.toFixed(1)} DPS`);
          continue;
        }
      }
    }

    // ----------------------------------------------------------------------
    // 4. WEAPON CHANCE-ON-HIT EFFECTS (Damage bolts, DoTs, Stat Buffs, Shred)
    // ----------------------------------------------------------------------
    if (cl.includes('chance on hit') || cl.includes('chance when hitting')) {
      if (isWeapon && !profile.canTriggerWeaponProcs) continue;
      if (!profile.isMelee && !profile.isRanged) continue;

      // Standard WoW Classic/Forever weapon PPM is ~1.0–1.5 procs/min (higher with Windfury / instant strikes!)
      const spd = item.spd || 2.6;
      const basePpm = cl.includes('bleed') || cl.includes('wounds') ? 1.1 : 1.15;
      const procChancePerHit = Math.min(0.18, (basePpm * spd) / 60);
      const procsPerSec = (profile.isRanged ? (1 / Math.max(1.8, spd)) : meleeHits) * procChancePerHit;

      // 4a. Direct damage + optional DoT (Deathbringer, Vis'kag, Ebon Hand, Teebu's, Sulfuron Hammer, Hyjal weapons!)
      const dmgRange = cl.match(/(?:causing|deals?|for|blasts?[^0-9]{0,20}|wound for)\s*(\d+)\s*(?:to|-)\s*(\d+)\s*[a-z]*\s*damage/);
      const dmgFlat = cl.match(/(?:causing|deals?|for|blasts?[^0-9]{0,20}|wound for)\s*(\d+)\s*[a-z]*\s*damage/);
      const overSecM = cl.match(/damage\s+over\s*(\d+)\s*sec/);
      const dotM = cl.match(/additional\s*(\d+)\s*[a-z]*\s*damage\s*over\s*(\d+)\s*sec/);
      if (dmgRange || dmgFlat) {
        const directOrDotDmg = dmgRange
          ? (Number(dmgRange[1]) + Number(dmgRange[2])) / 2
          : Number(dmgFlat[1]);
        let procDps = 0;
        if (overSecM && !dotM) {
          // Pure non-stacking DoT (e.g. Kang the Decapitator 500 dmg over 15 sec): bounded by tick rate * uptime
          const dur = Math.max(3, Number(overSecM[1]));
          const uptime = 1 - Math.exp(-procsPerSec * dur);
          procDps = (directOrDotDmg / dur) * uptime;
        } else {
          procDps = procsPerSec * directOrDotDmg;
          if (dotM) {
            const dotDur = Math.max(3, Number(dotM[2]));
            const dotUptime = 1 - Math.exp(-procsPerSec * dotDur);
            procDps += (Number(dotM[1]) / dotDur) * dotUptime;
          }
        }
        res.procDps += procDps;
        res.powerBonus += procDps * dpsWeight * 0.85;
        res.tags.push(`On-Hit Proc: +${procDps.toFixed(1)} DPS`);
        continue;
      }

      // 4b. Curated Phase 1 raid weapons with qualitative damage proc text (e.g. Featherstorm, Wyr'raendor, Abysswalker)
      if (
        cl.includes('nature damage') ||
        cl.includes('holy damage') ||
        cl.includes('shadow damage') ||
        cl.includes('fire damage') ||
        cl.includes('frost damage')
      ) {
        const estDmg = Math.round((item.ilvl || 60) * 2.2);
        const procDps = procsPerSec * estDmg;
        res.procDps += procDps;
        res.powerBonus += procDps * dpsWeight * 0.82;
        res.tags.push(`On-Hit Proc: +${procDps.toFixed(1)} DPS`);
        continue;
      }

      // 4c. Temporary stat buff on hit (Quel'Serrar: +13 Def, +300 Armor, +30 AP for 10s!)
      const durM = cl.match(/for\s*(\d+)\s*sec/);
      const dur = durM ? Number(durM[1]) : 10;
      const uptime = Math.min(0.75, 1 - Math.exp(-procsPerSec * dur * 1.4));
      const procStats = {};
      const statPairs = [
        [/(\d+)\s*defense/, 'def'],
        [/(\d+)\s*armor/, 'arm'],
        [/(\d+)\s*attack power(?!\s*against)/, 'ap'],
        [/(\d+)\s*strength/, 'str'],
        [/(\d+)\s*agility/, 'agi'],
        [/(\d+)\s*haste|attack speed by (\d+)%/, 'haste'],
      ];
      for (const [rx, key] of statPairs) {
        const m = cl.match(rx);
        if (m) {
          const val = Number(m[1] || m[2] || 0);
          if (val > 0) procStats[key] = Math.round(val * uptime * 10) / 10;
        }
      }
      if (Object.keys(procStats).length > 0) {
        for (const [k, v] of Object.entries(procStats)) {
          res.effectiveStats[k] = (res.effectiveStats[k] || 0) + v;
        }
        res.powerBonus += scoreStatBundle(procStats, weights);
        const summary = Object.entries(procStats)
          .slice(0, 2)
          .map(([k, v]) => `+${Math.round(v)} ${k.toUpperCase()}`)
          .join(', ');
        res.tags.push(`Proc (${Math.round(uptime * 100)}% up): ${summary}`);
        continue;
      }

      // 4d. Armor reduction or Spell Vulnerability debuff (Nightfall +15% spell dmg taken, Annihilator)
      const vulnM = cl.match(/spell damage taken[^0-9]*(\d+)%/);
      if (vulnM) {
        const uptimeV = Math.min(0.45, 1 - Math.exp(-procsPerSec * dur * 1.3));
        const utilityScore = Number(vulnM[1]) * uptimeV * (profile.isTank || profile.specId === 'enhancement' ? 8.5 : 5.5);
        res.powerBonus += utilityScore;
        res.tags.push(`Raid Debuff: +${vulnM[1]}% Spell Vuln`);
        continue;
      }
      const shredM = cl.match(/(?:reduces?|lowers?)[^0-9]*(?:target'?s?\s*)?armor by (\d+)/);
      if (shredM) {
        const armShred = Number(shredM[1]);
        const eqAp = Math.round(armShred * 0.08);
        res.effectiveStats.ap = (res.effectiveStats.ap || 0) + eqAp;
        res.powerBonus += eqAp * (weights.ap || 0.8);
        res.tags.push(`Armor Shred: -${armShred} Armor`);
        continue;
      }
    }

    // ----------------------------------------------------------------------
    // 5. SPELL-CAST PROCS (Soulrip Staff, Prism of Duality, Darkmoon/Caster procs)
    // ----------------------------------------------------------------------
    if ((cl.includes('chance on spell') || cl.includes('spell hit') || cl.includes('spell cast')) && (profile.isCaster || profile.isHealer)) {
      const procChance = 0.08;
      const procsPerSec = profile.castsPerSec * procChance;
      if (cl.includes('damage')) {
        const estDmg = Math.round((item.ilvl || 60) * 3.0);
        const procDps = procsPerSec * estDmg;
        res.procDps += procDps;
        res.powerBonus += procDps * (weights.sp || 1.6) * 1.4;
        res.tags.push(`Spell Proc: +${procDps.toFixed(1)} DPS`);
      }
      if (cl.includes('mana')) {
        const eqMp5 = Math.round(procsPerSec * 120 * 5);
        res.effectiveStats.mp5 = (res.effectiveStats.mp5 || 0) + eqMp5;
        res.powerBonus += eqMp5 * (weights.mp5 || 1.2);
        res.tags.push(`Mana Proc: ~+${eqMp5} MP5`);
      }
      continue;
    }

    // ----------------------------------------------------------------------
    // 6. ACTIVE ON-USE TRINKETS & GEAR (AP, SP, Crit, Block Chance, Spirit, Absorb)
    // ----------------------------------------------------------------------
    if (cl.startsWith('use:')) {
      const durM = cl.match(/for\s*(\d+)\s*sec/);
      const dur = durM ? Number(durM[1]) : 15;
      const cd = dur >= 20 ? 120 : 90;
      const uptime = (dur / cd) * 1.25; // slight burst-alignment bonus for controlled On-Use CDs

      const useStats = {};
      const uAp = cl.match(/attack power by (\d+)/);
      const uSp = cl.match(/damage and healing[^0-9]*by up to (\d+)/);
      const uHeal = cl.match(/healing[^0-9]*by up to (\d+)/);
      const uCrit = cl.match(/critical strike[^0-9]*by (\d+(?:\.\d+)?)%/);
      const uBlk = cl.match(/block chance by (\d+(?:\.\d+)?)%/);
      const uSpi = cl.match(/spirit by (\d+)/);
      const uArm = cl.match(/armor by (\d+)/);
      const uAbs = cl.match(/absorbs (\d+) damage/);

      if (uAp) useStats.ap = Math.round(Number(uAp[1]) * uptime);
      if (uSp) useStats.sp = Math.round(Number(uSp[1]) * uptime);
      if (uHeal) useStats.heal = Math.round(Number(uHeal[1]) * uptime);
      if (uCrit) useStats.crit = Math.round(Number(uCrit[1]) * uptime * 10) / 10;
      if (uBlk && profile.usesShield) {
        const effB = Math.round(Number(uBlk[1]) * uptime * 10) / 10;
        useStats.blk = effB;
        res.extraBlockPct += effB;
      }
      if (uSpi) useStats.spi = Math.round(Number(uSpi[1]) * uptime);
      if (uArm) useStats.arm = Math.round(Number(uArm[1]) * uptime);

      if (Object.keys(useStats).length > 0) {
        for (const [k, v] of Object.entries(useStats)) {
          res.effectiveStats[k] = (res.effectiveStats[k] || 0) + v;
        }
        res.powerBonus += scoreStatBundle(useStats, weights);
        const top = Object.entries(useStats)[0];
        res.tags.push(`On-Use Avg: +${top[1]} ${top[0].toUpperCase()}`);
      } else if (uAbs && profile.isTank) {
        const mit = Number(uAbs[1]) / cd;
        res.mitigationDps += mit;
        res.powerBonus += mit * 4.0;
        res.tags.push(`On-Use Absorb: ${uAbs[1]}`);
      }
    }
  }

  // Fallback modest bonus for unrecognized qualitative Equip effects (e.g. Stealth level, Speed)
  if (res.powerBonus === 0 && fl.includes('equip:')) {
    res.powerBonus = Math.min(8, (item.ilvl || 1) * 0.12);
  }

  return res;
}

/**
 * Evaluates a single item set bonus (both numeric stats in `bonus.s` AND proc/effect text in `bonus.desc`).
 */
export function evaluateSetBonus(bonus, profile, weights) {
  let power = scoreStatBundle(bonus.s, weights);
  let procDps = 0;
  const effectiveStats = { ...(bonus.s || {}) };
  const dl = (bonus.desc || '').toLowerCase();

  // Evaluate proc-based set bonuses (Stormshroud, Shadowcraft, Magister, Lightforge, Elements, Wildheart, Valor, Bloodmail!)
  if (dl.includes('chance') || dl.includes('restores')) {
    const meleeHits = estimateHitsPerSec(null, profile, 'normal');

    // Damage proc on melee attack (Stormshroud 2pc 10% for 15-25 Nature, Scarlet 4pc, etc.)
    const dmgM = dl.match(/(\d+)%\s*chance of dealing\s*(\d+)\s*to\s*(\d+)/);
    if (dmgM && profile.isMelee) {
      const avg = (Number(dmgM[2]) + Number(dmgM[3])) / 2;
      procDps += meleeHits * (Number(dmgM[1]) / 100) * avg;
      power += procDps * Math.max(4, weights.dps || 7);
    }

    // Energy restore proc (Stormshroud 3pc, Shadowcraft 5pc, Wildheart 5pc)
    if (dl.includes('energy') && (profile.classId === 'rogue' || profile.specId === 'feral_cat')) {
      const enM = dl.match(/(\d+)\s*energy/);
      const en = enM ? Number(enM[1]) : 20;
      const pctM = dl.match(/(\d+)%\s*chance/);
      const p = pctM ? Number(pctM[1]) / 100 : 0.04;
      const eqDps = meleeHits * p * en * 0.7;
      procDps += eqDps;
      power += eqDps * (weights.dps || 8);
    }

    // Spell Power proc (Lightforge 5pc, The Elements 5pc: +65 SP for 10s!)
    const spProcM = dl.match(/magical spells and effects by up to (\d+)\s*for\s*(\d+)\s*sec/);
    if (spProcM && (weights.sp || 0) > 0.3) {
      const spVal = Number(spProcM[1]);
      const dur = Number(spProcM[2]);
      const rate = profile.isMelee ? meleeHits : profile.castsPerSec;
      const uptime = Math.min(0.45, 1 - Math.exp(-rate * 0.05 * dur));
      const effSp = Math.round(spVal * uptime);
      effectiveStats.sp = (effectiveStats.sp || 0) + effSp;
      power += effSp * (weights.sp || 1.5);
    }

    // Mana restore proc (Magister 5pc / Wildheart 5pc: 5% chance on spellcast for 200 mana)
    const manaM = dl.match(/(\d+)%\s*chance.*?(?:energize you for|restore)\s*(\d+)\s*mana/);
    if (manaM && (weights.mp5 || 0) > 0.3) {
      const eqMp5 = Math.round(profile.castsPerSec * (Number(manaM[1]) / 100) * Number(manaM[2]) * 5);
      effectiveStats.mp5 = (effectiveStats.mp5 || 0) + eqMp5;
      power += eqMp5 * (weights.mp5 || 1.2);
    }

    // Bleed proc (Bloodmail 3pc, Defias 4pc)
    if (dl.includes('bleed') && profile.isMelee) {
      const bleedDps = meleeHits * 0.05 * Math.max(25, profile.level * 1.4);
      procDps += bleedDps;
      power += bleedDps * Math.max(3.5, weights.dps || 6.5);
    }

    // Attack speed proc (Spirit of Eskhandar / similar)
    const asM = dl.match(/(\d+)%\s*attack speed\s*for\s*(\d+)\s*sec/);
    if (asM && profile.isMelee) {
      const effHaste = Math.round(Number(asM[1]) * 0.30 * 10) / 10;
      effectiveStats.haste = (effectiveStats.haste || 0) + effHaste;
      power += effHaste * (weights.haste || 8);
    }
  }

  return { power, procDps, effectiveStats };
}

/**
 * Inspects an equipped slot map and returns all active & partial item sets
 * along with aggregated active set bonus stats and proc DPS.
 */
export function collectActiveSets(equippedMap, setsData, profile, weights) {
  const mhIs2H = equippedMap?.MainHand?.item?.slot === 'Two-Hand';
  const countBySet = {};
  const equippedIdsBySet = {};

  for (const [slotKey, entry] of Object.entries(equippedMap || {})) {
    if (slotKey === 'OffHand' && mhIs2H) continue;
    const it = entry?.item;
    if (!it?.sid || !setsData?.[it.sid]) continue;
    countBySet[it.sid] = (countBySet[it.sid] || 0) + 1;
    if (!equippedIdsBySet[it.sid]) equippedIdsBySet[it.sid] = new Set();
    equippedIdsBySet[it.sid].add(it.id);
  }

  const activeSets = [];
  const totalBonusStats = {};
  let totalSetProcDps = 0;
  let totalSetPower = 0;

  for (const [sid, equippedCount] of Object.entries(countBySet)) {
    const def = setsData[sid];
    if (!def) continue;
    const bonuses = (def.bonuses || []).map((b) => {
      const active = equippedCount >= b.c;
      let evalRes = null;
      if (active) {
        evalRes = evaluateSetBonus(b, profile, weights);
        totalSetProcDps += evalRes.procDps;
        totalSetPower += evalRes.power;
        for (const [k, v] of Object.entries(evalRes.effectiveStats)) {
          totalBonusStats[k] = (totalBonusStats[k] || 0) + v;
        }
      }
      return { ...b, active, evalRes };
    });

    const activeCount = bonuses.filter((b) => b.active).length;
    activeSets.push({
      sid,
      name: def.name,
      equippedCount,
      totalPieces: def.pieces.length,
      equippedIds: equippedIdsBySet[sid],
      activeCount,
      bonuses,
    });
  }

  activeSets.sort((a, b) => b.activeCount - a.activeCount || b.equippedCount - a.equippedCount);
  return { activeSets, totalBonusStats, totalSetProcDps, totalSetPower };
}
