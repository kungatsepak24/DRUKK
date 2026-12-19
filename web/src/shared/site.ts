/** Site-wide settings. Fill these in as the real accounts exist; anything left null stays hidden on the site. */
export const SITE = {
  name: "DRUK",
  /** WhatsApp business number with country code, digits only (e.g. "9198XXXXXXXX"). null hides every WhatsApp link. */
  whatsapp: null as string | null,
  /** Instagram handle without the @. null hides the Instagram links. */
  instagram: null as string | null,
  /** The shop's contact email. An address ending in ".example" is treated as not set and is never shown. */
  email: "hello@druk.example",
};

/** A WhatsApp chat with the shop, opened with `text` — or null until the business number is set. */
export const whatsappLink = (text: string) => (SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}` : null);

/** The contact email, or null while it is still a placeholder. */
export const contactEmail = () => (SITE.email.endsWith(".example") ? null : SITE.email);
