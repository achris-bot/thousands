import type { DegreeOfSuccess } from "./study.js";

export const INFLUENCE_ENCOUNTERS = ["mzali", "luncheon"] as const;
export type InfluenceEncounter = (typeof INFLUENCE_ENCOUNTERS)[number];
export type InfluenceAction = "contact" | "discover" | "influence";

// prettier-ignore
export const MZALI_FIGURE_IDS = [
  "nkiruka", "council-of-mwanyisa", "mbele-numbe", "sihar",
  "themba-sufu", "wekesa", "worknesh", "zubari",
] as const;
export type MzaliFigureId = (typeof MZALI_FIGURE_IDS)[number];

// prettier-ignore
export const LUNCHEON_FIGURE_IDS = ["asanda", "heveril-dagambi", "mpondo", "umanja-jinga"] as const;
export type LuncheonFigureId = (typeof LUNCHEON_FIGURE_IDS)[number];

export const INFLUENCE_FIGURE_IDS = [...MZALI_FIGURE_IDS, ...LUNCHEON_FIGURE_IDS] as const;
export type InfluenceFigureId = (typeof INFLUENCE_FIGURE_IDS)[number];

// prettier-ignore
export const TEACHER_IDS = ["koride", "ahassunu", "izem", "nhyira", "mafika", "takulu"] as const;
export type TeacherId = (typeof TEACHER_IDS)[number];

// prettier-ignore
export const TEACHERS: Record<TeacherId, string> = {
  koride: "Koride Ulawa", ahassunu: "Ahassunu", izem: "Izem Mezitani",
  nhyira: "Nhyira", mafika: "Mafika Ayuwari", takulu: "Takulu Ot",
};

export interface SkillCheckSpec {
  slug: string;
  label: string;
  dc: number;
  note?: string;
}
export interface InfluenceThreshold {
  ip: number;
  summary: string;
  nkirukaIp?: 1;
}
export type TeacherBiasEffect =
  | "downgrade-crit-success"
  | "downgrade-crit-failure"
  | "upgrade-success"
  | "upgrade-failure"
  | "reroll-failure";
export interface TeacherBias {
  teacher: TeacherId;
  actions: readonly ("discover" | "influence")[];
  effect: TeacherBiasEffect;
  summary: string;
}
export interface InfluenceFigureInfo {
  id: InfluenceFigureId;
  encounter: InfluenceEncounter;
  label: string;
  maxIp: number;
  page: string;
  masterTrack?: boolean;
  contactRequiresNkirukaIp?: number;
  contactAutomatic?: boolean;
  contactSkills: readonly SkillCheckSpec[];
  discoverSkills: readonly SkillCheckSpec[];
  influenceSkills: readonly SkillCheckSpec[];
  thresholds: readonly InfluenceThreshold[];
  biases?: readonly TeacherBias[];
}

const titleSlug = (slug: string) =>
  slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
const sk = (slug: string, dc: number, note?: string): SkillCheckSpec =>
  note ? { slug, label: titleSlug(slug), dc, note } : { slug, label: titleSlug(slug), dc };

