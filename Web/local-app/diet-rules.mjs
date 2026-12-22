// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
// Endgame Fitness nutrition (from Portion Daily) — dietary rules, enforced as code. A food is checked against
// the user's presets (allergens, diets) and their own terms, on its name,
// brand, ingredient list and categories. A match keeps the food out of coach
// picks, plans and meal ideas. Since 2.9.0 (rule J30) it never blocks logging:
// the diary records what was eaten, and the entry carries a marker that says
// which rule it broke (engine/flags.js).
//
// LIMIT (shown to the user wherever a filter is on): a word filter lowers the
// chance of logging a food you avoid; it cannot see cross-contamination or an
// ingredient list that is missing or wrong. People with allergies must still
// read the label. `check().unverified` is true when an allergen preset is on
// and the food has no ingredient list to check.

/** Terms the user types themselves, by group. */
export const RULE_GROUPS = [
  { key: 'allergies', label: 'Allergies' },
  { key: 'histamine', label: 'High-histamine foods' },
  { key: 'notKosher', label: 'Not kosher' },
  { key: 'bannedOther', label: 'Other foods to avoid' },
];

const FISH = ['fish', 'salmon', 'tuna', 'cod', 'haddock', 'trout', 'tilapia', 'anchovy', 'anchovies', 'sardine', 'mackerel', 'herring', 'halibut', 'bass', 'pollock', 'catfish', 'snapper', 'swordfish', 'mahi', 'surimi', 'worcestershire', 'caviar', 'roe',
  'eel', 'flounder', 'sole', 'smelt', 'perch', 'grouper', 'monkfish', 'barramundi', 'branzino', 'bream', 'whiting', 'walleye', 'sturgeon', 'turbot', 'mullet', 'rockfish', 'whitefish', 'lingcod', 'lox', 'gravlax', 'bonito', 'dashi', 'kipper'];
const SHELLFISH = ['shellfish', 'shrimp', 'prawn', 'crab', 'lobster', 'crayfish', 'crawfish', 'langoustine', 'krill', 'clam', 'mussel', 'oyster', 'scallop', 'squid', 'calamari', 'octopus', 'cuttlefish', 'abalone', 'cockle', 'whelk', 'escargot', 'conch', 'snail', 'scampi', 'sea urchin', 'geoduck'];
const CHEESES = ['mozzarella', 'parmesan', 'parmigiano', 'parmigiana', 'cheddar', 'feta', 'ricotta', 'brie', 'camembert', 'gouda', 'provolone', 'gruyere', 'gorgonzola', 'roquefort', 'stilton', 'mascarpone', 'queso', 'cotija', 'halloumi', 'havarti', 'pecorino', 'manchego', 'burrata', 'edam', 'emmental', 'asiago', 'monterey jack', 'pepper jack', 'muenster', 'cheesecake', 'cheeseburger'];
const MORE_MEAT = ['bison', 'goat', 'rabbit', 'quail', 'pheasant', 'ostrich', 'emu', 'elk', 'moose', 'caribou', 'squab', 'bologna', 'frankfurter', 'wiener', 'liverwurst', 'pancetta', 'kielbasa', 'brisket', 'foie gras', 'liver', 'tripe', 'giblet', 'gizzard'];
const NOT_MEAT = ['goat milk', 'goat s milk', 'goat cheese', 'goat s cheese', 'cheese goat', 'milk goat', 'goat yogurt', 'quail egg'];
const BAKED = ['cake', 'cookie', 'muffin', 'brownie', 'pancake', 'waffle', 'crepe', 'doughnut', 'donut', 'scone', 'french toast'];
const NOT_BAKED = ['rice cake', 'corn cake', 'fish cake', 'pumpkin pie spice', 'pancake syrup'];
const NOT_WHEAT_FLOUR = ['buckwheat', 'rice flour', 'almond flour', 'coconut flour', 'oat flour', 'corn flour', 'chickpea flour', 'tapioca flour', 'potato flour', 'cassava flour', 'sorghum flour', 'lentil flour',
  'arrowroot flour', 'banana flour', 'tiger nut flour', 'quinoa flour', 'millet flour', 'teff flour', 'amaranth flour', 'flaxseed flour', 'flax flour', 'hemp flour', 'peanut flour', 'cashew flour', 'hazelnut flour', 'pea flour', 'soy flour', 'bean flour', 'masa flour', 'yuca flour', 'sweet potato flour', 'plantain flour', 'flour free', 'grain free flour'];
