import { MODULE_ID } from "../constants.js";
import {
  INFLUENCE_FIGURES,
  TEACHERS,
  TEACHER_IDS,
  activeModifiers,
  activeTeacherBiases,
  contactDurationDays,
  figureProgress,
  figuresForEncounter,
  formatDays,
  isInfluenceEncounter,
  isInfluenceFigure,
  isTeacherId,
  mzaliRoundsPerWeek,
  mzaliTotalIp,
  walkenaPolicyTier,
  type InfluenceAction,
  type InfluenceEncounter,
  type InfluenceFigureId,
  type InfluenceState,
  type TeacherId,
} from "../rules/index.js";
import type { MessageLike } from "../study/chat.js";
import {
  applyInfluenceEntry,
  describeInfluenceEntry,
  formatInfluenceSummary,
  influenceEntryFromMessage,
  skillsForFigureAction,
  startInfluence,
  type InfluenceActor,
  type InfluencePick,
  type InfluenceStore,
  type InfluenceUi,
  type StoredInfluenceState,
} from "./tracker.js";

type Hook = (...args: never[]) => unknown;
type FormEl = { value?: string; checked?: boolean };
type PickButton = {
  form: {
    elements: { namedItem(name: string): FormEl | null };
    querySelectorAll(sel: string): Iterable<{ value: string; checked: boolean }>;
  };
};

declare const Hooks: { on(hook: string, callback: Hook): number };
declare const ChatMessage: {
  create(data: object): Promise<unknown>;
  getSpeaker(o?: { actor?: unknown; alias?: string }): object;
};
declare const game: {
  user: { isGM: boolean; character?: InfluenceActor | null };
  actors?: Iterable<InfluenceActor>;
  pf2e?: {
    Modifier?: new (args: {
      slug: string;
      label: string;
      modifier: number;
      type: string;
    }) => unknown;
  };
  settings: {
    register(scope: string, key: string, config: object): void;
    get(scope: string, key: string): unknown;
    set(scope: string, key: string, value: unknown): Promise<unknown>;
  };
  modules: { get(id: string): { api?: Record<string, unknown> } | undefined };
};
declare const ui: { notifications: { warn(text: string): void } };
declare const canvas: { tokens?: { controlled: { actor?: InfluenceActor | null }[] } };
declare const foundry: {
  utils: { randomID(): string; escapeHTML(text: string): string };
  applications: {
    api: { DialogV2: { wait(config: object): Promise<unknown> } };
    sidebar?: {
      tabs?: {
        ChatLog?: {
          CHAT_COMMANDS?: Record<string, { rgx: RegExp; fn: (...args: unknown[]) => boolean }>;
        };
      };
    };
  };
};

const INFLUENCE_COMMAND = /^\s*\/influence(?:\s+(contact|discover|influence|summary))?\s*$/i;
export const INFLUENCE_STATE_KEY = "influenceState";

export const worldInfluenceStore: InfluenceStore = {
  read: () => {
    const raw = game.settings.get(MODULE_ID, INFLUENCE_STATE_KEY);
    return raw && typeof raw === "object" ? (raw as StoredInfluenceState) : {};
  },
  write: (state) => game.settings.set(MODULE_ID, INFLUENCE_STATE_KEY, state),
};

export function renderInfluenceRows(state: InfluenceState, encounter: InfluenceEncounter): string {
  const esc = (s: string) => foundry.utils.escapeHTML(s);
  const rows = figuresForEncounter(encounter).map((id) => {
    const info = INFLUENCE_FIGURES[id];
    const prog = figureProgress(state, id);
    const note =
      encounter === "mzali" && !info.masterTrack
        ? prog.contactCrit
          ? "Contacted (+1)"
          : prog.contacted
            ? "Contacted"
            : "Not contacted"
        : info.page;
    return `<tr><td><strong>${esc(info.label)}</strong></td><td>${prog.ip}/${info.maxIp}</td><td class="thousands-note">${esc(note)}</td></tr>`;
  });
  if (encounter === "mzali") {
    const total = mzaliTotalIp(state);
    const tier = walkenaPolicyTier(total);
    const footer = `Total ${total}/64 IP · ${mzaliRoundsPerWeek(state)} rd/wk · ${tier ? tier.label : "<42 IP"}`;
    rows.push(`<tr><td colspan="3"><small>${esc(footer)}</small></td></tr>`);
  }
  return rows.join("");
}