/** Book 4 Mzali Diplomacy (pp. 13–27) and Book 6 Dignitary Luncheon (pp. 7–10) figures. */
// prettier-ignore
export const INFLUENCE_FIGURES: Record<InfluenceFigureId, InfluenceFigureInfo> = {
  nkiruka: {
    id: "nkiruka", encounter: "mzali", label: "Nkiruka", maxIp: 8, page: "Book 4 pp. 14–15", masterTrack: true,
    contactSkills: [], discoverSkills: [], influenceSkills: [],
    thresholds: [
      { ip: 1, summary: "Initial meeting complete (Book 4 p. 15)" },
      { ip: 2, summary: "Escort detail ended; free movement in Mzali; 30 XP (p. 15)" },
      { ip: 3, summary: "Unlocks contacting the Council of Mwanyisa; 30 XP (pp. 15–16)" },
      { ip: 4, summary: "Social encounters double to 2 rounds/week; 30 XP (p. 15)" },
      { ip: 5, summary: "Unlocks Mzali Necropolis Practical Research; 30 XP (p. 15)" },
      { ip: 6, summary: "Unlocks Mzunu language lessons (1–2 months downtime); 30 XP (p. 15)" },
      { ip: 7, summary: "+2 circumstance bonus to all skill checks in Mzali; 30 XP (p. 15)" },
      { ip: 8, summary: "Secures audience with Walkena next week; 80 XP (pp. 15, 26)" },
    ],
  },
  "council-of-mwanyisa": {
    id: "council-of-mwanyisa", encounter: "mzali", label: "Council of Mwanyisa", maxIp: 8, page: "Book 4 pp. 16–17", contactRequiresNkirukaIp: 3,
    contactSkills: [sk("religion", 25), sk("diplomacy", 27), sk("society", 30)],
    discoverSkills: [sk("mzali-lore", 27), sk("society", 30), sk("perception", 32)],
    influenceSkills: [sk("mzali-lore", 27), sk("arcana", 30, "Simbwala"), sk("medicine", 30, "Gondwi"), sk("religion", 30, "Dzonzi"), sk("society", 30, "Onami"), sk("walkena-lore", 30), sk("diplomacy", 32), sk("deception", 34), sk("intimidation", 34)],
    thresholds: [
      { ip: 2, summary: "1st high priest won over (+1 circumstance vs. Zubari); 30 XP (pp. 16, 26)" },
      { ip: 4, summary: "2nd high priest won over (+2 total vs. Zubari); 30 XP (pp. 16, 26)" },
      { ip: 6, summary: "3rd high priest won over (+3 total vs. Zubari); 30 XP (pp. 17, 26)" },
      { ip: 8, summary: "4th high priest won over (+4 vs. Zubari), +1 Nkiruka IP, 4,500 gp relics, 30 XP (p. 17)", nkirukaIp: 1 },
    ],
    biases: [{ teacher: "koride", actions: ["discover", "influence"], effect: "downgrade-crit-success", summary: "Koride downgrades crit successes to successes (p. 17)" }],
  },
  "mbele-numbe": {
    id: "mbele-numbe", encounter: "mzali", label: "M'bele Numbe", maxIp: 8, page: "Book 4 pp. 17–18", contactAutomatic: true,
    contactSkills: [],
    discoverSkills: [sk("mercantile-lore", 23), sk("society", 26), sk("perception", 28), sk("religion", 33)],
    influenceSkills: [sk("mercantile-lore", 26), sk("society", 29), sk("deception", 31), sk("diplomacy", 31), sk("intimidation", 36)],
    thresholds: [
      { ip: 1, summary: "Ends M'bele's -2 Contact penalty; 30 XP (p. 18)" },
      { ip: 4, summary: "Combined guild negotiations; +1 Nkiruka IP; 30 XP (p. 18)", nkirukaIp: 1 },
      { ip: 6, summary: "+2 circumstance bonus to Influence checks with other Mzali figures (p. 18)" },
      { ip: 8, summary: "Greater crafter's eyepiece, 5% Mzali merchant discount (1 yr), 80 XP (p. 18)" },
    ],
    biases: [{ teacher: "ahassunu", actions: ["influence"], effect: "downgrade-crit-failure", summary: "Ahassunu downgrades crit failures to failures (p. 18)" }],
  },
  sihar: {
    id: "sihar", encounter: "mzali", label: "Sihar", maxIp: 8, page: "Book 4 pp. 18–20",
    contactSkills: [sk("mzali-lore", 30), sk("religion", 33), sk("society", 33), sk("perception", 35)],
    discoverSkills: [],
    influenceSkills: [sk("mzali-lore", 23), sk("religion", 31), sk("warfare-lore", 31), sk("diplomacy", 33), sk("intimidation", 35)],
    thresholds: [
      { ip: 2, summary: "Access to lion scythe, sun sling, and Bright Lion archetype; 30 XP (pp. 19–20)" },
      { ip: 4, summary: "Bright Lions curb rebel actions; +1 Nkiruka IP; 30 XP (p. 20)", nkirukaIp: 1 },
      { ip: 6, summary: "Halves Contact a Mzali Figure downtime (min 1 day) (p. 20)" },
      { ip: 8, summary: "Free movement past curfew; negates Themba's Contact penalty; 80 XP (pp. 20–21)" },
    ],
    biases: [{ teacher: "koride", actions: ["discover", "influence"], effect: "upgrade-failure", summary: "Koride turns failures into critical failures (p. 20)" }],
  },
  "themba-sufu": {
    id: "themba-sufu", encounter: "mzali", label: "Themba Sufu", maxIp: 8, page: "Book 4 pp. 20–22",
    contactSkills: [sk("mzali-lore", 33), sk("diplomacy", 35), sk("society", 35)],
    discoverSkills: [sk("mzali-lore", 25), sk("underworld-lore", 25), sk("society", 27), sk("diplomacy", 30), sk("perception", 38)],
    influenceSkills: [sk("mzali-lore", 31), sk("underworld-lore", 31), sk("stealth", 34), sk("diplomacy", 36), sk("athletics", 38), sk("deception", 38), sk("performance", 41)],
    thresholds: [
      { ip: 2, summary: "Secret police surveillance imposes -2 Contact penalty unless Sihar is IP 8 (p. 21)" },
      { ip: 4, summary: "Reports positively to Nkiruka; +1 Nkiruka IP; 30 XP (p. 21)", nkirukaIp: 1 },
      { ip: 6, summary: "Ends secret police -2 Contact penalty; 30 XP (p. 21)" },
      { ip: 8, summary: "Walkena's Hand elimination favor; 80 XP (p. 21)" },
    ],
    biases: [{ teacher: "izem", actions: ["influence"], effect: "downgrade-crit-success", summary: "Izem downgrades crit successes to successes (p. 21)" }],
  },
  wekesa: {
    id: "wekesa", encounter: "mzali", label: "Wekesa", maxIp: 8, page: "Book 4 pp. 22–23",
    contactSkills: [sk("perception", 30), sk("religion", 30), sk("mzali-lore", 33), sk("diplomacy", 35), sk("society", 35)],
    discoverSkills: [sk("perception", 30), sk("mzali-lore", 33), sk("diplomacy", 35), sk("society", 35)],
    influenceSkills: [sk("mzali-lore", 31), sk("deception", 34), sk("walkena-lore", 34), sk("diplomacy", 36), sk("society", 36), sk("intimidation", 41)],
    thresholds: [
      { ip: 2, summary: "Free cart transport in Mzali; 30 XP (p. 23)" },
      { ip: 4, summary: "Shares approval with Nkiruka; +1 Nkiruka IP; 30 XP (p. 23)", nkirukaIp: 1 },
      { ip: 6, summary: "+2 circumstance bonus to Contact a Mzali Figure checks (p. 23)" },
      { ip: 8, summary: "Honorary citizenship & 5,000 gp house (or 50 gp/mo rent); 80 XP (pp. 23–24)" },
    ],
    biases: [{ teacher: "nhyira", actions: ["influence"], effect: "upgrade-success", summary: "Nhyira upgrades successes to critical successes (p. 23)" }],
  },
  worknesh: {
    id: "worknesh", encounter: "mzali", label: "Worknesh", maxIp: 8, page: "Book 4 pp. 23–24",
    contactSkills: [sk("mzali-lore", 30), sk("warfare-lore", 35), sk("diplomacy", 37)],
    discoverSkills: [sk("mzali-lore", 32), sk("society", 35), sk("perception", 37)],
    influenceSkills: [sk("warfare-lore", 32), sk("acrobatics", 35), sk("athletics", 35), sk("intimidation", 35), sk("mzali-lore", 35), sk("deception", 37), sk("diplomacy", 39), sk("performance", 39), sk("society", 39)],
    thresholds: [
      { ip: 2, summary: "Next Contact check for Themba, Wekesa, or Zubari gets at least Success (p. 24)" },
      { ip: 4, summary: "Invites party to Worknesh's Challenge exhibition (pp. 24–25)" },
      { ip: 6, summary: "Shares approval with Nkiruka; +1 Nkiruka IP; 30 XP (p. 24)", nkirukaIp: 1 },
      { ip: 8, summary: "Armaments cache (breastplate of command, iron equalizer, +1 striking axiomatic warhammer) (p. 24)" },
    ],
    biases: [{ teacher: "mafika", actions: ["influence"], effect: "upgrade-failure", summary: "Mafika turns failures into critical failures (p. 24)" }],
  },
  zubari: {
    id: "zubari", encounter: "mzali", label: "Zubari", maxIp: 8, page: "Book 4 pp. 25–26",
    contactSkills: [sk("religion", 32), sk("mzali-lore", 35), sk("walkena-lore", 35), sk("diplomacy", 37), sk("society", 39)],
    discoverSkills: [sk("religion", 30), sk("mzali-lore", 35), sk("perception", 37)],
    influenceSkills: [sk("administration-lore", 32), sk("legal-lore", 32), sk("mzali-lore", 35), sk("religion", 35), sk("diplomacy", 37), sk("intimidation", 39), sk("society", 39), sk("deception", 42)],
    thresholds: [
      { ip: 2, summary: "Weekly free common divine spellcasting service (up to 5th rank); 30 XP (p. 26)" },
      { ip: 4, summary: "Notifies Nkiruka of approval; +1 Nkiruka IP; 30 XP (p. 26)", nkirukaIp: 1 },
      { ip: 6, summary: "Mercantile contacts raise Mzali item level from 8 to 14 (p. 26)" },
      { ip: 8, summary: "Walkena's fire resistance 2 blessing (1 yr, not vs. Walkena/followers); 80 XP (p. 26)" },
    ],
    biases: [{ teacher: "takulu", actions: ["influence"], effect: "reroll-failure", summary: "Takulu lets a failed Influence check reroll (fortune, p. 26)" }],
  },
  asanda: {
    id: "asanda", encounter: "luncheon", label: "Asanda", maxIp: 6, page: "Book 6 p. 8", contactSkills: [],
    discoverSkills: [sk("nantambu-lore", 30), sk("society", 34), sk("perception", 36)],
    influenceSkills: [sk("nantambu-lore", 30), sk("performance", 34), sk("society", 34), sk("crafting", 35), sk("diplomacy", 38), sk("deception", 40)],
    thresholds: [
      { ip: 2, summary: "Nantambu commits to protecting the Magaambya (Book 6 p. 8)" },
      { ip: 4, summary: "Reciprocal internship & civic education program; 30 XP (p. 8)" },
      { ip: 6, summary: "Gifts a circlet of persuasion (p. 8)" },
    ],
  },
  "heveril-dagambi": {
    id: "heveril-dagambi", encounter: "luncheon", label: "Heveril Dagambi", maxIp: 6, page: "Book 6 pp. 8–9", contactSkills: [],
    discoverSkills: [sk("sodden-lands-lore", 30), sk("perception", 32), sk("society", 33)],
    influenceSkills: [sk("sodden-lands-lore", 30), sk("nature", 32), sk("erastil-lore", 32), sk("religion", 32), sk("diplomacy", 35), sk("thievery", 35)],
    thresholds: [
      { ip: 2, summary: "Jula pledges modest aid to the Magaambya (Book 6 p. 8)" },
      { ip: 4, summary: "Accepts Magaambyan aid to rebuild Jula; 30 XP (p. 8)" },
      { ip: 6, summary: "Agrees to Jula satellite school and gifts an indestructible shield (pp. 8–9)" },
    ],
  },
  mpondo: {
    id: "mpondo", encounter: "luncheon", label: "Mpondo", maxIp: 6, page: "Book 6 p. 9", contactSkills: [],
    discoverSkills: [sk("magaambya-lore", 32), sk("perception", 35), sk("society", 36)],
    influenceSkills: [sk("academia-lore", 32), sk("magaambya-lore", 32), sk("arcana", 35), sk("occultism", 35), sk("diplomacy", 36), sk("religion", 37)],
    thresholds: [
      { ip: 2, summary: "Forgives Koride's transgressions and bonds with the Magaambya (Book 6 p. 9)" },
      { ip: 4, summary: "Permits permanent Doorway to the Red Star research station; 30 XP (p. 9)" },
      { ip: 6, summary: "Gifts greater brilliant rune blade fragment and crystal beads for Beaded Bracelets (p. 9)" },
    ],
  },
  "umanja-jinga": {
    id: "umanja-jinga", encounter: "luncheon", label: "Umanja-jinga", maxIp: 6, page: "Book 6 pp. 9–10", contactSkills: [],
    discoverSkills: [sk("osibu-lore", 30), sk("perception", 34), sk("society", 35)],
    influenceSkills: [sk("osibu-lore", 30), sk("nature", 34), sk("performance", 34), sk("occultism", 35), sk("diplomacy", 38), sk("deception", 41)],
    thresholds: [
      { ip: 2, summary: "Promises Osibu will occasionally share secrets with the Magaambya (Book 6 p. 10)" },
      { ip: 4, summary: "Agrees to host Magaambyan delegations in Osibu; 30 XP (p. 10)" },
      { ip: 6, summary: "Gifts 8th-rank wand of overflowing life and leaf beads for Beaded Bracelets (p. 10)" },
    ],
  },
};

