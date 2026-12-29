// foods-simple.mjs — the table of basics: everyday basics, a junk-food (restaurant or store-bought) version of every basic
// with its own measured numbers, the phrases people type for each ("chicken wing", "oreos"), and the pantry: supplements
// and everyday items the big table (foods-usda.json, 12,881 USDA foods) does not carry. Search reads both tables.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
// Pure data plus search relevance and the 0-100 daily nutrition score. Values per 100 g.

// A basic is the food as made at home. [id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases]
const BASICS = [
  ["chicken-breast", "Chicken breast, cooked", 165, 31, 3.6, 0, 0, 0, 1, 70, null, 0, ["chicken breast", "chicken", "grilled chicken", "baked chicken", "plain chicken"]],
  ["chicken-thigh", "Chicken thigh, cooked", 179, 24.8, 8.2, 0, 0, 0, 2.3, 95, "1 thigh", 110, ["chicken thigh", "chicken thighs", "dark meat chicken", "roast chicken", "rotisserie chicken", "chicken leg", "chicken drumsticks"]],
  ["chicken-wings", "Chicken wings, baked", 200, 27, 11, 0, 0, 0, 3, 80, "1 wing", 35, ["chicken wings", "chicken wing", "wings", "baked wings", "plain wings", "grilled wings"]],
  ["chicken-sandwich", "Chicken sandwich, grilled (homemade)", 190, 17, 5, 19, 1.5, 2.5, 1, 400, "1 sandwich", 200, ["chicken sandwich", "grilled chicken sandwich", "homemade chicken sandwich", "chicken wrap"]],
  ["eggs", "Eggs, whole", 143, 13, 10, 1, 0, 0, 3, 140, "1 egg", 50, ["eggs", "egg", "fried egg", "scrambled eggs", "boiled egg", "omelet", "omelette"]],
  ["greek-yogurt", "Greek yogurt, plain", 59, 10, 0.4, 4, 0, 3, 0, 35, "1 cup", 245, ["greek yogurt", "yogurt", "yoghurt", "plain yogurt", "skyr"]],
  ["cottage-cheese", "Cottage cheese, 2%", 81, 10.4, 2.3, 4.8, 0, 4, 1.4, 320, "1 cup", 226, ["cottage cheese", "low fat cottage cheese"]],
  ["milk", "Milk, whole", 61, 3.2, 3.3, 4.8, 0, 4.8, 2, 45, "1 glass", 240, ["milk", "whole milk", "glass of milk", "cow milk", "2% milk", "skim milk"]],
  ["salmon", "Salmon, cooked", 206, 22, 13, 0, 0, 0, 3, 60, null, 0, ["salmon", "baked salmon", "grilled salmon", "fish"]],
  ["cod", "White fish, baked (cod)", 105, 22.8, 0.9, 0, 0, 0, 0.2, 80, "1 fillet", 150, ["white fish", "cod", "tilapia", "fish", "baked fish", "grilled fish", "haddock", "halibut"]],
  ["shrimp", "Shrimp, cooked", 99, 24, 0.3, 0.2, 0, 0, 0.1, 111, "6 large shrimp", 85, ["shrimp", "prawns", "grilled shrimp", "boiled shrimp", "shrimp cocktail"]],
  ["tuna", "Tuna, canned in water", 86, 19.4, 1, 0, 0, 0, 0.2, 250, "1 can", 165, ["tuna", "canned tuna", "tuna fish"]],
  ["turkey-breast", "Turkey breast, cooked", 147, 30.1, 2.1, 0, 0, 0, 0.6, 100, null, 0, ["turkey breast", "turkey", "roast turkey", "ground turkey"]],
  ["ground-beef-90", "Ground beef, 90% lean", 176, 26, 8, 0, 0, 0, 3, 70, null, 0, ["ground beef", "hamburger meat", "beef", "lean beef", "burger patty", "meatballs"]],
  ["sirloin", "Steak, sirloin (lean, cooked)", 183, 30.6, 5.8, 0, 0, 0, 2.2, 60, "1 steak", 170, ["steak", "sirloin", "sirloin steak", "grilled steak", "lean steak", "flank steak", "filet"]],
  ["pork-chop", "Pork chop, cooked", 209, 27, 10.5, 0, 0, 0, 3.6, 60, "1 chop", 150, ["pork chop", "pork chops", "pork", "pork loin", "pork tenderloin"]],
  ["chicken-sausage", "Chicken sausage, grilled", 165, 17, 9, 3, 0, 1, 2.5, 650, "1 link", 85, ["chicken sausage", "turkey sausage", "sausage", "lean sausage"]],
  ["tofu", "Tofu, firm", 76, 8, 4.8, 2, 0.3, 0.5, 0.7, 10, null, 0, ["tofu", "firm tofu"]],
  ["lentils", "Lentils, cooked", 116, 9, 0.4, 20, 8, 2, 0.1, 5, null, 0, ["lentils", "lentil soup", "dal"]],
  ["black-beans", "Black beans, cooked", 132, 8.9, 0.5, 23.7, 8.7, 0.3, 0.1, 240, "1/2 cup", 86, ["black beans", "beans", "pinto beans", "kidney beans", "chickpeas", "garbanzo beans"]],
  ["whey", "Whey protein powder", 387, 77, 3, 10, 0, 3, 1, 200, "1 scoop", 31, ["whey", "whey protein", "protein powder", "protein shake", "casein"]],
  ["potato", "Potato, baked", 93, 2.5, 0.1, 21.2, 2.2, 1.2, 0, 10, "1 medium potato", 173, ["potato", "potatoes", "baked potato", "mashed potatoes", "mashed potato", "boiled potatoes"]],
  ["sweet-potato", "Sweet potato, baked", 90, 2, 0.2, 20.7, 3.3, 6.5, 0.1, 35, "1 medium potato", 114, ["sweet potato", "sweet potatoes", "yam", "yams"]],
  ["rice-cooked", "Rice, cooked", 130, 2.7, 0.3, 28, 0.4, 0.1, 0.1, 5, "1 cup", 185, ["rice", "white rice", "cooked rice", "steamed rice", "brown rice", "wild rice", "quinoa"]],
  ["oats", "Oats, dry", 389, 17, 7, 66, 10, 1, 1.2, 5, "1/2 cup dry", 40, ["oats", "oatmeal", "porridge", "oat"]],
  ["bread", "Bread, whole wheat", 247, 13, 4, 41, 7, 6, 1, 500, "1 slice", 32, ["bread", "whole wheat bread", "wheat bread", "toast", "slice of bread", "wholemeal bread"]],
  ["bagel", "Bagel, plain", 264, 10.6, 1.3, 52.4, 1.6, 5, 0.2, 450, "1 bagel", 95, ["bagel", "bagels", "plain bagel", "english muffin"]],
  ["corn-tortilla", "Tortilla, corn", 218, 5.7, 2.9, 44.6, 6.3, 0.9, 0.5, 45, "1 tortilla", 26, ["corn tortilla", "tortilla", "tortillas"]],
  ["pasta", "Pasta, cooked", 158, 5.8, 0.9, 30.9, 1.8, 0.6, 0.2, 5, "1 cup", 140, ["pasta", "spaghetti", "noodles", "macaroni", "penne"]],
  ["cereal", "Cereal, plain whole grain", 350, 11, 2, 79, 12, 5, 0.4, 200, "1 cup", 50, ["cereal", "shredded wheat", "bran flakes", "cheerios", "plain cereal", "whole grain cereal"]],
  ["pancakes", "Pancakes, homemade (plain)", 227, 6.4, 9.7, 28, 1, 5, 2.1, 440, "1 pancake", 40, ["pancakes", "pancake", "homemade pancakes", "waffle", "waffles", "french toast"]],
  ["banana", "Banana", 89, 1.1, 0.3, 23, 2.6, 12, 0.1, 1, "1 medium banana", 118, ["banana", "bananas"]],
  ["apple", "Apple", 52, 0.3, 0.2, 13.8, 2.4, 10.4, 0, 1, "1 medium apple", 182, ["apple", "apples"]],
  ["pumpkin-pie", "Pumpkin pie, homemade", 240, 4, 10, 34, 2, 18, 4, 250, "1 slice", 120, ["pumpkin pie", "homemade pumpkin pie"]],
  ["orange", "Orange", 47, 0.9, 0.1, 11.8, 2.4, 9.4, 0, 0, "1 medium orange", 131, ["orange", "oranges", "clementine", "mandarin", "tangerine", "grapefruit"]],
  ["blueberries", "Blueberries", 57, 0.7, 0.3, 14.5, 2.4, 10, 0.1, 1, "1 cup", 148, ["blueberries", "blueberry"]],
  ["fruit", "Fruit, fresh (mixed)", 60, 0.8, 0.2, 15, 2, 11, 0, 1, "1 cup", 150, ["fruit", "fresh fruit", "fruit salad", "grapes", "strawberries", "strawberry", "watermelon", "pineapple", "mango", "peach", "pear", "berries", "raspberries", "melon", "cherries"]],
  ["broccoli", "Broccoli", 34, 2.8, 0.4, 6.6, 2.6, 1.7, 0.1, 30, "1 cup chopped", 91, ["broccoli", "steamed broccoli"]],
  ["spinach", "Spinach", 23, 2.9, 0.4, 3.6, 2.2, 0.4, 0.1, 80, "1 cup", 30, ["spinach", "raw spinach", "spinach salad"]],
  ["carrots", "Carrots", 41, 0.9, 0.2, 9.6, 2.8, 4.7, 0, 70, "1 medium carrot", 61, ["carrots", "carrot", "baby carrots"]],
  ["vegetables", "Vegetables, mixed (steamed)", 50, 2.6, 0.4, 10, 3.5, 3, 0.1, 40, "1 cup", 150, ["vegetables", "veggies", "mixed vegetables", "steamed vegetables", "green beans", "cauliflower", "asparagus", "zucchini", "bell pepper", "peppers", "mushrooms", "cabbage", "brussels sprouts", "kale", "celery", "onion", "peas", "roasted vegetables"]],
  ["corn", "Corn", 96, 3.4, 1.5, 21, 2.4, 4.5, 0.2, 1, "1 ear", 100, ["corn", "corn on the cob", "sweet corn"]],
  ["salad", "Salad, greens with oil and vinegar", 55, 1.5, 3.5, 5, 2, 2.5, 0.5, 120, "1 bowl", 200, ["salad", "green salad", "side salad", "garden salad", "lettuce", "tomato", "cucumber", "mixed greens"]],
  ["soup", "Soup, homemade (vegetable or chicken)", 40, 3, 1, 5, 1, 1.5, 0.3, 250, "1 bowl", 350, ["soup", "chicken soup", "vegetable soup", "chicken noodle soup", "homemade soup", "broth", "minestrone"]],
  ["olive-oil", "Olive oil", 884, 0, 100, 0, 0, 0, 14, 0, "1 tbsp", 14, ["olive oil", "oil", "extra virgin olive oil", "evoo", "cooking oil", "avocado oil"]],
  ["butter", "Butter", 717, 0.9, 81.1, 0.1, 0, 0.1, 51, 640, "1 tbsp", 14, ["butter", "salted butter", "unsalted butter", "ghee"]],
  ["peanut-butter", "Peanut butter", 588, 25, 50, 20, 6, 9, 10, 400, "1 tbsp", 16, ["peanut butter", "peanutbutter", "natural peanut butter", "almond butter"]],
  ["almonds", "Almonds", 579, 21.2, 49.9, 21.6, 12.5, 4.4, 3.8, 1, "1 handful", 30, ["almonds", "almond", "nuts", "mixed nuts", "cashews", "peanuts", "walnuts", "pistachios"]],
  ["avocado", "Avocado", 160, 2, 14.7, 8.5, 6.7, 0.7, 2.1, 7, "1 avocado", 150, ["avocado", "guacamole"]],
  ["cheese-cheddar", "Cheddar cheese", 416, 25, 34, 0, 0, 0, 21, 650, "1 slice", 28, ["cheddar", "cheddar cheese", "cheese", "mozzarella", "swiss cheese", "string cheese"]],
  ["honey", "Honey", 304, 0.3, 0, 82.4, 0.2, 82, 0, 4, "1 tbsp", 21, ["honey", "maple syrup", "agave"]],
  ["turkey-sandwich", "Turkey sandwich, homemade", 215, 15, 6, 24, 2, 4, 2, 520, "1 sandwich", 220, ["turkey sandwich", "deli turkey sandwich", "turkey sub", "homemade turkey sandwich", "sandwich", "turkey club"]],
  ["pizza", "Pizza, homemade (thin crust, cheese and vegetables)", 220, 10, 7.5, 28, 2.2, 3, 3.2, 450, "1 slice", 100, ["pizza", "homemade pizza", "thin crust pizza", "veggie pizza", "margherita pizza"]],
  ["tacos", "Tacos, homemade (lean meat, corn tortilla)", 190, 13, 7.5, 17, 2.8, 1.5, 2.7, 330, "1 taco", 90, ["tacos", "taco", "homemade tacos", "chicken tacos", "fish tacos", "street tacos", "fajitas"]],
  ["burrito-bowl", "Burrito bowl, homemade (rice, beans, chicken)", 130, 9, 3, 17, 3, 1, 0.8, 280, "1 bowl", 400, ["burrito bowl", "rice bowl", "chicken and rice", "burrito", "homemade burrito", "rice and beans"]],
  ["cookies", "Cookies, chocolate chip", 490, 5, 24, 66, 2, 38, 9, 350, "1 cookie", 30, ["cookies", "cookie", "chocolate chip cookies", "homemade cookies"]],
  ["dark-chocolate", "Dark chocolate (70% or more)", 598, 7.8, 42.6, 45.9, 10.9, 24, 24.5, 20, "2 squares", 20, ["dark chocolate", "chocolate", "cacao"]],
  ["ice-cream", "Ice cream, plain (one scoop)", 207, 3.5, 11, 23.6, 0.7, 21, 6.8, 80, "1 scoop", 66, ["ice cream", "vanilla ice cream", "frozen yogurt", "gelato"]],
  ["popcorn", "Popcorn, air-popped", 387, 12.9, 4.5, 77.8, 14.5, 0.9, 0.6, 8, "3 cups", 24, ["popcorn", "air popped popcorn", "plain popcorn", "rice cakes"]],
  ["water", "Water or sparkling water (unsweetened)", 0, 0, 0, 0, 0, 0, 0, 0, "1 glass", 240, ["water", "sparkling water", "seltzer", "diet soda", "diet coke", "coke zero", "zero sugar soda", "club soda"]],
  ["coffee", "Coffee or tea (black, unsweetened)", 1, 0.1, 0, 0, 0, 0, 0, 2, "1 cup", 240, ["coffee", "black coffee", "tea", "green tea", "espresso", "americano", "unsweetened tea", "cold brew"]],
];