function buildSkillOptions(
  actor: InfluenceActor | undefined,
  figure: InfluenceFigureId,
  action: InfluenceAction,
): { html: string; defaultDc: number } {
  const esc = (s: string) => foundry.utils.escapeHTML(s);
  const specs = skillsForFigureAction(figure, action);
  const seen = new Set<string>();
  const opts: string[] = [];
  for (const s of specs) {
    seen.add(s.slug);
    const note = s.note ? `, ${s.note}` : "";
    opts.push(
      `<option value="${esc(s.slug)}" data-dc="${s.dc}">${esc(s.label)} (DC ${s.dc}${esc(note)})</option>`,
    );
  }
  if (actor) {
    if (actor.perception && !seen.has("perception"))
      opts.push(`<option value="perception">Perception</option>`);
    for (const st of Object.values(actor.skills)) {
      if (!seen.has(st.slug))
        opts.push(`<option value="${esc(st.slug)}">${esc(st.label)}</option>`);
    }
  }
  return { html: opts.join(""), defaultDc: specs[0]?.dc ?? 30 };
}

function parseAdjustValue(
  action: string,
  setIp: number,
):
  | { mode: "delta"; amount: number }
  | { mode: "set"; ip: number }
  | { mode: "contact"; crit?: boolean }
  | null {
  if (action === "adj:1" || action === "adj:2" || action === "adj:-1") {
    return { mode: "delta", amount: Number(action.slice(4)) };
  }
  if (action === "adj:set") return { mode: "set", ip: Number.isFinite(setIp) ? setIp : 0 };
  if (action === "adj:contact") return { mode: "contact" };
  if (action === "adj:contact-crit") return { mode: "contact", crit: true };
  return null;
}

