import { MODULE_ID } from "../constants.js";
import {
  INFLUENCE_FIGURES,
  TEACHERS,
  activeModifiers,
  canContactFigure,
  contactDurationDays,
  figureIp,
  figureProgress,
  figuresForEncounter,
  formatDays,
  isInfluenceFigure,
  isTeacherId,
  mzaliRoundsPerWeek,
  mzaliTotalIp,
  planInfluence,
  walkenaPolicyTier,
  type DegreeOfSuccess,
  type InfluenceAction,
  type InfluenceChange,
  type InfluenceEncounter,
  type InfluenceFigureId,
  type InfluenceModifier,
  type InfluenceOperation,
  type InfluenceState,
  type SkillCheckSpec,
  type TeacherId,
} from "../rules/index.js";
import type { MessageLike } from "../study/chat.js";
import type { StatisticLike } from "../study/roll.js";

export type InfluenceStatistic = Omit<StatisticLike, "roll"> & {
  roll(args: {
    dc: number;
    label: string;
    traits: string[];
    extraRollOptions: string[];
    modifiers?: unknown[];
    messageMode: "gm";
  }): Promise<unknown>;
};

export interface InfluenceActor {
  id?: string;
  name: string;
  type?: string;
  skills: Record<string, InfluenceStatistic>;
  perception?: InfluenceStatistic;
}

export interface AppliedInfluenceRecord {
  key: string;
  figure: InfluenceFigureId;
  ipDelta: number;
  nkirukaGranted?: number;
  contacted?: true;
  contactCrit?: true;
  workneshIntro?: true;
  summary: string;
}

export interface StoredInfluenceState extends InfluenceState {
  applied?: Record<string, AppliedInfluenceRecord>;
}

export interface InfluenceStore {
  read(): StoredInfluenceState;
  write(state: StoredInfluenceState): Promise<unknown>;
}

export interface InfluenceFlag {
  id: string;
  op: InfluenceOperation;
}

export interface InfluenceEntry {
  id: string;
  key: string;
  op: InfluenceOperation;
}

export type InfluencePick =
  | { mode: "summary"; encounter: InfluenceEncounter }
  | {
      mode: "check";
      action: InfluenceAction;
      figure: InfluenceFigureId;
      actor?: InfluenceActor;
      skill?: string;
      dc?: number;
      cooperating?: number;
      teachers?: TeacherId[];
    }
  | { mode: "adjust"; figure: InfluenceFigureId; change: InfluenceChange };

export interface InfluenceUi {
  pickInfluence(args: {
    actors: readonly InfluenceActor[];
    state: StoredInfluenceState;
    initialAction?: InfluenceAction | "summary";
  }): Promise<InfluencePick | null>;
  warn(text: string): void;
  postInfluence(text: string, data?: InfluenceFlag, actor?: InfluenceActor): Promise<unknown>;
  createModifier?(mod: InfluenceModifier): unknown;
  newId(): string;
}

export const INFLUENCE_OPTION =
  /^thousands:influence:([\w-]+):(contact|discover|influence):([\w-]+)(?::([\w,-]*))?$/;

export function influenceOption(
  id: string,
  action: InfluenceAction,
  figure: InfluenceFigureId,
  teachers: readonly TeacherId[] = [],
): string {
  const suffix = teachers.length ? `:${teachers.join(",")}` : "";
  return `thousands:influence:${id}:${action}:${figure}${suffix}`;
}

export function parseInfluenceOption(option: string): {
  id: string;
  action: InfluenceAction;
  figure: InfluenceFigureId;
  teachers: TeacherId[];
} | null {
  const m = INFLUENCE_OPTION.exec(option);
  if (!m || !isInfluenceFigure(m[3])) return null;
  const teachers = (m[4] ? m[4].split(",") : []).filter(isTeacherId);
  return { id: m[1]!, action: m[2] as InfluenceAction, figure: m[3], teachers };
}

export function resolveStatistic(
  actor: InfluenceActor,
  slug: string,
): InfluenceStatistic | undefined {
  if (slug === "perception") return actor.perception ?? actor.skills.perception;
  return actor.skills[slug];
}

export function skillsForFigureAction(
  figure: InfluenceFigureId,
  action: InfluenceAction,
): readonly SkillCheckSpec[] {
  const info = INFLUENCE_FIGURES[figure];
  return action === "contact"
    ? info.contactSkills
    : action === "discover"
      ? info.discoverSkills
      : info.influenceSkills;
}

function opKey(op: InfluenceOperation): string {
  if (op.kind === "check") return `${op.action}:${op.degree}:${(op.teachers ?? []).join(",")}`;
  const c = op.change;
  if (c.mode === "contact") return `contact:${c.crit ? "crit" : "ok"}`;
  if (c.mode === "clear-contact") return c.mode;
  return `${c.mode}:${c.mode === "set" ? c.ip : c.amount}`;
}

