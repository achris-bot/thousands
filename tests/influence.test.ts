import { afterEach, describe, expect, it, vi } from "vitest";
import {
  INFLUENCE_STATE_KEY,
  influence,
  registerInfluence,
  renderInfluenceCard,
  renderInfluenceRows,
  runInfluenceCommand,
} from "../src/influence/foundry.js";
import {
  applyInfluenceEntry,
  describeInfluenceEntry,
  formatInfluenceSummary,
  influenceEntryFromMessage,
  influenceOption,
  parseInfluenceOption,
  startInfluence,
  type InfluenceActor,
  type InfluencePick,
  type InfluenceStatistic,
  type InfluenceStore,
  type InfluenceUi,
  type StoredInfluenceState,
} from "../src/influence/tracker.js";
import {
  activeModifiers,
  adjustInfluenceDegree,
  canContactFigure,
  contactDurationDays,
  mzaliRoundsPerWeek,
  mzaliTotalIp,
  planInfluence,
  walkenaPolicyTier,
  type InfluenceState,
} from "../src/rules/index.js";
import type { MessageLike } from "../src/study/chat.js";

afterEach(() => vi.unstubAllGlobals());

const silent = { postInfluence: async () => undefined };

function makeStore(
  initial: StoredInfluenceState = {},
): InfluenceStore & { state: StoredInfluenceState } {
  const store = {
    state: structuredClone(initial),
    read: () => store.state,
    write: vi.fn(async (next: StoredInfluenceState) => {
      store.state = structuredClone(next);
    }),
  };
  return store;
}

function makeActor(id: string, name: string, type = "character"): InfluenceActor {
  const mk = (slug: string, label = slug): InfluenceStatistic => ({
    slug,
    label,
    roll: vi.fn(async () => null),
  });
  return {
    id,
    name,
    type,
    perception: mk("perception", "Perception"),
    skills: {
      diplomacy: mk("diplomacy", "Diplomacy"),
      religion: mk("religion", "Religion"),
      society: mk("society", "Society"),
      "mzali-lore": mk("mzali-lore", "Mzali Lore"),
      "osibu-lore": mk("osibu-lore", "Osibu Lore"),
    },
  };
}