// The junk-food version of a basic: made at a restaurant or bought at a store. Every row carries its own numbers, from
// what the food is, not a multiple of the basic. [basicId, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases]
const TWINS = [
  ["chicken-breast", "Chicken nuggets, fast food", 296, 15, 18, 17, 1, 0.5, 3.5, 560, "6 nuggets", 96, ["chicken nuggets", "nuggets", "mcnuggets", "chicken tenders", "popcorn chicken", "chicken strips", "chicken"]],
  ["chicken-thigh", "Fried chicken, fast food", 274, 18.2, 18.5, 9, 0.4, 0, 4.9, 750, "1 piece", 120, ["fried chicken", "kfc", "kfc chicken", "popeyes", "fast food chicken", "fried chicken thigh", "chicken thigh"]],
  ["chicken-wings", "Chicken wings, fast food (fried)", 290, 20, 20, 7, 0.3, 1, 5, 900, "1 wing", 35, ["chicken wings", "chicken wing", "wings", "fast food wings", "buffalo wings", "buffalo wild wings", "wingstop", "fried wings", "takeout wings", "restaurant wings", "hot wings"]],
  ["chicken-sandwich", "Chicken sandwich, fast food (fried)", 250, 13.5, 11.5, 23, 1.2, 3, 2.2, 620, "1 sandwich", 200, ["chicken sandwich", "fried chicken sandwich", "chick fil a", "chickfila", "mcchicken", "spicy chicken sandwich", "crispy chicken sandwich", "chicken sandwich fast food"]],
  ["eggs", "Breakfast sandwich, fast food (egg and cheese)", 224, 12.4, 9.5, 21.9, 1.5, 2.2, 4.4, 560, "1 sandwich", 137, ["breakfast sandwich", "egg mcmuffin", "mcmuffin", "fast food eggs", "egg sandwich", "egg and cheese sandwich", "mcdonalds breakfast", "breakfast biscuit", "eggs"]],
  ["greek-yogurt", "Yogurt, sweetened store cup", 99, 4, 1.5, 18, 0, 15, 1, 55, "1 cup", 170, ["flavored yogurt", "yoplait", "chobani flip", "store yogurt", "sweet yogurt", "fruit yogurt", "parfait", "yogurt"]],
  ["cottage-cheese", "Cream cheese", 350, 6.2, 34.4, 5.5, 0, 3.8, 20, 314, "2 tbsp", 29, ["cream cheese", "philadelphia", "cream cheese spread", "cheese spread"]],
  ["milk", "Milkshake, fast food", 142, 3.4, 4, 23, 0, 18, 2.6, 70, "1 shake", 300, ["milkshake", "shake", "wendys frosty", "frosty", "fast food shake", "mcdonalds shake", "malt"]],
  ["salmon", "Salmon, restaurant (butter sauce)", 250, 21, 18, 1, 0, 0.3, 6, 420, "1 fillet", 170, ["restaurant salmon", "salmon with butter", "glazed salmon", "teriyaki salmon", "salmon"]],
  ["cod", "Fish, fried (fish sticks, fish and chips)", 250, 13, 13, 20, 1, 1.5, 2.5, 480, "1 serving", 140, ["fried fish", "fish sticks", "fish and chips", "fish fingers", "filet o fish", "fish sandwich", "battered fish", "fish fry", "fish"]],
  ["shrimp", "Shrimp, fried (breaded)", 245, 14, 13, 18, 1, 1, 2.2, 700, "1 serving", 120, ["fried shrimp", "popcorn shrimp", "shrimp tempura", "coconut shrimp", "breaded shrimp", "shrimp"]],
  ["tuna", "Tuna melt, deli", 260, 14, 14, 19, 1.2, 2.5, 5, 560, "1 sandwich", 200, ["tuna melt", "tuna salad sandwich", "subway tuna", "tuna sandwich", "tuna salad", "deli tuna", "tuna sub"]],
  ["turkey-breast", "Deli turkey, processed", 100, 17, 1.7, 4.2, 0, 3, 0.4, 1000, "3 slices", 60, ["deli meat", "lunch meat", "cold cuts", "processed turkey", "deli turkey", "sliced turkey", "turkey slices", "deli slices"]],
  ["ground-beef-90", "Burger, fast food", 260, 13, 13, 22, 1.3, 4.5, 5, 480, "1 burger", 210, ["burger", "hamburger", "cheeseburger", "big mac", "whopper", "quarter pounder", "fast food burger", "mcdonalds", "burger king", "wendys", "five guys", "in n out", "double cheeseburger", "sliders"]],
  ["sirloin", "Steak, restaurant (ribeye, butter)", 310, 23, 24, 0.5, 0, 0, 11, 420, "1 steak", 280, ["steak", "ribeye", "restaurant steak", "steakhouse", "t-bone", "prime rib", "texas roadhouse", "outback", "new york strip"]],
  ["pork-chop", "Bacon", 541, 37, 42, 1.4, 0, 0, 14, 1700, "2 slices", 16, ["bacon", "bacon strips", "bacon slices", "pork belly"]],
  ["chicken-sausage", "Hot dog with bun", 300, 10.2, 16.5, 26, 1, 4, 6, 800, "1 hot dog", 90, ["hot dog", "hotdog", "hot dogs", "corn dog", "bratwurst", "brat", "costco hot dog", "sausage", "pork sausage", "breakfast sausage", "frankfurter"]],
  ["tofu", "Tofu, fried (restaurant, with sauce)", 270, 15, 18, 12, 2, 4, 2.6, 520, null, 0, ["fried tofu", "crispy tofu", "general tso tofu", "restaurant tofu", "tofu"]],
  ["lentils", "Lentils, restaurant (dal with cream and butter)", 150, 6.5, 7, 15, 5, 2, 3.5, 380, null, 0, ["dal makhani", "restaurant dal", "restaurant lentils", "creamy lentils", "lentil curry"]],
  ["black-beans", "Baked beans, canned (sweet)", 105, 4.8, 0.9, 20.5, 4.1, 8.5, 0.3, 420, "1/2 cup", 130, ["baked beans", "canned beans", "refried beans", "bbq beans", "pork and beans", "beans"]],
  ["whey", "Protein bar, store-bought", 385, 30, 12, 40, 8, 12, 5, 330, "1 bar", 60, ["protein bar", "clif bar", "quest bar", "kirkland protein bar", "kind bar", "granola bar", "protein cookie", "rxbar", "power bar", "nature valley"]],
  ["potato", "French fries, fast food", 312, 3.4, 15, 41, 3.8, 0.3, 2.3, 210, "1 serving", 117, ["french fries", "fries", "mcdonalds fries", "fast food fries", "loaded fries", "hash browns", "hash brown", "tater tots", "potato wedges", "curly fries", "waffle fries"]],
  ["sweet-potato", "Sweet potato fries", 280, 2.5, 13, 38, 4.5, 9, 1.8, 300, "1 serving", 117, ["sweet potato fries", "candied yams", "sweet potato casserole"]],
  ["rice-cooked", "Fried rice, restaurant", 168, 4.7, 6, 24, 1.1, 1, 1.1, 400, "1 cup", 185, ["fried rice", "hibachi rice", "takeout rice", "panda express", "restaurant rice", "chicken fried rice", "lo mein", "chow mein", "chinese food", "rice"]],
  ["oats", "Oatmeal, instant flavored (packet)", 380, 9, 5, 76, 7, 28, 1, 500, "1 packet", 35, ["instant oatmeal", "flavored oatmeal", "quaker instant oatmeal", "maple brown sugar oatmeal", "oatmeal packet", "oatmeal"]],
  ["bread", "Bread, white (store-bought)", 266, 8.9, 3.3, 49, 2.4, 5.7, 0.7, 490, "1 slice", 32, ["white bread", "wonder bread", "store bread", "texas toast", "dinner rolls", "hawaiian rolls", "hamburger bun", "hot dog bun", "brioche", "bread", "toast"]],
  ["bagel", "Donut, glazed", 421, 5, 22.5, 50, 1.3, 21, 9.5, 340, "1 donut", 60, ["donut", "donuts", "doughnut", "doughnuts", "glazed donut", "krispy kreme", "dunkin", "pastry", "danish", "cinnamon roll", "croissant", "pop tart", "pop tarts", "toaster strudel", "scone"]],
  ["corn-tortilla", "Tortilla, large flour", 306, 8.2, 8, 49.4, 3.5, 2.5, 3, 650, "1 large tortilla", 70, ["flour tortilla", "large tortilla", "burrito tortilla", "wrap", "tortilla wrap", "naan", "pita bread", "tortilla"]],
  ["pasta", "Pasta, restaurant (alfredo)", 190, 6.5, 10, 19, 1.2, 1.5, 5.5, 380, "1 cup", 140, ["alfredo", "fettuccine alfredo", "restaurant pasta", "olive garden", "carbonara", "mac and cheese", "kraft mac and cheese", "lasagna", "baked ziti", "ravioli", "pasta"]],
  ["cereal", "Cereal, sugary", 380, 5, 3, 87, 3, 38, 0.8, 480, "1 cup", 40, ["sugary cereal", "frosted flakes", "froot loops", "lucky charms", "cinnamon toast crunch", "cocoa puffs", "captain crunch", "reeses puffs", "honey nut cheerios", "fruity pebbles", "cereal"]],
  ["pancakes", "Pancakes with syrup, restaurant", 280, 5, 9, 45, 1, 20, 3.5, 500, "3 pancakes with syrup", 230, ["pancakes with syrup", "ihop", "dennys", "waffles with syrup", "waffle house", "french toast sticks", "mcgriddle", "hotcakes", "eggo", "pancakes"]],
  ["banana", "Banana bread", 326, 4.3, 10.5, 54.6, 1.1, 30, 2.2, 300, "1 slice", 60, ["banana bread", "banana muffin", "banana nut bread", "banana cake"]],
  ["apple", "Apple pie", 300, 2.6, 14, 42, 2, 17, 7, 130, "1 slice", 120, ["apple pie", "mcdonalds apple pie", "apple fritter", "apple turnover", "caramel apple", "apple crisp", "pie", "cherry pie"]],
  ["pumpkin-pie", "Pumpkin pie, store-bought", 300, 3, 14, 42, 1.5, 24, 6, 300, "1 slice", 120, ["pumpkin pie", "store pumpkin pie", "costco pumpkin pie", "libbys pumpkin pie"]],
  ["orange", "Orange juice or juice drink, store-bought", 47, 0.5, 0.1, 11, 0.2, 9.5, 0, 5, "1 glass", 240, ["orange juice", "oj", "juice", "apple juice", "fruit juice", "lemonade", "sunny d", "fruit punch", "capri sun", "kool aid", "juice box", "cranberry juice", "grape juice"]],
  ["blueberries", "Muffin, store-bought (blueberry)", 377, 5, 17, 51, 1.3, 29, 3, 340, "1 muffin", 110, ["blueberry muffin", "muffin", "muffins", "bakery muffin", "costco muffin", "chocolate chip muffin", "store muffins"]],
  ["fruit", "Fruit snacks or sweetened dried fruit", 340, 3, 0.5, 81, 0, 52, 0, 90, "1 pouch", 25, ["fruit snacks", "gummies", "gummy bears", "welchs fruit snacks", "fruit roll up", "fruit by the foot", "fruit leather", "craisins", "dried cranberries", "dried mango"]],
  ["broccoli", "Broccoli with cheese sauce", 105, 4.5, 6.5, 7.5, 2, 2.2, 3.5, 380, "1 cup", 150, ["cheesy broccoli", "broccoli cheese", "broccoli and cheese", "broccoli casserole", "broccoli"]],
  ["spinach", "Spinach dip, creamy", 220, 4, 20, 6, 1, 2, 8, 480, "1/4 cup", 60, ["spinach dip", "spinach artichoke dip", "creamed spinach", "artichoke dip"]],
  ["carrots", "Carrots, glazed (butter and sugar)", 100, 0.8, 4.5, 14.5, 2.5, 11, 2.7, 180, "1/2 cup", 80, ["glazed carrots", "honey carrots", "candied carrots", "buttered carrots"]],
  ["vegetables", "Vegetables, restaurant (buttered or tempura)", 120, 2.5, 7.5, 11, 2.5, 3, 3, 380, "1 side", 150, ["buttered vegetables", "vegetable tempura", "tempura", "restaurant vegetables", "creamed vegetables", "green bean casserole", "vegetables"]],
  ["corn", "Corn, buttered or creamed (elote)", 140, 3, 7, 18, 2, 5, 3.5, 300, "1 serving", 130, ["buttered corn", "creamed corn", "elote", "street corn", "corn"]],
  ["salad", "Salad, restaurant (crispy chicken, creamy dressing)", 150, 8, 10, 7, 1.5, 2.5, 2.8, 380, "1 salad", 400, ["restaurant salad", "caesar salad", "cobb salad", "taco salad", "crispy chicken salad", "chicken caesar", "salad"]],
  ["soup", "Soup, canned or restaurant (creamy)", 90, 2.5, 5.5, 8, 0.6, 1.5, 2.5, 420, "1 bowl", 350, ["canned soup", "clam chowder", "cream of mushroom", "cream of chicken", "broccoli cheddar soup", "tomato bisque", "potato soup", "ramen", "instant noodles", "cup noodles", "soup"]],
  ["olive-oil", "Salad dressing, creamy (ranch)", 430, 1.3, 44.5, 5.9, 0, 4.7, 7, 900, "2 tbsp", 30, ["ranch", "ranch dressing", "salad dressing", "caesar dressing", "mayo", "mayonnaise", "creamy dressing", "blue cheese dressing", "thousand island"]],
  ["butter", "Margarine or buttery spread", 717, 0.2, 80.7, 0.7, 0, 0, 15, 750, "1 tbsp", 14, ["margarine", "buttery spread", "country crock", "butter spread", "shortening"]],
  ["peanut-butter", "Peanut butter, sweetened (store)", 576, 21.2, 48.5, 24.2, 6, 9.1, 9, 424, "1 tbsp", 16, ["jif", "skippy", "peter pan", "store peanut butter", "sweetened peanut butter", "peanut butter"]],
  ["almonds", "Trail mix or candied nuts", 490, 13, 30, 45, 6, 30, 6, 150, "1 handful", 40, ["trail mix", "candied nuts", "honey roasted nuts", "chocolate almonds", "honey roasted peanuts", "nuts"]],
  ["avocado", "Guacamole with chips, restaurant", 300, 4, 19, 30, 6, 1.5, 3, 420, "1 serving", 120, ["guacamole and chips", "chips and guac", "chips and guacamole", "restaurant guacamole", "loaded guacamole"]],
  ["cheese-cheddar", "Cheese, processed (American, nacho)", 330, 17, 26, 6, 0, 5, 15, 1400, "1 slice", 21, ["american cheese", "velveeta", "nacho cheese", "cheese sauce", "kraft singles", "queso", "cheese dip", "mozzarella sticks", "cheese"]],
  ["honey", "Sugar, white or brown", 387, 0, 0, 100, 0, 100, 0, 1, "1 tsp", 4, ["sugar", "brown sugar", "table sugar", "powdered sugar", "corn syrup", "pancake syrup"]],
  ["turkey-sandwich", "Sandwich, fast-food deli", 250, 12, 11, 26, 1.5, 3.5, 3.5, 650, "1 six-inch sub", 240, ["subway sandwich", "subway", "fast food sandwich", "deli sub", "panera", "jimmy johns", "club sandwich", "blt", "philly cheesesteak", "sandwich shop", "sandwich", "turkey sandwich", "turkey sub"]],
  ["pizza", "Pizza, delivery (pepperoni)", 290, 12, 13, 31, 1.8, 3.5, 5.5, 700, "1 slice", 110, ["pepperoni pizza", "dominos", "pizza hut", "papa johns", "little caesars", "delivery pizza", "frozen pizza", "cheese pizza", "deep dish", "meat lovers", "costco pizza", "pizza rolls", "calzone", "pizza"]],
  ["tacos", "Tacos, fast food", 226, 9, 13, 18, 3, 1.5, 5, 420, "1 taco", 78, ["taco bell", "crunchy taco", "nachos", "quesadilla", "crunchwrap", "chalupa", "del taco", "enchiladas", "taquitos", "tacos", "taco"]],
  ["burrito-bowl", "Burrito, restaurant", 200, 9, 7.5, 24, 2.8, 1.2, 3, 480, "1 burrito", 500, ["burrito", "chipotle", "chipotle burrito", "qdoba", "breakfast burrito", "bean burrito", "frozen burrito", "chimichanga"]],
  ["cookies", "Cookies, store-bought", 478, 4.5, 20.5, 70, 2.5, 40, 6.5, 400, "3 cookies", 34, ["oreos", "oreo", "chips ahoy", "store bought cookies", "store cookies", "bakery cookies", "mcdonalds cookies", "frosted cookies", "double stuf", "cookies", "cookie"]],
  ["dark-chocolate", "Candy bar or candy", 491, 7.5, 24, 61, 2.3, 50, 9, 240, "1 bar", 52, ["candy", "candy bar", "snickers", "reeses", "peanut butter cups", "kit kat", "twix", "milk chocolate", "hersheys", "chocolate bar", "skittles", "starburst", "sour patch", "nutella", "milky way", "butterfinger", "m and ms", "chocolate"]],
  ["ice-cream", "Ice cream, premium or sundae", 270, 4.3, 16, 28, 0.5, 24, 9.5, 90, "1 serving", 150, ["ben and jerrys", "haagen dazs", "sundae", "dairy queen", "blizzard", "mcflurry", "ice cream cone", "ice cream sandwich", "banana split", "cold stone", "ice cream"]],
  ["popcorn", "Chips (potato or tortilla)", 536, 7, 34, 53, 4.4, 0.4, 5, 525, "1 small bag", 28, ["chips", "potato chips", "tortilla chips", "doritos", "lays", "pringles", "cheetos", "ruffles", "fritos", "crisps", "bag of chips", "kettle chips", "takis", "chips and salsa", "movie popcorn", "buttered popcorn"]],
  ["water", "Soda, regular", 42, 0, 0, 10.6, 0, 10.6, 0, 4, "1 can", 355, ["soda", "coke", "coca cola", "pepsi", "sprite", "mountain dew", "dr pepper", "pop", "soft drink", "cola", "root beer", "fanta", "ginger ale", "sweet tea", "energy drink", "red bull", "monster", "gatorade", "powerade", "sports drink"]],
  ["coffee", "Coffee drink, sweetened", 80, 1, 3, 12, 0, 11.5, 2, 45, "1 medium (16 oz)", 470, ["frappuccino", "latte", "mocha", "starbucks", "sweet coffee", "caramel macchiato", "pumpkin spice latte", "coffee with cream and sugar", "cappuccino", "chai latte", "boba", "bubble tea", "milk tea"]],
];