export interface WalkenaPolicyTier {
  min: number;
  max: number;
  label: string;
  summary: string;
}

/** Walkena's policy concessions by total Mzali Influence Points (Book 4 p. 27). */
// prettier-ignore
export const WALKENA_POLICY_TIERS: readonly WalkenaPolicyTier[] = [
  { min: 42, max: 44, label: "42–44 IP", summary: "Ends mandatory death penalty for non-Mwangi; Walkena retains case-by-case discretion (p. 27)." },
  { min: 45, max: 49, label: "45–49 IP", summary: "Replaces death penalty with exile for non-Mwangi, except extreme cases like treason (p. 27)." },
  { min: 50, max: 54, label: "50–54 IP", summary: "Exile replaces death penalty; eases Walkena's seal requirements for merchants, doctors, and teachers (p. 27)." },
  { min: 55, max: 59, label: "55–59 IP", summary: "Exile replaces death penalty; eases seal access; opens free trade to outside traders without a seal (p. 27)." },
  { min: 60, max: 64, label: "60–64 IP", summary: "Repeals death penalty for non-Mwangi and opens Mzali to all outsiders without a seal (p. 27)." },
];

export interface FigureProgress {
  ip: number;
  contacted?: boolean;
  contactCrit?: boolean;
}
export interface InfluenceState {
  figures?: Partial<Record<InfluenceFigureId, FigureProgress>>;
  nkirukaAwarded?: InfluenceFigureId[];
  workneshIntroUsed?: boolean;
}
export interface InfluenceModifier {
  label: string;
  value: number;
}