const FLOUR_DISHES = [...BAKED, 'pretzel', 'cracker', 'biscuit', 'crouton', 'panko', 'stuffing', 'lasagna', 'ravioli', 'tortellini', 'dumpling', 'gnocchi', 'wonton', 'egg roll', 'bun', 'dinner roll', 'toast', 'sandwich', 'hamburger', 'cheeseburger', 'burrito', 'quesadilla', 'quiche', 'pie', 'pastry', 'danish',
  'soy sauce', 'teriyaki', 'hoisin', 'tempura', 'breaded', 'battered', 'lo mein', 'chow mein', 'corn dog', 'chicken nugget', 'fish stick', 'naan', 'roti', 'chapati', 'matzo', 'challah', 'baguette', 'ciabatta', 'sourdough', 'stroganoff', 'calzone', 'baklava', 'twix', 'kit kat'];
const NOT_FLOUR = [...NOT_BAKED, 'rice cracker', 'shepherd s pie', 'cottage pie'];

/**
 * Ready-made term lists. `usually` holds dishes normally made with the allergen though their name does not say so ("alfredo",
 * "Snickers"). They count only when there is no ingredient list to read, and not when the name says it is free of it (`free`). `except` holds phrases that contain a term but are
 * not that food ("peanut butter" is not dairy butter). `passIf` holds words
 * that, when the food says them of itself ("vegan meatballs"), satisfy a diet
 * preset outright; presets it `includes` inherit that. Allergen presets used
 * on their own have no passIf: a label claim is not checked against them.
 */
