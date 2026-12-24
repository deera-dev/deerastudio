// Teks prompt utk pin brand DEERA & larangan logo tambahan. Dipakai
// nano-banana-generate.ts (generate penuh + mode refine). Sengaja tanpa
// import supaya bisa dites langsung dgn node:test.

export function pinIntroClause(index: number): string {
  return ` (${index}) one PIN REFERENCE image — a close-up photo of the brand's real physical metal pin, photographed alone on a plain dark background. This exact pin is attached to the garment (see clause 2d).`;
}

export const PIN_CLAUSE =
  "2d. BRAND PIN (critical — a PIN REFERENCE image has been provided): the garment carries ONE small metal brand pin. Its POSITION on the garment comes only from the PRODUCT REFERENCE images (wherever a small metal pin/ornament appears in them). Its exact APPEARANCE comes only from the PIN REFERENCE image: the same letter shapes spelling the brand name, the same gold-tone metal, the same row of small clear crystal stones along the letters, the same small loop rings at both ends, and the same proportions. Do not redesign it, do not change or misspell the letters, and do not turn it into a different brooch, flower, badge, button, or generic ornament. Keep it SMALL, at the same real-life scale relative to the garment as in the PRODUCT REFERENCE images — never enlarged. Show it exactly once and only at that same spot; if that spot is not visible from this camera angle (for example a back view when the pin sits on the front), do not show the pin at all, and never move it somewhere else. If none of the PRODUCT REFERENCE images shows a pin, do not add one. The dark background behind the pin in the PIN REFERENCE is not part of the pin — ignore it.";

export function noExtraLogoClause(opts: { hasPin: boolean; hasBackdropMark: boolean }): string {
  const allowed: string[] = [];
  if (opts.hasPin) allowed.push("the small physical brand pin on the garment described in clause 2d");
  if (opts.hasBackdropMark) allowed.push("the backdrop mark from the BACKGROUND REFERENCE described in clause 5");
  const allowedText = allowed.length
    ? ` The ONLY brand marks allowed in the whole image are ${allowed.join(" and ")} — nothing else.`
    : "";
  return `10. NO EXTRA LOGOS OR TEXT (critical): do not add any logo, brand name, lettering, monogram, emblem, label, tag, sticker, watermark, signature, or any other text anywhere in the image — not on the garment, not on the hijab or accessories, not on props, walls, floor, or background.${allowedText} Do not copy logos or text from any reference image onto the garment or the scene.`;
}

export const REFINE_PIN_NOTE =
  "A PIN REFERENCE image is also provided last — a close-up of the brand's real metal pin. If the base photo already shows the small brand pin on the garment, keep it in the same spot and make sure it matches the PIN REFERENCE exactly (same letters, gold tone, crystal stones, small size). Do not add a pin where the base photo has none, and never enlarge it.";

export function refineNoLogoClause(hasPin: boolean): string {
  return hasPin
    ? "Do not add any logo, brand name, lettering, label, watermark, or other text anywhere in the image. The only brand mark allowed is the small pin already on the garment."
    : "Do not add any logo, brand name, lettering, label, watermark, or other text anywhere in the image.";
}
