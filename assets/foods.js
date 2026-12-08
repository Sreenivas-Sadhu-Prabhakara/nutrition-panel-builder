/* Nutrition panel builder — bundled starter ingredient table, values per 100 g edible portion.
   Starter values, rounded. "USDA" rows are transcribed from USDA FoodData Central (SR Legacy)
   entries for the named food; "typical" rows are typical published values for regional items.
   Verify every value you put on a label against IFCT 2017 (India), the Philippine Food
   Composition Tables (FNRI), USDA FDC, a supplier specification or a lab report.
   Loaded as a browser global (window.Foods) and as a CommonJS module for node --test. */
(function (root) {
  "use strict";

  // id, name, group, src, protein g, carbohydrate g, total sugars g, added sugars g, fat g, saturated fat g, sodium mg
  var ROWS = [
    ["atta", "Wheat flour, whole (atta)", "Grains & flours", "typical", 12.1, 69.4, 0.4, 0, 1.7, 0.3, 2],
    ["maida", "Wheat flour, refined (maida / all-purpose)", "Grains & flours", "USDA", 10.3, 76.3, 0.3, 0, 1.0, 0.2, 2],
    ["semolina", "Semolina (rava / sooji)", "Grains & flours", "USDA", 12.7, 72.8, 0, 0, 1.1, 0.2, 1],
    ["rice", "Rice, white, raw", "Grains & flours", "USDA", 7.1, 80.0, 0.1, 0, 0.7, 0.2, 5],
    ["riceflour", "Rice flour, white", "Grains & flours", "USDA", 6.0, 80.1, 0.1, 0, 1.4, 0.4, 0],
    ["glutinous", "Glutinous rice (malagkit), raw", "Grains & flours", "USDA", 6.8, 81.7, 0, 0, 0.6, 0.2, 7],
    ["oats", "Oats, rolled", "Grains & flours", "USDA", 13.2, 67.7, 1.0, 0, 6.5, 1.1, 6],
    ["besan", "Chickpea flour (besan)", "Grains & flours", "USDA", 22.4, 57.8, 10.9, 0, 6.7, 0.7, 64],
    ["ragi", "Finger millet flour (ragi)", "Grains & flours", "typical", 7.2, 66.8, 0.6, 0, 1.9, 0.4, 3],
    ["cornstarch", "Corn starch / cornflour", "Grains & flours", "USDA", 0.3, 91.3, 0, 0, 0.1, 0, 9],
    ["tapioca", "Tapioca pearls / starch, dry", "Grains & flours", "USDA", 0.2, 88.7, 3.4, 0, 0, 0, 1],

    ["sugar", "Sugar, white", "Sweeteners", "USDA", 0, 100.0, 99.8, 99.8, 0, 0, 1],
    ["brownsugar", "Sugar, brown / muscovado", "Sweeteners", "USDA", 0.1, 98.1, 97.0, 97.0, 0, 0, 28],
    ["jaggery", "Jaggery (gur), cane", "Sweeteners", "typical", 0.4, 95.0, 85.0, 85.0, 0.1, 0, 30],
    ["honey", "Honey", "Sweeteners", "USDA", 0.3, 82.4, 82.1, 82.1, 0, 0, 4],
    ["condensed", "Milk, condensed, sweetened", "Sweeteners", "USDA", 7.9, 54.4, 54.4, 43.0, 8.7, 5.5, 127],

    ["ghee", "Ghee / butter oil", "Fats & oils", "USDA", 0.3, 0, 0, 0, 99.5, 61.9, 2],
    ["butter", "Butter, salted", "Fats & oils", "USDA", 0.9, 0.1, 0.1, 0, 81.1, 51.4, 643],
    ["butterunsalted", "Butter, unsalted", "Fats & oils", "USDA", 0.9, 0.1, 0.1, 0, 81.1, 51.4, 11],
    ["sunflower", "Sunflower oil", "Fats & oils", "USDA", 0, 0, 0, 0, 100, 10.3, 0],
    ["groundnutoil", "Groundnut (peanut) oil", "Fats & oils", "USDA", 0, 0, 0, 0, 100, 16.9, 0],
    ["palmoil", "Palm oil / palmolein", "Fats & oils", "USDA", 0, 0, 0, 0, 100, 49.3, 0],
    ["coconutoil", "Coconut oil", "Fats & oils", "USDA", 0, 0, 0, 0, 99.1, 82.5, 0],
    ["mustardoil", "Mustard oil", "Fats & oils", "USDA", 0, 0, 0, 0, 100, 11.6, 0],

    ["milk", "Milk, whole (3.25% fat)", "Dairy & eggs", "USDA", 3.2, 4.8, 4.8, 0, 3.3, 1.9, 43],
    ["milkpowder", "Milk powder, whole", "Dairy & eggs", "USDA", 26.3, 38.4, 38.4, 0, 26.7, 16.7, 371],
    ["smp", "Milk powder, skimmed", "Dairy & eggs", "USDA", 36.2, 52.0, 52.0, 0, 0.8, 0.5, 535],
    ["curd", "Curd / yoghurt, plain, whole milk", "Dairy & eggs", "USDA", 3.5, 4.7, 4.7, 0, 3.3, 2.1, 46],
    ["cheddar", "Cheese, cheddar", "Dairy & eggs", "USDA", 24.9, 1.3, 0.5, 0, 33.1, 21.1, 621],
    ["cream", "Cream, heavy", "Dairy & eggs", "USDA", 2.8, 2.7, 2.7, 0, 36.1, 23.0, 27],
    ["egg", "Egg, whole, raw", "Dairy & eggs", "USDA", 12.6, 0.7, 0.4, 0, 9.5, 3.1, 142],

    ["peanut", "Peanuts (groundnut), raw", "Nuts, seeds & pulses", "USDA", 25.8, 16.1, 4.7, 0, 49.2, 6.3, 18],
    ["cashew", "Cashew nuts, raw", "Nuts, seeds & pulses", "USDA", 18.2, 30.2, 5.9, 0, 43.9, 7.8, 12],
    ["almond", "Almonds", "Nuts, seeds & pulses", "USDA", 21.2, 21.6, 4.4, 0, 49.9, 3.8, 1],
    ["sesame", "Sesame seeds (til)", "Nuts, seeds & pulses", "USDA", 17.7, 23.4, 0.3, 0, 49.7, 7.0, 11],
    ["desiccated", "Coconut, desiccated, unsweetened", "Nuts, seeds & pulses", "USDA", 6.9, 23.7, 7.4, 0, 64.5, 57.2, 37],
    ["coconutmilk", "Coconut milk, fresh pressed (gata)", "Nuts, seeds & pulses", "USDA", 2.3, 5.5, 3.3, 0, 23.8, 21.1, 15],
    ["mung", "Mung beans / moong, dry", "Nuts, seeds & pulses", "USDA", 23.9, 62.6, 6.6, 0, 1.2, 0.3, 15],
    ["chickpea", "Chickpeas (chana), dry", "Nuts, seeds & pulses", "USDA", 20.5, 63.0, 10.7, 0, 6.0, 0.6, 24],
    ["urad", "Black gram (urad), dry", "Nuts, seeds & pulses", "USDA", 25.2, 59.0, 0, 0, 1.6, 0.1, 38],

    ["onion", "Onion, raw", "Vegetables & fruit", "USDA", 1.1, 9.3, 4.2, 0, 0.1, 0, 4],
    ["tomato", "Tomato, raw", "Vegetables & fruit", "USDA", 0.9, 3.9, 2.6, 0, 0.2, 0, 5],
    ["potato", "Potato, raw", "Vegetables & fruit", "USDA", 2.0, 17.5, 0.8, 0, 0.1, 0, 6],
    ["sweetpotato", "Sweet potato (kamote), raw", "Vegetables & fruit", "USDA", 1.6, 20.1, 4.2, 0, 0.1, 0, 55],
    ["cassava", "Cassava (kamoteng kahoy), raw", "Vegetables & fruit", "USDA", 1.4, 38.1, 1.7, 0, 0.3, 0.1, 14],
    ["yam", "Yam incl. ube, raw", "Vegetables & fruit", "USDA", 1.5, 27.9, 0.5, 0, 0.2, 0, 9],
    ["banana", "Banana, ripe", "Vegetables & fruit", "USDA", 1.1, 22.8, 12.2, 0, 0.3, 0.1, 1],
    ["plantain", "Plantain / saba banana, raw", "Vegetables & fruit", "USDA", 1.3, 31.9, 15.0, 0, 0.4, 0.1, 4],
    ["mango", "Mango, ripe", "Vegetables & fruit", "USDA", 0.8, 15.0, 13.7, 0, 0.4, 0.1, 1],
    ["lime", "Lime / calamansi juice", "Vegetables & fruit", "USDA", 0.4, 8.4, 1.7, 0, 0.1, 0, 2],
    ["ginger", "Ginger, fresh", "Vegetables & fruit", "USDA", 1.8, 17.8, 1.7, 0, 0.8, 0.2, 13],
    ["garlic", "Garlic, fresh", "Vegetables & fruit", "USDA", 6.4, 33.1, 1.0, 0, 0.5, 0.1, 17],

    ["chicken", "Chicken breast, skinless, raw", "Meat & fish", "USDA", 22.5, 0, 0, 0, 2.6, 0.6, 45],
    ["pork", "Pork, ground, raw", "Meat & fish", "USDA", 16.9, 0, 0, 0, 21.2, 7.9, 56],
    ["beef", "Beef, ground 80/20, raw", "Meat & fish", "USDA", 17.2, 0, 0, 0, 20.0, 7.6, 66],
    ["tilapia", "Tilapia, raw", "Meat & fish", "USDA", 20.1, 0, 0, 0, 1.7, 0.6, 52],

    ["salt", "Salt, table", "Seasonings & others", "USDA", 0, 0, 0, 0, 0, 0, 38758],
    ["soda", "Baking soda (sodium bicarbonate)", "Seasonings & others", "USDA", 0, 0, 0, 0, 0, 0, 27360],
    ["bakingpowder", "Baking powder, double-acting", "Seasonings & others", "USDA", 0, 27.7, 0, 0, 0, 0, 10600],
    ["yeast", "Yeast, active dry", "Seasonings & others", "USDA", 40.4, 41.2, 0, 0, 7.6, 1.0, 51],
    ["soysauce", "Soy sauce", "Seasonings & others", "USDA", 8.1, 4.9, 0.4, 0, 0.6, 0.1, 5493],
    ["fishsauce", "Fish sauce (patis)", "Seasonings & others", "USDA", 5.1, 3.6, 3.6, 0, 0, 0, 7851],
    ["vinegar", "Vinegar", "Seasonings & others", "USDA", 0, 0, 0, 0, 0, 0, 2],
    ["cocoa", "Cocoa powder, unsweetened", "Seasonings & others", "USDA", 19.6, 57.9, 1.8, 0, 13.7, 8.1, 21],
    ["chilli", "Red chilli powder (cayenne)", "Seasonings & others", "USDA", 12.0, 56.6, 10.3, 0, 17.3, 3.3, 30],
    ["turmeric", "Turmeric, ground", "Seasonings & others", "USDA", 9.7, 67.1, 3.2, 0, 3.3, 1.8, 27],
    ["cumin", "Cumin seed (jeera)", "Seasonings & others", "USDA", 17.8, 44.2, 2.3, 0, 22.3, 1.5, 168],
    ["water", "Water", "Seasonings & others", "USDA", 0, 0, 0, 0, 0, 0, 0]
  ];

  var KEYS = ["protein", "carb", "sugars", "addedSugars", "fat", "satFat", "sodium"];
  var FOODS = ROWS.map(function (r) {
    var f = { id: r[0], name: r[1], group: r[2], src: r[3] };
    KEYS.forEach(function (k, i) { f[k] = r[4 + i]; });
    return f;
  });

  var api = { FOODS: FOODS };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Foods = api;
})(typeof self !== "undefined" ? self : this);