export const isInfluenceEncounter = (v: unknown): v is InfluenceEncounter =>
  v === "mzali" || v === "luncheon";
export const isInfluenceFigure = (v: unknown): v is InfluenceFigureId =>
  typeof v === "string" && v in INFLUENCE_FIGURES;
export const isTeacherId = (v: unknown): v is TeacherId => typeof v === "string" && v in TEACHERS;
export const figuresForEncounter = (encounter: InfluenceEncounter): readonly InfluenceFigureId[] =>
  encounter === "mzali" ? MZALI_FIGURE_IDS : LUNCHEON_FIGURE_IDS;

export const figureProgress = (state: InfluenceState, id: InfluenceFigureId): FigureProgress => {
  const cur = state.figures?.[id];
  const ip = Math.max(0, Math.min(INFLUENCE_FIGURES[id].maxIp, Math.trunc(cur?.ip ?? 0)));
  return {
    ip,
    ...(cur?.contacted ? { contacted: true } : {}),
    ...(cur?.contactCrit ? { contactCrit: true } : {}),
  };
};
export const figureIp = (state: InfluenceState, id: InfluenceFigureId): number =>
  figureProgress(state, id).ip;
export const mzaliTotalIp = (state: InfluenceState): number =>
  MZALI_FIGURE_IDS.reduce((sum, id) => sum + figureIp(state, id), 0);
