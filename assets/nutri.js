/* Nutrition panel builder — pure recipe-to-panel arithmetic. No DOM, no network.
   Loaded as a browser global (window.Nutri) and as a CommonJS module for node --test. */
(function (root) {
  "use strict";

  // Per-100 g fields every ingredient carries. Energy is derived from the macros, not stored.
  var KEYS = ["protein", "carb", "sugars", "addedSugars", "fat", "satFat", "sodium"];
  var KJ_PER_KCAL = 4.184;

  // General energy conversion factors (kcal per g). Editable in the UI.
  var DEFAULT_FACTORS = { protein: 4, carb: 4, fat: 9 };

  /* Reference intakes for "% of RDA / daily value per serve". Starting values only — the UI
     labels them "check current rules" and every number is editable. A null means no % shown. */
  var RDA_PRESETS = {
    fssai: {
      label: "India — 2000 kcal basis (FSSAI style)",
      ref: { energy: 2000, protein: null, carb: null, sugars: null, addedSugars: 50, fat: 67, satFat: 22, sodium: 2000 }
    },
    codex: {
      label: "Codex NRV style (use for PH unless PH FDA says otherwise)",
      ref: { energy: 2000, protein: 50, carb: null, sugars: null, addedSugars: null, fat: null, satFat: 20, sodium: 2000 }
    },
    usdv: {
      label: "US FDA Daily Values (21 CFR 101.9)",
      ref: { energy: 2000, protein: 50, carb: 275, sugars: null, addedSugars: 50, fat: 78, satFat: 20, sodium: 2300 }
    }
  };

  var PANEL_ROWS = [
    { key: "energy", label: "Energy", unit: "kcal", dp: 0 },
    { key: "protein", label: "Protein", unit: "g", dp: 1 },
    { key: "carb", label: "Carbohydrate", unit: "g", dp: 1 },
    { key: "sugars", label: "of which total sugars", unit: "g", dp: 1, sub: true },
    { key: "addedSugars", label: "of which added sugars", unit: "g", dp: 1, sub: true },
    { key: "fat", label: "Total fat", unit: "g", dp: 1 },
    { key: "satFat", label: "of which saturated fat", unit: "g", dp: 1, sub: true },
    { key: "sodium", label: "Sodium", unit: "mg", dp: 0 }
  ];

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
    if (errs.length) return errs;
    var eps = 1e-9;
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
    Object.keys(n).forEach(function (key) { out[key] = n[key] * k; });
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
    var rawWeight = 0, used = 0;
    items.forEach(function (it, i) {
      if (it.grams == null) return; // blank row
      if (!isNum(it.grams) || it.grams < 0) { errors.push("Row " + (i + 1) + ": weight must be 0 or more"); return; }
      if (!it.food) { errors.push("Row " + (i + 1) + ": pick an ingredient"); return; }
      var fe = validateFood(it.food);
      if (fe.length) { errors.push("Row " + (i + 1) + " (" + it.food.name + "): " + fe[0]); return; }
      KEYS.forEach(function (k) { totals[k] += it.food[k] * it.grams / 100; });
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

    var out = { errors: errors, warnings: warnings, basis: basis, totals: totals, rawWeight: rawWeight, finalWeight: finalWeight };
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
      rdaPct[r.key] = isPos(ref) ? perServe[r.key] / ref * 100 : null;
    });

    out.per100 = per100;
    out.perServe = perServe;
    out.rdaPct = rdaPct;
    out.servingsPerPack = input.packSize != null ? input.packSize / input.serveSize : null;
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
        per100: fmt(res.per100[r.key], r.dp),
        perServe: fmt(res.perServe[r.key], r.dp),
        rda: res.rdaPct[r.key] == null ? "" : fmt(res.rdaPct[r.key], 0) + "%"
      };
    });
  }

  function csvCell(s) {
    s = String(s);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function panelCsv(res, serveSize) {
    var b = res.basis;
    var lines = [["Nutrient", "Unit", "Per 100 " + b, "Per serve (" + fmt(serveSize, 0) + " " + b + ")", "% RDA per serve"]];
    panelRows(res).forEach(function (r) { lines.push([r.label, r.unit, r.per100, r.perServe, r.rda]); });
    lines.splice(2, 0, ["Energy", "kJ", fmt(res.per100.energyKj, 0), fmt(res.perServe.energyKj, 0), ""]);
    return lines.map(function (l) { return l.map(csvCell).join(","); }).join("\n") + "\n";
  }

  var api = {
    KEYS: KEYS, KJ_PER_KCAL: KJ_PER_KCAL, DEFAULT_FACTORS: DEFAULT_FACTORS, RDA_PRESETS: RDA_PRESETS,
    PANEL_ROWS: PANEL_ROWS, parseNum: parseNum, validateFood: validateFood, energyKcal: energyKcal,
    compute: compute, fmt: fmt, panelRows: panelRows, panelCsv: panelCsv
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Nutri = api;
})(typeof self !== "undefined" ? self : this);
