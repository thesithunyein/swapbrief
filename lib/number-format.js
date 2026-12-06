"use strict";

(function exposeNumberFormat(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.SwapBriefNumbers = api;
})(typeof globalThis === "undefined" ? this : globalThis, function createNumberFormat() {
  const SUBSCRIPT = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };

  function expandScientific(value) {
    const text = String(value).trim();
    const match = /^([+-]?)(\d+)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(text);
    if (!match) return text;
    const sign = match[1];
    const digits = match[2] + (match[3] || "");
    const point = match[2].length + Number(match[4]);
    if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
    if (point >= digits.length) return `${sign}${digits}${"0".repeat(point - digits.length)}`;
    return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
  }

  function validNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function groupInteger(value) {
    return value.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function fiat(value, compact = true) {
    const number = validNumber(value);
    if (number === null) return "--";
    if (number === 0) return "$0.00";
    const negative = number < 0;
    const absolute = Math.abs(number);
    if (absolute < 0.005) return `${negative ? "-" : ""}<$0.01`;
    if (compact && absolute >= 1000) {
      const suffixes = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]];
      const [divisor, suffix] = suffixes.find(([threshold]) => absolute >= threshold);
      const abbreviated = (absolute / divisor).toFixed(1).replace(/\.0$/, "");
      return `${negative ? "-" : ""}$${abbreviated}${suffix}`;
    }
    return `${negative ? "-" : ""}$${absolute.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function leadingFractionZeros(value) {
    const fraction = String(value).split(".")[1] || "";
    const match = /^0+/.exec(fraction);
    return match ? match[0].length : 0;
  }

  function zeroSubscript(value, significantDigits = 4) {
    const absolute = Math.abs(value);
    const decimals = Math.min(20, leadingFractionZeros(absolute.toFixed(20)) + significantDigits);
    const rounded = absolute.toFixed(decimals);
    const fraction = rounded.split(".")[1] || "";
    const zeros = leadingFractionZeros(rounded);
    const significant = fraction.slice(zeros, zeros + significantDigits);
    const sub = String(zeros).split("").map((digit) => SUBSCRIPT[digit] || digit).join("");
    const expanded = `${value < 0 ? "-" : ""}${rounded}`;
    return {
      display: `${value < 0 ? "-" : ""}0.0${sub}${significant}`,
      ariaLabel: expanded
    };
  }

  function tokenPrice(value, context = "detailed") {
    const number = validNumber(value);
    if (number === null) return { display: "--", ariaLabel: "no data" };
    if (number === 0) return { display: "$0.00", ariaLabel: "$0.00" };
    const absolute = Math.abs(number);
    const sign = number < 0 ? "-$" : "$";
    const decimals = context === "compact" ? 2 : 5;
    if (absolute < 1 && leadingFractionZeros(absolute.toFixed(20)) >= 3) {
      const formatted = zeroSubscript(number, context === "compact" ? 2 : 4);
      return { display: `${sign}${formatted.display.replace(/^-?0\./, "0.")}`, ariaLabel: `${sign}${formatted.ariaLabel.replace(/^-/, "")}` };
    }
    if (context === "compact") {
      if (absolute >= 1000) return { display: `${sign}${absolute.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, ariaLabel: `${sign}${absolute}` };
      if (absolute >= 100) return { display: `${sign}${Math.round(absolute).toLocaleString("en-US")}`, ariaLabel: `${sign}${absolute}` };
      if (absolute >= 1) return { display: `${sign}${absolute.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`, ariaLabel: `${sign}${absolute}` };
      return { display: `${sign}${absolute.toLocaleString("en-US", { maximumSignificantDigits: 3, maximumFractionDigits: 8 })}`, ariaLabel: `${sign}${absolute}` };
    }
    return { display: `${sign}${absolute.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`, ariaLabel: `${sign}${absolute}` };
  }

  function percent(value) {
    const number = validNumber(value);
    if (number === null) return "--";
    if (number === 0) return "0.00%";
    const absolute = Math.abs(number);
    const sign = number < 0 ? "-" : "";
    if (absolute < 0.005) return `${sign}<0.01%`;
    const decimals = absolute >= 1000 ? 0 : absolute >= 100 ? 1 : 2;
    return `${sign}${absolute.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`;
  }

  function exactTokenAmount(raw, decimals) {
    if (raw === null || raw === undefined || !/^\d+$/.test(String(raw)) || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
    const amount = BigInt(raw);
    const scale = 10n ** BigInt(decimals);
    const whole = (amount / scale).toString();
    const fraction = decimals ? (amount % scale).toString().padStart(decimals, "0").replace(/0+$/, "") : "";
    return fraction ? `${whole}.${fraction}` : whole;
  }

  function tokenAmount(raw, tokenDecimals, tokenPriceUsd, context = "detailed") {
    const exact = exactTokenAmount(raw, tokenDecimals);
    if (exact === null) return { display: "--", ariaLabel: "no data", raw: "", approximate: false, isSubscript: false };
    if (BigInt(raw) === 0n) return { display: "0", ariaLabel: "0", raw: "0", approximate: false, isSubscript: false };

    const price = validNumber(tokenPriceUsd);
    const approximate = price === null || price <= 0;
    const maxDecimals = context === "compact" ? 6 : 12;
    const threshold = context === "compact" ? 0.01 : 0.0001;
    const precision = approximate ? 4 : Math.max(0, Math.min(maxDecimals, Math.ceil(-Math.log10(threshold / price))));
    const displayDecimals = Math.min(tokenDecimals, precision);
    const amount = BigInt(raw);
    const dropDigits = tokenDecimals - displayDecimals;
    const divisor = 10n ** BigInt(dropDigits);
    const rounded = dropDigits ? (amount + divisor / 2n) / divisor : amount;
    if (rounded === 0n) {
      const marker = context === "compact" ? "<0.001" : `<${displayDecimals ? `0.${"0".repeat(Math.max(0, displayDecimals - 1))}1` : "1"}`;
      return { display: marker, ariaLabel: exact, raw: exact, approximate, isSubscript: false };
    }

    const scaled = 10n ** BigInt(displayDecimals);
    const whole = groupInteger((rounded / scaled).toString());
    const fractionRaw = displayDecimals
      ? (rounded % scaled).toString().padStart(displayDecimals, "0").replace(/0+$/, "")
      : "";
    const fraction = fractionRaw;
    const plain = fraction ? `${whole}.${fraction}` : whole;
    const zeros = leadingFractionZeros(plain);
    if (!whole.includes(",") && whole === "0" && zeros >= 3) {
      const significantDigits = context === "compact" ? 2 : 4;
      const sub = String(zeros).split("").map((digit) => SUBSCRIPT[digit] || digit).join("");
      const significant = fraction.slice(zeros, zeros + significantDigits);
      return {
        display: `0.0${sub}${significant}`,
        ariaLabel: exact,
        raw: exact,
        approximate,
        isSubscript: true
      };
    }
    return { display: plain, ariaLabel: exact, raw: exact, approximate, isSubscript: false };
  }

  function integer(value) {
    const number = validNumber(value);
    return number === null ? "--" : Math.trunc(number).toLocaleString("en-US");
  }

  function decimal(value, maximumFractionDigits = 2) {
    const number = validNumber(value);
    return number === null ? "--" : number.toLocaleString("en-US", { maximumFractionDigits });
  }

  return { decimal, expandScientific, fiat, integer, percent, tokenAmount, tokenPrice };
});