const foundryInfluenceUi: InfluenceUi = {
  async pickInfluence({ actors, state, isGM, initialAction }) {
    const esc = (s: string) => foundry.utils.escapeHTML(s);
    const first = actors[0];
    const defaultAction = initialAction ?? "influence";
    const defaultFigure: InfluenceFigureId = "mbele-numbe";
    const skillData = buildSkillOptions(
      first,
      defaultFigure,
      defaultAction === "summary" ? "influence" : defaultAction,
    );
    const actorOpts = actors.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join("");
    const figOpts = (enc: InfluenceEncounter) =>
      figuresForEncounter(enc)
        .map(
          (id) =>
            `<option value="${id}"${id === defaultFigure ? " selected" : ""}>${esc(INFLUENCE_FIGURES[id].label)}</option>`,
        )
        .join("");
    const actionOpts = [
      `<option value="contact"${defaultAction === "contact" ? " selected" : ""}>Contact a Mzali Figure</option>`,
      `<option value="discover"${defaultAction === "discover" ? " selected" : ""}>Discover</option>`,
      `<option value="influence"${defaultAction === "influence" ? " selected" : ""}>Influence</option>`,
      `<option value="summary"${defaultAction === "summary" ? " selected" : ""}>Post Summary to Chat</option>`,
      ...(isGM
        ? [
            `<option value="adj:1">GM: +1 IP</option>`,
            `<option value="adj:2">GM: +2 IP</option>`,
            `<option value="adj:-1">GM: -1 IP</option>`,
            `<option value="adj:set">GM: Set IP</option>`,
            `<option value="adj:contact">GM: Mark Contacted</option>`,
            `<option value="adj:contact-crit">GM: Mark Contacted (+1)</option>`,
          ]
        : []),
    ].join("");
    const teacherBoxes = TEACHER_IDS.map(
      (t) =>
        `<label><input type="checkbox" name="teacher" value="${t}"> ${esc(TEACHERS[t])}</label>`,
    ).join(" ");
    const content = [
      `<div class="thousands-befriend-standings"><table class="thousands-standings"><thead><tr><th>Figure</th><th>IP</th><th>Status</th></tr></thead><tbody>${renderInfluenceRows(state, "mzali")}</tbody></table></div>`,
      `<label>Encounter <select name="encounter"><option value="mzali">Book 4: Mzali Diplomacy</option><option value="luncheon">Book 6: Dignitary Luncheon</option></select></label>`,
      `<label>Action <select name="action">${actionOpts}</select></label>`,
      `<div class="thousands-figure-field"><label>Figure <select name="figure">${figOpts("mzali")}</select></label></div>`,
      ...(actors.length > 0
        ? [
            `<div class="thousands-roll-fields"><label>Character <select name="actor">${actorOpts}</select></label><label>Skill <select name="skill">${skillData.html}</select></label><label>DC <input type="number" name="dc" value="${skillData.defaultDc}" min="1"></label></div>`,
          ]
        : []),
      `<div class="thousands-contact-fields"><label>Cooperating heroes <select name="cooperating"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4+</option></select></label> <small class="thousands-contact-days"></small></div>`,
      `<div class="thousands-teachers"><p>Accompanying teachers: ${teacherBoxes}</p></div>`,
      `<div class="thousands-set-ip" style="display:none"><label>Set IP <input type="number" name="setIp" value="1" min="0" max="8"></label></div>`,
      `<p class="thousands-hint thousands-mod-hint"></p>`,
    ].join("");
    const val = (b: PickButton, name: string) => b.form.elements.namedItem(name)?.value ?? "";
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: "Influence" },
      content,
      render: (_e: unknown, dialog: { element?: HTMLElement }) => {
        const root = dialog?.element;
        if (!root) return;
        const encEl = root.querySelector<HTMLSelectElement>('select[name="encounter"]');
        const actEl = root.querySelector<HTMLSelectElement>('select[name="action"]');
        const figEl = root.querySelector<HTMLSelectElement>('select[name="figure"]');
        const actorEl = root.querySelector<HTMLSelectElement>('select[name="actor"]');
        const skillEl = root.querySelector<HTMLSelectElement>('select[name="skill"]');
        const dcEl = root.querySelector<HTMLInputElement>('input[name="dc"]');
        const coopEl = root.querySelector<HTMLSelectElement>('select[name="cooperating"]');
        const daysEl = root.querySelector<HTMLElement>(".thousands-contact-days");
        const hintEl = root.querySelector<HTMLElement>(".thousands-mod-hint");
        const tbody = root.querySelector<HTMLElement>(".thousands-standings tbody");
        const show = (sel: string, visible: boolean) => {
          const el = root.querySelector<HTMLElement>(sel);
          if (el) el.style.display = visible ? "" : "none";
        };
        const syncSkills = () => {
          if (!figEl || !actEl || !skillEl || !dcEl) return;
          const fig = figEl.value as InfluenceFigureId;
          const act = actEl.value;
          if (act === "contact" || act === "discover" || act === "influence") {
            const curActor = actors[Number(actorEl?.value ?? 0)];
            const built = buildSkillOptions(curActor, fig, act);
            skillEl.innerHTML = built.html;
            dcEl.value = String(built.defaultDc);
          }
        };
        const syncHint = () => {
          const enc = (encEl?.value ?? "mzali") as InfluenceEncounter;
          const isLuncheon = enc === "luncheon";
          for (const valKey of ["contact", "adj:contact", "adj:contact-crit"]) {
            const opt = actEl?.querySelector<HTMLOptionElement>(`option[value="${valKey}"]`);
            if (opt) opt.disabled = isLuncheon;
          }
          if (
            isLuncheon &&
            actEl &&
            ["contact", "adj:contact", "adj:contact-crit"].includes(actEl.value)
          ) {
            actEl.value = "influence";
          }
          const act = actEl?.value ?? "influence";
          const fig = (figEl?.value ?? defaultFigure) as InfluenceFigureId;
          const isCheck = act === "contact" || act === "discover" || act === "influence";
          show(".thousands-figure-field", act !== "summary");
          show(".thousands-roll-fields", isCheck);
          show(".thousands-contact-fields", enc === "mzali" && act === "contact");
          show(
            ".thousands-teachers",
            enc === "mzali" && (act === "discover" || act === "influence"),
          );
          show(".thousands-set-ip", act === "adj:set");
          if (daysEl && coopEl) {
            daysEl.textContent = formatDays(contactDurationDays(Number(coopEl.value) || 1, state));
          }
          if (hintEl && isCheck && isInfluenceFigure(fig)) {
            const mods = activeModifiers(fig, act, state);
            const teachers = [
              ...root.querySelectorAll<HTMLInputElement>('input[name="teacher"]:checked'),
            ]
              .map((i) => i.value)
              .filter(isTeacherId);
            const biases = activeTeacherBiases(fig, act, teachers).map((b) => b.summary);
            const modParts = [
              ...mods.bonuses.map((b) => `+${b.value} ${b.label}`),
              ...mods.penalties.map((p) => `${p.value} ${p.label}`),
              ...(mods.workneshAutoSuccess ? ["Worknesh IP 2: at least Success on Contact"] : []),
              ...biases,
            ];
            hintEl.textContent = modParts.length ? `Active: ${modParts.join("; ")}` : "";
          } else if (hintEl) {
            hintEl.textContent = "";
          }
        };
        encEl?.addEventListener("change", () => {
          const enc = (encEl.value === "luncheon" ? "luncheon" : "mzali") as InfluenceEncounter;
          if (figEl) figEl.innerHTML = figOpts(enc);
          if (tbody) tbody.innerHTML = renderInfluenceRows(state, enc);
          syncSkills();
          syncHint();
        });
        figEl?.addEventListener("change", () => {
          syncSkills();
          syncHint();
        });
        actEl?.addEventListener("change", () => {
          syncSkills();
          syncHint();
        });
        actorEl?.addEventListener("change", syncSkills);
        coopEl?.addEventListener("change", syncHint);
        skillEl?.addEventListener("change", () => {
          const opt = skillEl.selectedOptions?.[0];
          const dc = opt?.dataset?.dc;
          if (dc && dcEl) dcEl.value = dc;
        });
        for (const box of root.querySelectorAll('input[name="teacher"]')) {
          box.addEventListener("change", syncHint);
        }
        syncSkills();
        syncHint();
      },
      buttons: [
        {
          action: "submit",
          label: "Continue",
          callback: (_e: unknown, b: PickButton): InfluencePick | null => {
            const enc = val(b, "encounter");
            const encounter: InfluenceEncounter = isInfluenceEncounter(enc) ? enc : "mzali";
            const action = val(b, "action");
            if (action === "summary") return { mode: "summary", encounter };
            const figure = val(b, "figure");
            if (!isInfluenceFigure(figure)) return null;
            if (action.startsWith("adj:")) {
              const change = parseAdjustValue(action, Number(val(b, "setIp")));
              return change ? { mode: "adjust", figure, change } : null;
            }
            if (action !== "contact" && action !== "discover" && action !== "influence")
              return null;
            const teachers: TeacherId[] = [];
            for (const box of b.form.querySelectorAll('input[name="teacher"]')) {
              if (box.checked && isTeacherId(box.value)) teachers.push(box.value);
            }
            return {
              mode: "check",
              action,
              figure,
              actor: actors[Number(val(b, "actor"))] ?? first,
              skill: val(b, "skill") || undefined,
              dc: Number(val(b, "dc")) || undefined,
              cooperating: Number(val(b, "cooperating")) || 1,
              teachers,
            };
          },
        },
      ],
      rejectClose: false,
    });
    return (result as InfluencePick | null) ?? null;
  },
  warn: (text) => ui.notifications.warn(text),
  postInfluence: (text, data, actor) => {
    const esc = (s: string) => foundry.utils.escapeHTML(s);
    const html = text
      .split("\n")
      .map((line) => `<p>${esc(line)}</p>`)
      .join("");
    const speaker = actor
      ? ChatMessage.getSpeaker({ actor })
      : ChatMessage.getSpeaker({ alias: "Influence" });
    return ChatMessage.create({
      speaker,
      content: html,
      ...(data ? { flags: { [MODULE_ID]: { influence: data } } } : {}),
    });
  },
  createModifier: (mod) =>
    game.pf2e?.Modifier
      ? new game.pf2e.Modifier({
          slug: `thousands-influence-${mod.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          label: mod.label,
          modifier: mod.value,
          type: "circumstance",
        })
      : undefined,
  newId: () => foundry.utils.randomID(),
};

const isCharacter = (a?: InfluenceActor | null): a is InfluenceActor =>
  !!a && (!a.type || a.type === "character");

export async function influence(
  actor?: InfluenceActor | null,
  options?: { action?: InfluenceAction | "summary"; encounter?: InfluenceEncounter },
): Promise<void> {
  const isGM = game.user.isGM;
  const controlled = canvas.tokens?.controlled.find((t) => isCharacter(t.actor))?.actor ?? null;
  const assigned = isCharacter(game.user.character) ? game.user.character : null;
  const selected = controlled ?? assigned;
  const candidates = actor
    ? isCharacter(actor)
      ? [actor]
      : []
    : isGM
      ? [
          ...(selected ? [selected] : []),
          ...[...(game.actors ?? [])].filter((a) => isCharacter(a) && a !== selected),
        ]
      : selected
        ? [selected]
        : [];
  await startInfluence(candidates, worldInfluenceStore, foundryInfluenceUi, {
    isGM,
    initialAction: options?.action,
    encounter: options?.encounter,
  });
}

export function renderInfluenceCard(
  message: MessageLike,
  html: HTMLElement,
  isGM: boolean,
  store: InfluenceStore = worldInfluenceStore,
): void {
  const entry = influenceEntryFromMessage(message);
  if (!entry) return;
  const { text, done } = describeInfluenceEntry(store.read(), entry);
  const card = document.createElement("div");
  card.className = "thousands-study thousands-influence";
  card.append(Object.assign(document.createElement("p"), { textContent: `Influence: ${text}` }));
  if (isGM && !done) {
    const button = Object.assign(document.createElement("button"), { textContent: "Apply" });
    button.type = "button";
    button.addEventListener("click", async () => {
      button.disabled = true;
      await applyInfluenceEntry(store, entry);
      await message.update({ [`flags.${MODULE_ID}.appliedAt`]: Date.now() });
    });
    card.append(button);
  }
  html.querySelector(".message-content")?.append(card);
}

export function runInfluenceCommand(...args: unknown[]): false {
  const raw = args.find((a): a is string => typeof a === "string") ?? "";
  const plain = raw.trim().replace(/^<p>|<\/p>$/gi, "");
  const m = INFLUENCE_COMMAND.exec(plain);
  const sub = m?.[1]?.toLowerCase() as InfluenceAction | "summary" | undefined;
  void influence(undefined, sub ? { action: sub } : undefined);
  return false;
}

export function registerInfluence(): void {
  game.settings.register(MODULE_ID, INFLUENCE_STATE_KEY, {
    name: "Influence State",
    scope: "world",
    config: false,
    type: Object,
    default: {},
  });
  const module = game.modules.get(MODULE_ID);
  if (module) module.api = { ...module.api, influence };
  const commands =
    typeof foundry !== "undefined"
      ? foundry.applications?.sidebar?.tabs?.ChatLog?.CHAT_COMMANDS
      : undefined;
  if (commands)
    commands.influence = {
      rgx: INFLUENCE_COMMAND,
      fn: (...args: unknown[]) => runInfluenceCommand(...args),
    };
  Hooks.on("chatMessage", (_log: unknown, text: string) =>
    INFLUENCE_COMMAND.test(text.trim().replace(/^<p>|<\/p>$/gi, ""))
      ? runInfluenceCommand(text)
      : true,
  );
  Hooks.on("renderChatMessageHTML", (message: MessageLike, html: HTMLElement) =>
    renderInfluenceCard(message, html, game.user.isGM),
  );
}

export { formatInfluenceSummary };