const GF_OATS = ['oat flour', 'rolled oats', 'steel cut oats', 'instant oats', 'oat bran', 'oats dry', 'oats', 'oat', 'oatmeal', 'porridge', 'granola', 'muesli'].flatMap(x => [`gluten free ${x}`, `${x} gluten free`]);
export const PRESETS = [
  { id: 'milk', kind: 'allergen', label: 'Milk', terms: ['milk', 'cream', 'butter', 'buttermilk', 'cheese', 'whey', 'casein', 'caseinate', 'lactose', 'lactalbumin', 'yogurt', 'yoghurt', 'ghee', 'curd', 'custard', 'kefir', 'paneer', 'dairy', 'milkfat', 'half and half', ...CHEESES, 'skyr', 'quark', 'gelato', 'milkshake', 'dulce de leche'], free: ['dairy free', 'milk free', 'nondairy', 'non dairy', 'vegan', 'plant based', 'oat milk', 'almond milk', 'soy milk', 'soya milk', 'coconut milk', 'rice milk', 'cashew milk'],
    usually: [...BAKED, 'alfredo', 'pizza', 'lasagna', 'quiche', 'ranch', 'caesar', 'pesto', 'latte', 'cappuccino', 'mocha', 'pudding', 'caramel', 'toffee', 'fudge', 'snickers', 'reese', 'twix', 'kit kat', 'milky way', 'butterfinger', 'hershey', 'nutella', 'm m', 'brioche', 'croissant', 'biscuit', 'mashed potato', 'stroganoff', 'tikka masala', 'korma', 'tiramisu', 'tzatziki', 'bechamel', 'enchilada', 'quesadilla', 'nacho', 'calzone', 'cannoli', 'souffle', 'chowder'],
    except: [...NOT_BAKED, 'almond milk', 'oat milk', 'soy milk', 'soya milk', 'coconut milk', 'rice milk', 'cashew milk', 'hemp milk', 'pea milk', 'macadamia milk', 'hazelnut milk', 'coconut cream', 'peanut butter', 'almond butter', 'cashew butter', 'nut butter', 'seed butter', 'sunflower butter', 'cocoa butter', 'shea butter', 'apple butter', 'cream of tartar', 'cream of wheat', 'ice cream salt', 'bean curd', 'lemon curd', 'milk thistle'] },
  { id: 'egg', kind: 'allergen', label: 'Eggs', terms: ['egg', 'eggnog', 'albumin', 'albumen', 'mayonnaise', 'mayo', 'meringue', 'ovalbumin', 'lysozyme', 'omelet', 'omelette', 'frittata', 'quiche', 'aioli', 'hollandaise', 'custard'], free: ['egg free', 'eggless', 'vegan', 'plant based'],
    usually: [...BAKED, 'brioche', 'challah', 'carbonara', 'meatloaf', 'souffle', 'tiramisu', 'cheesecake', 'potato salad', 'macaroni salad', 'tuna salad', 'chicken salad', 'coleslaw', 'tartar sauce', 'caesar', 'ranch', 'pad thai', 'fried rice', 'tempura', 'crab cake', 'paella'], except: [...NOT_BAKED, 'egg free', 'eggplant'] },
  { id: 'peanut', kind: 'allergen', label: 'Peanuts', terms: ['peanut', 'groundnut', 'arachis'], free: ['peanut free', 'nut free'], usually: ['snickers', 'reese', 'butterfinger', 'baby ruth', 'payday', 'nutter butter', 'pad thai', 'satay'], except: [] },
  { id: 'treenut', kind: 'allergen', label: 'Tree nuts', terms: ['almond', 'walnut', 'cashew', 'pecan', 'pistachio', 'hazelnut', 'filbert', 'macadamia', 'brazil nut', 'pine nut', 'praline', 'marzipan', 'nougat', 'gianduja', 'tree nut', 'nut', 'nutella', 'ferrero rocher'], free: ['nut free'], usually: ['pesto', 'baklava', 'granola', 'trail mix', 'biscotti', 'amaretti'],
    except: ['nutmeg', 'coconut', 'water chestnut', 'butternut', 'doughnut', 'donut', 'peanut', 'nut free', 'tiger nut'] },
  { id: 'soy', kind: 'allergen', label: 'Soy', terms: ['soy', 'soya', 'soybean', 'edamame', 'tofu', 'tempeh', 'miso', 'tamari', 'natto', 'hoisin', 'textured vegetable protein'], free: ['soy free'], usually: ['teriyaki', 'lo mein', 'chow mein', 'kung pao', 'general tso'], except: [] },
  { id: 'wheat', kind: 'allergen', label: 'Wheat', terms: ['wheat', 'flour', 'semolina', 'durum', 'spelt', 'farro', 'kamut', 'einkorn', 'bulgur', 'couscous', 'seitan', 'breadcrumb', 'graham', 'bread', 'bagel', 'pizza', 'pasta', 'spaghetti', 'macaroni', 'penne', 'fettuccine', 'linguine', 'noodle', 'ramen', 'udon', 'pita', 'croissant', 'brioche', 'focaccia'],
    free: ['wheat free', 'gluten free'], usually: FLOUR_DISHES, except: [...NOT_WHEAT_FLOUR, ...NOT_FLOUR] },
  { id: 'fish', kind: 'allergen', label: 'Fish', terms: FISH, usually: ['caesar', 'paella', 'bouillabaisse', 'cioppino', 'sushi', 'ceviche', 'kimchi'], except: ['shellfish', 'crayfish', 'cuttlefish', 'fish free'] },
  { id: 'shellfish', kind: 'allergen', label: 'Shellfish', terms: SHELLFISH, usually: ['paella', 'gumbo', 'jambalaya', 'bouillabaisse', 'cioppino', 'etouffee', 'ceviche', 'seafood', 'sushi'], except: ['oyster mushroom', 'crab apple'] },
  { id: 'sesame', kind: 'allergen', label: 'Sesame', terms: ['sesame', 'tahini', 'benne', 'gomasio', 'hummus', 'halva'], usually: ['falafel', 'baba ghanoush', 'everything bagel'], except: [] },
  // Ordinary oats are grown and milled alongside wheat, so only oats sold as gluten free pass.
  { id: 'gluten', kind: 'allergen', label: 'Gluten', terms: ['oat', 'oats', 'oatmeal', 'porridge', 'granola', 'muesli', 'gluten', 'wheat', 'flour', 'barley', 'rye', 'malt', 'triticale', 'spelt', 'farro', 'kamut', 'einkorn', 'semolina', 'durum', 'bulgur', 'couscous', 'seitan', 'breadcrumb', 'graham', 'brewer s yeast', 'bread', 'bagel', 'pizza', 'pasta', 'spaghetti', 'macaroni', 'penne', 'fettuccine', 'linguine', 'noodle', 'ramen', 'udon', 'beer', 'ale', 'lager', 'stout', 'pita', 'croissant', 'brioche', 'focaccia'],
    free: ['gluten free'], usually: FLOUR_DISHES, except: [...NOT_WHEAT_FLOUR.filter(f => f !== 'oat flour'), ...GF_OATS, ...NOT_FLOUR, 'gluten free bread', 'gluten free bagel', 'gluten free pizza', 'gluten free pasta', 'gluten free beer', 'gluten free', 'maltodextrin', 'maltitol', 'maltose', 'nonalcoholic beer', 'non alcoholic beer', 'alcohol free beer'] },
  { id: 'celery', kind: 'allergen', label: 'Celery', terms: ['celery', 'celeriac'], except: [] },
  { id: 'mustard', kind: 'allergen', label: 'Mustard', terms: ['mustard'], except: [] },
  { id: 'lupin', kind: 'allergen', label: 'Lupin', terms: ['lupin', 'lupine'], except: [] },
  { id: 'sulphites', kind: 'allergen', label: 'Sulfites', terms: ['sulphite', 'sulfite', 'sulphur dioxide', 'sulfur dioxide', 'metabisulphite', 'metabisulfite'], except: [] },

  { id: 'vegetarian', kind: 'diet', label: 'Vegetarian', passIf: ['vegetarian', 'vegan', 'plant based', 'meatless', 'meat free', 'veggie'], terms: ['beef', 'pork', 'chicken', 'turkey', 'lamb', 'mutton', 'veal', 'venison', 'duck', 'goose', 'bacon', 'ham', 'hamburger', 'cheeseburger', 'hot dog', 'meatball', 'pastrami', 'bratwurst', 'poultry', 'sausage', 'salami', 'pepperoni', 'prosciutto', 'chorizo', 'meat', 'steak', 'jerky', 'gelatin', 'gelatine', 'lard', 'tallow', 'suet', 'rennet', ...MORE_MEAT, ...FISH, ...SHELLFISH, 'bone broth', 'chicken broth', 'beef broth'],
    except: ['meat free', 'meatless', 'plant based meat', 'vegan', 'vegetarian', 'oyster mushroom', 'beefsteak tomato', 'coconut meat', 'ham free', 'chicken of the woods', 'duck sauce', 'crab apple', ...NOT_MEAT] },
  { id: 'vegan', kind: 'diet', label: 'Vegan', passIf: ['vegan', 'plant based'], includes: ['vegetarian', 'milk', 'egg'], terms: ['honey', 'beeswax', 'shellac', 'carmine', 'cochineal', 'isinglass', 'collagen', 'royal jelly'], except: ['honeydew'] },
  { id: 'pescatarian', kind: 'diet', label: 'Pescatarian', passIf: ['vegetarian', 'vegan', 'plant based', 'meatless', 'meat free', 'veggie'], terms: ['beef', 'pork', 'chicken', 'turkey', 'lamb', 'mutton', 'veal', 'venison', 'duck', 'goose', 'bacon', 'ham', 'hamburger', 'cheeseburger', 'hot dog', 'meatball', 'pastrami', 'bratwurst', 'poultry', 'sausage', 'salami', 'pepperoni', 'prosciutto', 'chorizo', 'steak', 'jerky', 'lard', 'tallow', 'suet', ...MORE_MEAT, 'chicken broth', 'beef broth'],
    except: ['meat free', 'meatless', 'vegan', 'vegetarian', 'beefsteak tomato', 'tuna steak', 'salmon steak', 'swordfish steak', 'duck sauce', 'chicken of the woods', 'cod liver', ...NOT_MEAT] },
  { id: 'halal', kind: 'faith', label: 'Halal-style (no pork, no alcohol)', passIf: ['halal'], terms: ['pork', 'bacon', 'ham', 'lard', 'prosciutto', 'pancetta', 'pepperoni', 'chorizo', 'salami', 'gelatin', 'gelatine', 'wine', 'beer', 'rum', 'vodka', 'whiskey', 'whisky', 'brandy', 'liqueur', 'bourbon', 'sake', 'mirin', 'alcohol'],
    except: ['alcohol free', 'non alcoholic', 'turkey bacon', 'beef bacon', 'turkey ham', 'halal', 'wine vinegar', 'root beer', 'ginger beer', 'sugar alcohol'] },
  { id: 'kosher', kind: 'faith', label: 'Kosher-style (no pork, no shellfish)', passIf: ['kosher'], includes: ['shellfish'], terms: ['pork', 'bacon', 'ham', 'lard', 'prosciutto', 'pancetta', 'pepperoni', 'chorizo', 'salami', 'rabbit', 'catfish', 'eel', 'shark', 'swordfish', 'sturgeon', 'gelatin', 'gelatine'],
    except: ['turkey bacon', 'beef bacon', 'turkey ham', 'kosher gelatin', 'kosher'] },
  { id: 'lowHistamine', kind: 'medical', label: 'Lower-histamine', terms: ['aged cheese', 'parmesan', 'cheddar', 'gouda', 'blue cheese', 'camembert', 'brie', 'sauerkraut', 'kimchi', 'kombucha', 'vinegar', 'soy sauce', 'fish sauce', 'miso', 'tempeh', 'wine', 'beer', 'champagne', 'salami', 'pepperoni', 'prosciutto', 'cured', 'smoked', 'canned tuna', 'anchovy', 'anchovies', 'sardine', 'mackerel', 'herring', 'spinach', 'eggplant', 'avocado', 'tomato', 'ketchup', 'pickle', 'pickled', 'fermented', 'yeast extract', 'bone broth'], except: [] },
];

