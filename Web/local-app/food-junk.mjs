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
  /^nutritional (drink|supplement|powder)/, /^protein (powder|supplement)/, /\bprotein powder\b/, /\bmeal replacement\b/,
  /^(spices|seasoning|leavening agents|vinegar|salt)\b/, /\bextract\b/, /\bsugar substitute\b/, /^sweeteners?, (tabletop|sugar substitute)/,
  /\bunsweetened\b.*\b(cocoa|chocolate)\b|\b(cocoa|chocolate)\b.*\bunsweetened\b/, /\bcocoa,? dry powder, unsweetened\b/,
  /\b(70|75|80|85|90)\s*-?\s*(85|90|100)?\s*% cacao\b/,
];

// Made at a restaurant: the chains the table names, and the words it uses for the rest.
const RESTAURANT = [
  /\b(fast foods?|from fast food|from restaurant|restaurant)\b/, /^school lunch\b/,
  /\b(mcdonald'?s|burger king|wendy'?s|kfc|popeyes|taco bell|subway|pizza hut|domino'?s|papa john'?s|little caesars|denny'?s|applebee'?s|olive garden|cracker barrel|t\.?g\.?i\.? ?friday'?s|chick-?fil-?a|carrabba'?s|on the border|arby'?s|dairy queen|ihop|jack in the box|sonic|chipotle|panda express|long john silver'?s|white castle|five guys|starbucks|dunkin|hardee'?s|carl'?s jr|whataburger|in-n-out|el pollo loco|krispy kreme|outback|red lobster|chili'?s)\b/,
];

// Sweets: candy, baked sweets, frozen sweets, and the sugars and syrups that go on them.
const SWEETS = [
  /^(candies|candy|chocolate candy|confectioner'?s coating)\b/, /\b(candy bar|candies|candied|gumdrops?|jelly beans?|lollipop|licorice|marshmallows?|fudge|toffee|caramels?|pralines?|truffles?|nougat|fondant|chewing gum|bubble gum)\b/,
  /^(cookie|cookies|cake|cakes|cake or cupcake|cupcake|pie|pies|pastry|pastries|doughnut|doughnuts|danish pastry|sweet rolls?|puddings?|ice creams?|ice cream cone|ice cream sandwich|ice cream bar|frozen novelties|frozen yogurts?|frostings?|toppings?|syrups?|sugars?|desserts?|gelatin desserts?|toaster pastries|brownies?|cobbler|strudel|eclairs?|cream puff|cheesecake|baklava|churros?|sopaipilla|tiramisu|trifle|custard|flan|mousse|sherbet|sundae|milk shakes?|shake|parfait|jams?|jellies|jelly|marmalade|preserves|fruit butters?|sweet spread|chocolate syrup|chocolate spread|molasses|pie fillings?|cinnamon buns?|crisp|turnover|coffeecake|coffee cake|funnel cake|fruit leather|fruit snacks?|snack cake|granola bars?|cereal or granola bar|cereal bar|breakfast bar|breakfast tart|rice crispy treat|popsicle|ice pop|fruit juice bar|snow cone|slush|italian ice|gelato|sorbet|banana split|dulce de leche|sweetened condensed milk)\b/,
  /\b(cookies?|cupcakes?|doughnuts?|donuts?|brownies?|cheesecake|ice cream|frozen yogurt|milkshake|milk shake|sundae|frosting|icing|toaster pastr(y|ies)|pop-?tarts?|danish|cinnamon (roll|bun)|sweet roll|honey bun|snack cakes?|pound cake|sponge cake|shortcake|coffee ?cake|fruitcake|gingerbread|pie, (apple|cherry|blueberry|pecan|pumpkin|lemon|peach|banana|chocolate|coconut|cream|custard|fried|mince|vanilla|egg custard|sweet potato|strawberry|rhubarb|key lime|chess|buttermilk|oatmeal|raisin|berry|fruit))\b/,
  /\b(chocolate[- ](covered|coated|dipped)|yogurt[- ](covered|coated)|candy[- ]coated|frosted|glazed|with frosting|with icing|caramel[- ]coated|sugar[- ]coated|honey[- ]roasted)\b/,
  /\bsyrups?\b.*\b(corn|maple|pancake|table|chocolate|fruit|sorghum|malt|cane|grenadine)\b|\b(corn|maple|pancake|table|chocolate) syrup\b/,
  /^(sugars?, (granulated|brown|powdered|turbinado|maple)|sweeteners?, (syrup|sugar))/, /\bhazelnut spread\b/,
];
// Sweet-sounding names that are not sweets.
const NOT_SWEET = [
  /\bpie crust\b/, /\b(pot ?pie|shepherd'?s pie|meat pie|tamale pie|chicken pie|turkey pie|beef pie|spinach pie|spanakopita|pizza pie|frito pie)\b/,
  /\b(crab|fish|salmon|tuna|potato|rice|corn|oat|johnny) ?cakes?\b/, /\brice cakes?\b/, /\bpancakes?\b/, /\b(sugar|snap|snow) peas?\b/, /\bsugar[- ]?(apples?|beets?)\b/,
  /\bjelly ?fish\b/, /\bcustard[- ]apple\b/, /\bcandied (yams?|sweet ?potato)/, /\bglazed (carrots?|ham|chicken|salmon|pork|turkey)\b/, /\bsugar[- ]free\b/, /\bno sugar added\b/, /\bdietetic\b/,
  /^(squash|apples?|pears?|beans?|chicken|beef|pork|fish|turkey|lamb|vegetables?)\b.*\bcrisp\b/, /\bcrisp(y|bread|s)?\b(?!.*\b(apple|cherry|peach|fruit|berry)\b)/,
];

// Salty snacks.
const SNACKS = [
  /\b(potato chips?|tortilla chips?|corn chips?|pita chips?|bagel chips?|vegetable chips?|veggie chips?|plantain chips?|banana chips?|taro chips?|multigrain chips?|pork skins?|pork rinds?|cheese puffs?|cheese twists?|cheese curls?|corn puffs?|onion-?flavored rings|party mix|snack mix|chex mix|cracker ?jacks?)\b/,
  /^snacks?, (potato|tortilla|corn|corn-based|cheese|pork|taro|plantain|banana|vegetable|sweet potato|oriental|sesame|pretzels|popcorn, (oil|caramel|cheese|kettle)|trail mix.*(chocolate|candy|m&m)|granola bars?|fruit leather|candy|m&m|m & m|yogurt|pita|bagel|cornnuts|kraft|general mills|pepperidge|frito|sun ?chips|doritos|cheetos|pringles|tostitos|crisped rice bar|rice cakes?.*(chocolate|caramel|frosted)|brown rice chips|shrimp cracker)/,
  /^(pretzels?|potato chips|tortilla chips|corn chips|cheese puffs|popcorn)\b(?!.*\bair-?popped\b)/, /\bpopcorn\b.*\b(caramel|butter|oil-?popped|cheese|kettle|movie|sugar|toffee|candied|microwave(?!.*(low fat|94% fat free|light)))\b/,
  /\bcrackers?\b.*\b(sandwich|cheese|peanut butter filling|butter)\b/,
];

// Sugary and sweetened drinks. A drink with almost no sugar in it (diet, zero, unsweetened) is cleared by the sugar check below.
const DRINK_KINDS = /^(beverages?|soft drinks?|carbonated|cola|soda|fruit[- ]flavored drink|fruit drink|fruit punch|fruit juice drink|juice drink|lemonade|limeade|energy drink|sports drink|fluid replacement|tea|iced tea|coffee|iced coffee|frozen coffee drink|frozen mocha coffee drink|blended coffee|cappuccino|latte|mocha|frappuccino|hot chocolate|hot cocoa|cocoa|chocolate milk|milk, chocolate|milk shake|milkshake|shake|smoothie|slush|horchata|agua fresca|sweet tea|malted milk|eggnog|egg nog|nectar|cranberry juice cocktail|vegetable and fruit juice drink|water, (flavored|sweetened)|tonic water|ginger ale|root beer|cream soda|wine cooler|chocolate[- ]flavored drink|strawberry milk|flavored milk)\b/;
const JUICE = /\bjuice\b/, NOT_JUICE_DRINK = /\b(juice pack|in juice|in (its|their) own juice|packed in|with juice|canned in|lemon juice|lime juice|clam juice|tomato juice|vegetable juice|carrot juice|beet juice|celery juice|sauerkraut juice|pickle juice|aloe|wheatgrass)\b/;
const SWEET_DRINK_G = 4.5; // g of sugar in 100 g: above this a drink is a sweetened one (cola is about 10, a diet soda 0)

// Processed meats.
const PROCESSED_MEAT = [
  /\b(bacon|frankfurters?|hot ?dogs?|corn ?dogs?|bologna|salami|pepperoni|bratwurst|knockwurst|knackwurst|kielbasa|liverwurst|braunschweiger|mortadella|pastrami|luncheon (meat|loaf|sausage|slices)|lunch ?meat|cold cuts?|deli meat|vienna sausages?|potted meat|spam|scrapple|head ?cheese|beef sticks?|meat sticks?|summer sausage|pork sausage|beef sausage|italian sausage|polish sausage|smoked sausage|breakfast sausage|sausage links?|sausage patt(y|ies)|chorizo|blood sausage|pickle and pimiento loaf|olive loaf|ham and cheese loaf|chopped ham|minced ham|ham salad spread|canned meat)\b/,
  /^sausage\b(?!.*\b(chicken|turkey|meatless|vegetarian|vegan|plant|soy)\b)/,
];
const NOT_PROCESSED_MEAT = [/\b(meatless|vegetarian|vegan|plant-?based|soy|imitation)\b.*\b(bacon|sausage|frankfurter|hot ?dog|bologna|salami|pepperoni)\b|\b(bacon|sausage|frankfurter|hot ?dog)\b.*\b(meatless|vegetarian|vegan|plant-?based)\b/, /\b(chicken|turkey) sausage\b/, /\bbacon bits, meatless\b/, /\bcanadian bacon\b/];

// Deep-fried and breaded food, and the fast-food shapes.
const FRIED = [
  /\b(deep[- ]fried|batter[- ]fried|battered|breaded|tempura|french[- ]fried|french fries|fries|home fries|tater tots?|potato puffs?|hash ?browns?|onion rings?|hush ?puppies|fritters?|nuggets?|chicken tenders?|chicken strips?|chicken fingers?|popcorn chicken|popcorn shrimp|fish sticks?|mozzarella sticks?|cheese sticks?, (fried|breaded)|jalapeno poppers?|egg rolls?|spring rolls?, fried|wontons?, fried|crab rangoon|chimichangas?|taquitos?|flautas?|corn ?dogs?|funnel cake|fried dough|fry ?bread|fried pie|pork cutlet|chicken[- ]fried|country[- ]fried|schnitzel|calamari|falafel)\b/,
  /\bfried\b/,
];
const NOT_FRIED = [/\b(pan[- ]?fried|stir[- ]?fried|oven[- ]?fried|air[- ]?fried|unfried|refried|not fried|dry[- ]?fried|sauteed)\b/, /^eggs?\b/, /\begg,? (whole|white|yolk)\b/, /\bfried eggs?\b/, /\bomelet\b/, /\bfried rice\b(?=.*\b(home|homemade)\b)/];
const FAST_SHAPES = [
  /\b(pizza|calzone|stromboli|cheeseburger|hamburger|sliders?|nachos|chili dog|chili cheese|loaded (fries|potato skins?)|potato skins?|quesadilla|chalupa|gordita|crunchwrap|mcmuffin|mcgriddle|whopper|big mac|croissan'?wich|breakfast (sandwich|burrito|biscuit)|sausage biscuit|biscuit with (egg|sausage|bacon|ham|cheese|gravy)|pigs? in a blanket|mac(aroni)? and cheese.*(box|mix|kraft|canned|frozen|restaurant)|ramen|instant noodles?|cup noodles?|noodle soup, (instant|dry)|toaster strudel|hot pockets?|lunchables?|pizza rolls?|bagel bites|frozen dinner|tv dinner|meal, frozen)\b/,
];
const NOT_FAST_SHAPE = [/\bpizza (sauce|dough|crust|seasoning)\b/, /\bhamburger (meat|patty|helper)\b.*\b(raw|plain|no bun)\b/, /\bground beef\b/, /^beef, ground\b/, /\bpatt(y|ies)\b(?!.*\bbun\b)(?=.*\b(raw|broiled|pan-?broiled|grilled|baked)\b)/];

// Processed spreads, dressings and cheese products. A dressing counts once it is mostly fat.
const SPREADS = [/^(margarine|margarine-like|shortening|vegetable oil spread|butter replacement|oil, industrial)\b/, /\b(margarine|shortening|imitation butter|buttery spread)\b/];
const DRESSING = /\b(salad dressing|mayonnaise|mayo|sandwich spread|tartar sauce|ranch|thousand island|blue cheese dressing|caesar dressing|aioli|creamy dressing)\b/;
const DRESSING_FAT_G = 20;
const CHEESE_PRODUCT = [/\b(cream cheese|cheese (food|product|spread|sauce|dip)|pasteurized process|process(ed)? cheese|american cheese|nacho cheese|queso dip|cheese, american|velveeta|cheez|imitation cheese)\b/];
const NOT_CHEESE_PRODUCT = [/\b(fat[- ]free|nonfat|low[- ]?fat|light|neufchatel)\b/];

// White bread and its kin, as the table of basics has them.
const WHITE_BREAD = [/^(bread|rolls?|buns?), .*\b(white|hamburger|hot ?dog|hotdog|brioche|hawaiian|texas toast|dinner|french or vienna|italian|egg|potato|kaiser|hoagie|submarine|sweet)\b(?!.*\b(whole[- ]wheat|whole[- ]grain|wheat|rye|oat|multi-?grain|pumpernickel|sprouted|gluten)\b)/, /^croissants?\b/, /\bgarlic bread\b/, /^biscuits?, .*\b(refrigerated dough|commercially baked|from fast food|mixed grain, refrigerated)\b/];

// Sugary cereals, sweetened yogurt, creamy canned soup: the junk version of a basic, told apart by its sugar or its name.
const CEREAL = /^(cereals? ready-to-eat|cereal|cereals),|^cereal \(/, CEREAL_SUGAR_G = 20;
const HOT_CEREAL = /\b(oatmeal|oats|cream of wheat|farina|grits|porridge)\b/, HOT_CEREAL_SUGAR_G = 18;
const YOGURT = /^(yogurt|yoghurt)\b|\byogurt, (greek|whole|low|non|fruit|vanilla|flavored)/, YOGURT_SUGAR_G = 10;
const CREAMY_SOUP = [/^soup, .*\b(cream of|chowder|bisque|cheese|broccoli cheese|loaded|creamy|ramen|instant)\b(?!.*\b(low sodium|reduced sodium|homemade|home recipe|prepared with water)\b)/];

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
  if (any(name, RESTAURANT)) return hit("restaurant");
  // Drinks first: "tea, sweetened" and "coffee, mocha" are told from their plain versions by the sugar in them.
  const drink = DRINK_KINDS.test(name), juice = JUICE.test(name) && !NOT_JUICE_DRINK.test(name) && !/^(sauce|soup|salad|fish|chicken|beef|pork|pasta|rice|beans?|gelatin|candies|fruit salad|fruit cocktail)\b/.test(name);
  if (drink || juice) {
    const known = Number.isFinite(sugar);
    if (/^(milk shake|milkshake|shake)\b/.test(name) && !/\b(protein|nutritional|meal)\b/.test(name)) return hit("drink");
    if (known && sugar >= SWEET_DRINK_G && !/^(milk|soy ?milk|almond milk|oat milk|rice milk|coconut milk|kefir|buttermilk)\b/.test(name) && !/\b(unsweetened|no sugar|sugar[- ]free|diet|zero|protein|nutritional|meal replacement|whey|formula)\b/.test(name)) return hit("drink");
    if (drink) return { junk: false, why: null }; // a plain coffee, tea, water or diet soda
  }
  if (any(name, PROCESSED_MEAT) && !any(name, NOT_PROCESSED_MEAT)) return hit("meat");
  if (any(name, SWEETS) && !any(name, NOT_SWEET)) return hit("sweet");
  if (any(name, SNACKS)) return hit("snack");
  if (any(name, FAST_SHAPES) && !any(name, NOT_FAST_SHAPE)) return hit("fast");
  if (any(name, FRIED) && !any(name, NOT_FRIED)) return hit("fried");
  if (any(name, SPREADS)) return hit("spread");
  if (DRESSING.test(name) && Number.isFinite(fat) && fat >= DRESSING_FAT_G) return hit("spread");
  if (any(name, CHEESE_PRODUCT) && !any(name, NOT_CHEESE_PRODUCT)) return hit("spread");
  if (any(name, WHITE_BREAD)) return hit("bread");
  if (CEREAL.test(name) && Number.isFinite(sugar) && sugar >= CEREAL_SUGAR_G) return hit("cereal");
  if (HOT_CEREAL.test(name) && Number.isFinite(sugar) && sugar >= HOT_CEREAL_SUGAR_G) return hit("cereal");
  if (YOGURT.test(name) && Number.isFinite(sugar) && sugar >= YOGURT_SUGAR_G && !/\bplain\b/.test(name)) return hit("yogurt");
  if (any(name, CREAMY_SOUP)) return hit("soup");
  return { junk: false, why: null };
}
/** True when the big-table food is junk food. */
export const isJunkByRule = food => junkRule(food).junk;