describe("influence rules engine", () => {
  it("models all 8 Book 4 Mzali tracks, Contact time math, cross-track modifiers, and Walkena tiers", () => {
    // Cooperative Contact time math: 7 / 4 / 2 / 1 days, halved (min 1 day) at Sihar IP 6.
    expect([1, 2, 3, 4, 5].map((n) => contactDurationDays(n, {}))).toEqual([7, 4, 2, 1, 1]);
    const sihar6: InfluenceState = { figures: { sihar: { ip: 6 } } };
    expect([1, 2, 3, 4].map((n) => contactDurationDays(n, sihar6))).toEqual([3.5, 2, 1, 1]);

    // Council of Mwanyisa Contact locked until Nkiruka IP 3; rounds/week doubles at Nkiruka IP 4.
    expect(
      canContactFigure("council-of-mwanyisa", { figures: { nkiruka: { ip: 2 } } }).allowed,
    ).toBe(false);
    expect(
      canContactFigure("council-of-mwanyisa", { figures: { nkiruka: { ip: 3 } } }).allowed,
    ).toBe(true);
    expect(mzaliRoundsPerWeek({ figures: { nkiruka: { ip: 3 } } })).toBe(1);
    expect(mzaliRoundsPerWeek({ figures: { nkiruka: { ip: 4 } } })).toBe(2);

    // Cross-track Contact penalties and bonuses.
    const values = (...args: Parameters<typeof activeModifiers>) => {
      const { bonuses, penalties } = activeModifiers(...args);
      return { bonuses: bonuses.map((b) => b.value), penalties: penalties.map((p) => p.value) };
    };
    expect(values("wekesa", "contact", {})).toEqual({ bonuses: [], penalties: [-2] });
    const mid: InfluenceState = {
      figures: {
        "mbele-numbe": { ip: 1 },
        "themba-sufu": { ip: 3 },
        wekesa: { ip: 6 },
        worknesh: { ip: 2 },
      },
    };
    expect(values("zubari", "contact", mid)).toEqual({ bonuses: [2], penalties: [-2] });
    expect(activeModifiers("zubari", "contact", mid).workneshAutoSuccess).toBe(true);
    // Sihar IP 8 negates Themba's Contact penalty; Nkiruka IP 7 grants +2 across Mzali.
    const late: InfluenceState = {
      figures: {
        nkiruka: { ip: 7 },
        "council-of-mwanyisa": { ip: 6 },
        "mbele-numbe": { ip: 6 },
        sihar: { ip: 8 },
        "themba-sufu": { ip: 3 },
        zubari: { ip: 2, contacted: true, contactCrit: true },
      },
    };
    expect(values("wekesa", "contact", late)).toEqual({ bonuses: [2], penalties: [] });
    // Zubari: Nkiruka +2, Contact crit +1, M'bele +2, and +3 from 3 Council priests.
    expect(values("zubari", "influence", late)).toEqual({ bonuses: [2, 1, 2, 3], penalties: [] });

    // Walkena policy tiers (Book 4 p. 27).
    expect(walkenaPolicyTier(41)).toBeNull();
    expect(walkenaPolicyTier(42)?.label).toBe("42–44 IP");
    expect(walkenaPolicyTier(49)?.label).toBe("45–49 IP");
    expect(walkenaPolicyTier(52)?.label).toBe("50–54 IP");
    expect(walkenaPolicyTier(58)?.label).toBe("55–59 IP");
    expect(walkenaPolicyTier(64)?.label).toBe("60–64 IP");
    expect(
      mzaliTotalIp({ figures: { nkiruka: { ip: 8 }, sihar: { ip: 8 }, wekesa: { ip: 6 } } }),
    ).toBe(22);
  });

  it("applies all 6 teacher Delegation Biases, Worknesh IP 2 Contact upgrade, Nkiruka unlocks, and Book 6 beads", () => {
    // All 6 teachers' Delegation Biases.
    expect(
      adjustInfluenceDegree("criticalSuccess", "council-of-mwanyisa", "discover", {}, ["koride"])
        .degree,
    ).toBe("success");
    expect(adjustInfluenceDegree("failure", "sihar", "influence", {}, ["koride"]).degree).toBe(
      "criticalFailure",
    );
    expect(
      adjustInfluenceDegree("criticalFailure", "mbele-numbe", "influence", {}, ["ahassunu"]).degree,
    ).toBe("failure");
    expect(
      adjustInfluenceDegree("criticalSuccess", "themba-sufu", "influence", {}, ["izem"]).degree,
    ).toBe("success");
    expect(adjustInfluenceDegree("success", "wekesa", "influence", {}, ["nhyira"]).degree).toBe(
      "criticalSuccess",
    );
    expect(adjustInfluenceDegree("failure", "worknesh", "influence", {}, ["mafika"]).degree).toBe(
      "criticalFailure",
    );
    expect(adjustInfluenceDegree("failure", "zubari", "influence", {}, ["takulu"])).toMatchObject({
      degree: "failure",
      fortuneReroll: true,
    });

    // Worknesh IP 2 upgrades a failed Contact with Zubari to Success and marks intro used.
    const w2: InfluenceState = { figures: { worknesh: { ip: 2 } } };
    const contactRes = planInfluence(w2, {
      kind: "check",
      action: "contact",
      figure: "zubari",
      degree: "failure",
    });
    expect(contactRes.nextState.figures?.zubari?.contacted).toBe(true);
    expect(contactRes.nextState.workneshIntroUsed).toBe(true);

    // Crossing a figure's Nkiruka threshold automatically advances Nkiruka and surfaces Nkiruka unlocks.
    const nk4: InfluenceState = { figures: { nkiruka: { ip: 4 }, wekesa: { ip: 3 } } };
    const crossed = planInfluence(nk4, {
      kind: "check",
      action: "influence",
      figure: "wekesa",
      degree: "success",
    });
    expect(crossed.nextIp).toBe(4);
    expect(crossed.nkirukaDelta).toBe(1);
    expect(crossed.nextState.figures?.nkiruka?.ip).toBe(5);
    expect(crossed.unlocked.some((u) => u.includes("Necropolis Practical Research"))).toBe(true);

    // Book 6 Dignitary Luncheon: Mpondo crystal bead & Umanja-jinga leaf bead at IP 6.
    const mp = planInfluence(
      { figures: { mpondo: { ip: 4 } } },
      { kind: "check", action: "influence", figure: "mpondo", degree: "criticalSuccess" },
    );
    expect(mp.nextIp).toBe(6);
    expect(mp.unlocked[0]).toContain("crystal beads");
    const um = planInfluence(
      { figures: { "umanja-jinga": { ip: 5 } } },
      { kind: "check", action: "influence", figure: "umanja-jinga", degree: "success" },
    );
    expect(um.nextIp).toBe(6);
    expect(um.unlocked[0]).toContain("leaf beads");
    for (const [figure, reward] of [
      ["asanda", "circlet of persuasion"],
      ["heveril-dagambi", "indestructible shield"],
    ] as const) {
      const planned = planInfluence(
        { figures: { [figure]: { ip: 5 } } },
        { kind: "check", action: "influence", figure, degree: "success" },
      );
      expect(planned.unlocked).toEqual([expect.stringContaining(reward)]);
    }
  });
});

