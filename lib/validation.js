"use strict";

const MAX_U64 = 18446744073709551615n;
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function isSolanaAddress(value) {
  return typeof value === "string" && SOLANA_ADDRESS.test(value);
}

function isBaseUnits(value) {
  if (typeof value !== "string" || !/^[1-9]\d{0,19}$/.test(value)) {
    return false;
  }

  try {
    const amount = BigInt(value);
    return amount > 0n && amount <= MAX_U64;
  } catch {
    return false;
  }
}

function decimalToBaseUnits(value, decimals) {
  if (typeof value !== "string" || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new TypeError("Amount or token decimals are invalid.");
  }

  const amount = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)) {
    throw new TypeError("Enter a positive amount using digits and an optional decimal point.");
  }

  const [whole, fraction = ""] = amount.split(".");
  if (fraction.length > decimals) {
    throw new TypeError(`This token supports at most ${decimals} decimal places.`);
  }

  const baseUnits = BigInt(whole) * 10n ** BigInt(decimals)
    + BigInt((fraction + "0".repeat(decimals)).slice(0, decimals) || "0");

  if (baseUnits <= 0n || baseUnits > MAX_U64) {
    throw new TypeError("Enter an amount greater than zero and within the supported range.");
  }

  return baseUnits.toString();
}

module.exports = {
  MAX_U64,
  decimalToBaseUnits,
  isBaseUnits,
  isSolanaAddress
};