// Junk food with no home-made version. Alcohol carries its grams: it is 7 kcal a gram and belongs to no macro.
// [id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases, alcohol g]
const EXTRAS = [
  ["chocolate-milk-junk", "Chocolate milk, store-bought", 83, 3.2, 3.4, 10.3, 0.8, 9.5, 2.1, 60, "1 glass", 240, ["chocolate milk", "flavored milk", "strawberry milk"], 0],
  ["beer-junk", "Beer", 43, 0.5, 0, 3.6, 0, 0, 0, 4, "1 can or bottle", 355, ["beer", "lager", "ipa", "ale", "light beer", "bud light", "coors", "corona", "michelob", "michelob ultra", "modelo", "hard seltzer", "white claw", "cider"], 3.9],
  ["wine-junk", "Wine", 83, 0.1, 0, 2.6, 0, 0.8, 0, 5, "1 glass", 150, ["wine", "red wine", "white wine", "champagne", "prosecco", "sake"], 10.4],
  ["cocktail-junk", "Cocktail or mixed drink", 120, 0, 0, 10, 0, 9.5, 0, 10, "1 drink", 220, ["cocktail", "margarita", "mixed drink", "rum and coke", "mojito", "long island", "vodka cranberry", "pina colada", "daiquiri", "martini", "whiskey sour"], 11.4],
  ["liquor-junk", "Liquor, straight", 231, 0, 0, 0, 0, 0, 0, 1, "1 shot", 44, ["liquor", "vodka", "whiskey", "whisky", "tequila", "rum", "gin", "bourbon", "shot", "scotch", "brandy"], 33],
  ["hard-seltzer-junk", "Hard seltzer", 30, 0, 0, 1.5, 0, 1, 0, 5, "1 can", 355, ["hard seltzer", "truly", "white claw", "high noon", "noon", "hard sparkling water"], 3.9],
  ["hard-cider-junk", "Orchard hard brew", 55, 0, 0, 6, 0, 5, 0, 5, "1 bottle", 355, ["hard cider", "angry orchard", "angry", "orchard brew"], 3.9],
  ["hard-lemonade-junk", "Hard cooler", 66, 0, 0, 10, 0, 9.5, 0, 10, "1 bottle", 330, ["hard cooler", "hard lemonade", "mikes hard", "mikes", "mike's", "twisted tea"], 4],
  ["soju-junk", "Soju", 115, 0, 0, 2, 0, 2, 0, 5, "1 shot", 60, ["soju"], 16],
  ["aperol-spritz-junk", "Aperol spritz", 78, 0, 0, 8, 0, 7, 0, 5, "1 glass", 180, ["aperol spritz", "aperol", "spritz"], 7],
  ["cream-liqueur-junk", "Cream liqueur", 290, 3, 13, 25, 0, 22, 8, 80, "1 shot", 40, ["cream liqueur", "baileys", "irish cream"], 13],
  ["flavored-liquor-junk", "Flavored liquor", 230, 0, 0, 12, 0, 11, 0, 5, "1 shot", 45, ["flavored liquor", "fireball", "jagermeister", "jager", "schnapps", "kahlua", "cinnamon whiskey"], 26],
  ["bacon-cheeseburger-junk", "Bacon cheeseburger, fast food", 280, 15, 17, 22, 1.5, 6, 7, 600, "1 burger", 300, ["bacon cheeseburger", "baconator", "wendys baconator", "bacon burger"], 0],
];

