/** One line in the bag — the same shape in the browser (frontend/state/shop) and on the server (backend/actions/cart). */
export type BagLine = {
  slug: string;
  qty: number;
  /** the size chosen — a piece in two sizes is two lines */
  size?: string;
  giftWrap: boolean;
};

/** what makes two lines different: the piece and its size */
export const lineKey = (l: Pick<BagLine, "slug" | "size">) => `${l.slug}|${l.size ?? ""}`;