export const walkenaPolicyTier = (totalIp: number): WalkenaPolicyTier | null =>
  WALKENA_POLICY_TIERS.find((t) => totalIp >= t.min && totalIp <= t.max) ??
  (totalIp > 64 ? WALKENA_POLICY_TIERS.at(-1)! : null);
export const mzaliRoundsPerWeek = (state: InfluenceState): 1 | 2 =>
  figureIp(state, "nkiruka") >= 4 ? 2 : 1;

/** Contact a Mzali Figure downtime duration in days (Book 4 pp. 14, 20). */
export function contactDurationDays(cooperatingHeroes: number, state: InfluenceState): number {
  const n = Math.max(1, Math.trunc(cooperatingHeroes));
  const base = n === 1 ? 7 : n === 2 ? 4 : n === 3 ? 2 : 1;
  return figureIp(state, "sihar") >= 6 ? Math.max(1, base / 2) : base;
}

export const formatDays = (days: number): string =>
  days === 7 ? "1 week (7 days)" : `${days} ${days === 1 ? "day" : "days"}`;

export function canContactFigure(
  figure: InfluenceFigureId,
  state: InfluenceState,
): { allowed: boolean; reason?: string } {
  const info = INFLUENCE_FIGURES[figure];
  if (info.encounter !== "mzali" || info.masterTrack)
    return { allowed: false, reason: `${info.label} does not use Contact a Mzali Figure.` };
  const req = info.contactRequiresNkirukaIp;
  if (req && figureIp(state, "nkiruka") < req)
    return {
      allowed: false,
      reason: `${info.label} requires Nkiruka IP ${req} before Contact can succeed (Book 4 pp. 15–16).`,
    };
  return { allowed: true };
}