// The pantry: supplements and everyday items the big table does not carry, so a search for them finds a food. They are
// searched like the basics but are never planned into a meal. Label values, per 100 g.
// [id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases, junk 0|1, pureFiber 0|1]
// pureFiber: almost all its carbs are unfermentable fiber, so its calories count as protein*4 + fat*9 + non-fiber
// carbs*4 (fiber itself counts ~0) instead of the label-style figure. Psyllium husk is the case: 1 tbsp is ~2
// metabolizable calories, not 17.
const PANTRY = [
  ["plant-protein", "Plant protein powder", 383, 70, 7, 10, 4, 1, 1.5, 900, "1 scoop", 33, ["plant protein", "plant protein powder", "plant based protein", "plant based protein powder", "vegan protein", "vegan protein powder", "pea protein", "pea protein powder", "rice protein", "vegan protein shake", "plant protein shake"], 0],
  ["casein-protein", "Casein protein powder", 365, 80, 1.5, 8, 1, 3, 1, 250, "1 scoop", 33, ["casein", "casein protein", "casein powder", "micellar casein", "night protein"], 0],
  ["protein-shake-rtd", "Protein shake, ready to drink", 50, 9, 0.9, 1.5, 0.3, 0.6, 0.3, 110, "1 bottle (11 fl oz)", 340, ["protein shake", "ready to drink protein shake", "premier protein", "fairlife protein shake", "core power", "muscle milk", "bottled protein shake", "protein drink", "orgain", "owyn", "orgain protein shake", "owyn protein shake"], 0],
  ["collagen-peptides", "Collagen peptides", 360, 90, 0, 0, 0, 0, 0, 300, "1 scoop", 10, ["collagen", "collagen peptides", "collagen powder", "collagen protein", "vital proteins"], 0],
  ["creatine", "Creatine monohydrate", 0, 0, 0, 0, 0, 0, 0, 0, "1 scoop", 5, ["creatine", "creatine monohydrate", "creatine powder"], 0],
  ["psyllium-husk", "Psyllium husk", 190, 2, 0.6, 85, 83, 0, 0.1, 10, "1 tbsp", 9, ["psyllium husk", "psyllium", "husk", "psyllium husk powder", "psyllium fiber", "fiber supplement", "fiber powder", "metamucil"], 0, 1],
  ["kirkland-protein-bar", "Protein bar, Kirkland Signature", 317, 35, 11.7, 26.7, 16.7, 3.3, 4.2, 300, "1 bar", 60, ["kirkland protein bar", "kirkland bar", "costco protein bar", "kirkland signature protein bar"], 1],
  ["quest-protein-bar", "Protein bar, Quest", 317, 33.3, 11.7, 30, 21.7, 1.7, 4.2, 420, "1 bar", 60, ["quest protein bar", "quest bar"], 1],
  ["coconut-milk-canned", "Coconut milk, canned (full-fat)", 197, 2, 21.3, 2.8, 0, 2.8, 18.9, 13, "1/4 cup", 60, ["coconut milk", "canned coconut milk", "full fat coconut milk"], 0],
  ["pb-cookie-homemade", "Peanut butter cookie, homemade", 486, 14.3, 28.6, 45.7, 2.9, 28.6, 7, 330, "1 cookie", 35, ["peanut butter cookie", "peanut butter cookies", "pb cookie", "homemade peanut butter cookie"], 0],
  ["hazelnut-chocolate-treat", "Hazelnut chocolate treat", 584, 8, 40, 48, 3, 40, 14, 60, "1 piece", 12.5, ["hazelnut chocolate", "hazelnut chocolate treat", "ferrero rocher", "hazelnut truffle"], 1],
  ["seitan", "Seitan", 143, 25, 2, 4, 1, 0, 0.5, 300, "3.5 oz", 100, ["seitan", "wheat gluten", "wheat meat", "seitan strips"], 0],
  ["muesli", "Muesli", 355, 10, 8, 65, 9, 18, 1.5, 20, "1/2 cup", 50, ["muesli", "bircher muesli", "untoasted muesli"], 0],
  ["overnight-oats", "Overnight oats", 130, 5, 3.5, 22, 3, 8, 0.5, 60, "1 jar", 200, ["overnight oats", "overnight oatmeal", "cold oats", "overnight", "refrigerator oats"], 0],
  ["chicken-tikka-masala", "Chicken tikka masala", 130, 12, 7, 6, 1, 3, 3, 400, "1 cup", 240, ["chicken tikka masala", "tikka masala", "tikka", "masala", "butter chicken"], 1],
  ["chicken-shawarma", "Chicken shawarma", 175, 20, 10, 3, 0.5, 1, 2.5, 450, "1 serving", 150, ["chicken shawarma", "shawarma", "shawarma chicken"], 1],
  ["sashimi", "Sashimi", 135, 22, 4.5, 0.5, 0, 0, 1, 400, "6 pieces", 120, ["sashimi", "salmon sashimi", "tuna sashimi", "raw fish"], 0],
  ["filet-mignon", "Filet mignon", 220, 26, 12, 0, 0, 0, 5, 60, "1 steak", 170, ["filet mignon", "filet", "mignon", "beef tenderloin", "tenderloin steak", "tenderloin"], 0],
  ["shirataki", "Shirataki noodles", 10, 0.5, 0, 3, 2.5, 0, 0, 0, "1 pack", 200, ["shirataki", "shirataki noodles", "miracle noodles", "konjac noodles", "konjac"], 0],
  ["breadcrumbs", "Breadcrumbs", 395, 13, 5, 72, 4, 4, 1, 700, "1/4 cup", 30, ["breadcrumbs", "bread crumbs", "panko", "panko breadcrumbs"], 0],
  ["pb2", "Powdered peanut butter", 375, 42, 12.5, 42, 17, 8, 2, 750, "2 tbsp", 12, ["pb2", "pb 2", "powdered peanut butter", "peanut butter powder", "defatted peanut butter"], 0],
  ["pbj-sandwich", "Peanut butter and jelly sandwich", 300, 10, 15, 33, 2, 14, 3, 350, "1 sandwich", 90, ["peanut butter and jelly sandwich", "pbj sandwich", "pbj", "pb and j", "uncrustables", "peanut butter jelly sandwich", "peanut butter jelly"], 0],
  ["zero-sweetener", "Zero-calorie sweetener", 0, 0, 0, 0, 0, 0, 0, 0, "1 packet", 1, ["zero calorie sweetener", "zero-calorie sweetener", "truvia", "erythritol", "stevia", "splenda", "sugar substitute", "monk fruit", "swerve", "allulose", "xylitol"], 0],
  ["sprouted-bread", "Sprouted grain bread", 240, 9, 1.5, 44, 6, 1, 0, 300, "1 slice", 34, ["sprouted grain bread", "ezekiel", "ezekiel bread", "sprouted bread", "flourless bread"], 0],
  ["baking-mix", "Baking mix", 390, 10, 12, 68, 3, 8, 3, 1365, "1/2 cup", 60, ["baking mix", "bisquick", "pancake mix", "biscuit mix"], 0],
  ["protein-pancake-mix", "Protein pancake mix", 358, 26, 4, 57, 9, 19, 1, 717, "1/2 cup mix", 53, ["protein pancake mix", "kodiak", "kodiak cakes", "protein pancakes"], 0],
  ["sports-drink", "Sports drink", 25, 0, 0, 6, 0, 5.5, 0, 55, "1 bottle", 500, ["sports drink", "gatorade", "powerade", "body armor", "bodyarmor", "prime hydration"], 1],
  ["lunchables", "Lunchables", 330, 13, 19, 26, 1, 12, 8, 1100, "1 pack", 90, ["lunchables", "lunchable", "crackers cheese meat pack"], 1],
  ["canned-pasta", "Canned pasta", 70, 3, 1, 13, 1, 5, 0, 350, "1 cup", 250, ["canned pasta", "spaghettios", "spaghetti os", "canned spaghetti", "chef boyardee"], 1],
  ["bulletproof-coffee", "Coffee with butter", 65, 0.5, 7, 0.5, 0, 0, 3, 5, "1 mug", 350, ["bulletproof coffee", "bulletproof", "butter coffee", "keto coffee"], 0],
  ["shortening", "Shortening", 880, 0, 100, 0, 0, 0, 25, 0, "1 tbsp", 13, ["shortening", "crisco", "vegetable shortening"], 0],
  ["mongolian-beef", "Mongolian beef", 200, 16, 12, 9, 1, 7, 2.5, 600, "1 serving", 200, ["mongolian beef", "mongolian"], 1],
  ["matcha-powder", "Matcha powder", 300, 30, 6, 39, 10, 0, 1, 10, "1 tsp", 2, ["matcha", "matcha powder", "matcha latte", "green tea powder"], 0],
  ["prebiotic-soda", "Prebiotic soda", 15, 0, 0, 4, 2, 2, 0, 5, "1 can", 355, ["prebiotic soda", "olipop", "poppi"], 0],
  ["tvp", "Textured vegetable protein", 330, 50, 2, 30, 15, 5, 0, 10, "1/2 cup dry", 50, ["textured vegetable protein", "tvp", "textured soy protein", "soy chunks"], 0],
  ["black-eyed-peas", "Black-eyed peas", 115, 8, 0.5, 20, 5, 4, 0.2, 250, "1/2 cup", 85, ["black eyed peas", "blackeyed peas", "eyed peas", "eyed", "black eye peas"], 0],
  ["fruit-nut-bar", "Fruit and nut bar", 400, 8, 18, 58, 6, 35, 2, 100, "1 bar", 45, ["fruit and nut bar", "larabar", "lara bar", "fruit nut bar", "nut bar"], 1],
  ["bcaa", "BCAA powder", 400, 100, 0, 0, 0, 0, 0, 50, "1 scoop", 10, ["bcaa", "bcaas", "branched chain amino acids", "amino acids", "essential amino acids", "eaa"], 0],
  ["multivitamin", "Multivitamin", 0, 0, 0, 0, 0, 0, 0, 0, "1 tablet", 1, ["multivitamin", "multi vitamin", "vitamins", "vitamin"], 0],
];

