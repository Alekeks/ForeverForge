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
  GEAR_SLOTS, QUALITY_META, getConvenienceMeta, formatSourceLine,
  generateGearPlan, computeStatOverview, buildAcquisitionRoadmap,
} from './engine/gearEngine.js';

// ============================================================================
// Application State
// ============================================================================
const state = {
  items: [],
  talents: {},
  loaded: false,

  step: 1, // 1 = Character Forge, 2 = Talent Architect, 3 = Gear Path & Stat Foundry
  classId: 'paladin',
  specId: 'retribution',
  raceId: 'undead', // Showcase a signature WoW: Forever combo right away!
  level: 60,

  // Editable talent allocation for the active class/spec/level
  talentAlloc: {},
  talentsCustomized: false,

  // Gear generation preferences
  convenienceBias: 0.35, // 0 = Pure BiS, 0.5 = Balanced, 1 = Max Convenience
  includeDungeons: true,
  includeRaids: true,
  includePvp: false,

  // Generated plan & user slot overrides
  gearPlan: null,
  equipped: {},
  inspectedSlot: null,
  foundryTab: 'slots', // 'slots' | 'roadmap' | 'guide'
  ownedItems: new Set(),
};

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
  if (it.bv) pills.push(`+${it.bv} Blk Val`);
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
    ['parry', '% Parry', 1], ['blk', '% Block', 1], ['mp5', 'MP5', 0],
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
  }, tmods);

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

// ============================================================================
// Floating Tooltip Controller (for Talent Nodes)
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