const WORKNESH_INTRO_TARGETS: readonly InfluenceFigureId[] = ["themba-sufu", "wekesa", "zubari"];

export function activeModifiers(
  figure: InfluenceFigureId,
  action: InfluenceAction,
  state: InfluenceState,
) {
  const bonuses: InfluenceModifier[] = [];
  const penalties: InfluenceModifier[] = [];
  if (INFLUENCE_FIGURES[figure].encounter !== "mzali") {
    return {
      bonuses,
      penalties,
      bestBonus: 0,
      worstPenalty: 0,
      net: 0,
      workneshAutoSuccess: false,
    };
  }
  const nk = figureIp(state, "nkiruka");
  const mb = figureIp(state, "mbele-numbe");
  const sh = figureIp(state, "sihar");
  const th = figureIp(state, "themba-sufu");
  const wk = figureIp(state, "wekesa");
  const priests = Math.floor(figureIp(state, "council-of-mwanyisa") / 2);
  if (nk >= 7) bonuses.push({ label: "Nkiruka IP 7 (servants)", value: 2 });
  if (action === "contact") {
    if (wk >= 6) bonuses.push({ label: "Wekesa IP 6 (citizen goodwill)", value: 2 });
    if (mb < 1 && figure !== "mbele-numbe")
      penalties.push({ label: "M'bele Numbe interference (< IP 1)", value: -2 });
    if (th >= 2 && th < 6 && sh < 8)
      penalties.push({ label: "Themba Sufu surveillance (IP 2–5)", value: -2 });
  } else {
    if (figureProgress(state, figure).contactCrit)
      bonuses.push({ label: "Contact critical success", value: 1 });
    if (action === "influence" && mb >= 6 && figure !== "mbele-numbe")
      bonuses.push({ label: "M'bele Numbe IP 6 (combined clout)", value: 2 });
    if (figure === "zubari" && priests > 0)
      bonuses.push({
        label: `Council of Mwanyisa (${priests} ${priests === 1 ? "priest" : "priests"})`,
        value: priests,
      });
  }
  const bestBonus = bonuses.reduce((m, b) => Math.max(m, b.value), 0);
  const worstPenalty = penalties.reduce((m, p) => Math.min(m, p.value), 0);
  const workneshAutoSuccess =
    action === "contact" &&
    figureIp(state, "worknesh") >= 2 &&
    !state.workneshIntroUsed &&
    WORKNESH_INTRO_TARGETS.includes(figure);
  return {
    bonuses,
    penalties,
    bestBonus,
    worstPenalty,
    net: bestBonus + worstPenalty,
    workneshAutoSuccess,
  };
}

