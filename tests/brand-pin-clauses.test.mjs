import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BACK_VIEW_NO_PIN_TEXT,
  PIN_CLAUSE,
  REFINE_PIN_NOTE,
  noExtraLogoClause,
  pinIntroClause,
  refineNoLogoClause,
  setUsesPin,
} from "../lib/prompts/brand-pin-clauses.ts";

test("pinIntroClause memakai nomor urut yang diberikan", () => {
  assert.match(pinIntroClause(3), /^ \(3\) one PIN REFERENCE image/);
  assert.match(pinIntroClause(4), /^ \(4\) /);
});

test("PIN_CLAUSE melarang pin dipindah, dibesarkan, atau ditambah", () => {
  assert.match(PIN_CLAUSE, /never moves?|never move it/);
  assert.match(PIN_CLAUSE, /about 5 cm wide/);
  assert.match(PIN_CLAUSE, /do NOT copy its size/);
  assert.match(PIN_CLAUSE, /do not add one/);
});

test("noExtraLogoClause tanpa pin dan tanpa backdrop tidak mengizinkan merek apa pun", () => {
  const text = noExtraLogoClause({ hasPin: false, hasBackdropMark: false });
  assert.match(text, /do not add any logo/);
  assert.doesNotMatch(text, /ONLY brand marks allowed/);
});

test("noExtraLogoClause menyebut pin dan backdrop hanya bila ada", () => {
  const pinOnly = noExtraLogoClause({ hasPin: true, hasBackdropMark: false });
  assert.match(pinOnly, /brand pin on the garment/);
  assert.doesNotMatch(pinOnly, /BACKGROUND REFERENCE/);
  const both = noExtraLogoClause({ hasPin: true, hasBackdropMark: true });
  assert.match(both, /brand pin on the garment.* and the backdrop mark/);
});

test("refineNoLogoClause selalu melarang logo", () => {
  assert.match(refineNoLogoClause(true), /only brand mark allowed is the small pin/);
  assert.match(refineNoLogoClause(false), /do not add any pin, brooch, or badge/);
});

test("noExtraLogoClause tanpa pin melarang AI menambah pin atau bros", () => {
  assert.match(noExtraLogoClause({ hasPin: false, hasBackdropMark: false }), /Do not add any pin, brooch/);
  assert.doesNotMatch(noExtraLogoClause({ hasPin: true, hasBackdropMark: false }), /Do not add any pin, brooch/);
});

test("setUsesPin hanya true kalau usePin === true", () => {
  assert.equal(setUsesPin({ front: "x", usePin: true }), true);
  assert.equal(setUsesPin({ front: "x" }), false);
  assert.equal(setUsesPin({ front: "x", usePin: "true" }), false);
  assert.equal(setUsesPin(null), false);
});

test("PIN_CLAUSE: pin hanya di depan atau manset, tidak pernah di punggung", () => {
  assert.match(PIN_CLAUSE, /only ever on the FRONT .* or on a sleeve CUFF, never on the back/);
});

test("noExtraLogoClause tampak belakang melarang pin di punggung", () => {
  const back = noExtraLogoClause({ hasPin: false, hasBackdropMark: false, isBackView: true });
  assert.ok(back.endsWith(BACK_VIEW_NO_PIN_TEXT));
  const front = noExtraLogoClause({ hasPin: true, hasBackdropMark: false });
  assert.doesNotMatch(front, /This is a back view/);
});

test("REFINE_PIN_NOTE menyuruh hapus pin yang ada di punggung", () => {
  assert.match(REFINE_PIN_NOTE, /shows a pin on the back, remove it/);
});