const PRESET_BY_ID = new Map(PRESETS.map((p) => [p.id, p]));

const presetTerms = (id) => { const p = PRESETS.find((x) => x.id === id); return p ? p.terms : []; };
const presetExcept = (id) => { const p = PRESETS.find((x) => x.id === id); return (p && p.except) || []; };
const usual = (...ids) => ({ usually: [...new Set(ids.flatMap((id) => PRESETS.find((x) => x.id === id).usually || []))], free: [...new Set(ids.flatMap((id) => PRESETS.find((x) => x.id === id).free || []))] });
/** Words people type for a group. */
const ALSO = { milk: 'dairy', lactose: 'dairy', egg: 'eggs', 'tree nut': 'tree nuts', nut: 'nuts', fishes: 'seafood', soya: 'soy', soybean: 'soy' };
const MEATS = ['beef', 'pork', 'lamb', 'mutton', 'veal', 'venison', 'bison', 'goat', 'steak', 'hamburger', 'bacon', 'ham', 'sausage', 'salami', 'pepperoni'];

/**
 * Rule groups a person can pick by one name in the food-rule box ("dairy",
 * "fried foods"). Each stands for a list of words, with phrases that contain a
 * word but are not that food (`except`). Picking a group is the same as
 * picking every word in it.
 */
