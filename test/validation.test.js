"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  decimalToBaseUnits,
  isBaseUnits,
  isSolanaAddress
} = require("../lib/validation");

test("converts user-entered token amounts without floating point", () => {
  assert.equal(decimalToBaseUnits("1.25", 9), "1250000000");
  assert.equal(decimalToBaseUnits("12.34", 6), "12340000");
  assert.equal(decimalToBaseUnits("0.000001", 6), "1");
});

test("rejects zero, scientific notation, excessive precision, and unsigned overflow", () => {
  assert.throws(() => decimalToBaseUnits("0", 9), /greater than zero/);
  assert.throws(() => decimalToBaseUnits("1e3", 9), /digits/);
  assert.throws(() => decimalToBaseUnits("1.0000001", 6), /decimal places/);
  assert.throws(() => decimalToBaseUnits("18446744073709551616", 0), /supported range/);
});

test("validates Solana address syntax and unsigned amounts", () => {
  assert.equal(isSolanaAddress("So11111111111111111111111111111111111111112"), true);
  assert.equal(isSolanaAddress("0xdeadbeef"), false);
  assert.equal(isBaseUnits("1000000"), true);
  assert.equal(isBaseUnits("0"), false);
  assert.equal(isBaseUnits("1e8"), false);
});