const portionsOf = (label, grams) => (label && grams > 0 ? [{ label, grams }] : []);
function basicFood([id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases]) {
  return { id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portions: portionsOf(portionLabel, portionGrams), phrases, junk: false, basicId: null };
}
function junkTwin([basicId, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases]) {
  return { id: `${basicId}-junk`, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portions: portionsOf(portionLabel, portionGrams), phrases, junk: true, basicId };
}
function junkOnly([id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases, alcohol]) {
  return { id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, ...(alcohol ? { alcohol } : {}), portions: portionsOf(portionLabel, portionGrams), phrases, junk: true, basicId: null };
}

export const SIMPLE_BASICS = BASICS.map(basicFood);
const byId = new Map(SIMPLE_BASICS.map(f => [f.id, f]));
function pantryFood([id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portionLabel, portionGrams, phrases, junk, pureFiber]) {
  return { id, name, kcal, protein, fat, carbs, fiber, sugar, satFat, sodiumMg, portions: portionsOf(portionLabel, portionGrams), phrases, junk: !!junk, basicId: null, pantry: true, ...(pureFiber ? { pureFiber: true } : {}) };
}
/** The foods a meal plan is built from: the basics, their junk-food versions and the junk food with no plain version. */
export const SIMPLE_FOODS = [...SIMPLE_BASICS, ...TWINS.map(junkTwin), ...EXTRAS.map(junkOnly)];
/** Supplements and everyday items the big table lacks: found by search, never planned into a meal. */
export const PANTRY_FOODS = PANTRY.map(pantryFood);
/** Every food of this table, as a search reads it. */
export const SEARCH_FOODS = [...SIMPLE_FOODS, ...PANTRY_FOODS];
export const SIMPLE_BY_ID = new Map(SEARCH_FOODS.map(f => [f.id, f]));
const BY_NAME = new Map(SEARCH_FOODS.map(f => [f.name.toLowerCase(), f]));
export const isJunkFood = f => !!(f && (f.junk || (typeof f === "string" && f.endsWith("-junk"))));
export const basicOf = f => {
  const id = typeof f === "string" ? f : f?.basicId || f?.id;
  if (!id) return null;
  const food = typeof f === "object" && f?.id ? f : SIMPLE_BY_ID.get(id);
  if (food?.basicId) return byId.get(food.basicId) || null;
  return byId.get(id) || null;
};