export const CATEGORIES = {
  dairy: { terms: presetTerms('milk'), except: presetExcept('milk'), ...usual('milk') },
  eggs: { terms: presetTerms('egg'), except: presetExcept('egg'), ...usual('egg') },
  gluten: { terms: presetTerms('gluten'), except: presetExcept('gluten'), ...usual('gluten') },
  'tree nuts': { terms: presetTerms('treenut'), except: presetExcept('treenut'), ...usual('treenut') },
  nuts: { terms: [...presetTerms('treenut'), ...presetTerms('peanut')], except: presetExcept('treenut').filter((x) => x !== 'peanut'), ...usual('treenut', 'peanut') },
  seafood: { terms: [...presetTerms('fish'), ...presetTerms('shellfish')], except: ['oyster mushroom', 'crab apple', 'fish free'], ...usual('fish', 'shellfish') },
  shellfish: { terms: presetTerms('shellfish'), except: presetExcept('shellfish'), ...usual('shellfish') },
  'red meat': { terms: MEATS, except: ['beefsteak tomato', 'turkey bacon', 'turkey ham', 'chicken sausage', 'turkey sausage', 'plant based', 'meatless', 'vegan'] },
  meat: { terms: presetTerms('vegetarian'), except: presetExcept('vegetarian') },
  poultry: { terms: ['chicken', 'turkey', 'duck', 'goose', 'quail', 'poultry', 'cornish game hen'], except: ['chicken of the woods', 'duck sauce'] },
  'processed meat': { terms: ['bacon', 'ham', 'salami', 'pepperoni', 'hot dog', 'frankfurter', 'bologna', 'sausage', 'jerky', 'pastrami', 'corned beef', 'prosciutto', 'chorizo', 'luncheon meat', 'deli meat', 'spam'], except: [] },
  'fried foods': { terms: ['fried', 'fries', 'deep fried', 'tempura', 'fritter', 'hush puppies', 'onion rings', 'chicken nuggets', 'potato chips', 'doughnut', 'donut'], except: ['stir fried', 'oven fried', 'air fried', 'unfried', 'not fried'] },
  alcohol: { terms: ['alcohol', 'alcoholic', 'beer', 'wine', 'vodka', 'whiskey', 'whisky', 'rum', 'gin', 'tequila', 'brandy', 'liqueur', 'bourbon', 'sake', 'cider', 'champagne', 'margarita', 'cocktail'], except: ['alcohol free', 'non alcoholic', 'wine vinegar', 'root beer', 'ginger beer', 'sugar alcohol', 'apple cider vinegar', 'cider vinegar'] },
  'added sugar': { terms: ['candy', 'candies', 'soda', 'soft drink', 'cola', 'cake', 'cookie', 'pastry', 'doughnut', 'donut', 'syrup', 'frosting', 'icing', 'chocolate bar', 'ice cream', 'sweetened', 'sugar', 'honey', 'jam', 'jelly'], except: ['sugar free', 'no sugar added', 'unsweetened', 'sugar snap', 'jelly fish'] },
  caffeine: { terms: ['coffee', 'espresso', 'energy drink', 'cola', 'black tea', 'green tea', 'matcha', 'caffeine', 'yerba mate'], except: ['decaf', 'decaffeinated', 'caffeine free'] },
  'spicy foods': { terms: ['chili', 'chile', 'jalapeno', 'habanero', 'cayenne', 'hot sauce', 'sriracha', 'buffalo', 'chipotle', 'spicy', 'wasabi'], except: ['chili free', 'mild'] },
  'artificial sweeteners': { terms: ['aspartame', 'sucralose', 'saccharin', 'acesulfame', 'neotame', 'advantame'], except: [] },
  soy: { terms: presetTerms('soy'), except: presetExcept('soy'), ...usual('soy') },
  pork: { terms: ['pork', 'bacon', 'ham', 'lard', 'prosciutto', 'pancetta', 'pepperoni', 'chorizo', 'salami'], except: ['turkey bacon', 'beef bacon', 'turkey ham'] },
};
export const CATEGORY_NAMES = Object.keys(CATEGORIES);
export const DAY_LETTERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Suggestions for the food-rule box, from a fixed list only (groups first,
 * then words that start with what was typed, then words that contain a word
 * starting with it). `words` is RULE_WORDS from data/rule-words.js.
 */