export function influenceEntryFromMessage(message: MessageLike): InfluenceEntry | null {
  const flag = message.flags[MODULE_ID]?.influence as InfluenceFlag | undefined;
  if (flag && typeof flag.id === "string" && flag.op && isInfluenceFigure(flag.op.figure)) {
    return { id: flag.id, key: opKey(flag.op), op: flag.op };
  }
  const ctx = message.flags.pf2e?.context as
    { options?: Iterable<string>; outcome?: DegreeOfSuccess | null } | undefined;
  if (!ctx?.options || !ctx.outcome) return null;
  const parsed = [...ctx.options].map(parseInfluenceOption).find((e) => e !== null);
  if (!parsed) return null;
  const op: InfluenceOperation = {
    kind: "check",
    action: parsed.action,
    figure: parsed.figure,
    degree: ctx.outcome,
    ...(parsed.teachers.length ? { teachers: parsed.teachers } : {}),
  };
  return { id: parsed.id, key: opKey(op), op };
}

export function describeInfluenceEntry(
  state: StoredInfluenceState,
  entry: InfluenceEntry,
): { text: string; done: boolean } {
  const prev = state.applied?.[entry.id];
  if (prev?.key === entry.key)
    return { text: `applied (${prev.summary.replace(/\.$/, "")}).`, done: true };
  if (prev) return { text: "the result changed; Apply replaces the old one.", done: false };
  return { text: planInfluence(state, entry.op).summary, done: false };
}

/** Removes one applied entry's own effect, keeping changes made by other entries. */
function undoInfluence(state: InfluenceState, record: AppliedInfluenceRecord): InfluenceState {
  const { figure } = record;
  const info = INFLUENCE_FIGURES[figure];
  const prev = figureProgress(state, figure);
  const ip = Math.max(0, Math.min(info.maxIp, prev.ip - record.ipDelta));
  const next = { ...prev, ip };
  if (record.contacted) delete next.contacted;
  if (record.contactCrit) delete next.contactCrit;
  const figures = { ...(state.figures ?? {}), [figure]: next };
  let nkirukaAwarded = state.nkirukaAwarded ?? [];
  const award = info.thresholds.find((t) => t.nkirukaIp);
  if (
    award &&
    nkirukaAwarded.includes(figure) &&
    ip < award.ip &&
    (record.nkirukaGranted !== undefined || prev.ip >= award.ip)
  ) {
    nkirukaAwarded = nkirukaAwarded.filter((id) => id !== figure);
    const nkiruka = figureProgress({ figures }, "nkiruka");
    const granted = record.nkirukaGranted ?? award.nkirukaIp!;
    figures.nkiruka = { ...nkiruka, ip: Math.max(0, nkiruka.ip - granted) };
  }
  return {
    figures,
    ...(nkirukaAwarded.length ? { nkirukaAwarded } : {}),
    ...(state.workneshIntroUsed && !record.workneshIntro ? { workneshIntroUsed: true } : {}),
  };
}

export async function applyInfluenceEntry(
  store: InfluenceStore,
  entry: InfluenceEntry,
): Promise<boolean> {
  const current = store.read();
  const prev = current.applied?.[entry.id];
  if (prev?.key === entry.key) return false;
  const base = prev ? undoInfluence(current, prev) : current;
  const planned = planInfluence(base, entry.op);
  const figure = entry.op.figure;
  const before = figureProgress(base, figure);
  const after = figureProgress(planned.nextState, figure);
  const record: AppliedInfluenceRecord = {
    key: entry.key,
    figure,
    ipDelta: planned.nextIp - planned.previousIp,
    ...(planned.nkirukaDelta > 0
      ? { nkirukaGranted: figureIp(planned.nextState, "nkiruka") - figureIp(base, "nkiruka") }
      : {}),
    ...(after.contacted && !before.contacted ? { contacted: true } : {}),
    ...(after.contactCrit && !before.contactCrit ? { contactCrit: true } : {}),
    ...(planned.nextState.workneshIntroUsed && !base.workneshIntroUsed
      ? { workneshIntro: true }
      : {}),
    summary: planned.summary,
  };
  await store.write({
    ...planned.nextState,
    applied: { ...(current.applied ?? {}), [entry.id]: record },
  });
  return true;
}