function showTalentTooltip(ev, treeIdx, tal) {
  const tt = ensureTooltip();
  const k = talentKey(treeIdx, tal.r, tal.c);
  const rank = state.talentAlloc[k] || 0;
  const currentDesc = formatTalentDesc(tal, Math.max(1, rank));
  const nextDesc = rank > 0 && rank < tal.max ? formatTalentDesc(tal, rank + 1) : null;
  const isGold = tal.max === 1 && (tal.r === 2 || tal.r === 3 || tal.r === 4 || tal.r === 6);

  tt.innerHTML = `
    <div class="tt-name">${esc(tal.name)}${isGold ? ' ★' : ''}</div>
    <div class="tt-rank">Rank ${rank} / ${tal.max} · Tier ${tal.r + 1} (${tal.r * 5} pts required)</div>
    <div class="tt-desc">${esc(currentDesc || 'Core WoW: Forever talent.')}</div>
    ${nextDesc ? `<div class="tt-next"><strong>Next rank (${rank + 1}/${tal.max}):</strong> ${esc(nextDesc)}</div>` : ''}
    <div class="tt-hint">Left-click: Add rank · Right-click: Refund</div>
  `;
  tt.classList.add('visible');
  positionTooltip(ev);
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
            <div class="brand-title">ForeverForge</div>
            <div class="brand-sub">WoW: Forever · Build 1.60.1.71346 · ${state.items.length.toLocaleString()} live items</div>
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
            <span class="step-label">${hasGear ? 'Gear &amp; Stats' : 'Generate Gear'}</span>
          </button>
        </nav>

        <div class="char-pill">
          <span class="char-dot" style="background:${cls.color}"></span>
          <span class="char-pill-lvl">Lv ${state.level}</span>
          <span>${esc(race.name)} <strong style="color:${cls.color}">${esc(spec.name)} ${esc(cls.name)}</strong></span>
        </div>
      </div>
    </header>
  `;
}

function renderStep1Forge() {
  const cls = CLASSES[state.classId];
  const specs = SPECS[state.classId];
  const validRaces = getRacesForClass(state.classId);
  const allianceRaces = validRaces.filter((r) => r.faction === 'A');
  const hordeRaces = validRaces.filter((r) => r.faction === 'H');
  const selectedRace = RACES[state.raceId];
  const budget = getMaxTalentPoints(state.level);

  const unlockNotes = [];
  if (state.level >= 10) unlockNotes.push(`${budget} talent points available`);
  else unlockNotes.push('Talents unlock at level 10');
  if (state.level >= 40) unlockNotes.push('Dual Spec unlocked');
  if ((state.classId === 'warrior' || state.classId === 'paladin') && state.level >= 40) unlockNotes.push('Plate Armor unlocked');
  if ((state.classId === 'hunter' || state.classId === 'shaman') && state.level >= 40) unlockNotes.push('Mail Armor unlocked');
  if (state.level >= 58) unlockNotes.push('Undermine Reals & Phase 1 Raids available');

  return `
    <div class="page-head">
      <div>
        <h1>Character Forge</h1>
        <p>Choose your World of Warcraft: Forever class, specialization, race, and level. All armor proficiencies, faction quests, racials, and talent milestones adapt automatically.</p>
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
                <span class="class-card-name">${esc(c.name)}</span>
                <span class="class-card-meta">${armorTop} · ${c.resource}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="spec-list">
          ${specs.map((sp) => `
            <button class="spec-card ${sp.id === state.specId ? 'selected' : ''}" data-pick-spec="${sp.id}">
              <div class="spec-top">
                <span class="spec-name">${esc(sp.name)}</span>
                <span class="role-tag">${esc(sp.role)}</span>
              </div>
              <div class="spec-note">${esc(sp.metaNote)}</div>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>2. Race &amp; Level</span>
          <span style="font-family:var(--font-mono);font-size:11px;color:${selectedRace.faction === 'A' ? 'var(--alliance)' : 'var(--horde)'}">
            ${selectedRace.factionName}
          </span>
        </div>

        ${allianceRaces.length ? `
          <div class="faction-group">
            <div class="faction-label alliance">Alliance</div>
            <div class="race-grid">
              ${allianceRaces.map((r) => {
                const isNew = r.newCombos.includes(state.classId);
                return `
                  <button class="race-btn ${r.id === state.raceId ? 'selected' : ''}" data-pick-race="${r.id}">
                    <span class="race-btn-name">${esc(r.name)}</span>
                    ${r.isNewRace ? '<span class="new-badge">NEW RACE</span>' : isNew ? '<span class="new-badge">NEW COMBO</span>' : ''}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${hordeRaces.length ? `
          <div class="faction-group">
            <div class="faction-label horde">Horde</div>
            <div class="race-grid">
              ${hordeRaces.map((r) => {
                const isNew = r.newCombos.includes(state.classId);
                return `
                  <button class="race-btn ${r.id === state.raceId ? 'selected' : ''}" data-pick-race="${r.id}">
                    <span class="race-btn-name">${esc(r.name)}</span>
                    ${r.isNewRace ? '<span class="new-badge">NEW RACE</span>' : isNew ? '<span class="new-badge">NEW COMBO</span>' : ''}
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
              <div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;font-weight:700">Character Level</div>
              <div class="level-unlocks">${unlockNotes.join(' · ')}</div>
            </div>
            <div class="level-big">Lv ${state.level}</div>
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

function renderStep2Talents() {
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

  return `
    <div class="page-head">
      <div>
        <h1>Talent Architect — <span style="color:${cls.color}">${esc(spec.name)} ${esc(cls.name)}</span></h1>
        <p>Recommended WoW: Forever build pre-loaded for Level ${state.level} (${budget} pts). Edit any node before submitting—your talent choices directly tune weapon style, stat weights, and hit/crit caps during gear generation.</p>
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
        ${state.level < 10 ? `<span style="font-size:12px;color:var(--gold)">Talent points begin at Level 10 — you can submit immediately for Level ${state.level} gear.</span>` : ''}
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
        : `<span style="color:var(--text-muted)">Allocate key talents (e.g., hit, crit, weapon spec, or Intellect scaling) to dynamically tune gear scoring.</span>`
      }
    </div>

    <div class="trees-grid">
      ${trees.map((tree, ti) => {
        const treePts = getTreePoints(state.talentAlloc, ti);
        // Build 7 rows x 4 cols lookup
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
            if (isGold) clsList.push('gold-medal');

            matrixHtml += `
              <div class="tal-slot">
                <div class="${clsList.join(' ')}" data-tal-tree="${ti}" data-tal-r="${r}" data-tal-c="${c}">
                  <div class="tal-title">${esc(tal.name)}</div>
                  ${remOk ? `<button type="button" class="tal-minus" data-tal-minus="${ti}-${r}-${c}" title="Remove 1 rank">−</button>` : ''}
                  <span class="tal-rank">${cur}/${tal.max}</span>
                </div>
              </div>
            `;
          }
        }

        return `
          <section class="tree-panel">
            <div class="tree-head">
              <span class="tree-name">${esc(tree.name)}</span>
              <span class="tree-pts">${treePts} pts</span>
            </div>
            <div class="tree-matrix">${matrixHtml}</div>
          </section>
        `;
      }).join('')}
    </div>

    <div class="forge-footer" style="margin-top:24px">
      <div style="font-size:12.5px;color:var(--text-secondary)">
        ★ Gold-medal 1-point milestones sit at 11, <strong>16 (new in Forever)</strong>, 21, and 31 points. Left-click adds a rank; right-click or click <code style="font-family:var(--font-mono)">−</code> refunds.
      </div>
      <button class="btn btn-primary" id="btn-submit-talents-bottom">
        Submit Talents &amp; Generate Gear Path →
      </button>
    </div>
  `;
}

function renderStatSidebar(stats, tmods) {
  const cls = CLASSES[state.classId];
  const spec = getSpec(state.classId, state.specId);
  const race = RACES[state.raceId];

  const hitPctBar = stats.hitCapTarget > 0 ? Math.min(100, Math.round((stats.hit / stats.hitCapTarget) * 100)) : 100;
  const expPctBar = stats.expCapTarget > 0 ? Math.min(100, Math.round((stats.exp / stats.expCapTarget) * 100)) : 0;

  return `
    <aside class="stat-sidebar">
      <div class="panel">
        <div class="panel-title">
          <span>Stat Overview</span>
          <span style="font-family:var(--font-mono);font-size:11px;color:${race.faction === 'A' ? 'var(--alliance)' : 'var(--horde)'}">${race.factionName} · Lv ${state.level}</span>
        </div>

        <div class="summary-kpis" style="margin-bottom:14px">
          <div class="kpi-box">
            <div class="kpi-val">${stats.avgIlvl}</div>
            <div class="kpi-lbl">Avg Item Lvl</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-val">${stats.avgConvenience}%</div>
            <div class="kpi-lbl">Avg Ease</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-val">${state.gearPlan.eligibleCount.toLocaleString()}</div>
            <div class="kpi-lbl">Pool Scanned</div>
          </div>
        </div>

        <div class="cap-list" style="margin-bottom:14px">
          ${stats.hitCapTarget > 0 ? `
            <div>
              <div class="cap-row-top">
                <span>Unified Hit Chance</span>
                <strong>${stats.hit}% / ${stats.hitCapTarget}% ${stats.hit >= stats.hitCapTarget ? '✓' : ''}</strong>
              </div>
              <div class="cap-bar"><div class="cap-fill ${stats.hit >= stats.hitCapTarget ? 'capped' : ''}" style="width:${hitPctBar}%"></div></div>
              <div class="cap-sub">Gear ${stats.gearHit}% + Talents ${stats.talentHit}%${stats.racialHit ? ` + Racial ${stats.racialHit}%` : ''}</div>
            </div>
          ` : ''}

          <div>
            <div class="cap-row-top">
              <span>Unified Crit Chance</span>
              <strong>${stats.crit}%</strong>
            </div>
            <div class="cap-bar"><div class="cap-fill" style="width:${Math.min(100, Math.round(stats.crit * 2.5))}%"></div></div>
            <div class="cap-sub">Gear ${stats.gearCrit}% + Talents ${stats.talentCrit}%${stats.racialCrit ? ` + Racial ${stats.racialCrit}%` : ''} + Base</div>
          </div>

          ${stats.expCapTarget > 0 ? `
            <div>
              <div class="cap-row-top">
                <span>Expertise (Dodge/Parry Red.)</span>
                <strong>${stats.exp}% / ${stats.expCapTarget}% ${stats.exp >= stats.expCapTarget ? '✓' : ''}</strong>
              </div>
              <div class="cap-bar"><div class="cap-fill ${stats.exp >= stats.expCapTarget ? 'capped' : ''}" style="width:${expPctBar}%"></div></div>
            </div>
          ` : ''}
        </div>

        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin:12px 0 6px">Core Attributes</div>
        <div class="stat-grid">
          <div class="stat-line"><span>Health</span><span>${stats.hp.toLocaleString()}</span></div>
          <div class="stat-line"><span>${cls.resource === 'Mana' ? 'Mana' : cls.resource}</span><span>${cls.resource === 'Mana' ? stats.mana.toLocaleString() : '100'}</span></div>
          <div class="stat-line"><span>Strength</span><span>${stats.str}${stats.gearStr ? `<span class="stat-sub-gear">+${stats.gearStr}</span>` : ''}</span></div>
          <div class="stat-line"><span>Agility</span><span>${stats.agi}${stats.gearAgi ? `<span class="stat-sub-gear">+${stats.gearAgi}</span>` : ''}</span></div>
          <div class="stat-line"><span>Stamina</span><span>${stats.sta}${stats.gearSta ? `<span class="stat-sub-gear">+${stats.gearSta}</span>` : ''}</span></div>
          <div class="stat-line"><span>Intellect</span><span>${stats.int}${stats.gearInt ? `<span class="stat-sub-gear">+${stats.gearInt}</span>` : ''}</span></div>
          <div class="stat-line"><span>Spirit</span><span>${stats.spi}${stats.gearSpi ? `<span class="stat-sub-gear">+${stats.gearSpi}</span>` : ''}</span></div>
          <div class="stat-line"><span>Armor</span><span>${stats.armor.toLocaleString()}</span></div>
        </div>

        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin:14px 0 6px">Combat &amp; Spell Totals</div>
        <div class="stat-grid">
          ${(spec.roleKey === 'melee' || spec.roleKey === 'tank') ? `<div class="stat-line"><span>Melee AP</span><span>${stats.meleeAp}</span></div>` : ''}
          ${spec.roleKey === 'ranged' ? `<div class="stat-line"><span>Ranged AP</span><span>${stats.rangedAp}</span></div>` : ''}
          ${(spec.roleKey === 'caster' || spec.roleKey === 'healer' || stats.spellPower > 0) ? `<div class="stat-line"><span>Spell Power</span><span>+${stats.spellPower}</span></div>` : ''}
          ${(spec.roleKey === 'healer' || stats.healingPower > stats.spellPower) ? `<div class="stat-line"><span>Healing</span><span>+${stats.healingPower}</span></div>` : ''}
          ${stats.mhDps > 0 ? `<div class="stat-line"><span>MH DPS</span><span>${stats.mhDps}</span></div>` : ''}
          ${stats.ohDps > 0 ? `<div class="stat-line"><span>OH DPS</span><span>${stats.ohDps}</span></div>` : ''}
          ${stats.rDps > 0 ? `<div class="stat-line"><span>Ranged DPS</span><span>${stats.rDps}</span></div>` : ''}
          ${stats.haste > 0 ? `<div class="stat-line"><span>Haste</span><span>${stats.haste}%</span></div>` : ''}
          ${(spec.roleKey === 'healer' || spec.roleKey === 'caster' || stats.mp5 > 0) ? `<div class="stat-line"><span>MP5</span><span>${stats.mp5}</span></div>` : ''}
          ${spec.roleKey === 'tank' ? `
            <div class="stat-line"><span>Defense</span><span>${stats.defense}</span></div>
            <div class="stat-line"><span>Dodge</span><span>${stats.dodge}%</span></div>
            <div class="stat-line"><span>Parry</span><span>${stats.parry}%</span></div>
            <div class="stat-line"><span>Block</span><span>${stats.block}%</span></div>
          ` : ''}
        </div>

        ${tmods.synergies.length ? `
          <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border-muted)">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--gold);margin-bottom:6px">Applied Talent Effects</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px">
              ${tmods.synergies.map((s) => `<span class="stat-pill" style="color:var(--gold-bright)">${esc(s)}</span>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </aside>
  `;
}

function renderSlotCards() {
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
                  <div style="font-size:13px;color:var(--text-secondary)">Main Hand is equipped with a Two-Handed weapon.</div>
                  <div style="font-size:11.5px;color:var(--text-muted)">Swap Main Hand to a One-Hander to unlock Off Hand / Shield options.</div>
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
                  <div style="font-size:12.5px;color:var(--text-muted)">No equippable item available at Level ${state.level} with current content filters.</div>
                </div>
              `;
            }

            const it = entry.item;
            const qm = QUALITY_META[it.q] || QUALITY_META[1];
            const conv = getConvenienceMeta(entry.source.effConv);
            const pills = summarizeItemStats(it).slice(0, 5);
            const altCount = Math.max(0, (sp?.options?.length || 1) - 1);

            return `
              <button class="slot-card ${state.inspectedSlot === sl.key ? 'active-inspect' : ''}" data-inspect-slot="${sl.key}">
                <div class="slot-card-top">
                  <span class="slot-label">${sl.label}</span>
                  <span class="conv-badge ${conv.cls}" title="${conv.label}">Ease ${entry.source.effConv}% · ${conv.short}</span>
                </div>
                <div class="item-name" style="color:${qm.color}">${esc(it.name)}</div>
                <div class="item-meta-line">
                  <span>iLvl ${it.ilvl}</span>
                  <span>${it.req ? `Req ${it.req}` : 'No Req Lvl'}</span>
                  <span>${esc(it.sub)}</span>
                  <span>${it.bop ? 'BoP' : 'BoE / Tradeable'}</span>
                </div>
                <div class="item-stats-pills">
                  ${pills.map((p) => `<span class="stat-pill">${esc(p)}</span>`).join('')}
                </div>
                <div class="item-src-line">${esc(formatSourceLine(entry.source))}</div>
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

function renderRoadmapView() {
  const phases = buildAcquisitionRoadmap(state.equipped);
  const totalCount = phases.reduce((acc, p) => acc + p.rows.length, 0);
  const ownedCount = phases.reduce((acc, p) => acc + p.rows.filter((r) => state.ownedItems.has(r.item.id)).length, 0);

  return `
    <div class="panel" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div>
        <div class="panel-title" style="margin-bottom:4px">Personal Gear Acquisition Roadmap</div>
        <div style="font-size:12.5px;color:var(--text-secondary)">Ordered from easiest guaranteed quests &amp; vendors up through dungeons, Undermine Reals, and Phase 1 raids. Check items off as you acquire them.</div>
      </div>
      <div class="points-pill">${ownedCount} / ${totalCount} Acquired</div>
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
          return `
            <div class="roadmap-row ${isOwned ? 'owned' : ''}">
              <input type="checkbox" ${isOwned ? 'checked' : ''} data-toggle-owned="${r.item.id}" aria-label="Mark ${esc(r.item.name)} acquired" />
              <span class="slot-label">${esc(r.slotLabel)}</span>
              <div>
                <a href="https://www.wowhead.com/forever/item=${r.item.id}" target="_blank" rel="noopener" style="color:${qm.color};font-weight:700">${esc(r.item.name)}</a>
                <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono)">iLvl ${r.item.ilvl} · ${esc(r.item.sub)}</div>
              </div>
              <div style="color:var(--text-secondary);font-size:12px">${esc(formatSourceLine(r.source))}</div>
              <div style="text-align:right">
                <span class="conv-badge ${conv.cls}">Ease ${r.source.effConv}%</span>
              </div>
            </div>
          `;
        }).join('')}
      </section>
    `).join('')}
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

function renderSlotDrawer() {
  if (!state.inspectedSlot || !state.gearPlan) return '';
  const sl = GEAR_SLOTS.find((s) => s.key === state.inspectedSlot);
  const sp = state.gearPlan.slotPlans[state.inspectedSlot];
  const currentEntry = state.equipped[state.inspectedSlot];
  if (!sl || !sp) return '';

  return `
    <div class="drawer-backdrop" id="drawer-backdrop">
      <div class="drawer-panel" role="dialog" aria-label="${esc(sl.label)} options">
        <div class="drawer-head">
          <div>
            <h2>${esc(sl.label)} — Alternates &amp; Paths</h2>
            <div style="font-size:12px;color:var(--text-secondary)">Compare raw stat power against acquisition convenience. Click Equip to swap &amp; recalculate your stat overview live.</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-close-drawer">Close ✕</button>
        </div>
        <div class="drawer-body">
          ${sp.options.map((opt) => {
            const it = opt.item;
            const qm = QUALITY_META[it.q] || QUALITY_META[1];
            const conv = getConvenienceMeta(opt.source.effConv);
            const isEquipped = currentEntry?.item?.id === it.id;
            const pills = summarizeItemStats(it);
            const diffs = computeStatDiff(it, currentEntry?.item);

            return `
              <div class="alt-card ${isEquipped ? 'is-equipped' : ''}">
                <div class="alt-top">
                  <div>
                    <div class="alt-badges">
                      ${isEquipped ? '<span class="alt-tag tag-equipped">Currently Selected</span>' : ''}
                      ${(opt.badges || []).map((b) => `<span class="alt-tag">${esc(b)}</span>`).join('')}
                    </div>
                    <div class="item-name" style="color:${qm.color};font-size:15px">${esc(it.name)}</div>
                    <div class="item-meta-line" style="margin-top:2px">
                      <span>iLvl ${it.ilvl}</span>
                      <span>${it.req ? `Req Lv ${it.req}` : 'No Req Lvl'}</span>
                      <span>${esc(it.sub)}</span>
                      <span>${it.bop ? 'Binds on Pickup' : 'Binds on Equip (AH Tradeable)'}</span>
                    </div>
                  </div>
                  <span class="conv-badge ${conv.cls}">Ease ${opt.source.effConv}%</span>
                </div>

                <div class="alt-metrics">
                  <span style="color:var(--gold-bright)"><strong>${opt.pctOfBis}%</strong> of Slot BiS</span>
                  <span style="color:var(--text-muted)">·</span>
                  <span style="color:var(--text-secondary)">${conv.label}</span>
                </div>

                <div class="item-stats-pills">
                  ${pills.map((p) => `<span class="stat-pill">${esc(p)}</span>`).join('')}
                </div>

                ${it.fx ? `<div class="alt-fx">${esc(it.fx)}</div>` : ''}

                ${diffs.length ? `
                  <div class="alt-diff">
                    <span style="color:var(--text-muted)">vs Equipped:</span>
                    ${diffs.map((d) => `<span class="${d.positive ? 'diff-pos' : 'diff-neg'}">${esc(d.text)}</span>`).join('')}
                  </div>
                ` : ''}

                <div class="alt-sources">
                  <div><strong>Best Path:</strong> ${esc(formatSourceLine(opt.source))}</div>
                  ${(it.src || []).filter((s) => s.n !== opt.source.n && (s.f === 'B' || s.f === RACES[state.raceId].faction)).slice(0, 2).map((s) => `
                    <div style="font-size:11.5px;color:var(--text-muted)">Also via: ${esc(formatSourceLine(s))}</div>
                  `).join('')}
                </div>

                <div class="alt-actions">
                  ${it.id < 900000
                    ? `<a href="https://www.wowhead.com/forever/item=${it.id}" target="_blank" rel="noopener" style="font-size:12px">View on Wowhead Forever ↗</a>`
                    : `<span style="font-size:11.5px;color:var(--text-muted)">WoW: Forever Phase 1 Raid Drop</span>`
                  }
                  ${isEquipped
                    ? `<span style="font-size:12px;color:var(--conv-easy);font-weight:600">✓ Equipped in Plan</span>`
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

function renderStep3Foundry() {
  if (!state.gearPlan) runGearGeneration(false);
  const cls = CLASSES[state.classId];
  const spec = getSpec(state.classId, state.specId);
  const race = RACES[state.raceId];
  const ct = state.talents[state.classId];
  const tmods = analyzeTalentModifiers(state.classId, state.specId, ct?.trees, state.talentAlloc);
  const stats = computeStatOverview(state.equipped, {
    classId: state.classId,
    specId: state.specId,
    raceId: state.raceId,
    level: state.level,
  }, tmods);

  return `
    <div class="page-head">
      <div>
        <h1>Gear Path — Lv ${state.level} ${esc(race.name)} <span style="color:${cls.color}">${esc(spec.name)} ${esc(cls.name)}</span></h1>
        <p>Evaluated <strong>${state.gearPlan.eligibleCount.toLocaleString()}</strong> strictly equippable, ${race.factionName}-accessible items obtainable at Level ${state.level}. Click any slot to inspect easier, solo-friendly, crafted, or BiS alternates with live stat diffs.</p>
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
          <input id="bias-slider" class="range-input" type="range" min="0" max="1" step="0.05" value="${state.convenienceBias}" />
          <span class="bias-tag">${getBiasLabel(state.convenienceBias)}</span>
        </div>

        <label class="toggle-check">
          <input type="checkbox" id="chk-dungeons" ${state.includeDungeons ? 'checked' : ''} />
          5-Man Dungeons &amp; Reals
        </label>

        <label class="toggle-check" style="${state.level < 58 ? 'opacity:0.45' : ''}" title="${state.level < 58 ? 'Unlocks at level 58–60' : 'Barrow Deeps (10p), Hyjal Summit (20p), Onyxia (40p)'}">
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

    <div class="foundry-layout">
      ${renderStatSidebar(stats, tmods)}
      <main>
        ${state.foundryTab === 'slots' ? renderSlotCards() : state.foundryTab === 'roadmap' ? renderRoadmapView() : renderSystemsGuideView()}
      </main>
    </div>

    ${renderSlotDrawer()}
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
      ${state.step === 1 ? renderStep1Forge() : state.step === 2 ? renderStep2Talents() : renderStep3Foundry()}
    </div>
  `;
  bindEvents();
}

function bindEvents() {
  // Topbar step navigation
  document.querySelectorAll('[data-nav-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.navStep);
      if (target === 3) runGearGeneration(false);
      state.step = target;
      state.inspectedSlot = null;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Step 1 controls
  document.querySelectorAll('[data-pick-class]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.pickClass;
      if (cid === state.classId) return;
      state.classId = cid;
      state.specId = SPECS[cid][0].id;
      const validRaces = getRacesForClass(cid);
      if (!validRaces.some((r) => r.id === state.raceId)) {
        state.raceId = validRaces[0].id;
      }
      resetTalentsToRecommended();
      state.gearPlan = null;
      render();
    });
  });

  document.querySelectorAll('[data-pick-spec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.specId = btn.dataset.pickSpec;
      resetTalentsToRecommended();
      state.gearPlan = null;
      render();
    });
  });

  document.querySelectorAll('[data-pick-race]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.raceId = btn.dataset.pickRace;
      state.gearPlan = null;
      render();
    });
  });

  const lvlSlider = document.getElementById('level-slider');
  if (lvlSlider) {
    lvlSlider.addEventListener('input', (e) => {
      state.level = Number(e.target.value);
      resetTalentsToRecommended();
      state.gearPlan = null;
      render();
    });
  }

  document.querySelectorAll('[data-pick-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.level = Number(btn.dataset.pickLevel);
      resetTalentsToRecommended();
      state.gearPlan = null;
      render();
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
    const ct = state.talents[state.classId];
    const trees = ct.trees;
    const budget = getMaxTalentPoints(state.level);

    document.querySelectorAll('.tal-node').forEach((node) => {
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
          render();
        }
      });

      node.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        if (canRemoveTalent(trees, state.talentAlloc, ti, tal)) {
          const k = talentKey(ti, r, c);
          state.talentAlloc[k] = Math.max(0, (state.talentAlloc[k] || 0) - 1);
          state.talentsCustomized = true;
          render();
        }
      });
    });

    document.querySelectorAll('[data-tal-minus]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const [ti, r, c] = btn.dataset.talMinus.split('-').map(Number);
        const tal = trees[ti].talents.find((t) => t.r === r && t.c === c);
        if (tal && canRemoveTalent(trees, state.talentAlloc, ti, tal)) {
          const k = talentKey(ti, r, c);
          state.talentAlloc[k] = Math.max(0, (state.talentAlloc[k] || 0) - 1);
          state.talentsCustomized = true;
          render();
        }
      });
    });

    const btnRestore = document.getElementById('btn-restore-talents');
    if (btnRestore) btnRestore.addEventListener('click', () => { resetTalentsToRecommended(); render(); });

    const btnClear = document.getElementById('btn-clear-talents');
    if (btnClear) btnClear.addEventListener('click', () => { state.talentAlloc = {}; state.talentsCustomized = true; render(); });

    ['btn-submit-talents', 'btn-submit-talents-bottom'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => {
        runGearGeneration(false);
        state.step = 3;
        state.inspectedSlot = null;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  // Step 3 Gear Foundry controls
  if (state.step === 3) {
    const biasSlider = document.getElementById('bias-slider');
    if (biasSlider) {
      biasSlider.addEventListener('input', (e) => {
        state.convenienceBias = Number(e.target.value);
        runGearGeneration(false);
        render();
      });
    }

    const chkD = document.getElementById('chk-dungeons');
    if (chkD) chkD.addEventListener('change', (e) => { state.includeDungeons = e.target.checked; runGearGeneration(false); render(); });

    const chkR = document.getElementById('chk-raids');
    if (chkR) chkR.addEventListener('change', (e) => { state.includeRaids = e.target.checked; runGearGeneration(false); render(); });

    const chkP = document.getElementById('chk-pvp');
    if (chkP) chkP.addEventListener('change', (e) => { state.includePvp = e.target.checked; runGearGeneration(false); render(); });

    document.querySelectorAll('[data-foundry-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.foundryTab = btn.dataset.foundryTab;
        render();
      });
    });

    document.querySelectorAll('[data-inspect-slot]').forEach((card) => {
      card.addEventListener('click', () => {
        state.inspectedSlot = card.dataset.inspectSlot;
        render();
      });
    });

    const backdrop = document.getElementById('drawer-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop) {
          state.inspectedSlot = null;
          render();
        }
      });
    }

    const closeBtn = document.getElementById('btn-close-drawer');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        state.inspectedSlot = null;
        render();
      });
    }

    document.querySelectorAll('[data-equip-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotKey = btn.dataset.equipSlot;
        const itemId = Number(btn.dataset.equipId);
        const opt = state.gearPlan?.slotPlans?.[slotKey]?.options?.find((o) => o.item.id === itemId);
        if (opt) {
          state.equipped[slotKey] = opt;
          // If user swapped MainHand from 2H to 1H and OffHand was empty, populate OffHand automatically
          if (slotKey === 'MainHand' && opt.item.slot !== 'Two-Hand' && !state.equipped.OffHand) {
            state.equipped.OffHand = state.gearPlan?.slotPlans?.OffHand?.options?.[0] || null;
          }
          render();
        }
      });
    });

    document.querySelectorAll('[data-toggle-owned]').forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const id = Number(chk.dataset.toggleOwned);
        if (e.target.checked) state.ownedItems.add(id);
        else state.ownedItems.delete(id);
        render();
      });
    });
  }
}

// ============================================================================
// Bootstrap
// ============================================================================
async function boot() {
  try {
    const [itemsRes, talentsRes] = await Promise.all([
      fetch('/data/items.json'),
      fetch('/data/talents.json'),
    ]);
    state.items = await itemsRes.json();
    state.talents = await talentsRes.json();
    state.loaded = true;
    resetTalentsToRecommended();
    render();
  } catch (err) {
    const root = document.getElementById('app');
    root.innerHTML = `<div class="boot-screen"><div class="boot-title">Failed to Load Data</div><div class="boot-sub">${esc(err.message)}</div></div>`;
  }
}

boot();