export function suggestRuleWords(typed, words, limit = 6) {
  const q = String(typed || '').toLowerCase().replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 2) return [];
  const starts = (w) => w.startsWith(q);
  const wordStarts = (w) => w.split(' ').some((x) => x.startsWith(q));
  const groups = CATEGORY_NAMES.filter((g) => starts(g) || wordStarts(g)).map((g) => ({ value: g, group: true }));
  const a = words.filter(starts).sort((x, y) => x.length - y.length || x.localeCompare(y));
  const b = words.filter((w) => !starts(w) && wordStarts(w)).sort((x, y) => x.length - y.length || x.localeCompare(y));
  return [...groups, ...[...a, ...b].map((value) => ({ value, group: false }))].slice(0, limit);
}

/** Is `value` something the rule box accepts (a group or a listed word)? */
export function isRuleWord(value, words) {
  const v = String(value || '').toLowerCase().trim();
  return CATEGORIES[v] !== undefined || words.includes(v);
}

/** Meal rules that apply on `dayKey` ('YYYY-MM-DD'); rules without days apply every day. */
export function activeMealRules(mealRules, dayKey) {
  if (!Array.isArray(mealRules)) return [];
  if (!dayKey) return mealRules.filter((r) => !Array.isArray(r.days) || r.days.length === 7);
  const [y, m, d] = String(dayKey).split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return mealRules.filter((r) => !Array.isArray(r.days) || r.days.includes(wd));
}

/** "No dairy except greek yogurt · Breakfast · Mon–Fri" */
export function describeRule(rule) {
  const exc = (rule.except || []).length ? ` except ${rule.except.join(', ')}` : '';
  const meal = rule.meal ? ` · ${rule.meal}` : '';
  let days = '';
  if (Array.isArray(rule.days) && rule.days.length && rule.days.length < 7) {
    const set = [...rule.days].sort();
    days = set.join(',') === '1,2,3,4,5' ? ' · weekdays' : set.join(',') === '0,6' ? ' · weekends' : ` · ${set.map((i) => DAY_LETTERS[i]).join(', ')}`;
  }
  return `No ${rule.term}${exc}${meal}${days}`;
}

export function presetById(id) {
  return PRESET_BY_ID.get(id) || null;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Lower-case, accents folded, everything but letters, digits and % becomes one space. */
export function normalizeText(s) {
  return ` ${String(s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9%À-￿]+/g, ' ')
    .trim()} `;
}

/** A regular-plural-insensitive pattern for one term: "berry" also matches "berries", "tomato" matches "tomatoes". */
function termPattern(term) {
  const t = normalizeText(term).trim();
  if (!t) return null;
  const words = t.split(' ');
  let last = words.pop();
  let tail;
  if (last.length > 3 && last.endsWith('ies')) { last = last.slice(0, -3); tail = '(?:y|ies)'; }
  else if (last.length > 3 && last.endsWith('es') && /(s|x|z|ch|sh|o)es$/.test(last)) { last = last.slice(0, -2); tail = '(?:es)?'; }
  else if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) { last = last.slice(0, -1); tail = 's?'; }
  else if (last.length > 3 && /[^aeiou]y$/.test(last)) { last = last.slice(0, -1); tail = '(?:y|ies)'; }
  else if (/(s|x|z|ch|sh|o)$/.test(last)) tail = '(?:es|s)?';
  else tail = 's?';
  const body = [...words.map(escapeRegExp), escapeRegExp(last) + tail].join(' ');
  return body;
}

const patternCache = new Map();
function compiled(term) {
  if (patternCache.has(term)) return patternCache.get(term);
  const body = termPattern(term);
  const entry = body
    ? {
        hit: new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, 'g'),
        // "gluten free", "free from gluten", "no gluten", "without gluten", "non dairy", "0% milk"
        negated: new RegExp(`(?:(?<![a-z0-9])${body} free(?! range)(?![a-z0-9])|(?<![a-z0-9])free (?:from|of) ${body}(?![a-z0-9])|(?<![a-z0-9])(?:no|non|without|zero|0%) ${body}(?![a-z0-9]))`, 'g'),
      }
    : null;
  patternCache.set(term, entry);
  return entry;
}

