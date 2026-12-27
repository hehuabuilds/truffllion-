import { normalize, singularWord } from "../words";
import type { BankAnswer, BankQuestion, CuratedTier } from "./types";

/** Questions with nameless tools, places, people or oddities among their answers: not a source of foods. */
const NOT_FOOD = new Set([
  "cooking-method", "kitchen-tool", "in-fridge", "picnic", "vending-machine", "cake-ingredient", "animal-eat",
  "fast-food-chain", "crisp-flavour", "supermarket", "chef", "fictional-food", "food-show", "place-name-food",
  "animal-name-food", "colour-name-food", "food-idiom", "cuisine", "place-to-eat", "food-job", "beef-cut",
  "lunchbox", "christmas", "thanksgiving", "camping", "party-food", "hangover",
]);

const letters = (s: string) => normalize(s).replace(/[^a-z]/g, "");

/** One key for "pear" and "Pears". */
const keyOf = (name: string) => normalize(name).split(" ").map(singularWord).join("");

/**
 * Every food name that fits. The commons are picked by hand; the rest take the tier of the question
 * where they come to mind most easily, but at least uncommon.
 */
function gather(foods: BankQuestion[], fits: (name: string) => boolean, common: string, extra = ""): BankAnswer[] {
  const found = new Map<string, BankAnswer>();
  const pick = (list: string, tier: CuratedTier) => {
    for (const name of list.split(", ").filter(Boolean)) found.set(keyOf(name), { canon: name, names: [name], tier });
  };
  pick(common, 1);
  pick(extra, 2);
  for (const q of foods) {
    if (NOT_FOOD.has(q.id)) continue;
    for (const a of q.answers) {
      const names = a.names.filter(fits);
      if (!names.length) continue;
      const have = names.map((n) => found.get(keyOf(n))).find(Boolean);
      const tier = Math.max(a.tier, 2) as CuratedTier;
      if (!have) {
        const answer: BankAnswer = { canon: names[0], names, tier };
        for (const n of names) found.set(keyOf(n), answer);
      } else {
        have.tier = Math.min(have.tier, tier) as CuratedTier;
        // "Fig" as well as "Figs"
        for (const n of names) if (keyOf(n) === keyOf(have.canon) && !have.names.includes(n)) have.names.push(n);
      }
    }
  }
  return [...new Set(found.values())];
}

const LETTERS: [string, string][] = [
  ["B", "Bread, Banana, Butter, Beef, Bacon, Broccoli, Beans, Burger, Biscuit, Blueberry, Beer"],
  ["C", "Cheese, Chicken, Carrot, Cake, Chocolate, Chips, Cookie, Cucumber, Corn, Cabbage, Coffee, Curry"],
  ["G", "Grapes, Garlic, Ginger, Grapefruit, Gravy, Guacamole, Green beans, Gum, Goat"],
  ["M", "Milk, Mango, Mushroom, Melon, Meat, Muffin, Mayonnaise, Mustard, Macaroni, Mash"],
  ["P", "Pizza, Pasta, Potato, Pineapple, Peach, Pear, Pork, Pepper, Peas, Pancake, Pie, Popcorn"],
  ["S", "Strawberry, Sandwich, Soup, Salad, Sausage, Spaghetti, Salmon, Steak, Spinach, Sugar, Salt, Sushi"],
  ["T", "Tomato, Toast, Tea, Tuna, Taco, Turkey, Tofu, Toffee, Turnip, Trifle"],
];

/** Word games over every food in the bank so far, so almost any real food counts. */
export function wordplay(foods: BankQuestion[]): BankQuestion[] {
  const single = (n: string, length: number) => !/[\s-]/.test(n) && letters(n).length === length;
  return [
    ...LETTERS.map(([letter, common]) => ({
      id: `starts-with-${letter.toLowerCase()}`,
      prompt: `Name a food or drink starting with ${letter}.`,
      example: common.split(", ")[0],
      answers: gather(foods, (n) => letters(n)[0] === letter.toLowerCase(), common),
      dishes: false,
      rule: (typed: string) => letters(typed)[0] === letter.toLowerCase(),
    })),
    ...([
      [4, "four", "Cake, Rice, Beef, Fish, Pork, Lamb, Milk, Corn, Soup, Taco, Pear, Eggs", "Chip, Nuts, Buns, Pies, Figs, Oats, Peas, Yams, Teas, Hams, Ribs, Subs"],
      [5, "five", "Bread, Apple, Pizza, Pasta, Bacon, Steak, Mango, Grape, Lemon, Peach, Curry, Sushi", "Pears, Plums, Limes, Dates, Beans, Chips, Tacos, Wraps, Cakes, Leeks, Kiwis, Wings, Beets, Rolls, Tarts, Soups, Mints, Bagel, Honey"],
    ] as const).map(([n, word, common, extra]) => ({
      id: `${word}-letters`,
      prompt: `Name a food or drink with ${word} letters.`,
      example: common.split(", ")[0],
      answers: gather(foods, (name) => single(name, n), common, extra),
      dishes: false,
      rule: (typed: string) => letters(typed).length === n,
    })),
    {
      id: "double-letter",
      prompt: "Name a food with a double letter in it, like the PP in apple.",
      example: "Carrot",
      answers: gather(
        foods, (n) => !n.includes(" ") && /([a-z])\1/.test(letters(n)),
        "Apple, Carrot, Cherry, Coffee, Butter, Pepper, Pizza, Cheese, Cookie, Strawberry, Broccoli, Beef, Lettuce",
      ),
      dishes: false,
    },
  ];
}
