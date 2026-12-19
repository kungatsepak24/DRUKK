/** The size runs DRUK makes, in the order they are shown. */
export const SIZE_SETS = {
  /** tops, jackets, knits */
  TOP: ["XS", "S", "M", "L", "XL", "XXL"],
  /** trousers, by waist in inches */
  WAIST: ["28", "30", "32", "34", "36"],
  /** beanie, cap, tote */
  ONE: ["One size"],
} as const;

/** units of every size a launch piece opens with, until staff set real stock in the back office */
export const OPENING_STOCK = 10;