/**
 * Does `term` appear in `text` as a whole word or phrase? A mention that
 * says the food does NOT contain it ("gluten free") does not count; any
 * other mention does ("may contain traces of milk" counts).
 */
export function termMatches(text, term) {
  const c = compiled(term);
  if (!c) return false;
  const hay = text.startsWith(' ') && text.endsWith(' ') ? text : normalizeText(text);
  const stripped = hay.replace(c.negated, ' ');
  c.hit.lastIndex = 0;
  return c.hit.test(stripped);
}

/** The dish in a food's name that is normally made with this allergen, or null. An ingredient list, or a "free from" claim, settles it instead. */
function usualHit(hay, p, food, named = hay) {
  if (!p.usually || String(food.ingredients || '').trim() || (p.free || []).some((claim) => named.includes(` ${claim} `))) return null;
  return p.usually.find((term) => termMatches(hay, term)) || null;
}

/** A preset and everything it includes, each with the pass-words in force for it. */
function expandPreset(id, inherited = [], seen = new Set()) {
  const p = PRESET_BY_ID.get(id);
  if (!p || seen.has(id)) return [];
  seen.add(id);
  const passIf = [...inherited, ...(p.passIf || [])];
  const out = [{ preset: p, passIf }];
  for (const inc of p.includes || []) out.push(...expandPreset(inc, passIf, seen));
  return out;
}

/**
 * Does one of the person's own rules hit this food? `term` is a word or a rule
 * group (CATEGORIES); `except` holds phrases they allowed ("greek yogurt").
 * Returns the word that matched, or null.
 */
function ruleHit(text, term, except = [], food = {}) {
  const cat = CATEGORIES[ALSO[term] || term];
  let hay = text;
  for (const ex of [...(cat ? cat.except : []), ...(Array.isArray(except) ? except : [])]) {
    const c = compiled(ex);
    if (c) hay = hay.replace(c.hit, ' ');
  }
  if (!cat) return termMatches(hay, term) ? term : null;
  for (const t of cat.terms) if (termMatches(hay, t)) return `${term} (${t})`;
  const dish = usualHit(hay, cat, food, text);
  return dish ? `${term} (${dish})` : null;
}

function foodText(food) {
  return normalizeText([food.name, food.brand, food.ingredients, food.categories].filter(Boolean).join(' . '));
}

/**
 * What allergen checks read (rule J28 in SCIENCE.md). With an ingredient list
 * the label decides: name, brand and ingredients, without the store's
 * categories. Categories are shelf names, not contents: Open Food Facts files
 * Siete's almond flour tortillas under "Flours, Breads", which matched the
 * wheat word "flour". Without an ingredient list, categories still count.
 */
function contentText(food) {
  if (!String(food.ingredients || '').trim()) return foodText(food);
  return normalizeText([food.name, food.brand, food.ingredients].filter(Boolean).join(' . '));
}

// A name that says the flour is not wheat ("Almond Flour Tortillas").
const GRAIN_FREE_NAME = / (?:almond|cassava|yuca|coconut|corn|maize|masa|rice|tapioca|chickpea|garbanzo|lentil|bean|potato|sorghum|millet|teff|quinoa|amaranth|arrowroot|banana|plantain|tiger nut|flax|flaxseed|hemp|cashew|hazelnut|peanut|grain free|paleo) /;

/** The text one preset is checked on. */
function presetText(p, food, text, content) {
  if (p.kind !== 'allergen') return text;
  // With no ingredient list, a shelf name like "Flours" or "Breads" is all that
  // says wheat; when the name names a grain-free flour, it does not count.
  if ((p.id === 'wheat' || p.id === 'gluten') && content === text && GRAIN_FREE_NAME.test(normalizeText(food.name))) {
    return normalizeText([food.name, food.brand].filter(Boolean).join(' . '));
  }
  return content;
}

/**
 * How serious a broken rule is (rule J30): 'allergy' for an allergen preset or
 * a health-led one (lower-histamine), 'rule' for a diet, faith or own choice.
 */
function presetKind(id) {
  const p = presetById(id);
  return p && (p.kind === 'allergen' || p.kind === 'medical') ? 'allergy' : 'rule';
}

/**
 * Check one food.
 *   rules:     { presets: [id], allergies: [], histamine: [], notKosher: [], bannedOther: [] }
 *   mealName:  the meal it would be logged to (for per-meal rules), or null
 *   mealRules: [{ meal (null = any meal), term, days?: [0-6], except?: [] }], already narrowed to the day with activeMealRules()
 * Returns { banned, reasons: [{ group, term, kind, src }], unverified } where unverified
 * means an allergen filter is on but this packaged food has no ingredient list.
 */