describe("influence tracker and Foundry integration", () => {
  it("parses roll options, applies idempotently, rolls back on reroll, and wires /influence + Apply card", async () => {
    const opt = influenceOption("r1", "influence", "wekesa", ["nhyira"]);
    expect(parseInfluenceOption(opt)).toEqual({
      id: "r1",
      action: "influence",
      figure: "wekesa",
      teachers: ["nhyira"],
    });

    const store = makeStore({ figures: { nkiruka: { ip: 4 }, wekesa: { ip: 3 } } });
    const msg: MessageLike = {
      actor: null,
      flags: { pf2e: { context: { outcome: "success", options: [opt] } } },
      update: vi.fn(async () => undefined),
    };
    const entry = influenceEntryFromMessage(msg)!;
    // Nhyira upgrades Success to Critical Success (+2 IP: 3 -> 5), triggering Wekesa IP 4 -> Nkiruka IP 5.
    expect(describeInfluenceEntry(store.read(), entry).text).toContain("Wekesa: 3 → 5/8 IP");
    expect(await applyInfluenceEntry(store, entry, silent)).toBe(true);
    expect(await applyInfluenceEntry(store, entry, silent)).toBe(false);
    expect(store.state.figures?.wekesa?.ip).toBe(5);
    expect(store.state.figures?.nkiruka?.ip).toBe(5);
    expect(describeInfluenceEntry(store.read(), entry).done).toBe(true);

    // Reroll replaces previous result and cleanly rolls back Wekesa IP and auto-granted Nkiruka IP.
    const rerollMsg: MessageLike = {
      actor: null,
      flags: { pf2e: { context: { outcome: "failure", options: [opt] } } },
      update: vi.fn(async () => undefined),
    };
    const rerollEntry = influenceEntryFromMessage(rerollMsg)!;
    expect(describeInfluenceEntry(store.read(), rerollEntry)).toEqual({
      text: "the result changed; Apply replaces the old one.",
      done: false,
    });
    expect(await applyInfluenceEntry(store, rerollEntry, silent)).toBe(true);
    expect(store.state.figures?.wekesa?.ip).toBe(3);
    expect(store.state.figures?.nkiruka?.ip).toBe(4);
    expect(store.state.nkirukaAwarded).toBeUndefined();

    // startInfluence: rolls listed skills with PF2e Modifiers, blocks locked Council.
    const hero = makeActor("a1", "Nia");
    const makeUi = (pick: InfluencePick | null): InfluenceUi => ({
      pickInfluence: vi.fn(async () => pick),
      warn: vi.fn(),
      postInfluence: vi.fn(async () => undefined),
      createModifier: (m) => ({ mod: m.value, label: m.label }),
      newId: () => "id1",
    });
    const blockedUi = makeUi({
      mode: "check",
      action: "contact",
      figure: "council-of-mwanyisa",
      actor: hero,
      skill: "religion",
    });
    await startInfluence([hero], makeStore({ figures: { nkiruka: { ip: 2 } } }), blockedUi);
    expect(blockedUi.warn).toHaveBeenCalledOnce();

    const siharUi = makeUi({
      mode: "check",
      action: "discover",
      figure: "sihar",
      actor: hero,
      skill: "society",
    });
    await startInfluence([hero], makeStore({}), siharUi);
    expect(siharUi.warn).toHaveBeenCalledOnce();
    expect(hero.skills.society?.roll).not.toHaveBeenCalled();

    const rollUi = makeUi({
      mode: "check",
      action: "contact",
      figure: "sihar",
      actor: hero,
      skill: "perception",
      cooperating: 2,
    });
    await startInfluence([hero], makeStore({}), rollUi);
    expect(hero.perception?.roll).toHaveBeenCalledWith({
      dc: 35,
      label: "Contact (4 days): Sihar (Perception)",
      traits: ["downtime"],
      extraRollOptions: [influenceOption("id1", "contact", "sihar"), "downtime"],
      modifiers: [{ mod: -2, label: "M'bele Numbe interference (< IP 1)" }],
      messageMode: "gm",
    });

    // Teachers never accompany a Contact check, and the published DC applies when none is entered.
    const teacherUi = makeUi({
      mode: "check",
      action: "contact",
      figure: "sihar",
      actor: hero,
      skill: "religion",
      cooperating: 4,
      teachers: ["koride"],
    });
    await startInfluence([hero], makeStore({}), teacherUi);
    expect(hero.skills.religion?.roll).toHaveBeenCalledWith({
      dc: 33,
      label: "Contact (1 day): Sihar (Religion)",
      traits: ["downtime"],
      extraRollOptions: [influenceOption("id1", "contact", "sihar"), "downtime"],
      modifiers: [{ mod: -2, label: "M'bele Numbe interference (< IP 1)" }],
      messageMode: "gm",
    });

    const offListUi = makeUi({
      mode: "check",
      action: "influence",
      figure: "sihar",
      actor: hero,
      skill: "osibu-lore",
      dc: 20,
    });
    await startInfluence([hero], makeStore({}), offListUi);
    expect(offListUi.warn).toHaveBeenCalledOnce();
    expect(hero.skills["osibu-lore"]?.roll).not.toHaveBeenCalled();

    // Summary formatting covers both Book 4 and Book 6.
    expect(formatInfluenceSummary(store.state, "mzali")).toContain("Walkena total:");
    expect(formatInfluenceSummary(store.state, "luncheon")).toContain("Umanja-jinga: 0/6 IP");

    // Foundry wiring: world setting, /influence command, api.influence, and GM Apply card.
    const hooks: Record<string, (...args: unknown[]) => unknown> = {};
    const CHAT_COMMANDS: Record<string, { rgx: RegExp; fn: (...args: unknown[]) => boolean }> = {};
    const mod: { api?: Record<string, unknown> } = {};
    const created: { content: string; whisper: string[] }[] = [];
    let worldState: StoredInfluenceState = {};
    const register = vi.fn();
    const wait = vi.fn(async () => ({ mode: "summary", encounter: "luncheon" }));
    vi.stubGlobal("game", {
      user: { isGM: true, character: hero },
      actors: [hero],
      settings: {
        register,
        get: (_s: string, k: string) => (k === INFLUENCE_STATE_KEY ? worldState : undefined),
        set: vi.fn(async (_s: string, k: string, v: unknown) => {
          if (k === INFLUENCE_STATE_KEY) worldState = v as StoredInfluenceState;
        }),
      },
      modules: { get: () => mod },
    });
    vi.stubGlobal("canvas", { tokens: { controlled: [] } });
    vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
    vi.stubGlobal("ChatMessage", {
      create: vi.fn(async (d: (typeof created)[number]) => created.push(d)),
      getSpeaker: (o?: { alias?: string }) => ({ alias: o?.alias ?? "Influence" }),
      getWhisperRecipients: () => [{ id: "gm1" }],
    });
    vi.stubGlobal("Hooks", {
      on: (n: string, fn: (...args: unknown[]) => unknown) => {
        hooks[n] = fn;
      },
    });
    vi.stubGlobal("foundry", {
      utils: { randomID: () => "f1", escapeHTML: (s: string) => s },
      applications: {
        api: { DialogV2: { wait } },
        sidebar: { tabs: { ChatLog: { CHAT_COMMANDS } } },
      },
    });

    registerInfluence();
    expect(register).toHaveBeenCalledWith(
      "thousands",
      INFLUENCE_STATE_KEY,
      expect.objectContaining({ scope: "world", config: false }),
    );
    expect(mod.api?.influence).toBe(influence);
    expect(CHAT_COMMANDS.influence?.rgx.test("/influence summary")).toBe(true);
    expect(hooks.chatMessage?.({}, "<p>/influence</p>")).toBe(false);
    await vi.waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]?.content).toContain("Book 6: Dignitary Luncheon");
    expect(created[0]?.whisper).toEqual(["gm1"]);
    expect(runInfluenceCommand({}, "/influence summary")).toBe(false);
    expect(renderInfluenceRows({}, "mzali")).toContain("Total 0/64 IP");

    // Render GM Apply card and click Apply.
    const listeners: Record<string, () => Promise<void>> = {};
    const cardTexts: string[] = [];
    vi.stubGlobal("document", {
      createElement: (tag: string) => ({
        tag,
        className: "",
        textContent: "",
        type: "",
        disabled: false,
        append(...children: { tag?: string; textContent?: string }[]) {
          if (tag === "div")
            for (const c of children) if (c.tag === "p") cardTexts.push(c.textContent ?? "");
        },
        addEventListener(e: string, fn: () => Promise<void>) {
          listeners[e] = fn;
        },
      }),
    });
    const html = { querySelector: () => ({ append: vi.fn() }) } as unknown as HTMLElement;
    const cardMsg: MessageLike = {
      actor: null,
      flags: {
        thousands: {
          influence: {
            id: "c1",
            op: { kind: "adjust", figure: "nkiruka", change: { mode: "set", ip: 1 } },
          },
        },
      },
      update: vi.fn(async () => undefined),
    };
    renderInfluenceCard(cardMsg, html, false);
    expect(cardTexts).toEqual([]);
    renderInfluenceCard(cardMsg, html, true);
    expect(cardTexts.at(-1)).toContain("Nkiruka: 0 → 1/8 IP");
    await listeners.click?.();
    expect(worldState.figures?.nkiruka?.ip).toBe(1);
    expect(cardMsg.update).toHaveBeenCalledOnce();
    renderInfluenceCard(cardMsg, html, true);
    expect(cardTexts.at(-1)).toContain("Influence: applied (");
    renderInfluenceCard(cardMsg, html, false);
    expect(cardTexts).toHaveLength(3);

    vi.stubGlobal("game", { user: { isGM: false } });
    await influence();
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it("replaces a rerolled result without erasing later applies or GM contact changes", async () => {
    const check = (
      id: string,
      action: "contact" | "influence",
      figure: "wekesa" | "zubari",
      outcome: string,
    ) =>
      influenceEntryFromMessage({
        flags: {
          pf2e: { context: { outcome, options: [influenceOption(id, action, figure)] } },
        },
        update: async () => undefined,
      })!;
    const store = makeStore({ figures: { nkiruka: { ip: 1 }, wekesa: { ip: 3 } } });
    await applyInfluenceEntry(store, check("a", "influence", "wekesa", "success"), silent);
    await applyInfluenceEntry(store, check("b", "influence", "wekesa", "success"), silent);
    await applyInfluenceEntry(store, check("z", "contact", "zubari", "criticalSuccess"), silent);
    await applyInfluenceEntry(store, check("a", "influence", "wekesa", "failure"), silent);
    expect(store.state.figures?.wekesa?.ip).toBe(4);
    expect(store.state.figures?.nkiruka?.ip).toBe(2);
    expect(store.state.figures?.zubari).toMatchObject({ contacted: true, contactCrit: true });

    await applyInfluenceEntry(store, check("b", "influence", "wekesa", "failure"), silent);
    expect(store.state.figures?.wekesa?.ip).toBe(3);
    expect(store.state.figures?.nkiruka?.ip).toBe(1);
    expect(store.state.nkirukaAwarded).toBeUndefined();

    const mark = planInfluence(store.state, {
      kind: "adjust",
      figure: "zubari",
      change: { mode: "contact" },
    });
    expect(mark.nextState.figures?.zubari).toEqual({ ip: 0, contacted: true });
    const clear = planInfluence(store.state, {
      kind: "adjust",
      figure: "zubari",
      change: { mode: "clear-contact" },
    });
    expect(clear.nextState.figures?.zubari).toEqual({ ip: 0 });
  });

  it("preserves later same-figure Contact state and GM Set IP when an earlier roll is rerolled", async () => {
    const check = (
      id: string,
      action: "contact" | "influence",
      figure: "wekesa" | "zubari",
      outcome: string,
    ) =>
      influenceEntryFromMessage({
        flags: {
          pf2e: { context: { outcome, options: [influenceOption(id, action, figure)] } },
        },
        update: async () => undefined,
      })!;
    const adjust = (
      id: string,
      figure: "wekesa" | "zubari",
      change:
        | { mode: "set"; ip: number }
        | { mode: "contact"; crit?: boolean }
        | { mode: "clear-contact" },
    ) =>
      influenceEntryFromMessage({
        flags: { thousands: { influence: { id, op: { kind: "adjust", figure, change } } } },
        update: async () => undefined,
      })!;

    // Later Contact criticalSuccess on the same figure keeps both contacted and contactCrit when earlier Contact rerolls to failure.
    const critStore = makeStore({});
    await applyInfluenceEntry(critStore, check("c1", "contact", "zubari", "success"), silent);
    await applyInfluenceEntry(
      critStore,
      check("c2", "contact", "zubari", "criticalSuccess"),
      silent,
    );
    await applyInfluenceEntry(critStore, check("c1", "contact", "zubari", "failure"), silent);
    expect(critStore.state.figures?.zubari).toEqual({ ip: 0, contacted: true, contactCrit: true });

    // Later GM Mark Contacted on the same figure survives rerolling an earlier Contact roll to failure.
    const markStore = makeStore({});
    await applyInfluenceEntry(markStore, check("c1", "contact", "zubari", "success"), silent);
    await applyInfluenceEntry(markStore, adjust("g1", "zubari", { mode: "contact" }), silent);
    await applyInfluenceEntry(markStore, check("c1", "contact", "zubari", "failure"), silent);
    expect(markStore.state.figures?.zubari).toEqual({ ip: 0, contacted: true });

    // Later GM Clear Contact stays cleared even if an earlier Contact roll is rerolled.
    const clearStore = makeStore({});
    await applyInfluenceEntry(
      clearStore,
      check("c1", "contact", "zubari", "criticalSuccess"),
      silent,
    );
    await applyInfluenceEntry(
      clearStore,
      adjust("g1", "zubari", { mode: "clear-contact" }),
      silent,
    );
    await applyInfluenceEntry(clearStore, check("c1", "contact", "zubari", "success"), silent);
    expect(clearStore.state.figures?.zubari).toEqual({ ip: 0 });

    // Later GM Set IP is not shifted when an earlier same-figure Influence roll is rerolled,
    // while a roll applied after Set IP still updates cleanly on reroll.
    const setStore = makeStore({ figures: { nkiruka: { ip: 1 }, wekesa: { ip: 3 } } });
    await applyInfluenceEntry(setStore, check("r1", "influence", "wekesa", "success"), silent);
    await applyInfluenceEntry(setStore, adjust("g-set", "wekesa", { mode: "set", ip: 5 }), silent);
    await applyInfluenceEntry(setStore, check("r2", "influence", "wekesa", "success"), silent);
    expect(setStore.state.figures?.wekesa?.ip).toBe(6);
    expect(setStore.state.figures?.nkiruka?.ip).toBe(2);

    await applyInfluenceEntry(setStore, check("r1", "influence", "wekesa", "failure"), silent);
    expect(setStore.state.figures?.wekesa?.ip).toBe(6);
    expect(setStore.state.figures?.nkiruka?.ip).toBe(2);

    await applyInfluenceEntry(setStore, check("r2", "influence", "wekesa", "failure"), silent);
    expect(setStore.state.figures?.wekesa?.ip).toBe(5);
    expect(setStore.state.figures?.nkiruka?.ip).toBe(2);
  });

  it("whispers rewards and Contact changes caused by replaying a rerolled result", async () => {
    const check = (id: string, action: "contact" | "influence", figure: string, outcome: string) =>
      influenceEntryFromMessage({
        flags: {
          pf2e: {
            context: {
              outcome,
              options: [`thousands:influence:${id}:${action}:${figure}`],
            },
          },
        },
        update: async () => undefined,
      })!;
    const postInfluence = vi.fn<(text: string) => Promise<undefined>>(async () => undefined);
    const ui = { postInfluence };
    const store = makeStore({ figures: { nkiruka: { ip: 4 }, wekesa: { ip: 2 } } });
    await applyInfluenceEntry(store, check("a", "influence", "wekesa", "failure"), ui);
    await applyInfluenceEntry(store, check("b", "influence", "wekesa", "success"), ui);
    await applyInfluenceEntry(store, check("c", "contact", "zubari", "success"), ui);
    expect(postInfluence).not.toHaveBeenCalled();

    await applyInfluenceEntry(store, check("a", "influence", "wekesa", "success"), ui);
    const gained = postInfluence.mock.lastCall![0];
    expect(gained).toContain("Gained: Wekesa IP 4");
    expect(gained).toContain("Gained: Nkiruka IP 5");
    expect(gained).toContain("Necropolis Practical Research");

    await applyInfluenceEntry(store, check("a", "influence", "wekesa", "failure"), ui);
    expect(postInfluence.mock.lastCall![0]).toContain("Lost: Nkiruka IP 5");

    await applyInfluenceEntry(store, check("c", "contact", "zubari", "failure"), ui);
    expect(postInfluence.mock.lastCall![0]).toContain("Zubari: contacted → not contacted");
    expect(postInfluence).toHaveBeenCalledTimes(3);
  });
});
