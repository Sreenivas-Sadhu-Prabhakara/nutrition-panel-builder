/* Nutrition panel builder — DOM wiring. All arithmetic lives in nutri.js. No network;
   the recipe and your own ingredients are kept in this browser's localStorage only. */
(function () {
  "use strict";
  var N = window.Nutri, FOODS = window.Foods.FOODS;
  var STATE_KEY = "nutrition-panel-builder:recipe:v1";
  var CUSTOM_KEY = "nutrition-panel-builder:custom:v1";
  var $ = function (id) { return document.getElementById(id); };

  // Example: eggless butter cookies — weigh the dough in, weigh the baked cookies out.
  var DEFAULT_STATE = {
    name: "Butter cookies",
    rows: [
      { id: "maida", grams: "500" }, { id: "butterunsalted", grams: "250" }, { id: "sugar", grams: "180" },
      { id: "milk", grams: "60" }, { id: "salt", grams: "3" }, { id: "bakingpowder", grams: "5" }
    ],
    finalWeight: "900", basis: "g", density: "1.03", serveSize: "30", packSize: "150",
    preset: "fssai", rda: null, factors: { protein: "4", carb: "4", fat: "9" }
  };
  var RDA_FIELDS = ["energy", "protein", "carb", "addedSugars", "fat", "satFat", "transFat", "fibre", "sodium"];
  var CUSTOM_FIELDS = ["protein", "carb", "sugars", "addedSugars", "fat", "satFat", "sodium"];
  var CUSTOM_OPT = ["transFat", "cholesterol", "fibre"]; // blank = not known, never 0

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v || fallback; } catch (e) { return fallback; }
  }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage full or blocked: keep working in memory */ } }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var custom = load(CUSTOM_KEY, []);
  if (!Array.isArray(custom)) custom = [];
  var state = load(STATE_KEY, null) || clone(DEFAULT_STATE);
  if (!Array.isArray(state.rows)) state = clone(DEFAULT_STATE);

  function presetRda(p) {
    var ref = (N.RDA_PRESETS[p] || N.RDA_PRESETS.fssai).ref, out = {};
    RDA_FIELDS.forEach(function (k) { out[k] = ref[k] == null ? "" : String(ref[k]); });
    return out;
  }
  if (!state.rda) state.rda = presetRda(state.preset);

  function findFood(id) {
    if (!id) return null;
    if (id.indexOf("c:") === 0) {
      for (var i = 0; i < custom.length; i++) if ("c:" + custom[i].cid === id) return custom[i];
      return null;
    }
    for (var j = 0; j < FOODS.length; j++) if (FOODS[j].id === id) return FOODS[j];
    return null;
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  function buildSelect(selected) {
    var s = el("select", { "aria-label": "Ingredient" });
    s.appendChild(el("option", { value: "" }, "Choose an ingredient…"));
    var groups = {};
    FOODS.forEach(function (f) {
      if (!groups[f.group]) { groups[f.group] = el("optgroup", { label: f.group }); s.appendChild(groups[f.group]); }
      groups[f.group].appendChild(el("option", { value: f.id }, f.name + (f.src === "typical" ? " (typical value)" : "")));
    });
    if (custom.length) {
      var g = el("optgroup", { label: "My ingredients" });
      custom.forEach(function (c) { g.appendChild(el("option", { value: "c:" + c.cid }, c.name)); });
      s.appendChild(g);
    }
    s.value = findFood(selected) ? selected : "";
    return s;
  }

  function renderRows() {
    var body = $("rows");
    body.textContent = "";
    state.rows.forEach(function (row, i) {
      var tr = el("tr");
      var tdSel = el("td"), sel = buildSelect(row.id);
      sel.addEventListener("change", function () { row.id = sel.value; update(); });
      tdSel.appendChild(sel);
      var tdG = el("td", { class: "w" });
      var wrap = el("div", { class: "inp has-suf" });
      var inp = el("input", { type: "number", min: "0", step: "any", inputmode: "decimal", "aria-label": "Weight of row " + (i + 1) + " in grams" });
      inp.value = row.grams;
      inp.addEventListener("input", function () { row.grams = inp.value; update(); });
      wrap.appendChild(inp); wrap.appendChild(el("span", { class: "suf" }, "g"));
      tdG.appendChild(wrap);
      var tdX = el("td", { class: "x" });
      var del = el("button", { type: "button", class: "btn ghost del", "aria-label": "Remove row " + (i + 1) }, "×");
      del.addEventListener("click", function () { state.rows.splice(i, 1); renderRows(); update(); });
      tdX.appendChild(del);
      tr.appendChild(tdSel); tr.appendChild(tdG); tr.appendChild(tdX);
      body.appendChild(tr);
    });
  }

  function bindValue(id, get, set) {
    var n = $(id);
    n.value = get();
    n.addEventListener(n.tagName === "SELECT" ? "change" : "input", function () { set(n.value); update(); });
  }

  function syncBasis() {
    document.querySelectorAll("[data-basis]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-basis") === state.basis));
    });
    $("density-field").hidden = state.basis !== "ml";
    document.querySelectorAll(".basis-unit").forEach(function (s) { s.textContent = state.basis; });
  }

  function syncRdaInputs() { RDA_FIELDS.forEach(function (k) { $("rda-" + k).value = state.rda[k] == null ? "" : state.rda[k]; }); }

  // Saved settings a correction of this tool made out of date: named here, changed only by a button.
  function renderSavedNotes() {
    var box = $("saved-notes"), n = N.savedRdaNotes(state.preset, state.rda), p = N.RDA_PRESETS[state.preset];
    box.textContent = "";
    $("preset-source").textContent = p ? "Source: " + p.source : "";
    function notice(text, buttons) {
      var d = el("div", { class: "note" });
      d.appendChild(el("p", null, text));
      var row = el("div", { class: "btnrow tight" });
      buttons.forEach(function (b) {
        var btn = el("button", { type: "button", class: "btn ghost" }, b[0]);
        btn.addEventListener("click", b[1]);
        row.appendChild(btn);
      });
      d.appendChild(row); box.appendChild(d);
    }
    if (n.codexForPh && !state.codexKept) {
      notice("You are using the Codex preset. Until 29 December 2026 this tool labelled it \u201cuse for PH\u201d. That was wrong: since FDA Circular 2023-009 (September 2023) a Philippine label uses the 2015 Philippine Dietary Reference Intakes (2,530 kcal, protein 71 g, fibre 25 g, sodium 2,000 mg, no % for fats, carbohydrate or sugars).", [
        ["Switch to Philippines PDRI 2015", function () { state.preset = "ph_pdri2015"; state.rda = presetRda(state.preset); presetSel.value = state.preset; syncRdaInputs(); update(); }],
        ["Keep Codex (not for a Philippine label)", function () { state.codexKept = true; update(); }]
      ]);
    }
    if (n.blank.length) {
      var nice = { transFat: "trans fat", fibre: "dietary fibre" }; // the two reference fields added on 29 Dec 2026
      notice("Your saved reference values were made before this tool had " + n.blank.map(function (k) { return nice[k] || k; }).join(", ") +
        " (added 29 December 2026), so they show no %. The preset now has: " +
        n.blank.map(function (k) { return (nice[k] || k) + " " + p.ref[k]; }).join(", ") + ".", [
        ["Fill these from the preset", function () { n.blank.forEach(function (k) { state.rda[k] = String(p.ref[k]); }); syncRdaInputs(); update(); }],
        ["Leave them blank", function () { n.blank.forEach(function (k) { state.rda[k] = ""; }); update(); }]
      ]);
    }
  }

  function num(s) { return N.parseNum(s); }

  function gather() {
    return {
      items: state.rows.map(function (r) { return { food: findFood(r.id), grams: num(r.grams) }; })
        .filter(function (it) { return it.food || it.grams != null; }),
      finalWeight: num(state.finalWeight),
      basis: state.basis,
      density: num(state.density),
      serveSize: num(state.serveSize),
      packSize: num(state.packSize),
      factors: { protein: num(state.factors.protein), carb: num(state.factors.carb), fat: num(state.factors.fat) },
      rda: (function () { var o = {}; RDA_FIELDS.forEach(function (k) { o[k] = num(state.rda[k]); }); return o; })(),
      market: (N.RDA_PRESETS[state.preset] || {}).market || null
    };
  }

  var last = null;
  function update() {
    save(STATE_KEY, state);
    var input = gather();
    var res = N.compute(input);
    last = { res: res, input: input };
    var b = state.basis, preset = N.RDA_PRESETS[state.preset];
    renderSavedNotes();
    $("h-pct").textContent = preset ? preset.pctLabel : "% per serve";
    $("p-basis").textContent = N.basedOnLine(state.preset, input.rda);
    $("p-name").textContent = state.name || "Nutrition information";
    $("raw-weight").textContent = N.fmt(res.rawWeight, 0) + " g";

    var msgs = $("msgs");
    msgs.textContent = "";
    function note(list, cls) {
      if (!list.length) return;
      var d = el("div", { class: "note" + (cls ? " " + cls : ""), role: cls ? "alert" : "status" });
      var ul = el("ul");
      list.forEach(function (m) { ul.appendChild(el("li", null, m)); });
      d.appendChild(ul); msgs.appendChild(d);
    }
    note(res.errors, "bad");
    note(res.warnings || [], "");

    var tbody = $("panel-rows");
    tbody.textContent = "";
    $("h-100").textContent = "Per 100 " + b;
    $("h-serve").textContent = "Per serve" + (input.serveSize > 0 ? " (" + N.fmt(input.serveSize, input.serveSize % 1 ? 1 : 0) + " " + b + ")" : "");
    $("csv").disabled = !!res.errors.length;
    if (res.errors.length) {
      $("p-serves").textContent = "Fix the inputs listed below to see the panel.";
      $("p-energy").textContent = "—";
      $("p-loss").textContent = "";
      $("p-salt").textContent = "";
      return;
    }
    $("p-serves").textContent = "Serving size " + N.fmt(input.serveSize, input.serveSize % 1 ? 1 : 0) + " " + b +
      (res.servingsPerPack != null ? " · about " + N.fmt(res.servingsPerPack, 1) + " servings per pack" : "");
    $("p-energy").textContent = N.fmt(res.perServe.energy, 0) + " kcal";
    $("p-loss").textContent = res.lossPct >= 0
      ? "Cooking / processing loss " + N.fmt(res.lossPct, 1) + "% (water)"
      : "Water gain " + N.fmt(-res.lossPct, 1) + "%";
    N.panelRows(res).forEach(function (r, i) {
      var tr = el("tr", r.sub ? { class: "sub" } : null);
      tr.appendChild(el("td", null, r.label + " (" + r.unit + ")"));
      var nc = r.per100 === "not calculated" ? "num nc" : "num"; // words, not digits: body font so the % column stays on a phone
      tr.appendChild(el("td", { class: nc }, r.per100));
      tr.appendChild(el("td", { class: nc }, r.perServe));
      tr.appendChild(el("td", { class: "num" }, r.rda));
      tbody.appendChild(tr);
      if (i === 0) {
        var kj = el("tr", { class: "sub" });
        kj.appendChild(el("td", null, "Energy (kJ)"));
        kj.appendChild(el("td", { class: "num" }, N.fmt(res.per100.energyKj, 0)));
        kj.appendChild(el("td", { class: "num" }, N.fmt(res.perServe.energyKj, 0)));
        kj.appendChild(el("td", { class: "num" }, ""));
        tbody.appendChild(kj);
      }
    });
    $("p-salt").textContent = "Salt equivalent (sodium × 2.5): " + N.fmt(res.salt.per100, 2) + " g per 100 " + b +
      ", " + N.fmt(res.salt.perServe, 2) + " g per serve.";
  }

  /* ---- my ingredients ---- */
  function renderCustom() {
    var list = $("custom-list");
    list.textContent = "";
    $("custom-empty").hidden = custom.length > 0;
    list.closest(".scroll").hidden = !custom.length;
    custom.forEach(function (c, i) {
      var tr = el("tr");
      tr.appendChild(el("td", null, c.name));
      CUSTOM_FIELDS.forEach(function (k) { tr.appendChild(el("td", { class: "num" }, String(c[k]))); });
      CUSTOM_OPT.forEach(function (k) { tr.appendChild(el("td", { class: "num" }, c[k] == null ? "not known" : String(c[k]))); });
      var td = el("td", { class: "x" });
      var del = el("button", { type: "button", class: "btn ghost del", "aria-label": "Delete " + c.name }, "×");
      del.addEventListener("click", function () {
        custom.splice(i, 1); save(CUSTOM_KEY, custom); renderCustom(); renderRows(); update();
      });
      td.appendChild(del); tr.appendChild(td);
      list.appendChild(tr);
    });
  }

  $("custom-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = { name: $("c-name").value.trim(), src: "mine" };
    CUSTOM_FIELDS.forEach(function (k) { var v = num($("c-" + k).value); f[k] = v == null ? 0 : v; });
    CUSTOM_OPT.forEach(function (k) { f[k] = num($("c-" + k).value); });
    var errs = N.validateFood(f);
    var out = $("custom-msg");
    if (errs.length) { out.className = "note bad"; out.textContent = errs.join(". ") + "."; out.hidden = false; return; }
    f.cid = String(Date.now()) + Math.floor(Math.random() * 1000);
    custom.push(f); save(CUSTOM_KEY, custom);
    out.className = "note"; out.textContent = "Added “" + f.name + "” — pick it from “My ingredients” in the recipe."; out.hidden = false;
    $("custom-form").reset();
    renderCustom(); renderRows(); update();
  });

  /* ---- static bindings ---- */
  bindValue("name", function () { return state.name; }, function (v) { state.name = v; });
  bindValue("finalWeight", function () { return state.finalWeight; }, function (v) { state.finalWeight = v; });
  bindValue("density", function () { return state.density; }, function (v) { state.density = v; });
  bindValue("serveSize", function () { return state.serveSize; }, function (v) { state.serveSize = v; });
  bindValue("packSize", function () { return state.packSize; }, function (v) { state.packSize = v; });
  ["protein", "carb", "fat"].forEach(function (k) {
    bindValue("f-" + k, function () { return state.factors[k]; }, function (v) { state.factors[k] = v; });
  });
  RDA_FIELDS.forEach(function (k) {
    bindValue("rda-" + k, function () { return state.rda[k] == null ? "" : state.rda[k]; }, function (v) { state.rda[k] = v; });
  });

  var presetSel = $("preset");
  Object.keys(N.RDA_PRESETS).forEach(function (k) { presetSel.appendChild(el("option", { value: k }, N.RDA_PRESETS[k].label)); });
  presetSel.value = state.preset;
  presetSel.addEventListener("change", function () {
    state.preset = presetSel.value; state.rda = presetRda(state.preset); syncRdaInputs(); update();
  });

  document.querySelectorAll("[data-basis]").forEach(function (btn) {
    btn.addEventListener("click", function () { state.basis = btn.getAttribute("data-basis"); syncBasis(); update(); });
  });
  $("add").addEventListener("click", function () {
    state.rows.push({ id: "", grams: "" }); renderRows();
    var sels = $("rows").querySelectorAll("select"); sels[sels.length - 1].focus();
  });
  $("print").addEventListener("click", function () { window.print(); });
  $("csv").addEventListener("click", function () {
    if (!last || last.res.errors.length) return;
    var blob = new Blob([N.panelCsv(last.res, last.input.serveSize, state.preset, last.input.rda)], { type: "text/csv" });
    var a = el("a", { href: URL.createObjectURL(blob), download: (state.name || "nutrition-panel").replace(/[^\w-]+/g, "-").toLowerCase() + ".csv" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  $("reset").addEventListener("click", function () {
    state = clone(DEFAULT_STATE); state.rda = presetRda(state.preset);
    ["name", "finalWeight", "density", "serveSize", "packSize"].forEach(function (k) { $(k).value = state[k]; });
    ["protein", "carb", "fat"].forEach(function (k) { $("f-" + k).value = state.factors[k]; });
    presetSel.value = state.preset; syncRdaInputs(); syncBasis(); renderRows(); update();
  });

  syncBasis();
  renderRows();
  renderCustom();
  update();
})();
