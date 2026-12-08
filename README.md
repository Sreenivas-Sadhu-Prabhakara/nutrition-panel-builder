# Nutrition panel builder for packaged food

Enter a recipe by weight and get a **nutrition information panel** — energy, protein,
carbohydrate, total and added sugars, total and saturated fat and sodium, **per 100 g (or
100 ml), per serve and as % RDA** — calculated in your browser from a bundled ingredient
composition table. Part of the **Open MSME** family of free tools for micro and small
businesses in **India and the Philippines**.

Live tool: <https://sreenivas-sadhu-prabhakara.github.io/nutrition-panel-builder/>

## What it does

1. **Recipe** — pick ingredients from the bundled table (about 70 common flours, sweeteners,
   fats, dairy, nuts, pulses, produce, meat and seasonings) or your own, and enter grams.
2. **Batch totals** — each nutrient is `per-100 g value × grams ÷ 100`, summed over the recipe.
3. **Cooking loss** — you weigh the finished batch; totals are divided by that finished weight,
   so values are per 100 g of product *as sold* (water lost in baking concentrates them; water
   absorbed in boiling dilutes them).
4. **Liquids** — per 100 ml = per 100 g × density (g/ml) of the finished drink.
5. **Energy** — from macronutrients with editable factors (default protein 4, carbohydrate 4,
   fat 9 kcal/g), also shown in kJ (× 4.184).
6. **Per serve and % RDA** — per 100 scaled to your serving size; % = per-serve amount ÷ the
   reference intake you set. Servings per pack from net quantity.
7. **Checks** — rejects impossible ingredient data (sugars above carbohydrate, saturated above
   total fat, more than 100 g of macros per 100 g) and warns on implausible finished weights.
8. **Output** — print / save as PDF (panel only), or download the panel as CSV. Salt
   equivalent (sodium × 2.5) is shown as a note.

**My ingredients** lets you add any ingredient with your own per-100 g values — from IFCT 2017,
the Philippine Food Composition Tables, a supplier specification or a lab report. The recipe
and your ingredients are saved in your browser's local storage; nothing leaves the device.

## Who it's for

Snack, bakery, beverage and ready-to-eat makers who need a nutrition panel draft for a new
SKU, or want to see how a recipe change moves sugar, fat or sodium, before paying for lab
testing.

## Rules and references it works with

| Reference | What the tool does with it |
|---|---|
| FSSAI nutrition labelling — Food Safety and Standards (Labelling and Display) Regulations, 2020 | Produces the nutrients a panel typically declares, per 100 g/ml and per serve with % RDA. "India — 2000 kcal basis" preset gives starting reference values; **check current rules** — every value is editable. |
| PH FDA nutrition facts labelling | Same panel, per 100 g/ml and per serve. The "Codex NRV style" preset is a starting point; **check current PH FDA rules** for the required reference values and format. |
| US FDA Daily Values, 21 CFR 101.9 | Optional preset (for export labels / comparison). |
| General energy conversion factors 4 / 4 / 9 kcal per g | Default energy calculation; editable. |
| USDA FoodData Central (SR Legacy) | Source of most bundled starter values. |
| IFCT 2017 (ICMR-NIN) · Philippine Food Composition Tables (DOST-FNRI) | Recommended references to verify against and to enter your own values from. |

## Install and run

Static page — no build step, no dependencies, no network calls.

```sh
python3 -m http.server 8137      # then open http://localhost:8137/
node --test                      # runs test/nutri.test.cjs against assets/nutri.js and assets/foods.js
```

Layout: `assets/nutri.js` (pure calculation), `assets/foods.js` (ingredient table),
`assets/app.js` (page wiring), `test/` (Node test runner).

## Scope and accuracy

- **Calculated, not analysed.** The panel is an estimate from composition data. Where your
  regulator requires laboratory analysis, or for claims ("low sugar", "high protein"), use a
  lab report.
- **Starter data, verify before printing.** Bundled values are rounded; rows marked USDA were
  transcribed from USDA FoodData Central entries and a few rows (atta, ragi, jaggery) are
  typical values. The table does **not** reproduce IFCT 2017 or the PH FCT — verify each
  ingredient you use against them or your supplier's data and add your own values.
- **Nutrients covered:** energy, protein, carbohydrate, total sugars, added sugars, total fat,
  saturated fat, sodium. Not covered: trans fat, cholesterol, dietary fibre, vitamins and
  minerals — add them from a lab report if your label needs them.
- **Cooking loss is treated as water only.** Oil absorbed in frying must be entered as an
  ingredient; nutrient losses (e.g. vitamin degradation) are not modelled.
- **Carbohydrate** follows the source table (USDA rows are "by difference", which includes fibre).
- **No regulatory rounding or tolerances.** Values are displayed to whole kcal/mg and 0.1 g.
  Apply the current rounding and zero-declaration rules yourself.
- **Reference intakes** in every preset are starting values labelled "check current rules";
  confirm each against current FSSAI or PH FDA rules.
- Label layout, front-of-pack indicators and allergen declarations are out of scope.

MIT licensed.