export function activeTeacherBiases(
  figure: InfluenceFigureId,
  action: InfluenceAction,
  teachers: Iterable<TeacherId> = [],
): TeacherBias[] {
  if (action === "contact") return [];
  const present = new Set(teachers);
  return (INFLUENCE_FIGURES[figure].biases ?? []).filter(
    (b) => present.has(b.teacher) && b.actions.includes(action),
  );
}

export function adjustInfluenceDegree(
  degree: DegreeOfSuccess,
  figure: InfluenceFigureId,
  action: InfluenceAction,
  state: InfluenceState,
  teachers: Iterable<TeacherId> = [],
): {
  degree: DegreeOfSuccess;
  notes: string[];
  fortuneReroll: boolean;
  usedWorkneshIntro: boolean;
} {
  let next = degree;
  const notes: string[] = [];
  let fortuneReroll = false;
  let usedWorkneshIntro = false;
  if (action === "contact" && activeModifiers(figure, action, state).workneshAutoSuccess) {
    usedWorkneshIntro = true;
    if (next === "failure" || next === "criticalFailure") {
      next = "success";
      notes.push("Worknesh IP 2 introduction upgrades Contact to Success");
    }
  }
  for (const bias of activeTeacherBiases(figure, action, teachers)) {
    if (bias.effect === "downgrade-crit-success" && next === "criticalSuccess") {
      next = "success";
      notes.push(bias.summary);
    } else if (bias.effect === "downgrade-crit-failure" && next === "criticalFailure") {
      next = "failure";
      notes.push(bias.summary);
    } else if (bias.effect === "upgrade-success" && next === "success") {
      next = "criticalSuccess";
      notes.push(bias.summary);
    } else if (bias.effect === "upgrade-failure" && next === "failure") {
      next = "criticalFailure";
      notes.push(bias.summary);
    } else if (bias.effect === "reroll-failure" && next === "failure") {
      fortuneReroll = true;
      notes.push(bias.summary);
    }
  }
  return { degree: next, notes, fortuneReroll, usedWorkneshIntro };
}

// prettier-ignore
const INFLUENCE_IP_DELTA: Record<DegreeOfSuccess, number> = {
  criticalSuccess: 2, success: 1, failure: 0, criticalFailure: -1,
};

export type InfluenceChange =
  | { mode: "delta"; amount: number }
  | { mode: "set"; ip: number }
  | { mode: "contact"; crit?: boolean }
  | { mode: "clear-contact" };

export type InfluenceOperation =
  | {
      kind: "check";
      action: InfluenceAction;
      figure: InfluenceFigureId;
      degree: DegreeOfSuccess;
      teachers?: readonly TeacherId[];
    }
  | { kind: "adjust"; figure: InfluenceFigureId; change: InfluenceChange };

export interface InfluenceOutcome {
  nextState: InfluenceState;
  previousIp: number;
  nextIp: number;
  nkirukaDelta: number;
  unlocked: string[];
  notes: string[];
  fortuneReroll: boolean;
  summary: string;
}

