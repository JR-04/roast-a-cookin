// The shape of a recipe file in recipes/*.json. scripts/check.mjs enforces the same rules.

export interface Fact {
  label: string;
  value: string;
}

export interface TimelineItem {
  label: string;
  text: string;
}

export interface IngredientGroup {
  group?: string;
  items: string[];
}

export interface Note {
  title: string;
  sublabel?: string;
  text?: string | string[];
  items?: string[];
  /** Where the note shows: under the ingredients, or after the method (the default). */
  place?: 'after-ingredients' | 'after-method';
}

export interface StepObject {
  text: string;
  list?: string[];
  aside?: string;
  ticks?: { label?: string; count: number; text?: string };
  stages?: { value: string; text: string; dark?: boolean }[];
}

export type Step = string | StepObject;

export interface Section {
  heading: string;
  sublabel?: string;
  steps: Step[];
  note?: { title: string; text: string | string[] };
}

/**
 * One box on the recipe card: an ingredient (plain text, starting with its bold amount),
 * or a step that combines the boxes listed in `from`.
 */
export type CardItem = string | CardStep;

export interface CardStep {
  /** What happens, e.g. "mash until smooth" or "bake **180°C** 55 min". */
  do: string;
  from: CardItem[];
}

/** The recipe card: ingredients down the left, steps joining them towards the right. */
export interface Card {
  /** Full-width rows at the top, e.g. "Preheat the oven to **180°C fan**". */
  before?: string[];
  /** The last step, which (through its `from`) holds everything else. */
  steps: CardStep;
  /** Full-width rows at the bottom, e.g. "Serve on mashed potatoes". */
  after?: string[];
}

export interface Recipe {
  id: string;
  title: string;
  category: string;
  order: number;
  tagline?: string;
  blurb?: string;
  facts?: Fact[];
  photo?: string;
  photoAlt?: string;
  timeline?: TimelineItem[];
  ingredients: IngredientGroup[];
  kit?: string[];
  notes?: Note[];
  sections: Section[];
  card?: Card;
  credit?: string;
}
