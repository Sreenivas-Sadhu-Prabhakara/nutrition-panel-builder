"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../assets/nutri.js");
const { FOODS } = require("../assets/foods.js");

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (tol ${tol})`);
const food = (id) => FOODS.find((f) => f.id === id);
const run = (over) => N.compute(Object.assign({ serveSize: 100, factors: N.DEFAULT_FACTORS, rda: {} }, over));

test("bundled ingredient table is internally consistent", () => {
  const ids = new Set();
  for (const f of FOODS) {
    assert.deepEqual(N.validateFood(f), [], f.id);
    assert.ok(!ids.has(f.id), "duplicate id " + f.id);
    ids.add(f.id);
    assert.ok(["USDA", "typical"].includes(f.src), f.id);
  }
  assert.ok(FOODS.length >= 50);
});

test("validateFood catches impossible values", () => {
  const ok = { name: "x", protein: 10, carb: 50, sugars: 5, addedSugars: 0, fat: 10, satFat: 2, sodium: 100 };
  assert.deepEqual(N.validateFood(ok), []);
  assert.match(N.validateFood({ ...ok, sugars: 60 })[0], /sugars cannot exceed carbohydrate/);
  assert.match(N.validateFood({ ...ok, addedSugars: 6 })[0], /Added sugars/);
  assert.match(N.validateFood({ ...ok, satFat: 11 })[0], /Saturated fat/);
  assert.match(N.validateFood({ ...ok, carb: 85, fat: 10 })[0], /exceed 100 g/);
  assert.match(N.validateFood({ ...ok, name: " " })[0], /Name/);
  assert.match(N.validateFood({ ...ok, fat: -1 })[0], /fat must be/);
  assert.match(N.validateFood({ ...ok, fat: NaN })[0], /fat must be/);
});

test("parseNum handles decimal comma, blanks and junk", () => {
  assert.equal(N.parseNum("12.5"), 12.5);
  assert.equal(N.parseNum(" 12,5 "), 12.5);
  assert.equal(N.parseNum(".5"), 0.5);
  assert.equal(N.parseNum(""), null);
  assert.equal(N.parseNum(null), null);
  assert.equal(N.parseNum("12abc"), null);
  assert.equal(N.parseNum("1,000"), 1); // a thousands comma reads as decimal comma; UI inputs are type=number
  assert.equal(N.parseNum(7), 7);
});

test("energy uses the 4/4/9 factors and kJ conversion", () => {
  near(N.energyKcal({ protein: 10, carb: 20, fat: 5 }), 10 * 4 + 20 * 4 + 5 * 9);
  const r = run({ items: [{ food: food("sugar"), grams: 100 }] });
  near(r.per100.energy, 400);
  near(r.per100.energyKj, 400 * 4.184);
  near(r.per100.sugars, 99.8);
  near(r.per100.addedSugars, 99.8);
  // custom factors are honoured
  const r2 = run({ items: [{ food: food("sugar"), grams: 100 }], factors: { protein: 4, carb: 3.75, fat: 9 } });
  near(r2.per100.energy, 375);
});

test("recipe is weighted by grams and normalised to 100 g", () => {
  // 50 g sugar + 50 g ghee -> per 100 g = half of each
  const r = run({ items: [{ food: food("sugar"), grams: 50 }, { food: food("ghee"), grams: 50 }] });
  assert.deepEqual(r.errors, []);
  near(r.rawWeight, 100);
  near(r.per100.carb, 50);
  near(r.per100.fat, 99.5 / 2);
  near(r.per100.satFat, 61.9 / 2);
  near(r.per100.protein, 0.15);
  near(r.per100.energy, 0.15 * 4 + 50 * 4 + 49.75 * 9);
  near(r.lossPct, 0);
});

test("cooking loss concentrates nutrients (water only)", () => {
  // 200 g flour + 100 g water baked down to 250 g
  const items = [{ food: food("maida"), grams: 200 }, { food: food("water"), grams: 100 }];
  const r = run({ items, finalWeight: 250 });
  near(r.rawWeight, 300);
  near(r.lossPct, 100 * 50 / 300);
  near(r.totals.carb, 76.3 * 2);
  near(r.per100.carb, 76.3 * 2 / 2.5);
  near(r.per100.sodium, 4 / 2.5);
  assert.deepEqual(r.warnings, []);
  // gain (absorbed water) is allowed but flagged
  const g = run({ items, finalWeight: 400 });
  assert.equal(g.errors.length, 0);
  assert.match(g.warnings[0], /absorbed/);
  // implausibly low finished weight is flagged
  const low = run({ items: [{ food: food("maida"), grams: 100 }], finalWeight: 30 });
  assert.ok(low.warnings.some((w) => /60%/.test(w)));
  assert.ok(low.warnings.some((w) => /exceed 100 g/.test(w)));
});

test("per serve, % RDA, salt and servings per pack", () => {
  const preset = N.RDA_PRESETS.fssai.ref;
  // 30 g serve of a recipe: 70 g maida + 20 g sugar + 10 g ghee + 1 g salt
  const items = [
    { food: food("maida"), grams: 70 }, { food: food("sugar"), grams: 20 },
    { food: food("ghee"), grams: 10 }, { food: food("salt"), grams: 1 }
  ];
  const r = run({ items, finalWeight: 95, serveSize: 30, packSize: 150, rda: preset });
  assert.deepEqual(r.errors, []);
  const sodiumTotal = 70 * 2 / 100 + 20 * 1 / 100 + 10 * 2 / 100 + 38758 / 100;
  near(r.totals.sodium, sodiumTotal);
  near(r.per100.sodium, sodiumTotal * 100 / 95);
  near(r.perServe.sodium, sodiumTotal * 30 / 95);
  near(r.rdaPct.sodium, (sodiumTotal * 30 / 95) / 2000 * 100);
  near(r.rdaPct.energy, r.perServe.energy / 2000 * 100);
  near(r.rdaPct.addedSugars, (20 * 99.8 / 100 * 30 / 95) / 50 * 100);
  assert.equal(r.rdaPct.protein, null); // no reference in this preset -> no %
  near(r.servingsPerPack, 5);
  near(r.salt.perServe, r.perServe.sodium * 2.5 / 1000);
});

test("liquid products: per 100 ml uses density", () => {
  // a sweetened milk drink: 900 g milk + 100 g sugar, density 1.05 g/ml
  const items = [{ food: food("milk"), grams: 900 }, { food: food("sugar"), grams: 100 }];
  const r = run({ items, basis: "ml", density: 1.05, serveSize: 200 });
  assert.equal(r.basis, "ml");
  const sugarsPer100g = (900 * 4.8 + 100 * 99.8) / 1000;
  near(r.per100.sugars, sugarsPer100g * 1.05);
  near(r.perServe.sugars, sugarsPer100g * 1.05 * 2);
  assert.match(run({ items, basis: "ml", density: 0, serveSize: 200 }).errors[0], /Density/);
});

test("input errors are reported and stop the panel", () => {
  assert.match(run({ items: [] }).errors[0], /at least one ingredient/);
  assert.match(run({ items: [{ food: food("sugar"), grams: 0 }] }).errors[0], /at least one ingredient/);
  assert.match(run({ items: [{ food: food("sugar"), grams: -5 }] }).errors[0], /Row 1: weight/);
  assert.match(run({ items: [{ food: null, grams: 5 }] }).errors[0], /pick an ingredient/);
  assert.match(run({ items: [{ food: food("sugar"), grams: 10 }], serveSize: 0 }).errors[0], /Serving size/);
  assert.match(run({ items: [{ food: food("sugar"), grams: 10 }], finalWeight: 0 }).errors[0], /Finished weight/);
  assert.match(run({ items: [{ food: food("sugar"), grams: 10 }], packSize: -1 }).errors[0], /Pack size/);
  const bad = { name: "Bad", protein: 0, carb: 10, sugars: 20, addedSugars: 0, fat: 0, satFat: 0, sodium: 0 };
  assert.match(run({ items: [{ food: bad, grams: 10 }] }).errors[0], /Row 1 \(Bad\): Total sugars/);
  // blank rows are skipped silently
  assert.deepEqual(run({ items: [{ food: food("sugar"), grams: null }, { food: food("sugar"), grams: 10 }] }).errors, []);
  assert.equal(run({ items: [] }).per100, undefined);
});

test("fmt rounds half-up and avoids negative zero", () => {
  assert.equal(N.fmt(1.005, 2), "1.01");
  assert.equal(N.fmt(2.5, 0), "3");
  assert.equal(N.fmt(0.04, 1), "0.0");
  assert.equal(N.fmt(-0.0001, 1), "0.0");
  assert.equal(N.fmt(NaN, 1), "—");
});

test("panel rows and CSV export", () => {
  const r = run({ items: [{ food: food("sugar"), grams: 100 }], serveSize: 10, rda: N.RDA_PRESETS.usdv.ref });
  const rows = N.panelRows(r);
  assert.deepEqual(rows.map((x) => x.key), ["energy", "protein", "carb", "sugars", "addedSugars", "fibre", "fat", "satFat", "transFat", "cholesterol", "sodium"]);
  assert.equal(rows[0].per100, "400");
  assert.equal(rows[0].perServe, "40");
  assert.equal(rows[0].rda, "2%");
  assert.equal(rows[2].rda, "4%"); // 10.0 g of 275 g = 3.6%
  assert.equal(rows[3].rda, ""); // total sugars has no DV
  const csv = N.panelCsv(r, 10).trim().split("\n");
  assert.equal(csv[0], "Nutrient,Unit,Per 100 g,Per serve (10 g),% RDA per serve");
  assert.equal(csv[1], "Energy,kcal,400,40,2%");
  assert.equal(csv[2], "Energy,kJ,1674,167,");
  assert.equal(csv.length, 13);
  assert.match(csv.find((l) => l.startsWith("of which trans fat")), /not calculated/);
});

test("Philippines PDRI 2015 preset (FDA Circular 2023-009)", () => {
  const p = N.RDA_PRESETS.ph_pdri2015;
  assert.equal(p.ref.energy, 2530);
  assert.equal(p.ref.protein, 71);
  assert.equal(p.ref.fibre, 25);
  assert.equal(p.ref.sodium, 2000); // WHO 2012 limit, not the 500 mg in the annex table
  for (const k of ["fat", "satFat", "transFat", "cholesterol", "carb", "sugars", "addedSugars"]) assert.equal(p.ref[k], null, k);
  assert.equal(p.basedOn, "Based on PDRI 2015 (male, 19–29 years)");
  // the auditor's example: protein 10 g per serve = 14%
  const prot = { name: "p", protein: 100, carb: 0, sugars: 0, addedSugars: 0, fat: 0, satFat: 0, sodium: 0 };
  const r = run({ items: [{ food: prot, grams: 100 }], serveSize: 10, rda: p.ref });
  assert.equal(N.panelRows(r).find((x) => x.key === "protein").rda, "14%");
  assert.equal(N.panelRows(r).find((x) => x.key === "satFat").rda, "");
  const csv = N.panelCsv(r, 10, "ph_pdri2015", p.ref).trim().split("\n");
  assert.match(csv[0], /% REI\/RNI per serve/);
  assert.equal(csv[csv.length - 1], '"Based on PDRI 2015 (male, 19–29 years)",,,,');
  assert.doesNotMatch(N.RDA_PRESETS.codex.label, /use for PH/);
});

test("edited PDRI values never print the preset's age group (review 29 Dec 2026)", () => {
  const p = N.RDA_PRESETS.ph_pdri2015;
  assert.equal(N.basedOnLine("ph_pdri2015", Object.assign({}, p.ref)), "Based on PDRI 2015 (male, 19–29 years)");
  // a maker following the hint enters the 6-9 y values: percentages change, so the group must not stay "male, 19-29"
  const child = Object.assign({}, p.ref, { energy: 1600, protein: 30, fibre: 14 });
  assert.match(N.basedOnLine("ph_pdri2015", child), /^Based on PDRI 2015 \(age and sex group: _+\)$/);
  const prot = { name: "p", protein: 100, carb: 0, sugars: 0, addedSugars: 0, fat: 0, satFat: 0, sodium: 0 };
  const r = run({ items: [{ food: prot, grams: 100 }], serveSize: 10, rda: child });
  assert.equal(N.panelRows(r).find((x) => x.key === "protein").rda, "33%");
  const csv = N.panelCsv(r, 10, "ph_pdri2015", child).trim().split("\n");
  assert.doesNotMatch(csv[csv.length - 1], /19–29/);
  assert.equal(N.basedOnLine("ph_pdri2015", undefined).indexOf("19–29"), -1);
  assert.equal(N.basedOnLine("fssai", child), "");
});

test("trans fat, cholesterol and fibre: calculated only when every ingredient used carries them", () => {
  const a = { name: "A", protein: 0, carb: 50, sugars: 0, addedSugars: 0, fat: 20, satFat: 5, sodium: 0, transFat: 1, cholesterol: 30, fibre: 10 };
  const b = { name: "B", protein: 0, carb: 50, sugars: 0, addedSugars: 0, fat: 20, satFat: 5, sodium: 0, transFat: 0, cholesterol: 0, fibre: 2 };
  const both = run({ items: [{ food: a, grams: 50 }, { food: b, grams: 50 }] });
  near(both.per100.transFat, 0.5);
  near(both.per100.cholesterol, 15);
  near(both.per100.fibre, 6);
  // B with no figures (as saved before these fields existed): unknown, not zero
  const old = { name: "B old", protein: 0, carb: 50, sugars: 0, addedSugars: 0, fat: 20, satFat: 5, sodium: 0 };
  const part = run({ items: [{ food: a, grams: 50 }, { food: old, grams: 50 }] });
  assert.deepEqual(part.errors, []);
  assert.equal(part.per100.transFat, null);
  assert.deepEqual(part.missing.transFat, ["B old"]);
  assert.equal(N.panelRows(part).find((x) => x.key === "fibre").per100, "not calculated");
  // a zero-gram row does not count as missing
  assert.notEqual(run({ items: [{ food: a, grams: 50 }, { food: old, grams: 0 }] }).per100.transFat, null);
  assert.match(N.validateFood({ ...a, transFat: 21 })[0], /Trans fat cannot exceed/);
  assert.match(N.validateFood({ ...a, fibre: 60 })[0], /fibre cannot exceed/);
  assert.match(N.validateFood({ ...a, cholesterol: -1 })[0], /cholesterol must be blank/);
  assert.deepEqual(N.validateFood(old), []);
});

test("each market's required rows are named on the panel", () => {
  const fatty = [{ food: food("ghee"), grams: 10 }, { food: food("maida"), grams: 90 }];
  const ind = run({ items: fatty, market: "IN" });
  assert.ok(ind.warnings.some((w) => /India: total fat is above 0.5%, so trans fat must be declared/.test(w)));
  assert.ok(ind.warnings.some((w) => /India: if the product contains animal fat, cholesterol/.test(w)));
  // fat at or under 0.5 g per 100 g: no trans fat duty
  const lean = run({ items: [{ food: food("sugar"), grams: 100 }], market: "IN" });
  assert.ok(!lean.warnings.some((w) => /India/.test(w)));
  const ph = run({ items: [{ food: food("sugar"), grams: 100 }], market: "PH" });
  for (const n of ["trans fat", "cholesterol", "dietary fibre"]) assert.ok(ph.warnings.some((w) => w.includes("Philippines: " + n + " is a required row")), n);
});

test("saved settings: Codex choice and blank reference fields are named, not changed", () => {
  assert.deepEqual(N.savedRdaNotes("codex", { energy: "2000", protein: "50", satFat: "20", sodium: "2000" }), { codexForPh: true, blank: [] });
  const oldIndia = { energy: "2000", protein: "", carb: "", addedSugars: "50", fat: "67", satFat: "22", sodium: "2000" };
  assert.deepEqual(N.savedRdaNotes("fssai", oldIndia).blank, ["transFat"]);
  assert.deepEqual(N.savedRdaNotes("fssai", { ...oldIndia, transFat: "" }).blank, []); // the owner blanked it
});