// ---------- Search relevance ----------
const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019\u02bc`´']/g, "");
const wordsOf = s => fold(s).split(/[^a-z0-9%]+/).filter(Boolean);
// Words a person types that name no food ("bagel with cream cheese", "a slice of pizza").
const FILLER = new Set(["a", "an", "and", "the", "with", "of", "on", "in", "my", "some", "plus", "w", "or", "for", "from", "at", "to", "cup", "cups", "slice", "slices", "piece", "pieces", "bowl", "serving", "homemade"]);
/** The words of a search: filler dropped, unless nothing else is left. */
export function queryWords(query) {
  const all = wordsOf(query), kept = all.filter(w => !FILLER.has(w));
  return kept.length ? kept : all;
}
/** The name without its qualifier: "Chicken wings, baked" is "chicken wings". */
export const plainNameOf = f => fold(f?.name).replace(/\(.*?\)/g, "").replace(/,.*$/, "").trim();
/** Every way a food is named, as word lists: its plain name, its full name with any brand, and each phrase. */
export function foodPhrases(food) {
  const out = [wordsOf(plainNameOf(food)), wordsOf([food?.name, food?.brand].filter(Boolean).join(" ")), ...(food?.phrases || []).map(wordsOf)];
  return out.filter(p => p.length);
}
// Two spellings of one word, read as the first.
const ALT_WORD = { bbq: "barbecue", barbeque: "barbecue" };
const berry = (w, q) => w.length > 4 && w.endsWith("ies") && `${w.slice(0, -3)}y` === q; // "berries" is "berry"
const same = (a, b) => {
  const w = ALT_WORD[a] || a, q = ALT_WORD[b] || b;
  return w === q || w === `${q}s` || `${w}s` === q || w === `${q}es` || `${w}es` === q || berry(w, q) || berry(q, w);
};
/** Two words are the same word: singular or plural ("potato", "potatoes"; "berry", "berries"), or two spellings of it. */
export const sameWord = same;
/**
 * How well one phrase answers the query words: every query word must be a word of this phrase (or start one). A phrase
 * the query names in full outranks a longer phrase that only contains it, so "chips" is chips before banana chips and
 * "wheat bread" is not white bread. Returns 0 when a word is missing.
 */
export function phraseHit(phrase, q) {
  let score = 0, exact = 0, last = -1, inOrder = true;
  const used = new Set();
  for (const w of q) {
    let at = phrase.findIndex((p, i) => !used.has(i) && same(p, w));
    const whole = at >= 0;
    if (at < 0 && w.length > 1) at = phrase.findIndex((p, i) => !used.has(i) && p.startsWith(w));
    if (at < 0) return 0;
    used.add(at);
    if (at < last) inOrder = false;
    last = at;
    score += whole ? 10 : 5;
    if (whole) exact++;
  }
  const cover = used.size / phrase.length;
  return score + 60 * cover + (exact === q.length && phrase.length === q.length ? 100 : 0) + (inOrder ? 5 : 0);
}
/** Best phrase of a food for the query words; 0 when no single phrase holds them all. */
export function phraseScore(food, q, phrases = foodPhrases(food)) {
  if (!q?.length) return 0;
  let best = 0;
  for (const p of phrases) best = Math.max(best, phraseHit(p, q));
  if (best > 0 && plainNameOf(food) === q.join(" ")) best += 500; // the query is this food's own name
  return best;
}
/**
 * For a query no single food answers ("bagel with cream cheese"): the foods that answer part of it. Each food scores by
 * the query words its best phrase holds, and a phrase that is half or more other words does not count. Returns
 * { score, key } (key: the words matched) or null.
 */
export function partHit(food, q, phrases = foodPhrases(food)) {
  if ((q?.length || 0) < 2) return null;
  let best = null;
  for (const p of phrases) {
    const got = q.filter(w => p.some(x => same(x, w)));
    if (!got.length || got.length / p.length <= 0.5) continue;
    const score = got.length * 20 + 30 * (got.length / p.length) - (q.length - got.length) * 8;
    if (!best || score > best.score) best = { score, key: got.join(" ") };
  }
  return best;
}

/** The food a log entry is: by its id, else by its exact name (entries saved before ids were kept). */
export const entryFood = (e, lookup) => (typeof lookup === "function" ? lookup(e?.foodId) : lookup?.get?.(e?.foodId)) || SIMPLE_BY_ID.get(e?.foodId) || BY_NAME.get(String(e?.name || "").toLowerCase()) || null;
/** Points one junk-food serving costs, and the most junk food can cost in a day. */
export const JUNK_POINTS = 8, JUNK_CAP = 40, MACRO_CAP = 45;
/** Points one banned-food serving costs, and the most banned food can cost in a day. Banned is always overate. */
export const BANNED_POINTS = 12, BANNED_CAP = 36;
/**
 * The daily nutrition score, 0-100. A day starts at 100.
 *  - Junk food: 8 points a serving, up to 40. A serving is the food's labeled serving (for a food of the big table,
 *    the serving its entry saved as `servingG`), or 100 g.
 *  - Banned food: 12 points a serving, up to 36. Logging a food you banned counts as overate.
 *  - Targets: missing the day's protein, fat, carbs, calories, fiber or sugar limit costs up to 45 more.
 *  - Without targets only junk food, banned food and heavy sugar count.
 * While a day is still open (`final: false`) only what cannot be undone is scored: junk food, banned food and going
 * over. What is still short (protein, calories, fiber, a macro under its target) is returned in `toGo` and costs
 * points once the day is over. `lookup` resolves a food id to its food; an entry may also carry `junk: true` itself.
 * `bannedIds` is the player's banned food ids (entries with a matching foodId count even without a lookup).
 * Returns { score, deductions: [{ points, reason, kind }], junkServings, bannedServings, overate, toGo: [{ reason, amount, unit }] }.
 * `overate` is true when a banned food was logged or the day is over its calorie target.
 */
export function nutritionScoreDay(entries, targets, lookup, { final = true, bannedIds = [] } = {}) {
  const deductions = [], toGo = [];
  const servingGrams = f => {
    const p = f?.portions?.[0];
    const g = Number(p?.grams ?? (Array.isArray(p) ? p[1] : NaN));
    return g > 0 ? g : 100;
  };
  const banned = new Set((bannedIds || []).map(String).filter(Boolean));
  let junkServings = 0, bannedServings = 0;
  const totals = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0 };
  for (const e of entries || []) {
    const grams = Number(e?.grams) || 0;
    for (const k in totals) totals[k] += Number(e?.[k]) || 0;
    const food = entryFood(e, lookup);
    const isBanned = !!e?.banned || banned.has(String(e?.foodId || "")) || banned.has(String(food?.id || ""));
    // A food of the big table is known only by what its entry kept: the size of one serving, saved when it was logged.
    const one = food ? servingGrams(food) : Number(e?.servingG) > 0 ? Number(e.servingG) : 100;
    if (isBanned) bannedServings += grams / one;
    else if (e?.junk || isJunkFood(food)) junkServings += grams / one;
  }
  junkServings = Math.round(junkServings * 10) / 10;
  bannedServings = Math.round(bannedServings * 10) / 10;
  if (junkServings > 0) deductions.push({ points: Math.min(JUNK_CAP, Math.max(1, Math.round(junkServings * JUNK_POINTS))), kind: "junk", reason: `${junkServings} junk-food serving${junkServings === 1 ? "" : "s"}` });
  if (bannedServings > 0) deductions.push({ points: Math.min(BANNED_CAP, Math.max(1, Math.round(bannedServings * BANNED_POINTS))), kind: "banned", reason: `${bannedServings} banned-food serving${bannedServings === 1 ? "" : "s"}` });
  const t = targets || {};
  const macro = [], short = (points, reason, amount, unit) => { if (final) macro.push({ points, reason, kind: "short" }); else toGo.push({ reason, amount: Math.round(amount), unit }); };
  if (t.kcal > 0) {
    if (t.proteinG > 0 && totals.protein < t.proteinG) short(Math.min(15, Math.round(((t.proteinG - totals.protein) / t.proteinG) * 15)), "protein short of target", t.proteinG - totals.protein, "g protein");
    for (const [got, want, name] of [[totals.fat, t.fatG, "fat"], [totals.carbs, t.carbsG, "carbs"]]) {
      if (!(want > 0)) continue;
      const d = Math.abs(got - want) / want;
      if (d <= 0.3) continue;
      const points = Math.min(10, Math.round(((d - 0.3) / 0.7) * 10));
      if (got > want) macro.push({ points, reason: `${name} over target`, kind: "over" });
      else short(points, `${name} under target`, want - got, `g ${name}`);
    }
    const kd = Math.abs(totals.kcal - t.kcal) / t.kcal;
    if (kd > 0.2) {
      const points = Math.min(10, Math.round(((kd - 0.2) / 0.8) * 10));
      if (totals.kcal > t.kcal) macro.push({ points, reason: "over calorie target", kind: "over" });
      else short(points, "under calorie target", t.kcal - totals.kcal, "kcal");
    }
    if (totals.fiber < 15) short(5, "low fiber", 15 - totals.fiber, "g fiber");
    if (totals.sugar > 50) macro.push({ points: Math.min(10, Math.round((totals.sugar - 50) / 5)), reason: "high sugar", kind: "over" });
    let over = macro.reduce((s, d) => s + d.points, 0) - MACRO_CAP;
    for (let i = macro.length - 1; i >= 0 && over > 0; i--) { const cut = Math.min(macro[i].points, over); macro[i].points -= cut; over -= cut; }
  } else if (totals.sugar > 60) {
    macro.push({ points: Math.min(10, Math.round((totals.sugar - 60) / 6)), reason: "high sugar", kind: "over" });
  }
  const live = [...deductions, ...macro].filter(d => d.points > 0);
  const overate = bannedServings > 0 || live.some(d => d.kind === "over" && d.reason === "over calorie target");
  return { score: Math.max(0, Math.min(100, 100 - live.reduce((s, d) => s + d.points, 0))), deductions: live, junkServings, bannedServings, overate, toGo };
}

/** Row layout for diet-food-search's generic table. Phrases keep their edges ("a|b|c") so a search reads them one at a time. */
export const SIMPLE_FIELDS = ["id", "name", "kcal", "protein", "fat", "carbs", "fiber", "sugar", "satFat", "sodiumMg", "alcohol", "portions", "common", "phrases", "junk", "basicId", "pureFiber"];
export function simpleTable() {
  return {
    fields: SIMPLE_FIELDS,
    foods: SEARCH_FOODS.map(f => [f.id, f.name, f.kcal, f.protein, f.fat, f.carbs, f.fiber ?? 0, f.sugar ?? 0, f.satFat ?? 0, f.sodiumMg ?? 0, f.alcohol ?? null,
      (f.portions || []).map(p => [p.label, p.grams]), f.junk ? 0 : 1, (f.phrases || []).join("|"), f.junk ? 1 : 0, f.basicId || null, f.pureFiber ? 1 : 0]),
  };
}