export function checkFood(food, rules, mealName = null, mealRules = null) {
  // rules.except: { term: [phrases allowed despite the term] }
  const reasons = [];
  if (!food) return { banned: false, reasons, unverified: false };
  const text = foodText(food);
  const content = contentText(food);
  const r = rules || {};
  let allergenOn = (r.allergies || []).length > 0;
  // "Not suitable for vegetarians" names the diet without belonging to it.
  const disclaims = /(?:not|un) ?suitable for | not (?:a )?(?:vegan|vegetarian|halal|kosher) /.test(text);

  for (const id of r.presets || []) {
    for (const { preset: p, passIf } of expandPreset(id)) {
      if (p.kind === 'allergen') allergenOn = true;
      if (!disclaims && passIf.some((word) => termMatches(text, word))) continue;
      let hay = presetText(p, food, text, content);
      for (const ex of p.except || []) {
        const c = compiled(ex);
        if (c) hay = hay.replace(c.hit, ' ');
      }
      for (const term of p.terms) {
        if (termMatches(hay, term)) { reasons.push({ group: presetById(id).label, term, kind: presetKind(id), src: `preset-${(presetById(id) || {}).kind || 'diet'}` }); break; }
      }
      const dish = usualHit(hay, p, food, text);
      if (dish && !reasons.some((x) => x.group === presetById(id).label)) reasons.push({ group: presetById(id).label, term: dish, kind: presetKind(id), src: `preset-${(presetById(id) || {}).kind || 'diet'}` });
    }
  }
  const exceptions = r.except || {};
  for (const g of RULE_GROUPS) {
    for (const term of r[g.key] || []) {
      // Allergies are about what is in the food, so they read the label like the allergen presets.
      const hit = ruleHit(g.key === 'allergies' ? content : text, term, exceptions[term], food);
      if (hit) reasons.push({ group: g.label, term: hit, kind: g.key === 'allergies' || g.key === 'histamine' ? 'allergy' : 'rule', src: g.key });
    }
  }
  if (Array.isArray(mealRules)) {
    for (const mr of mealRules) {
      if (!mr.term) continue;
      // A rule for one meal needs the meal; a rule for any meal (meal: null, set with days or exceptions) always applies.
      if (mr.meal ? mr.meal !== mealName : false) continue;
      const hit = ruleHit(text, mr.term, mr.except, food);
      if (hit) reasons.push({ group: mr.meal ? `${mr.meal} rule` : 'Your rule', term: hit, kind: 'rule', src: 'meal' });
    }
  }
  // Open Food Facts, a USDA label product (data/brands.js) or a restaurant item (data/menus.js): no ingredient list means the allergy filter could not check it.
  const packaged = food.source === 'off' || food.source === 'fdc' || food.source === 'checked' || food.source === 'menu';
  const unverified = allergenOn && packaged && !String(food.ingredients || '').trim() && reasons.length === 0;
  return { banned: reasons.length > 0, reasons, unverified };
}

/** Split a result list into what the user may log and how many were hidden. */
/**
 * Rule J30 (2.9.0): search and lists no longer hide foods outside the user's
 * rules. Foods that pass come first; the rest follow, still loggable, and the
 * list row shows a marker saying which rule (engine/flags.js). Same shape as
 * filterFoods so callers can swap one for the other; `outside` counts the
 * foods moved to the end.
 */
export function orderFoods(foods, rules) {
  const ok = [];
  const out = [];
  for (const food of foods) {
    const c = checkFood(food, rules);
    const f = c.unverified ? { ...food, unverified: true } : food;
    (c.banned ? out : ok).push(f);
  }
  return { allowed: [...ok, ...out], hidden: 0, outside: out.length };
}

export function filterFoods(foods, rules) {
  const allowed = [];
  let hidden = 0;
  for (const food of foods) {
    const c = checkFood(food, rules);
    if (c.banned) hidden += 1;
    else allowed.push(c.unverified ? { ...food, unverified: true } : food);
  }
  return { allowed, hidden };
}

/** True when any rule is switched on (so the UI can show the "filters are a help, not a guarantee" note). */
export function hasRules(rules, mealRules = []) {
  const r = rules || {};
  return (r.presets || []).length > 0 || RULE_GROUPS.some((g) => (r[g.key] || []).length > 0) || (mealRules || []).length > 0;
}

/** "Milk: whey; Other foods to avoid: cilantro" */
export function describeReasons(reasons) {
  return reasons.map((x) => `${x.group}: ${x.term}`).join('; ');
}
