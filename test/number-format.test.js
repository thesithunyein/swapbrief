"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  expandScientific,
  fiat,
  percent,
  tokenAmount,
  tokenPrice
} = require("../lib/number-format");

test("formats fiat values with compact abbreviations and safe missing values", () => {
  assert.equal(fiat(0), "$0.00");
  assert.equal(fiat(0.004), "<$0.01");
  assert.equal(fiat(1234.5), "$1.2K");
  assert.equal(fiat(null), "--");
  assert.equal(fiat(Infinity), "--");
});

test("formats token prices without scientific notation and with accessible zero-subscript", () => {
  assert.equal(tokenPrice(142.1234, "detailed").display, "$142.12340");
  assert.equal(tokenPrice(0.00005835, "detailed").display, "$0.0₄5835");
  assert.equal(tokenPrice(0.00005835, "detailed").ariaLabel, "$0.00005835");
});

test("uses dynamic token precision and marks fallback precision approximate", () => {
  assert.equal(tokenAmount("1234567890", 9, 84000, "detailed").display, "1.23456789");
  assert.equal(tokenAmount("1234567890", 9, null, "detailed").display, "1.2346");
  assert.equal(tokenAmount("1234567890", 9, null, "detailed").approximate, true);
  assert.equal(tokenAmount("0", 9, 10, "detailed").display, "0");
  assert.equal(tokenAmount("1", 9, null, "detailed").display, "<0.0001");
});

test("formats percentages and expands scientific notation without leaking exponent text", () => {
  assert.equal(percent(0), "0.00%");
  assert.equal(percent(0.004), "<0.01%");
  assert.equal(percent(123.456), "123.5%");
  assert.equal(expandScientific("5.835e-5"), "0.00005835");
});