export function formatInfluenceSummary(
  state: InfluenceState,
  encounter: InfluenceEncounter,
): string {
  const title =
    encounter === "mzali"
      ? "Book 4: Mzali Diplomacy (pp. 13–27)"
      : "Book 6: Dignitary Luncheon (pp. 7–10)";
  const lines = figuresForEncounter(encounter).map((id) => {
    const info = INFLUENCE_FIGURES[id];
    const prog = figureProgress(state, id);
    const status =
      encounter === "mzali" && !info.masterTrack
        ? prog.contactCrit
          ? " [contacted +1]"
          : prog.contacted
            ? " [contacted]"
            : ""
        : "";
    return `${info.label}: ${prog.ip}/${info.maxIp} IP${status}`;
  });
  if (encounter === "mzali") {
    const total = mzaliTotalIp(state);
    const tier = walkenaPolicyTier(total);
    const rounds = mzaliRoundsPerWeek(state);
    const days1 = formatDays(contactDurationDays(1, state));
    const days4 = formatDays(contactDurationDays(4, state));
    lines.push(
      `Rounds/week: ${rounds} | Contact time: ${days1} (1 hero) to ${days4} (4+ heroes)`,
      `Walkena total: ${total}/64 IP — ${tier ? `${tier.label}: ${tier.summary}` : "below 42 IP threshold (p. 27)."}`,
    );
  }
  return `${title}\n${lines.join("\n")}`;
}

export async function startInfluence(
  actors: readonly InfluenceActor[],
  store: InfluenceStore,
  ui: InfluenceUi,
  initialAction?: InfluenceAction | "summary",
): Promise<void> {
  const state = store.read();
  const picked = await ui.pickInfluence({ actors, state, initialAction });
  if (!picked) return;
  if (picked.mode === "summary") {
    await ui.postInfluence(formatInfluenceSummary(state, picked.encounter));
    return;
  }
  const id = ui.newId();
  const info = INFLUENCE_FIGURES[picked.figure];
  if (picked.mode === "adjust") {
    const op: InfluenceOperation = { kind: "adjust", figure: picked.figure, change: picked.change };
    const planned = planInfluence(state, op);
    await ui.postInfluence(planned.summary, { id, op });
    return;
  }
  if (picked.action === "contact") {
    const gate = canContactFigure(picked.figure, state);
    if (!gate.allowed) return ui.warn(gate.reason!);
    if (info.contactAutomatic) {
      const op: InfluenceOperation = {
        kind: "adjust",
        figure: picked.figure,
        change: { mode: "contact" },
      };
      await ui.postInfluence(
        `Contact ${info.label} (1 day, automatic; Book 4 p. 18).`,
        { id, op },
        picked.actor,
      );
      return;
    }
  }
  if (info.masterTrack) {
    return ui.warn(
      "Nkiruka gains Influence Points through other Mzali figures (or GM direct adjustment).",
    );
  }
  const specs = skillsForFigureAction(picked.figure, picked.action);
  if (picked.action === "discover" && specs.length === 0) {
    return ui.warn(`${info.label} has no Discover checks (${info.page}).`);
  }
  const actor = picked.actor;
  if (!actor) return ui.warn("Select a character to roll an Influence check.");
  const stat = picked.skill ? resolveStatistic(actor, picked.skill) : undefined;
  if (!stat) return ui.warn("Choose a skill the character can roll.");
  const spec = specs.find((s) => s.slug === picked.skill);
  const baseDc =
    picked.dc && Number.isFinite(picked.dc) && picked.dc > 0 ? picked.dc : (spec?.dc ?? 30);
  const mods = activeModifiers(picked.figure, picked.action, state);
  const createdMods = ui.createModifier
    ? [...mods.bonuses, ...mods.penalties]
        .map((m) => ui.createModifier!(m))
        .filter((m) => m !== undefined)
    : [];
  const effectiveDc = createdMods.length > 0 ? baseDc : Math.max(1, baseDc - mods.net);
  const teachers = info.encounter === "mzali" ? (picked.teachers ?? []) : [];
  const actionLabel =
    picked.action === "contact"
      ? `Contact (${formatDays(contactDurationDays(picked.cooperating ?? 1, state))})`
      : picked.action === "discover"
        ? "Discover"
        : "Influence";
  const teacherText = teachers.length
    ? ` [with ${teachers.map((t) => TEACHERS[t]).join(", ")}]`
    : "";
  await stat.roll({
    dc: effectiveDc,
    label: `${actionLabel}: ${info.label} (${stat.label})${teacherText}`,
    traits: picked.action === "contact" ? ["downtime"] : [],
    extraRollOptions: [
      influenceOption(id, picked.action, picked.figure, teachers),
      ...(picked.action === "contact" ? ["downtime"] : []),
    ],
    ...(createdMods.length > 0 ? { modifiers: createdMods } : {}),
    messageMode: "gm",
  });
}
