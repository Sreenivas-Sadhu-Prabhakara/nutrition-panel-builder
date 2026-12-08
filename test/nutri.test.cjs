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
  assert.deepEqual(rows.map((x) => x.key), ["energy", "protein", "carb", "sugars", "addedSugars", "fat", "satFat", "sodium"]);
  assert.equal(rows[0].per100, "400");
  assert.equal(rows[0].perServe, "40");
  assert.equal(rows[0].rda, "2%");
  assert.equal(rows[2].rda, "4%"); // 10.0 g of 275 g = 3.6%
  assert.equal(rows[3].rda, ""); // total sugars has no DV
  const csv = N.panelCsv(r, 10).trim().split("\n");
  assert.equal(csv[0], "Nutrient,Unit,Per 100 g,Per serve (10 g),% RDA per serve");
  assert.equal(csv[1], "Energy,kcal,400,40,2%");
  assert.equal(csv[2], "Energy,kJ,1674,167,");
  assert.equal(csv.length, 10);
});
