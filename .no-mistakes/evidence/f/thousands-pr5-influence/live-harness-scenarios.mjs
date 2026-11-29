export async function run(t) {
  const { js, sleep, open, shot, chat, set, dlgOpen, submit, close, state, fig, ip, msgs, lastId, text, card, hasApply, apply, gm, check, lastRoll, ok, scenario } = t;
  const only = process.env.ONLY?.split(",");
  const S = (name, fn) => (!only || only.includes(name.split(" ")[0]) ? scenario(name, fn) : null);
  const newSince = async (n) => (await msgs()).slice(n);

  await S("S1 GM slash subcommands and macro API open the preselected dialog", async () => {
    for (const [cmd, want] of [["/influence contact", "contact"], ["/influence discover", "discover"], ["/influence influence", "influence"], ["/influence summary", "summary"], ["/influence", "influence"], ["/INFLUENCE Summary", "summary"]]) {
      await dlgOpen(cmd);
      const got = await js("document.querySelector('dialog select[name=action]').value");
      ok(got === want, `${cmd} preselects ${want}`, got); await close();
    }
    ok((await msgs()).length === 0, "closing dialog posts nothing");
    await js("void game.modules.get('thousands').api.influence()"); await sleep(60);
    ok(await js("!!document.querySelector('dialog')"), "api.influence() opens dialog"); await close();
    await chat("/influence bogus");
    ok(!(await js("!!document.querySelector('dialog')")), "unknown subcommand opens no dialog");
    await dlgOpen("/influence summary"); await submit();
    const m = (await msgs()).at(-1);
    ok(m.whisper?.includes("gm") && /Mzali Diplomacy/.test(m.content), "summary posted as GM whisper");
  });

  await S("S2 Influence roll -> GM Apply card -> persisted IP with threshold and one-time Nkiruka award", async () => {
    await gm("wekesa", "adj:set", 3);
    await dlgOpen("/influence influence"); await set("figure", "wekesa"); await set("skill", "mzali-lore");
    await shot("live-01-dialog-influence.png"); await submit();
    const id = await lastId(); const r = await lastRoll();
    ok(r.dc === 31 && r.messageMode === "gm", "rolled Mzali Lore at listed DC 31, GM message mode", { dc: r.dc, mode: r.messageMode });
    const c = await card(id);
    ok(/3 → 4\/8/.test(c) && /Nkiruka: 0 → 1/.test(c) && /Wekesa IP 4/.test(c), "card previews IP, threshold, Nkiruka", c);
    ok((await ip("wekesa")) === 3 && (await ip("nkiruka")) === 0, "state unchanged before Apply");
    await shot("live-02-pending-apply.png", 1);
    await js(`(()=>{const b=document.querySelector('li[data-id="${id}"] .thousands-influence button'); b.click(); b.click();})()`); await sleep(150);
    ok((await ip("wekesa")) === 4 && (await ip("nkiruka")) === 1, "applied exactly once despite double click");
    ok(/applied/.test(await card(id)) && !(await hasApply(id)), "card shows applied, no button");
    await shot("live-03-applied.png", 1);
    await open("gm");
    ok((await ip("wekesa")) === 4 && /applied/.test(await card(id)) && !(await hasApply(id)), "state and applied card survive reload");
    await gm("wekesa", "adj:-1"); const re = await gm("wekesa", "adj:1");
    ok((await ip("nkiruka")) === 1, "re-crossing IP 4 does not re-award Nkiruka", await card(re));
    for (const [outcome, want] of [["criticalSuccess", 6], ["success", 5], ["failure", 4], ["criticalFailure", 3]]) {
      await gm("wekesa", "adj:set", 4); await check("influence", "wekesa", { outcome, doApply: true });
      ok((await ip("wekesa")) === want, `${outcome}: 4 -> ${want}`, await ip("wekesa"));
    }
    const pend = await gm("wekesa", "adj:set", 8, { doApply: false });
    ok((await ip("wekesa")) === 3 && (await hasApply(pend)), "unapplied GM adjustment changes nothing");
  });

  await S("S3 Nkiruka master track announces every unlock and grants +2 across Mzali at IP 7", async () => {
    await gm("nkiruka", "adj:set", 4);
    const a = await gm("nkiruka", "adj:1", undefined, { doApply: false });
    ok(/Mzali Necropolis Practical Research/.test(await card(a)), "4->5 announces Necropolis research", await card(a)); await apply(a);
    await open("gm", true);
    const id = await gm("nkiruka", "adj:set", 8);
    const body = await text(id);
    for (const w of ["2 rounds/week", "Necropolis Practical Research", "Mzunu", "+2 circumstance bonus to all skill checks in Mzali", "audience with Walkena"]) ok(body.includes(w), `announces ${w}`);
    await shot("live-04-nkiruka-unlocks.png", 1);
    await check("influence", "wekesa");
    ok((await lastRoll()).modifiers.some((m) => m.modifier === 2 && /Nkiruka/.test(m.label)), "+2 modifier on Mzali roll");
    const n = (await msgs()).length; await check("influence", "nkiruka").catch(() => {});
    ok((await msgs()).length === n && (await js("__toasts.at(-1)"))?.includes("Nkiruka gains"), "direct roll on Nkiruka refused");
    await dlgOpen("/influence summary"); await submit();
    ok(/Rounds\/week: 2/.test(await text(await lastId())), "summary shows 2 rounds/week");
  });

  await S("S4 Contact a Mzali Figure: downtime days, Sihar halving, Council gate, automatic M'bele", async () => {
    const days = async () => {
      await dlgOpen("/influence contact"); await set("figure", "wekesa"); const r = [];
      for (const n of [1, 2, 3, 4]) { await set("cooperating", n); r.push(await js("document.querySelector('dialog .thousands-contact-days').textContent")); }
      await close(); return r.join(" | ");
    };
    let d = await days(); ok(d === "1 week (7 days) | 4 days | 2 days | 1 day", "7/4/2/1 days", d);
    await dlgOpen("/influence contact"); await set("figure", "wekesa"); await set("cooperating", 2); await shot("live-05-dialog-contact.png"); await submit();
    let r = await lastRoll(); ok(/Contact \(4 days\)/.test(r.label) && r.traits.includes("downtime") && r.dc === 30, "roll labelled 4 days, downtime trait, DC 30", r.label);
    await gm("sihar", "adj:set", 5); d = await days(); ok(d.startsWith("1 week"), "not halved at Sihar 5", d);
    await gm("sihar", "adj:set", 6); d = await days(); ok(d === "3.5 days | 2 days | 1 day | 1 day", "halved (min 1) at Sihar 6", d);
    await gm("nkiruka", "adj:set", 2);
    const n = (await msgs()).length; await check("contact", "council-of-mwanyisa");
    ok((await msgs()).length === n && /requires Nkiruka IP 3/.test(await js("__toasts.at(-1)")), "Council blocked at Nkiruka 2");
    await gm("nkiruka", "adj:set", 3); await check("contact", "council-of-mwanyisa", { doApply: true });
    ok((await fig("council-of-mwanyisa")).contacted === true, "Council allowed at Nkiruka 3");
    const rolls = await js("__rolls.length"); await dlgOpen("/influence contact"); await set("figure", "mbele-numbe"); await submit();
    const id = await lastId(); ok((await js("__rolls.length")) === rolls && /automatic/.test(await text(id)), "M'bele contact is a no-roll card"); await apply(id);
    ok((await fig("mbele-numbe")).contacted === true, "M'bele contacted");
  });

  await S("S5 cross-track modifiers: M'bele, Themba, Sihar, Wekesa, Council priests, Worknesh, Contact crit", async () => {
    const mods = async (action, f, o = {}) => { await check(action, f, o); return (await lastRoll()).modifiers.map((m) => `${m.modifier}:${m.label}`); };
    let m = await mods("contact", "wekesa"); ok(m.length === 1 && /^-2:M'bele/.test(m[0]), "M'bele -2 before IP 1", m);
    await gm("mbele-numbe", "adj:set", 1); await gm("themba-sufu", "adj:set", 2);
    m = await mods("contact", "wekesa"); ok(m.length === 1 && /^-2:Themba/.test(m[0]), "M'bele penalty gone; Themba -2 at IP 2", m);
    await gm("sihar", "adj:set", 8); m = await mods("contact", "wekesa"); ok(m.length === 0, "Sihar 8 negates Themba", m);
    await gm("wekesa", "adj:set", 6); m = await mods("contact", "zubari"); ok(m.length === 1 && /^2:Wekesa/.test(m[0]), "Wekesa IP 6 +2 Contact", m);
    await gm("council-of-mwanyisa", "adj:set", 6); await gm("mbele-numbe", "adj:set", 6);
    m = await mods("influence", "zubari"); ok(m.join() === "2:M'bele Numbe IP 6 (combined clout),3:Council of Mwanyisa (3 priests)", "Zubari Influence +2 M'bele, +3 priests", m);
    m = await mods("discover", "zubari"); ok(m.join() === "3:Council of Mwanyisa (3 priests)", "Discover: priests only", m);
    await gm("worknesh", "adj:set", 2);
    const id = await check("contact", "zubari", { outcome: "criticalFailure" });
    ok(/Worknesh IP 2/.test(await card(id)), "card previews Worknesh upgrade", await card(id)); await apply(id);
    ok((await fig("zubari")).contacted === true, "failed Contact becomes success");
    await check("contact", "themba-sufu", { outcome: "failure", doApply: true });
    ok(!(await fig("themba-sufu")).contacted, "Worknesh benefit used only once");
    await check("contact", "worknesh", { outcome: "criticalSuccess", doApply: true });
    m = await mods("discover", "worknesh"); ok(m.join() === "1:Contact critical success", "+1 after Contact crit", m);
    await gm("worknesh", "adj:contact-clear"); m = await mods("discover", "worknesh"); ok(m.length === 0, "Clear Contact removes +1", m);
  });

  await S("S6 six accompanying teacher biases change applied results and are ignored on Contact", async () => {
    const cases = [["koride", "council-of-mwanyisa", "criticalSuccess", 4], ["koride", "sihar", "failure", 2], ["ahassunu", "mbele-numbe", "criticalFailure", 3],
      ["izem", "themba-sufu", "criticalSuccess", 4], ["nhyira", "wekesa", "success", 5], ["mafika", "worknesh", "failure", 2], ["takulu", "zubari", "failure", 3]];
    for (const [teacher, f, outcome, want] of cases) {
      await gm(f, "adj:set", 3);
      const id = await check("influence", f, { outcome, teachers: [teacher] }); const c = await card(id);
      await apply(id);
      const name = { koride: "Koride", ahassunu: "Ahassunu", izem: "Izem", nhyira: "Nhyira", mafika: "Mafika", takulu: "Takulu" }[teacher];
      ok(c.includes(name) && (await ip(f)) === want, `${teacher}/${f} ${outcome}: 3 -> ${want}`, c);
    }
    await dlgOpen("/influence influence"); await set("figure", "wekesa");
    await js("(()=>{const b=document.querySelector('dialog input[value=nhyira]'); b.checked=true; b.dispatchEvent(new Event('change'));})()");
    ok(/Nhyira upgrades/.test(await js("document.querySelector('dialog .thousands-mod-hint').textContent")), "dialog hint names bias");
    await shot("live-06-dialog-teacher-hint.png");
    await set("action", "contact");
    ok(await js("document.querySelector('dialog .thousands-teachers').style.display==='none'"), "teachers hidden for Contact");
    await submit(); const r = await lastRoll();
    ok(!/with/.test(r.label) && !r.extraRollOptions.join().includes("nhyira"), "hidden ticked teacher not carried onto Contact", r.label);
  });

  await S("S7 Book 6 Luncheon: four dignitaries, no Contact, skills/DC rebuilt, bead rewards at IP 6", async () => {
    await dlgOpen("/influence contact"); await set("encounter", "luncheon");
    const v = await js("(()=>{const d=document.querySelector('dialog'); const q=(n)=>d.querySelector(`[name=${n}]`); return {action:q('action').value, dc:q('dc').value, skills:[...q('skill').options].map(o=>o.value), figs:[...q('figure').options].map(o=>o.value), disabled:[...q('action').options].filter(o=>o.disabled).map(o=>o.value), table:d.querySelector('tbody').innerText}})()");
    ok(v.action === "influence" && v.dc === "30" && v.skills[0] === "nantambu-lore" && v.skills.includes("performance"), "Contact coerced to Influence; Asanda skills and DC 30 rebuilt", v.skills);
    ok(v.figs.join() === "asanda,heveril-dagambi,mpondo,umanja-jinga", "four dignitaries", v.figs);
    ok(v.disabled.includes("contact") && v.disabled.includes("adj:contact") && !/Total/.test(v.table), "Contact disabled, no Mzali extras", v.disabled);
    await shot("live-07-dialog-luncheon.png"); await submit();
    ok((await lastRoll()).dc === 30 && (await lastRoll()).modifiers.length === 0, "Asanda rolled at DC 30 with no Mzali modifiers");
    for (const [f, want] of [["asanda", "circlet of persuasion"], ["heveril-dagambi", "indestructible shield"], ["mpondo", "crystal bead"], ["umanja-jinga", "leaf bead"]]) {
      await gm(f, "adj:set", 5, { encounter: "luncheon" });
      const id = await check("influence", f, { encounter: "luncheon", outcome: "criticalSuccess" });
      ok((await card(id)).includes(want), `${f} IP 6 announces ${want}`); await apply(id);
      ok((await ip(f)) === 6, `${f} clamped at 6`);
    }
    await shot("live-08-luncheon-beads.png", 4);
    await dlgOpen("/influence summary"); await set("encounter", "luncheon"); await submit();
    const s = await text(await lastId()); ok(/Mpondo: 6\/6/.test(s) && /Umanja-jinga: 6\/6/.test(s), "luncheon summary", s);
  });

  await S("S8 summary reports Walkena policy tier boundaries from total Mzali IP", async () => {
    const others = ["council-of-mwanyisa", "mbele-numbe", "sihar", "themba-sufu", "wekesa", "worknesh", "zubari", "nkiruka"];
    for (const [total, want] of [[41, "below 42"], [42, "42–44 IP"], [44, "42–44 IP"], [45, "45–49 IP"], [49, "45–49 IP"], [50, "50–54 IP"], [54, "50–54 IP"], [55, "55–59 IP"], [59, "55–59 IP"], [60, "60–64 IP"], [64, "60–64 IP"]]) {
      let left = total;
      // Set Nkiruka last so automatic awards from other tracks do not disturb the total.
      for (const f of others) { const v = Math.min(8, left); left -= v; await gm(f, "adj:set", v); }
      await dlgOpen("/influence summary"); await submit();
      const m = (await msgs()).at(-1); const s = await text(m.id);
      ok(s.includes(`${total}/64`) && s.includes(want) && m.whisper.includes("gm"), `total ${total} -> ${want}`, s.split("\n").at(-1));
      if (total === 50) await shot("live-09-summary-walkena.png", 1);
    }
  });

  await S("S9 hero-point reroll of an earlier Contact keeps later same-figure Contact state", async () => {
    for (const later of ["roll-crit", "gm-crit", "gm-contact", "roll-success", "gm-clear"]) {
      await open("gm", true);
      const a = await check("contact", "wekesa", { outcome: "success", doApply: true });
      if (later === "roll-crit") await check("contact", "wekesa", { outcome: "criticalSuccess", actor: 1, doApply: true });
      if (later === "roll-success") await check("contact", "wekesa", { actor: 1, doApply: true });
      if (later === "gm-crit") await gm("wekesa", "adj:contact-crit");
      if (later === "gm-contact") await gm("wekesa", "adj:contact");
      if (later === "gm-clear") await gm("wekesa", "adj:contact-clear");
      const before = await fig("wekesa");
      const b = await t.js(`__reroll("${a}","${later === "gm-clear" ? "criticalSuccess" : "failure"}")`);
      ok(/result changed/.test(await card(b)) && (await hasApply(b)), `${later}: rerolled card offers replacement`);
      await apply(b);
      const after = await fig("wekesa");
      ok(JSON.stringify(after) === JSON.stringify(before), `${later}: later contact state preserved`, { before, after });
      if (later === "roll-crit") await shot("live-10-reroll-contact-kept.png");
    }
    await open("gm", true);
    const a = await check("contact", "wekesa", { doApply: true }); const b = await js(`__reroll("${a}","failure")`); await apply(b);
    ok(!(await fig("wekesa")).contacted, "sole contact is fully replaced");
    const w = (await msgs()).at(-1); ok(w.whisper?.includes("gm") && /contacted → not contacted/.test(w.content), "contact change whispered to GM", w.content);
  });

  await S("S10 hero-point reroll of an earlier Influence keeps a later GM Set IP and other applies", async () => {
    const a = await check("influence", "wekesa", { outcome: "success", doApply: true });
    await gm("wekesa", "adj:set", 5);
    const b = await js(`__reroll("${a}","failure")`); await apply(b);
    ok((await ip("wekesa")) === 5, "Set IP 5 survives reroll to failure", await ip("wekesa"));
    await shot("live-11-reroll-setip-kept.png");
    const c = await js(`__reroll("${b}","criticalSuccess")`); await apply(c);
    ok((await ip("wekesa")) === 5, "Set IP 5 survives a second reroll", await ip("wekesa"));
    const d = await check("influence", "wekesa", { outcome: "success", actor: 1, doApply: true });
    await check("influence", "sihar", { outcome: "success", doApply: true });
    const e = await js(`__reroll("${d}","criticalSuccess")`); await apply(e);
    ok((await ip("wekesa")) === 7 && (await ip("sihar")) === 1, "post-Set roll updates cleanly (5+2), other figure kept", await state().then((s) => s.figures));
    const f = await js(`__reroll("${e}","criticalSuccess")`);
    ok(!(await hasApply(f)) && /applied/.test(await card(f)) && (await ip("wekesa")) === 7, "same-degree reroll cannot double apply", await card(f));
    await open("gm");
    ok((await ip("wekesa")) === 7, "replayed state persists after reload");
  });

  await S("S11 reroll replacement whispers rewards gained/lost through later entries; player never sees it", async () => {
    await gm("mpondo", "adj:set", 3, { encounter: "luncheon" });
    const a = await check("influence", "mpondo", { encounter: "luncheon", outcome: "failure", doApply: true });
    const b0 = await check("influence", "mpondo", { encounter: "luncheon", outcome: "success", actor: 1, doApply: true });
    let n = (await msgs()).length;
    const a2 = await js(`__reroll("${a}","criticalSuccess")`); await apply(a2);
    let w = (await newSince(n)).find((m) => /Reroll replaced/.test(m.content));
    ok((await ip("mpondo")) === 6 && w?.whisper.join() === "gm" && /Gained: Mpondo IP 6.*crystal bead/.test(w.content), "bead gain through later entry whispered", w?.content);
    await shot("live-12-reroll-gained-whisper.png", 4);
    await open("gm"); ok(/IP 6/.test(await card(b0)), "later card shows recalculated result on re-render", await card(b0));
    n = (await msgs()).length; const a3 = await js(`__reroll("${a2}","criticalFailure")`); n = (await msgs()).length; await apply(a3);
    w = (await newSince(n)).find((m) => /Reroll replaced/.test(m.content));
    ok((await ip("mpondo")) === 3 && /Lost: Mpondo IP 6/.test(w?.content) && /Lost: Mpondo IP 4/.test(w?.content), "loss whispered (3-1+1)", w?.content);
    // Nkiruka point granted by a later entry, then retracted.
    await gm("wekesa", "adj:set", 2);
    const x = await check("influence", "wekesa", { outcome: "failure", doApply: true });
    await check("influence", "wekesa", { outcome: "success", actor: 1, doApply: true });
    const x2 = await js(`__reroll("${x}","success")`); n = (await msgs()).length; await apply(x2);
    w = (await newSince(n)).find((m) => /Reroll replaced/.test(m.content));
    ok((await ip("nkiruka")) === 1 && /Gained: Wekesa IP 4/.test(w?.content) && /Gained: Nkiruka IP 1/.test(w?.content), "Nkiruka award via later entry announced", w?.content);
    const x3 = await js(`__reroll("${x2}","criticalFailure")`); n = (await msgs()).length; await apply(x3);
    w = (await newSince(n)).find((m) => /Reroll replaced/.test(m.content));
    ok((await ip("nkiruka")) === 0 && /Lost: Nkiruka IP 1/.test(w?.content), "Nkiruka award retracted and announced", w?.content);
    // A replacement with no threshold/contact change posts nothing extra.
    await open("gm", true);
    const q = await check("influence", "zubari", { outcome: "failure", doApply: true });
    const q2 = await js(`__reroll("${q}","success")`); n = (await msgs()).length; await apply(q2);
    ok((await msgs()).length === n, "no note when nothing crosses");
    await open("player");
    ok(!(await js("document.body.innerText")).includes("Reroll replaced"), "player view has no reroll note");
  });

  await S("S12 guards: unrollable skill, Sihar Discover, Discover grants no IP", async () => {
    let n = (await msgs()).length;
    await dlgOpen("/influence influence"); await set("figure", "wekesa"); await set("actor", 2); await set("skill", "mzali-lore"); await submit();
    ok((await msgs()).length === n && /skill the character can roll/.test(await js("__toasts.at(-1)")), "actor lacking the skill refused");
    await dlgOpen("/influence discover"); await set("figure", "sihar");
    ok((await js("document.querySelector('dialog select[name=skill]').options.length")) === 0, "Sihar lists no Discover skills"); await submit();
    ok((await msgs()).length === n && /no Discover checks/.test(await js("__toasts.at(-1)")), "Sihar Discover refused");
    await check("discover", "wekesa", { outcome: "criticalSuccess", doApply: true });
    ok((await ip("wekesa")) === 0, "Discover grants no IP");
  });

  await S("S13 player cannot run the helper and sees no roll, preview, or button before Apply", async () => {
    await gm("wekesa", "adj:set", 3);
    const id = await check("influence", "wekesa", { outcome: "success" });
    await open("player");
    await chat("/influence"); await sleep(60);
    ok(!(await js("!!document.querySelector('dialog')")) && /Only the GM/.test(await js("__toasts.at(-1)")), "player refused");
    ok((await js("document.querySelectorAll('#log li').length")) === 0, "player sees none of the GM-whispered messages");
    // Adversarial: GM reveals the roll message to everyone before applying.
    await js(`(()=>{const a=JSON.parse(localStorage.getItem('messages')); a.find(m=>m.id==="${id}").whisper=[]; localStorage.setItem('messages',JSON.stringify(a));})()`);
    await open("player");
    ok((await js("document.querySelectorAll('#log li').length")) === 1 && !(await js("!!document.querySelector('.thousands-influence')")), "revealed roll has no module card before Apply");
    await shot("live-13-player-view.png");
  });
}