export function planInfluence(state: InfluenceState, op: InfluenceOperation): InfluenceOutcome {
  const figure = op.figure;
  const info = INFLUENCE_FIGURES[figure];
  const prev = figureProgress(state, figure);
  const figures: Partial<Record<InfluenceFigureId, FigureProgress>> = { ...(state.figures ?? {}) };
  let nkirukaAwarded = [...(state.nkirukaAwarded ?? [])];
  let workneshIntroUsed = state.workneshIntroUsed;
  const notes: string[] = [];
  const unlocked: string[] = [];
  let fortuneReroll = false;
  let nextProg: FigureProgress = { ...prev };

  if (op.kind === "adjust") {
    if (op.change.mode === "contact") {
      nextProg = { ip: prev.ip, contacted: true, ...(op.change.crit ? { contactCrit: true } : {}) };
      notes.push(`${info.label}: contacted${op.change.crit ? " (+1 Discover/Influence)" : ""}`);
    } else if (op.change.mode === "clear-contact") {
      nextProg = { ip: prev.ip };
      notes.push(`${info.label}: contact cleared`);
    } else {
      const raw = op.change.mode === "set" ? op.change.ip : prev.ip + op.change.amount;
      const ip = Math.max(0, Math.min(info.maxIp, Math.trunc(raw)));
      nextProg = { ...prev, ip };
      notes.push(
        ip === prev.ip
          ? `${info.label} remains ${ip}/${info.maxIp} IP`
          : `${info.label}: ${prev.ip} → ${ip}/${info.maxIp} IP`,
      );
    }
  } else {
    const adj = adjustInfluenceDegree(op.degree, figure, op.action, state, op.teachers);
    fortuneReroll = adj.fortuneReroll;
    if (adj.usedWorkneshIntro) workneshIntroUsed = true;
    notes.push(...adj.notes);
    if (op.action === "contact") {
      const gate = canContactFigure(figure, state);
      if (!gate.allowed) notes.unshift(gate.reason!);
      else if (adj.degree === "criticalSuccess") {
        nextProg = { ...prev, contacted: true, contactCrit: true };
        notes.unshift(`${info.label}: contacted (+1 circumstance to Discover/Influence)`);
      } else if (adj.degree === "success") {
        nextProg = { ...prev, contacted: true };
        notes.unshift(`${info.label}: contacted`);
      } else notes.unshift(`${info.label}: Contact failed`);
    } else if (op.action === "discover") {
      const text =
        adj.degree === "criticalSuccess"
          ? "Discover critical success (learn 2 facts)"
          : adj.degree === "success"
            ? "Discover success (learn 1 fact)"
            : adj.degree === "criticalFailure"
              ? "Discover critical failure (misinformation)"
              : "Discover failed";
      notes.unshift(`${info.label}: ${text}`);
    } else {
      const ip = Math.max(0, Math.min(info.maxIp, prev.ip + INFLUENCE_IP_DELTA[adj.degree]));
      nextProg = { ...prev, ip };
      notes.unshift(
        ip === prev.ip
          ? `${info.label} remains ${ip}/${info.maxIp} IP`
          : `${info.label}: ${prev.ip} → ${ip}/${info.maxIp} IP`,
      );
    }
  }

  figures[figure] = nextProg;
  let nkirukaDelta = 0;
  if (nextProg.ip > prev.ip) {
    for (const th of info.thresholds) {
      if (th.ip > prev.ip && th.ip <= nextProg.ip) {
        unlocked.push(`${info.label} IP ${th.ip}: ${th.summary}`);
        if (th.nkirukaIp && figure !== "nkiruka" && !nkirukaAwarded.includes(figure)) {
          nkirukaAwarded = [...nkirukaAwarded, figure];
          nkirukaDelta += th.nkirukaIp;
        }
      }
    }
  }
  if (nkirukaDelta > 0) {
    const prevNk = figureProgress(state, "nkiruka");
    const nextNkIp = Math.min(INFLUENCE_FIGURES.nkiruka.maxIp, prevNk.ip + nkirukaDelta);
    figures.nkiruka = { ...prevNk, ip: nextNkIp };
    notes.push(`Nkiruka: ${prevNk.ip} → ${nextNkIp}/8 IP`);
    for (const th of INFLUENCE_FIGURES.nkiruka.thresholds) {
      if (th.ip > prevNk.ip && th.ip <= nextNkIp)
        unlocked.push(`Nkiruka IP ${th.ip}: ${th.summary}`);
    }
  }
  const nextState: InfluenceState = {
    figures,
    ...(nkirukaAwarded.length ? { nkirukaAwarded } : {}),
    ...(workneshIntroUsed ? { workneshIntroUsed: true } : {}),
  };
  return {
    nextState,
    previousIp: prev.ip,
    nextIp: nextProg.ip,
    nkirukaDelta,
    unlocked,
    notes,
    fortuneReroll,
    summary: `${[...notes, ...unlocked].join("; ")}.`,
  };
}
