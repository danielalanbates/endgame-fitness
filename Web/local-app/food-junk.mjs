// food-junk.mjs: which foods of the big food table (foods-usda.json) count as junk food in the day score.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// The table of basics (foods-simple.mjs) marks its own junk food by hand. The big table has 12,881 rows and no such mark,
// so the same idea is applied by rule: made at a restaurant, deep-fried, a sweet, a salty snack, a sugary drink, alcohol,
// a processed meat or a processed spread. A rule fires only on a clear case; a food in doubt is not junk food.
// Pure: a name and its per-100 g values in, true or false out.

const lower = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019\u02bc`´]/g, "'");
const any = (text, list) => list.some(re => re.test(text));

// Never junk food, whatever else the name says.
const NEVER = [
  /^babyfood\b/, /^infant formula\b/, /^child formula\b/, /^formula,/, /\binfant\b/, /\btoddler\b/,
  /^nutritional (drink|supplement|powder)/, /^protein (powder|supplement)/, /\bprotein powder\b/, /\bmeal replacement\b(?! bar)/,
  /^beverages?, .*\b(ensure|slim-?fast|boost|glucerna)\b/, /\binstant breakfast\b/,
  /^(spices|seasoning|leavening agents|vinegar|salt)\b/, /\bextract\b/, /\bsugar substitute\b/, /^sweeteners?, (tabletop|sugar substitute)/,
  /\bunsweetened\b.*\b(cocoa|chocolate)\b|\b(cocoa|chocolate)\b.*\bunsweetened\b/, /\bcocoa,? dry powder, unsweetened\b/,
  /\bchocolate\b[^%]*\b(70|75|80|85|90)\s*[-\u2013]?\s*(85|90|100)?\s*%/,
];

// Made at a restaurant: the chains the table names, and the words it uses for the rest.
const RESTAURANT = [
  /\b(fast foods?|from fast food|from restaurant|restaurant)\b/, /^school lunch\b/,
  /\b(mcdonald'?s|burger king|wendy'?s|wend'ys|kfc|popeyes|taco bell|subway|pizza hut|domino'?s|papa john'?s|little caesars|denny'?s|applebee'?s|olive garden|cracker barrel|t\.?g\.?i\.? ?friday'?s|chick-?fil-?a|carrabba'?s|on the border|arby'?s|dairy queen|ihop|jack in the box|sonic|panda express|long john silver'?s|white castle|five guys|starbucks|dunkin|hardee'?s|carl'?s jr|whataburger|in-n-out|el pollo loco|krispy kreme|outback|red lobster|chili's)\b/,
];
// Plain food that a restaurant serves just as it is made at home.
const NOT_RESTAURANT = [/\btea\b.*\bunsweetened\b/, /\bcoffee, brewed, espresso\b/, /^rice, white, steamed\b/, /\bside salad\b/, /^oatmeal, fast food, plain\b/, /^ketchup\b/];

// Sweets: candy, baked sweets, frozen sweets, and the sugars and syrups that go on them.
const SWEETS = [
  /^(candies|candy|chocolate candy|confectioner'?s coating)\b/, /\b(candy bar|candies|candied|gumdrops?|jelly beans?|lollipop|licorice|marshmallows?|fudge|toffee|caramels?|pralines?|truffles?|nougat|fondant|chewing gum|bubble gum|maraschino)\b/,
  /^(cookie|cookies|cake|cakes|cake or cupcake|cupcake|pie|pies|pastry|pastries|doughnut|doughnuts|danish pastry|sweet rolls?|puddings?|ice creams?|ice cream cone|ice cream sandwich|ice cream bar|frozen novelties|frozen yogurts?|frostings?|toppings?|syrups?|sugars?|desserts?|gelatin desserts?|toaster pastries|brownies?|cobbler|strudel|eclairs?|cream puff|cheesecake|baklava|churros?|sopaipilla|tiramisu|trifle|custard|flan|mousse|sherbet|sundae|milk shakes?|shake|parfait|jams?|jellies|jelly|marmalade|preserves|fruit butters?|sweet spread|chocolate syrup|chocolate spread|molasses|pie fillings?|cinnamon buns?|crisp|turnover|coffeecake|coffee cake|funnel cake|fruit leather|fruit snacks?|snack cake|granola bars?|cereal or granola bar|cereal bar|breakfast bar|breakfast tart|rice crispy treat|popsicle|ice pop|fruit juice bar|snow cone|slush|italian ice|gelato|sorbet|banana split|dulce de leche|sweetened condensed milk|scones?|tarts?|breakfast pastry|pan dulce|frozen dessert|milk dessert|banana pudding|freezer pop|creamsicle|fudgesicle(?!, light)|whipped topping|beignet|basbousa|ladoo|meringues?|pocky|creme brulee|yokan|haupia|barfi|firni|lime souffle|marie biscuit|anisette toast|(guava|sweet potato) paste)\b/,
  /\b(cookies?|cupcakes?|doughnuts?|donuts?|brownies?|cheesecake|ice cream|frozen yogurt|milkshake|milk shake|sundae|frosting|icing|toaster pastr(y|ies)|pop-?tarts?|danish pastr(y|ies)|eclairs?|cinnamon (roll|bun)|sweet roll|honey bun|snack cakes?|pound cake|sponge cake|shortcake|coffee ?cake|fruitcake|gingerbread|pie, (apple|cherry|blueberry|pecan|pumpkin|lemon|peach|banana|chocolate|coconut|cream|custard|fried|mince|vanilla|egg custard|sweet potato|strawberry|rhubarb|key lime|chess|buttermilk|oatmeal|raisin|berry|fruit)|pie (fillings?|mix)|indian (pudding|dessert)|chocolate (candy|chips|dip|spread|graham)|baking bits|nutella|fruit snacks?|fruit roll|gluten free wafers|trail mix with chocolate)\b/,
  /\b(chocolate[- ](covered|coated|dipped)|yogurt[- ](covered|coated)|candy[- ]coated|frosted|glazed|with frosting|with icing|caramel[- ]coated|sugar[- ]coated|honey[- ]roasted)\b/,
  /\bsyrups?\b.*\b(corn|pancake|table|chocolate|fruit|sorghum|malt|cane|grenadine)\b|\b(corn|pancake|table|chocolate|blueberry|fruit|simple|drink) syrup\b/,
  /^(sugars?, (granulated|brown|powdered|turbinado|maple)|sweeteners?, (syrup|sugar))/, /\bhazelnut spread\b/, /\b(condensed, sweetened|dried, sweetened)\b/, /^cranberries, dried\b/,
  /^chocolate, dark\b/, /^bread, (banana|zucchini|pumpkin|fruit|nut)\b/,
  // Store-bought granola, cereal, protein and nutrition bars.
  /\b(formulated bar|nutrition bar|protein bar|granola bars?|cereal bars?|clif( z)? bar|tiger'?s milk bar|granola bites|rice krispies treats)\b/, /^snacks?, .*\bbar\b/,
];
// Sweet-sounding names that are not sweets.
const NOT_SWEET = [
  /\bpie (crust|shell)s?\b/, /\b(pot ?pie|shepherd'?s pie|meat pie|tamale pie|chicken pie|turkey pie|beef pie|spinach pie|spanakopita|pizza pie|frito pie)\b/,
  /\b(crab|fish|salmon|tuna|potato|rice|corn|oat|johnny) ?cakes?\b/, /\brice cakes?\b/, /^cake made with glutinous rice and dried beans\b/, /^(?!.*\bsyrups?\b).*\bpancakes?\b/, /\b(sugar|snap|snow) peas?\b/, /\bsugar[- ]?(apples?|beets?)\b/,
  /\bjelly ?fish\b/, /\bcustard[- ]apple\b/, /\bcandied (yams?|sweet ?potato)/, /\bglazed (carrots?|ham|chicken|salmon|pork|turkey)\b/, /^(chicken|pork|ham|turkey|salmon|fish|beef)\b.*\bglazed\b/,
  /\bsugar[- ]?(free|less)\b/, /\bno sugar\b/, /\bdietetic\b/, /\bwith (aspartame|low[- ]calorie sweeteners?)\b/, /^puddings?, .*\blow calorie\b/, /\brennin, tablets\b/,
  /^(squash|apples?|pears?|beans?|chicken|beef|pork|fish|turkey|lamb|vegetables?)\b.*\bcrisp\b/,
  /\balaskan ice cream\b/, /\bexcluding honey[- ]roasted\b/, /^(maple syrup|syrups?, maple)\b/, /\bagave\b/, /^pate\b/, /^topping from\b/, /^oil, industrial\b/,
];
// Store-bought muffins, told from a bran or corn muffin by their sugar.
const MUFFIN = /\bmuffins?\b/, NOT_MUFFIN = /\benglish\b|^(bread|cornbread|cereals?)\b/, MUFFIN_SUGAR_G = 22;

// Salty snacks.
const SNACKS = [
  /\b(potato chips?|tortilla chips?|corn chips?|pita chips?|bagel chips?|vegetable chips?|veggie chips?|plantain chips?|banana chips?|taro chips?|multigrain chips?|bean chips?|shrimp chips?|cracker chips?|pork skins?|pork rinds?|cheese puffs?|cheese twists?|cheese curls?|corn puffs?|cheese flavored corn snacks|onion[- ]?flavored rings|potato sticks|party mix|snack mix|chex mix|cracker ?jacks?)\b/,
  /^snacks?, (potato|tortilla|corn|corn-based|cheese|pork|taro|plantain|banana|vegetable|sweet potato|yucca|oriental|sesame|pretzels|popcorn, (oil|caramel|cheese|kettle)|trail mix.*(chocolate|candy|m&m)|granola bars?|fruit leather|candy|m&m|m & m|yogurt|pita|bagel|cornnuts|kraft|general mills|pepperidge|frito|sun ?chips|doritos|cheetos|pringles|tostitos|crisped rice bar|rice cakes?.*(chocolate|caramel|frosted)|shrimp cracker)/,
  /^(pretzels?|potato chips|tortilla chips|corn chips|cheese puffs|popcorn|corn ?nuts)\b(?!.*\bair-?popped\b)/, /\bpopcorn\b.*\b(caramel|butter|oil-?popped|cheese|kettle|movie|sugar|toffee|candied|microwave(?!.*(low fat|94% fat free|light)))\b/,
  /\bcrackers?\b.*\b(sandwich|cheese|peanut butter filling|butter)\b/, /\britz crackers\b/, /\bgoldfish\b.*\bcrackers\b/, /^pork, cracklings\b/,
];
// Snack-sounding names that are not salty snacks: a breakfast cereal, plain or light popcorn, a puffed-grain cake.
const NOT_SNACK = [/^cereals?\b/, /\bair-?popped, no butter\b/, /^popcorn, .*\b(light|low fat)\b/, /\b(popcorn|corn) cakes?\b/];

// Sugary and sweetened drinks. A drink with almost no sugar in it (diet, zero, unsweetened) is cleared by the sugar check below.
const DRINK_KINDS = /^(beverages?|soft drinks?|carbonated|cola|soda|fruit[- ]flavored drink|fruit drink|fruit punch|fruit juice drink|juice drink|lemonade|limeade|energy drink|sports drink|fluid replacement|tea|iced tea|coffee(?! ?cake)|iced coffee|frozen coffee drink|frozen mocha coffee drink|blended coffee|cappuccino|latte|mocha|frappuccino|hot chocolate|hot cocoa|cocoa|chocolate milk|(milk|soy ?milk|almond milk|oat milk|rice milk),? (chocolate|malted|strawberry|flavored)|milk shake|milkshake|shake|smoothie|slush|horchata|agua fresca|atole|sweet tea|malted milk|eggnog|egg nog|nectar|apple cider|coconut water|tamarind drink|pina colada|shirley temple|cranberry juice cocktail|vegetable and fruit juice drink|water, (flavored|sweetened)|tonic water|ginger ale|root beer|cream soda|wine cooler|chocolate[- ]flavored drink|chocolate beverage powder(?!, light)|strawberry beverage powder|strawberry-flavor beverage mix|(margarita|whiskey sour) mix|strawberry milk|flavored milk|cream substitute, flavored|silk (light )?(chocolate|mocha|coffee|nog|chai|very vanilla)|silk [a-z ]*creamer)\b/;
const JUICE = /\b(juice|nectar)\b/, NOT_JUICE_DRINK = /\b(juice pack|in juice|fruit juice sweetened|sweetened with fruit juice|in (its|their) own juice|packed in|with juice|canned in|lemon juice|lime juice|clam juice|tomato juice|vegetable juice|carrot juice|beet juice|celery juice|sauerkraut juice|pickle juice|aloe|wheatgrass)\b/;
const SWEET_DRINK_G = 4.5; // g of sugar in 100 g: above this a drink is a sweetened one (cola is about 10, a diet soda 0)
// Words that clear a drink whatever its sugar value says (a powder to be mixed carries its own weight in solids), and the word that clears a tea or a coffee but not a juice.
const DIET_DRINK = /\b(sugar[- ]free|diet|zero|low[- ]calorie sweeteners?|aspartame|saccharin|protein|nutritional|meal replacement|formula|coffee substitute)\b/, UNSWEETENED = /\b(unsweetened|no sugar)\b/;
// A plain milk: its sugar is the milk's own.
const PLAIN_MILK = /^(milk|soy ?milk|almond milk|oat milk|rice milk|coconut milk|kefir|buttermilk)\b(?!.*\b(chocolate|cocoa|malted|strawberry|flavored)\b)/;
// Drinks that are sweetened by their name: counted even when the sugar value is low, and the kinds counted when the table has no sugar value.
const SWEETENED_DRINK = /\b(pre-sweetened with sugar|tea, bubble|bubble tea|boba)\b/, SUGARY_DRINK = /^(?!.*\b(club soda|seltzer|non-carbonated)\b).*\b(carbonated|soda|juice drink|fruit punch|flavor beverage mix|sour mix)\b|^(apple|grape|grapefruit|orange|pineapple|prune) juice\b/;

// Processed meats.
const PROCESSED_MEAT = [
  /\b(bacon|frankfurters?|franks|wieners?|hot ?dogs?|corn ?dogs?|bologna|salami|pepperoni|bratwurst|knockwurst|knackwurst|beerwurst|bockwurst|swisswurst|yachtwurst|thuringer|cheesefurter|kielbasa|liverwurst|braunschweiger|mortadella|pastrami|luncheon (meat|loaf|sausage|slices)|lunch ?meat|cold cuts?|deli meat|vienna sausages?|potted meat|spam|scrapple|head ?cheese|beef sticks?|meat sticks?|summer sausage|pork sausage|beef sausage|italian sausage|polish sausage|smoked sausage|breakfast sausage|pickled sausage|sausage links?|sausage patt(y|ies)|chorizo|blood sausage|pickle and pimiento loaf|olive loaf|ham and cheese loaf|(barbecue|dutch brand|luxury|mother's|peppered|picnic|macaroni and cheese|corned beef) loaf|breakfast strips|chopped ham|minced ham|ham salad spread|canned meat)\b/,
  /^sausage\b(?!.*\b(chicken|turkey|meatless|vegetarian|vegan|plant|soy)\b)/, /^sausage\b.*\b(pork|beef)\b/, /\bsausage, (pork|beef)\b/,
  // Deli meat by its brand or its cut: sliced, chopped or prepackaged.
  /^oscar mayer\b/, /^ham, (sliced|chopped|minced)\b/, /^(chicken|turkey|ham|roast beef|beef)\b.*\b(deli|pre-?packaged)\b/, /^(chicken|turkey) breast, .*\bsliced\b/,
];
// Names that carry a processed-meat word and are not one: a meatless version, a poultry sausage, bacon as a flavor or a garnish, the bun and the relish.
const NOT_PROCESSED_MEAT = [
  /\b(meatless|vegetarian|vegan|plant-?based|soy|imitation)\b.*\b(bacon|sausage|frankfurter|hot ?dog|bologna|salami|pepperoni)\b|\b(bacon|sausage|frankfurter|hot ?dog|luncheon slices?)\b.*\b(meatless|vegetarian|vegan|plant-?based)\b/,
  /\b(chicken|turkey) sausage\b/, /\bbratwurst, (chicken|turkey)\b/, /\bbacon bits, meatless\b/, /\bcanadian([- ]style)? bacon\b/,
  /\bbacon (grease|dressing|flavor)\b/, /\bbacon, rendered fat\b/, /\bsalad with bacon\b/, /^soup, bean with bacon\b/,
  /\b(hot ?dog|hotdog) (buns?|rolls?)\b/, /^rolls?, .*\b(hot ?dog|hotdog)\b/, /\bpickle relish\b/,
];

// Deep-fried and breaded food, and the fast-food shapes.
const FRIED = [
  /\b(deep[- ]fried|batter[- ]fried|battered|breaded|tempura|french[- ]fried|french fries|fries|home fries|(tater|potato) tots?|potato puffs?|hash ?browns?|onion rings?|hush ?pupp(y|ies)|fritters?|nuggets?|chicken tenders?|chicken strips?|chicken fingers?|popcorn chicken|popcorn shrimp|fish sticks?|mozzarella sticks?|cheese sticks?, (fried|breaded)|jalapeno poppers?|egg rolls?|spring rolls?, fried|wontons?, fried|crackers, wonton|crab rangoon|chimichangas?|taquitos?|flautas?|corn ?dogs?|funnel cake|fried dough|fry ?bread|fried pie|pork cutlet|chicken[- ]fried|country[- ]fried|schnitzel|falafel|general tso|orange chicken|sesame chicken)\b/,
  /\bfried\b/,
];
// Fried at home in a pan, or not fried at all: plain meat and eggs, raw wrappers, potatoes not yet cooked.
const NOT_FRIED = [
  /\b(pan[- ]?fried|stir[- ]?fried|oven[- ]?fried|air[- ]?fried|unfried|refried|not fried|dry[- ]?fried|fast fried|soaked and fried|sauteed)\b/, /\bmeat only, cooked, fried\b/, /^meat substitute\b/,
  /^eggs?\b(?! rolls?\b)/, /\begg,? (whole|white|yolk)\b/, /\bfried eggs?\b/, /\bomelet\b/, /\bfried rice\b(?=.*\b(home|homemade)\b)/,
  /\bwrappers?\b/, /\bfrom fresh, baked\b/, /\bhash ?browns?\b.*\bunprepared\b/, /\(includes fried\b/,
];
const FAST_SHAPES = [
  /\b(pizza|calzone|stromboli|cheeseburger|hamburger|sliders?|nachos|chili dog|chili cheese|loaded (fries|potato skins?)|potato skins?|quesadilla|chalupa|gordita|crunchwrap|mcmuffin|mcgriddle|whopper|big mac|croissan'?wich|breakfast (sandwich|burrito|biscuit)|sausage biscuit|biscuit with (egg|sausage|bacon|ham|cheese|gravy)|pigs? in a blanket|mac(aroni)? and cheese.*(box|mix|kraft|canned|frozen|restaurant)|ramen|instant noodles?|cup noodles?|noodle soup, (instant|dry)|toaster strudel|(hot|lean) pockets?|lunchables?|frito pie|french toast sticks|chiliburger|pizza rolls?|bagel bites|frozen dinner|tv dinner|meal, frozen)\b/,
];
const NOT_FAST_SHAPE = [/\bpizza (sauce|dough|crust|seasoning)\b/, /^sauce, pizza\b/, /\bpickle relish\b/, /\bhamburger (buns?|rolls?)\b/, /^rolls?, .*\bhamburger\b/, /\bhamburger (meat|patty|helper)\b.*\b(raw|plain|no bun)\b/, /\bground beef\b/, /^beef, ground\b/, /\bpatt(y|ies)\b(?!.*\bbun\b)(?=.*\b(raw|broiled|pan-?broiled|grilled|baked)\b)/];

// Processed spreads, dressings and cheese products. A spread is the food itself, not a dish cooked with it; a dressing or a dip counts once it is mostly fat.
const SPREADS = [/^(margarine|margarine-like|shortening|vegetable oil spread|vegetable oil-butter spread|butter replacement, liquid)\b/, /\b(imitation butter|buttery spread)\b/, /^oil, industrial\b(?=.*\bhydrogenated\b)(?!.*\bnon-hydrogenated\b)/];
const DRESSING = /\b(salad dressing|mayonnaise|mayo|sandwich spread|tartar sauce|ranch|thousand island|(blue|roquefort) cheese dressing|caesar dressing|aioli|creamy (\w+ )?dressing|(honey mustard|coleslaw|russian|avocado|poppy seed) dressing|dips?)\b/;
// Oil-and-vinegar dressings are not creamy ones.
const NOT_CREAMY_DRESSING = [/\b(vinegar and oil|oil and vinegar|vinaigrette|sesame)\b/, /\bfrench\b.*\bhome recipe\b/, /^(?!.*\bcreamy\b).*\bitalian\b/];
const DRESSING_FAT_G = 20;
const CHEESE_PRODUCT = [/\b(cream cheese|cheese (food|product|spread|sauce|dip)|pasteurized process|process(ed)? cheese|cheese, process(ed)?|american cheese|nacho cheese|queso dip|cheese, american|velveeta|cheez|imitation cheese)\b/];
const NOT_CHEESE_PRODUCT = [/\b(fat[- ]free|nonfat|low[- ]?fat|light|neufchatel)\b/, /\bcheese flavor\b/];

// White bread and its kin, as the table of basics has them.
const WHITE_BREAD = [/^(bread|rolls?|buns?), .*\b(white|hamburger|hot ?dog|hotdog|brioche|hawaiian|texas toast|dinner|french or vienna|italian|egg|potato|kaiser|hoagie|submarine|sweet)\b/, /^white bread\b/, /^brioche\b/, /^croissants?\b/, /\bgarlic bread\b/, /\bwonder hamburger rolls\b/];
// A whole-grain or gluten-free loaf is not white bread, wherever the word stands in the name.
const NOT_WHITE_BREAD = [/\b(whole[- ]wheat|whole[- ]grain|wheat|rye|oat|multi-?grain|mixed-grain|pumpernickel|sprouted|gluten)\b/, /\bsweet potato\b/];
const BISCUIT_DOUGH = [/\bbiscuits?\b.*\b(refrigerated dough|commercially baked|from fast food)\b/];

// Sugary cereals, sweetened yogurt, creamy canned soup: the junk version of a basic, told apart by its sugar or its name.
const CEREAL = /^(cereals? ready-to-eat|cereal|cereals),|^cereal \(/, CEREAL_SUGAR_G = 20;
const HOT_CEREAL = /\b(oatmeal|oats|cream of wheat|farina|grits|porridge)\b/, NOT_HOT_CEREAL = /^(muffins?|bread|rolls?)\b/, HOT_CEREAL_SUGAR_G = 18;
const YOGURT = /^(yogurt|yoghurt)\b|\byogurt, (greek|whole|low|non|fruit|vanilla|flavored)|\bsoy yogurt\b/, YOGURT_SUGAR_G = 10;
const CREAMY_SOUP = [/^soup, (?!.*\bmanhattan\b).*\b(cream of|chowder|bisque|cheese|broccoli cheese|loaded|creamy|ramen|instant)\b(?!.*\b(low sodium|reduced sodium|homemade|home recipe|prepared with water)\b)/, /^campbell'?s\b.*\b(cream of|chowder|bisque)\b/];

/**
 * Is this food of the big table junk food? `food` carries a name and per-100 g values (sugar, fat, alcohol when known).
 * Returns { junk, why }: `why` is the rule that fired ("restaurant", "sweet", "snack", "drink", "alcohol", "meat", "fried",
 * "fast", "spread", "bread", "cereal", "yogurt", "soup") or null.
 */
export function junkRule(food) {
  const name = lower(food?.name);
  if (!name) return { junk: false, why: null };
  const sugar = Number(food?.sugar ?? food?.per100?.sugar), fat = Number(food?.fat ?? food?.per100?.fat), alcohol = Number(food?.alcohol ?? food?.per100?.alcohol);
  const hit = why => ({ junk: true, why });
  if (any(name, NEVER)) return { junk: false, why: null };
  if (alcohol >= 1 || /^alcoholic beverages?\b/.test(name)) return hit("alcohol");
  if (any(name, RESTAURANT) && !any(name, NOT_RESTAURANT)) return hit("restaurant");
  // Drinks first: "tea, sweetened" and "coffee, mocha" are told from their plain versions by the sugar in them.
  const drink = DRINK_KINDS.test(name), juice = JUICE.test(name) && !NOT_JUICE_DRINK.test(name) && !/^(sauce|soup|salad|fish|chicken|beef|pork|pasta|rice|beans?|gelatin|candies|fruit salad|fruit cocktail)\b/.test(name);
  if (drink || juice) {
    const known = Number.isFinite(sugar);
    if (/^(milk shake|milkshake|shake)\b/.test(name) && !/\b(protein|nutritional|meal)\b/.test(name)) return hit("drink");
    const diet = DIET_DRINK.test(name) || (!juice && UNSWEETENED.test(name));
    if (!diet && known && sugar >= SWEET_DRINK_G && !PLAIN_MILK.test(name)) return hit("drink");
    if (!diet && (SWEETENED_DRINK.test(name) || (!known && SUGARY_DRINK.test(name)))) return hit("drink");
    if (drink) return { junk: false, why: null }; // a plain coffee, tea, water or diet soda
  }
  if (any(name, PROCESSED_MEAT) && !any(name, NOT_PROCESSED_MEAT)) return hit("meat");
  if (any(name, SWEETS) && !any(name, NOT_SWEET)) return hit("sweet");
  if (MUFFIN.test(name) && !NOT_MUFFIN.test(name) && Number.isFinite(sugar) && sugar >= MUFFIN_SUGAR_G) return hit("sweet");
  if (any(name, SNACKS) && !any(name, NOT_SNACK)) return hit("snack");
  if (any(name, FAST_SHAPES) && !any(name, NOT_FAST_SHAPE)) return hit("fast");
  if (any(name, FRIED) && !any(name, NOT_FRIED)) return hit("fried");
  if (any(name, SPREADS)) return hit("spread");
  if (DRESSING.test(name) && !any(name, NOT_CREAMY_DRESSING) && Number.isFinite(fat) && fat >= DRESSING_FAT_G) return hit("spread");
  if (any(name, CHEESE_PRODUCT) && !any(name, NOT_CHEESE_PRODUCT)) return hit("spread");
  if ((any(name, WHITE_BREAD) && !any(name, NOT_WHITE_BREAD)) || any(name, BISCUIT_DOUGH)) return hit("bread");
  if (CEREAL.test(name) && Number.isFinite(sugar) && sugar >= CEREAL_SUGAR_G) return hit("cereal");
  if (HOT_CEREAL.test(name) && !NOT_HOT_CEREAL.test(name) && Number.isFinite(sugar) && sugar >= HOT_CEREAL_SUGAR_G) return hit("cereal");
  if (YOGURT.test(name) && Number.isFinite(sugar) && sugar >= YOGURT_SUGAR_G && !/\bplain\b/.test(name)) return hit("yogurt");
  if (any(name, CREAMY_SOUP)) return hit("soup");
  return { junk: false, why: null };
}
/** True when the big-table food is junk food. */
export const isJunkByRule = food => junkRule(food).junk;
