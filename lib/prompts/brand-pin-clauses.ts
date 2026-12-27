// Teks prompt utk pin brand DEERA & larangan logo tambahan. Dipakai
// nano-banana-generate.ts (generate penuh + mode refine). Sengaja tanpa
// import supaya bisa dites langsung dgn node:test.

export function setUsesPin(productImages: unknown): boolean {
  return (
    typeof productImages === "object" &&
    productImages !== null &&
    (productImages as { usePin?: unknown }).usePin === true
  );
}

export function pinIntroClause(index: number): string {
  return ` (${index}) one PIN REFERENCE image — a close-up photo of the brand's real physical metal pin, photographed alone on a plain dark background. This exact pin is attached to the garment (see clause 2d).`;
}

export const PIN_CLAUSE =
  "2d. BRAND PIN (critical — a PIN REFERENCE image has been provided): the garment carries ONE small metal brand pin. Its POSITION on the garment comes only from the PRODUCT REFERENCE images (wherever a small metal pin/ornament appears in them). Its exact APPEARANCE comes only from the PIN REFERENCE image: the same letter shapes spelling the brand name, the same gold-tone metal, the same row of small clear crystal stones along the letters, the same small loop rings at both ends, and the same proportions. Do not redesign it, do not change or misspell the letters, and do not turn it into a different brooch, flower, badge, button, or generic ornament. SIZE (critical): the real pin is only about 5 cm wide and 1.5 cm tall, roughly the width of three fingers. Render it at that true real-life scale relative to the model's body: in a full-body photo it must look tiny, clearly smaller than the model's ear or palm, and never a large or eye-catching badge. The PIN REFERENCE is a magnified close-up, so do NOT copy its size, only its shape. PLACEMENT LIMIT (critical): on this brand's garments the pin is only ever on the FRONT (chest or front panel) or on a sleeve CUFF, never on the back, the back of the shoulders, the back neckline, or the back panel; if a PRODUCT REFERENCE seems to show it on the back, ignore that. Show it exactly once and only at that same spot; if that spot is not visible from this camera angle, do not show the pin at all, and never move it somewhere else. If none of the PRODUCT REFERENCE images shows a pin, do not add one. The dark background behind the pin in the PIN REFERENCE is not part of the pin — ignore it.";

export const BACK_VIEW_NO_PIN_TEXT =
  " This is a back view: the back of this brand's garments never has a pin, so show no pin, brooch, badge, or metal ornament anywhere on the back, the back of the shoulders, or the back neckline.";

export function noExtraLogoClause(opts: {
  hasPin: boolean;
  hasBackdropMark: boolean;
  isBackView?: boolean;
}): string {
  const allowed: string[] = [];
  if (opts.hasPin) allowed.push("the small physical brand pin on the garment described in clause 2d");
  if (opts.hasBackdropMark) allowed.push("the backdrop mark from the BACKGROUND REFERENCE described in clause 5");
  const allowedText = allowed.length
    ? ` The ONLY brand marks allowed in the whole image are ${allowed.join(" and ")} — nothing else.`
    : "";
  const noPinText = opts.hasPin
    ? ""
    : " Do not add any pin, brooch, badge, or metal ornament to the garment unless it is clearly visible in the PRODUCT REFERENCE images.";
  return `10. NO EXTRA LOGOS OR TEXT (critical): do not add any logo, brand name, lettering, monogram, emblem, label, tag, sticker, watermark, signature, or any other text anywhere in the image — not on the garment, not on the hijab or accessories, not on props, walls, floor, or background.${allowedText} Do not copy logos or text from any reference image onto the garment or the scene.${noPinText}${opts.isBackView ? BACK_VIEW_NO_PIN_TEXT : ""}`;
}

export const REFINE_PIN_NOTE =
  "A PIN REFERENCE image is also provided last — a close-up of the brand's real metal pin. If the base photo already shows the small brand pin on the garment, keep it in the same spot and make sure it matches the PIN REFERENCE exactly (same letters, gold tone, crystal stones). The real pin is only about 5 cm wide, so keep it tiny relative to the model; if it looks too big in the base photo, shrink it. Do not add a pin where the base photo has none. The pin is only ever on the front of the garment or on a sleeve cuff, never on the back: if the base photo shows a pin on the back, remove it.";

export function refineNoLogoClause(hasPin: boolean): string {
  return hasPin
    ? "Do not add any logo, brand name, lettering, label, watermark, or other text anywhere in the image. The only brand mark allowed is the small pin already on the garment."
    : "Do not add any logo, brand name, lettering, label, watermark, or other text anywhere in the image, and do not add any pin, brooch, or badge that is not already in the base photo.";
}
