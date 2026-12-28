# Nutrition panel builder for packaged food

Enter a recipe by weight and get a **nutrition information panel** — energy, protein,
carbohydrate, total and added sugars, dietary fibre, total, saturated and trans fat,
cholesterol and sodium, **per 100 g (or 100 ml), per serve and as % RDA (India) or %REI/RNI
(Philippines)** — calculated in your browser from a bundled ingredient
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
6. **Per serve and % RDA / %REI/RNI** — per 100 scaled to your serving size; % = per-serve amount ÷ the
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
| FSS (Labelling and Display) Regulations 2020, reg. 5(3)(b) — FSSAI compendium of 4 Dec 2026: <https://www.fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf> (checked 22 Dec 2026) | "India — FSSAI RDA" preset: 2,000 kcal, total fat 67 g, saturated fat 22 g, trans fat 2 g, added sugar 50 g, sodium 2,000 mg. The panel names trans fat (required when total fat is above 0.5%) and cholesterol (when the food has animal fat and total fat is above 0.5%) when it cannot calculate them. Every value is editable. |
| PH FDA Circular 2023-009 (September 2023), adopting PDRI 2015: <https://www.fda.gov.ph/?p=76391>, annex <https://www.fda.gov.ph/wp-content/uploads/2023/09/Annex-A.pdf> (checked 22 Dec 2026) | "Philippines — PDRI 2015" preset, general population (male 19–29): energy 2,530 kcal, protein 71 g, dietary fibre 25 g, sodium 2,000 mg (WHO 2012 limit, as the circular directs); no % for fats, cholesterol, carbohydrate or sugars. Prints "Based on PDRI 2015 (male, 19–29 years)" on the panel and CSV while the values are the preset's own; once any is edited (for example to a child's values) the line leaves the age and sex group blank for you to fill in. Header %REI/RNI. Until 29 Dec 2026 this tool pointed PH users at the Codex preset; a saved Codex choice is named with a one-click switch. |
| PH FDA AO 2014-0030, VI.A.11: <https://www.fda.gov.ph/administrative-order-no-2014-0030/> (checked 22 Dec 2026) | The PH panel's required rows: trans fat, cholesterol and dietary fibre are named on the panel when not calculated. |
| Codex nutrient reference values | "Codex NRV style" preset, kept for comparison; not for Philippine labels. |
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
  saturated fat, sodium. **Trans fat, cholesterol and dietary fibre** are calculated only when
  every ingredient used carries the figure (enter them under My ingredients; the bundled table
  carries none), and otherwise read "not calculated" with the ingredients that lack them. Not
  covered: vitamins and minerals — add them from a lab report if your label needs them.
- **Exemptions** (small packs, bottled water, foods of insignificant nutritional value and
  others) are not modelled; check whether your product needs a panel at all.
- **Cooking loss is treated as water only.** Oil absorbed in frying must be entered as an
  ingredient; nutrient losses (e.g. vitamin degradation) are not modelled.
- **Carbohydrate** follows the source table (USDA rows are "by difference", which includes fibre).
- **No regulatory rounding or tolerances.** Values are displayed to whole kcal/mg and 0.1 g.
  Apply the current rounding and zero-declaration rules yourself.
- **Reference intakes** in every preset are starting values labelled "check current rules";
  confirm each against current FSSAI or PH FDA rules. For Philippine food meant for children,
  enter that age group's PDRI 2015 values; the preset is the general population only.
  The PH transition rule (products whose registration expires within two years of the circular
  switch at renewal, with up to six months to use up old labels) is not modelled.
- Label layout, front-of-pack indicators and allergen declarations are out of scope.

MIT licensed.
