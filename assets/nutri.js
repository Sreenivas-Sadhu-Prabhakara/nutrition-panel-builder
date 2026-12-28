/* Nutrition panel builder — pure recipe-to-panel arithmetic. No DOM, no network.
   Loaded as a browser global (window.Nutri) and as a CommonJS module for node --test. */
(function (root) {
  "use strict";

  // Per-100 g fields every ingredient carries. Energy is derived from the macros, not stored.
  var KEYS = ["protein", "carb", "sugars", "addedSugars", "fat", "satFat", "sodium"];
  var KJ_PER_KCAL = 4.184;

  // General energy conversion factors (kcal per g). Editable in the UI.
  var DEFAULT_FACTORS = { protein: 4, carb: 4, fat: 9 };

  // Optional per-100 g fields. Blank on an ingredient means "not known", never 0: a panel row is
  // calculated only when every ingredient used carries the figure. The bundled table carries none.
  var OPT_KEYS = ["transFat", "cholesterol", "fibre"];

  /* Reference intakes for "% per serve". Every number is editable in the UI. A null means no % shown.
     Each preset names its source and the date it was checked. */
  var RDA_PRESETS = {
    fssai: {
      label: "India — FSSAI RDA, 2000 kcal basis",
      market: "IN", pctLabel: "% RDA per serve", basedOn: "",
      source: "FSS (Labelling and Display) Regulations 2020, reg. 5(3)(b); FSSAI compendium of 4 Dec 2026: https://www.fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf (checked 22 Dec 2026)",
      ref: { energy: 2000, protein: null, carb: null, sugars: null, addedSugars: 50, fat: 67, satFat: 22, transFat: 2, cholesterol: null, fibre: null, sodium: 2000 }
    },
    ph_pdri2015: {
      label: "Philippines — PDRI 2015, general population (male 19–29 y)",
      market: "PH", pctLabel: "% REI/RNI per serve", basedOn: "Based on PDRI 2015 (male, 19–29 years)",
      source: "FDA Circular 2023-009 (Sept 2023), adopting the 2015 Philippine Dietary Reference Intakes: https://www.fda.gov.ph/?p=76391 (checked 22 Dec 2026). Fibre 25 g is set by the circular; sodium is the WHO 2012 adult limit, as the circular directs.",
      ref: { energy: 2530, protein: 71, carb: null, sugars: null, addedSugars: null, fat: null, satFat: null, transFat: null, cholesterol: null, fibre: 25, sodium: 2000 }
    },
    codex: {
      label: "Codex NRV style (not for Philippine labels — use PDRI 2015)",
      market: null, pctLabel: "% NRV per serve", basedOn: "",
      source: "Codex nutrient reference values for labelling; not checked against the current Codex text",
      ref: { energy: 2000, protein: 50, carb: null, sugars: null, addedSugars: null, fat: null, satFat: 20, transFat: null, cholesterol: null, fibre: null, sodium: 2000 }
    },
    usdv: {
      label: "US FDA Daily Values (21 CFR 101.9)",
      market: null, pctLabel: "% DV per serve", basedOn: "",
      source: "21 CFR 101.9",
      ref: { energy: 2000, protein: 50, carb: 275, sugars: null, addedSugars: 50, fat: 78, satFat: 20, transFat: null, cholesterol: null, fibre: null, sodium: 2300 }
    }
  };

  var PANEL_ROWS = [
    { key: "energy", label: "Energy", unit: "kcal", dp: 0 },
    { key: "protein", label: "Protein", unit: "g", dp: 1 },
    { key: "carb", label: "Carbohydrate", unit: "g", dp: 1 },
    { key: "sugars", label: "of which total sugars", unit: "g", dp: 1, sub: true },
    { key: "addedSugars", label: "of which added sugars", unit: "g", dp: 1, sub: true },
    { key: "fibre", label: "Dietary fibre", unit: "g", dp: 1 },
    { key: "fat", label: "Total fat", unit: "g", dp: 1 },
    { key: "satFat", label: "of which saturated fat", unit: "g", dp: 1, sub: true },
    { key: "transFat", label: "of which trans fat", unit: "g", dp: 1, sub: true },
    { key: "cholesterol", label: "Cholesterol", unit: "mg", dp: 0 },
    { key: "sodium", label: "Sodium", unit: "mg", dp: 0 }
  ];

  /* Which rows each market's panel must carry, as the panel's own warnings. India: reg. 5(3)(b) of
     the FSS (Labelling and Display) Regulations 2020. Philippines: AO 2014-0030, VI.A.11. */
  function requiredRowNotes(res, market) {
    var out = [];
    var missing = function (k) { return res.per100[k] == null; };
    var fatOver = res.per100.fat > 0.5; // total fat above 0.5% of the food (0.5 g per 100 g/ml)
    if (market === "IN") {
      if (fatOver && missing("transFat")) out.push("India: total fat is above 0.5%, so trans fat must be declared — it is not calculated here (" + res.missing.transFat.join(", ") + " have no trans fat figure). Add it from a lab report or supplier data.");
      if (fatOver) out.push("India: if the product contains animal fat, cholesterol (mg) must also be declared" + (missing("cholesterol") ? " — it is not calculated here." : "."));
    }
    if (market === "PH") {
      ["transFat", "cholesterol", "fibre"].forEach(function (k) {
        if (missing(k)) out.push("Philippines: " + ({ transFat: "trans fat", cholesterol: "cholesterol", fibre: "dietary fibre" })[k] + " is a required row and is not calculated here (" + res.missing[k].join(", ") + " have no figure). Add it from a lab report or supplier data.");
      });
      out.push("Philippines: added sugars are not in the PH FDA list; total sugar is.");
    }
    return out;
  }

  /* Names what in a saved settings object is out of date against the presets as they now stand.
     codexForPh: the Codex preset was labelled "use for PH" until 29 Dec 2026.
     blank: reference fields the saved copy lacks but the chosen preset now has. */
  function savedRdaNotes(preset, savedRda) {
    var p = RDA_PRESETS[preset], blank = [];
    if (p && savedRda) {
      Object.keys(p.ref).forEach(function (k) {
        if (p.ref[k] != null && savedRda[k] === undefined) blank.push(k);
      });
    }
    return { codexForPh: preset === "codex", blank: blank };
  }

  /* The "Based on" line for a preset that needs one. It names the preset's age group only while every
     reference value is still the preset's own; once one is changed (e.g. to a child's PDRI values) the
     group is left blank for the maker to write in, never printed as a group that was not used. */
  function basedOnLine(preset, rda) {
    var p = RDA_PRESETS[preset];
    if (!p || !p.basedOn) return "";
    var same = !!rda && Object.keys(p.ref).every(function (k) { return (rda[k] == null ? null : rda[k]) === p.ref[k]; });
    return same ? p.basedOn : "Based on PDRI 2015 (age and sex group: ____________)";
  }

  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function isPos(x) { return isNum(x) && x > 0; }

  /* Accepts "12.5", "12,5" (decimal comma) and blanks. Returns a number or null. */
  function parseNum(s) {
    if (typeof s === "number") return isNum(s) ? s : null;
    if (s == null) return null;
    var t = String(s).trim().replace(/\s+/g, "");
    if (t === "") return null;
    if (/^\d+,\d+$/.test(t)) t = t.replace(",", ".");
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    return Number(t);
  }

  /* Checks one ingredient's per-100 g values for internal consistency. Returns a list of messages. */
  function validateFood(f) {
    var errs = [];
    if (!f || typeof f.name !== "string" || !f.name.trim()) errs.push("Name is required");
    KEYS.forEach(function (k) {
      if (!isNum(f && f[k]) || f[k] < 0) errs.push(k + " must be a number of 0 or more");
    });
    OPT_KEYS.forEach(function (k) {
      if (f && f[k] != null && (!isNum(f[k]) || f[k] < 0)) errs.push(k + " must be blank or a number of 0 or more");
    });
    if (errs.length) return errs;
    var eps = 1e-9;
    if (isNum(f.transFat) && f.transFat > f.fat + eps) errs.push("Trans fat cannot exceed total fat");
    if (isNum(f.fibre) && f.fibre > f.carb + eps) errs.push("Dietary fibre cannot exceed carbohydrate (enter carbohydrate including fibre)");
    if (f.sugars > f.carb + eps) errs.push("Total sugars cannot exceed carbohydrate");
    if (f.addedSugars > f.sugars + eps) errs.push("Added sugars cannot exceed total sugars");
    if (f.satFat > f.fat + eps) errs.push("Saturated fat cannot exceed total fat");
    // macros plus salt-as-sodium cannot weigh more than the 100 g they are measured in
    if (f.protein + f.carb + f.fat + f.sodium / 1000 > 100.5) errs.push("Protein + carbohydrate + fat + sodium exceed 100 g per 100 g");
    return errs;
  }

  function energyKcal(n, factors) {
    var fx = factors || DEFAULT_FACTORS;
    return n.protein * fx.protein + n.carb * fx.carb + n.fat * fx.fat;
  }

  function scale(n, k) {
    var out = {};
    Object.keys(n).forEach(function (key) { out[key] = n[key] == null ? null : n[key] * k; });
    return out;
  }

  /* Builds the panel from a recipe.
     input: {
       items: [{ food: {per-100 g fields}, grams }],
       finalWeight: grams of finished product after cooking/baking (null = sum of ingredients),
       basis: "g" | "ml",  density: g per ml (only for "ml"),
       serveSize: grams or ml per serve,  packSize: grams or ml per pack (optional),
       factors: {protein, carb, fat} kcal/g,  rda: {nutrient: reference amount or null}
     }
     Returns { errors, warnings, totals, rawWeight, finalWeight, lossPct, per100, perServe, rdaPct, servingsPerPack }. */
  function compute(input) {
    var errors = [], warnings = [];
    var items = (input && input.items) || [];
    var factors = input.factors || DEFAULT_FACTORS;
    ["protein", "carb", "fat"].forEach(function (k) {
      if (!isNum(factors[k]) || factors[k] < 0) errors.push("Energy factor for " + k + " must be 0 or more");
    });

    var totals = {}; KEYS.forEach(function (k) { totals[k] = 0; });
    var missing = {}; OPT_KEYS.forEach(function (k) { totals[k] = 0; missing[k] = []; });
    var rawWeight = 0, used = 0;
    items.forEach(function (it, i) {
      if (it.grams == null) return; // blank row
      if (!isNum(it.grams) || it.grams < 0) { errors.push("Row " + (i + 1) + ": weight must be 0 or more"); return; }
      if (!it.food) { errors.push("Row " + (i + 1) + ": pick an ingredient"); return; }
      var fe = validateFood(it.food);
      if (fe.length) { errors.push("Row " + (i + 1) + " (" + it.food.name + "): " + fe[0]); return; }
      KEYS.forEach(function (k) { totals[k] += it.food[k] * it.grams / 100; });
      OPT_KEYS.forEach(function (k) {
        if (it.grams === 0) return;
        if (isNum(it.food[k])) totals[k] += it.food[k] * it.grams / 100;
        else missing[k].push(it.food.name);
      });
      rawWeight += it.grams;
      if (it.grams > 0) used++;
    });
    if (!used && !errors.length) errors.push("Add at least one ingredient with a weight");

    var finalWeight = input.finalWeight == null ? rawWeight : input.finalWeight;
    if (!isPos(finalWeight)) errors.push("Finished weight must be greater than zero");
    if (!isPos(input.serveSize)) errors.push("Serving size must be greater than zero");
    var basis = input.basis === "ml" ? "ml" : "g";
    var density = basis === "ml" ? input.density : 1;
    if (!isPos(density)) errors.push("Density must be greater than zero");
    if (input.packSize != null && !isPos(input.packSize)) errors.push("Pack size must be greater than zero");

    OPT_KEYS.forEach(function (k) { if (missing[k].length) totals[k] = null; });
    var out = { errors: errors, warnings: warnings, basis: basis, totals: totals, rawWeight: rawWeight, finalWeight: finalWeight, missing: missing };
    if (errors.length) return out;

    // Cooking loss is treated as water only: nutrients stay, weight drops, so values concentrate.
    out.lossPct = rawWeight > 0 ? (rawWeight - finalWeight) / rawWeight * 100 : 0;
    if (finalWeight > rawWeight) warnings.push("Finished weight is more than the ingredients — assumed water was absorbed (e.g. boiling). Check the weights if not.");
    if (out.lossPct > 60) warnings.push("More than 60% weight loss — confirm the finished weight; only water is assumed to be lost.");

    var per100g = scale(totals, 100 / finalWeight);
    if (per100g.protein + per100g.carb + per100g.fat > 100.5) warnings.push("Protein + carbohydrate + fat exceed 100 g per 100 g — the finished weight is probably too low.");
    // per 100 ml = per 100 g × density (g/ml)
    var per100 = scale(per100g, density);
    per100.energy = energyKcal(per100, factors);
    per100.energyKj = per100.energy * KJ_PER_KCAL;

    var perServe = scale(per100, input.serveSize / 100);

    var rdaPct = {};
    var rda = input.rda || {};
    PANEL_ROWS.forEach(function (r) {
      var ref = rda[r.key];
      rdaPct[r.key] = isPos(ref) && perServe[r.key] != null ? perServe[r.key] / ref * 100 : null;
    });

    out.per100 = per100;
    out.perServe = perServe;
    out.rdaPct = rdaPct;
    out.servingsPerPack = input.packSize != null ? input.packSize / input.serveSize : null;
    if (input.market) requiredRowNotes(out, input.market).forEach(function (m) { warnings.push(m); });
    out.salt = { per100: per100.sodium * 2.5 / 1000, perServe: perServe.sodium * 2.5 / 1000 }; // g salt = mg sodium × 2.5 / 1000
    return out;
  }

  /* Fixed-decimal display. Half-up on the decimal string to dodge binary artefacts like 1.005. */
  function fmt(x, dp) {
    if (!isNum(x)) return "—";
    var p = Math.pow(10, dp);
    var v = Math.round((Math.abs(x) * p) + 1e-9) / p;
    if (v === 0) return (0).toFixed(dp);
    return (x < 0 ? "-" : "") + v.toFixed(dp);
  }

  /* Rows ready for a table or CSV: [{label, unit, per100, perServe, rda}] as display strings. */
  function panelRows(res) {
    return PANEL_ROWS.map(function (r) {
      return {
        key: r.key, label: r.label, unit: r.unit, sub: !!r.sub,
        per100: res.per100[r.key] == null ? "not calculated" : fmt(res.per100[r.key], r.dp),
        perServe: res.perServe[r.key] == null ? "not calculated" : fmt(res.perServe[r.key], r.dp),
        rda: res.rdaPct[r.key] == null ? "" : fmt(res.rdaPct[r.key], 0) + "%"
      };
    });
  }

  function csvCell(s) {
    s = String(s);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function panelCsv(res, serveSize, preset, rda) {
    var b = res.basis, p = RDA_PRESETS[preset];
    var lines = [["Nutrient", "Unit", "Per 100 " + b, "Per serve (" + fmt(serveSize, 0) + " " + b + ")", p ? p.pctLabel : "% RDA per serve"]];
    panelRows(res).forEach(function (r) { lines.push([r.label, r.unit, r.per100, r.perServe, r.rda]); });
    lines.splice(2, 0, ["Energy", "kJ", fmt(res.per100.energyKj, 0), fmt(res.perServe.energyKj, 0), ""]);
    if (p && p.basedOn) lines.push([basedOnLine(preset, rda), "", "", "", ""]);
    return lines.map(function (l) { return l.map(csvCell).join(","); }).join("\n") + "\n";
  }

  var api = {
    KEYS: KEYS, OPT_KEYS: OPT_KEYS, requiredRowNotes: requiredRowNotes, savedRdaNotes: savedRdaNotes, basedOnLine: basedOnLine, KJ_PER_KCAL: KJ_PER_KCAL, DEFAULT_FACTORS: DEFAULT_FACTORS, RDA_PRESETS: RDA_PRESETS,
    PANEL_ROWS: PANEL_ROWS, parseNum: parseNum, validateFood: validateFood, energyKcal: energyKcal,
    compute: compute, fmt: fmt, panelRows: panelRows, panelCsv: panelCsv
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Nutri = api;
})(typeof self !== "undefined" ? self : this);
