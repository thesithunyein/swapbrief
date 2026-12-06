import { signAndSubmitReviewedTransaction } from "./lib/wallet-approval.mjs";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOLANA_RPC = "https://solana-rpc.publicnode.com";
const TOKEN = {
  SOL: {
    mint: SOL,
    symbol: "SOL",
    decimals: 9,
    icon: "https://static.datapi.jup.ag/token-icons/79a96c7b893fd899512411dd07a8adf6f9e26dd135989f51d46ddb50f0b8bb6c.webp"
  },
  USDC: {
    mint: USDC,
    symbol: "USDC",
    decimals: 6,
    icon: "https://static.datapi.jup.ag/token-icons/6c4e5669d2a438653105399865445682e4a6cb51e19e1e61dc97578cd27bb9b2.webp"
  }
};
const numbers = window.SwapBriefNumbers;
const PROGRAMS = {
  system: "11111111111111111111111111111111",
  compute: "ComputeBudget111111111111111111111111111111",
  token: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  token2022: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  associated: "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  jupiterV6: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
};
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const DECODER_URL = "https://esm.sh/@solana/web3.js@1.95.8?bundle";
const MAX_QUOTE_AGE_MS = 30_000;

const $ = (id) => document.getElementById(id);
const refs = {
  walletConnect: $("wallet-connect"),
  headerActions: document.querySelector(".header-actions"),
  swapForm: $("swap-form"),
  inputAmount: $("input-amount"),
  inputToken: $("input-token"),
  outputToken: $("output-token"),
  outputAmount: $("output-amount"),
  quoteButton: $("quote-button"),
  quoteState: $("quote-state"),
  quoteHelp: $("quote-help"),
  quoteSummary: $("quote-summary"),
  quoteAge: $("quote-age"),
  quoteKind: $("quote-kind"),
  quoteRouter: $("quote-router"),
  quoteImpact: $("quote-impact"),
  quoteSlippage: $("quote-slippage"),
  quoteFee: $("quote-fee"),
  quoteMode: $("quote-mode"),
  quoteMinimum: $("quote-minimum"),
  summaryInput: $("summary-input"),
  summaryInputToken: $("summary-input-token"),
  summaryOutput: $("summary-output"),
  summaryOutputToken: $("summary-output-token"),
  instructionEmpty: $("instruction-empty"),
  instructionEmptyCopy: $("instruction-empty-copy"),
  reviewConnectWallet: $("review-connect-wallet"),
  instructionPanel: $("instruction-panel"),
  instructionCount: $("instruction-count"),
  interpretation: $("interpretation"),
  instructionList: $("instruction-list"),
  reviewCheckbox: $("reviewed-checkbox"),
  signButton: $("sign-button"),
  executeState: $("execute-state"),
  executionSuccess: $("execution-success"),
  executionSummary: $("execution-summary"),
  explorerLink: $("explorer-link"),
  contextAddress: $("context-address"),
  contextButton: $("context-button"),
  contextState: $("context-state"),
  contextData: $("context-data"),
  contextActions: $("context-actions"),
  contextUseInput: $("context-use-input"),
  contextUseOutput: $("context-use-output"),
  contextDisclosure: document.querySelector(".context-disclosure")
};

let web3;
let walletProvider;
let walletAddress = "";
let currentOrder;
let orderCreatedAt = 0;
let orderTimer;
let quoteRefreshTimer;
let contextRequestId = 0;
let orderRequestId = 0;
let busy = false;
let busyMode = "";
let web3Ready;
let latestContext;

function setText(element, value) {
  if (element) element.textContent = value;
}

function setInlineState(element, message, kind = "") {
  element.textContent = message;
  element.dataset.kind = kind;
  element.classList.toggle("loading-label", kind === "loading");
}

function setContextState(message, kind = "") {
  setText(refs.contextState, message);
  refs.contextState.dataset.kind = kind;
}

function formatAmount(raw, decimals) {
  if (raw === null || raw === undefined || !/^\d+$/.test(String(raw))) return "Not provided";
  const amount = BigInt(raw);
  const scale = 10n ** BigInt(decimals);
  const whole = (amount / scale).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (amount % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

function formatUsd(value) {
  return numbers.fiat(value);
}

function compactAddress(address, visible = 5) {
  return address.length > visible * 2 + 3
    ? `${address.slice(0, visible)}…${address.slice(-visible)}`
    : address;
}

function formatAge(timestamp) {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 2) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ago`;
}

function parseAmount(amount, decimals) {
  const value = amount.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) {
    throw new Error("Enter an amount using digits and an optional decimal point.");
  }
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > decimals) {
    throw new Error(`This token supports at most ${decimals} decimal places.`);
  }
  const base = BigInt(whole) * 10n ** BigInt(decimals)
    + BigInt((fraction + "0".repeat(decimals)).slice(0, decimals) || "0");
  if (base <= 0n || base > 18446744073709551615n) {
    throw new Error("Enter an amount greater than zero and within the supported range.");
  }
  return base.toString();
}

function getProvider() {
  return window.phantom?.solana ?? window.solana ?? null;
}

function renderWallet() {
  const old = $("wallet-connect") || $("wallet-menu");
  if (!old) return;
  if (!walletAddress) {
    const button = document.createElement("button");
    button.id = "wallet-connect";
    button.className = "button button-small button-outline";
    button.type = "button";
    button.textContent = "Connect wallet";
    old.replaceWith(button);
    refs.walletConnect = button;
    return;
  }

  const details = document.createElement("details");
  details.id = "wallet-menu";
  details.className = "wallet-menu";
  const summary = document.createElement("summary");
  summary.className = "button button-small button-outline wallet-summary";
  summary.textContent = compactAddress(walletAddress, 4);
  const panel = document.createElement("div");
  panel.className = "wallet-menu-panel";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.dataset.walletAction = "copy";
  copy.textContent = "Copy address";
  const explorer = document.createElement("a");
  explorer.href = `https://solscan.io/account/${encodeURIComponent(walletAddress)}`;
  explorer.target = "_blank";
  explorer.rel = "noreferrer";
  explorer.textContent = "View on Solscan ↗";
  const disconnect = document.createElement("button");
  disconnect.type = "button";
  disconnect.dataset.walletAction = "disconnect";
  disconnect.textContent = "Disconnect";
  panel.append(copy, explorer, disconnect);
  details.append(summary, panel);
  old.replaceWith(details);
  refs.walletConnect = null;
}

function updateReviewWalletStep() {
  const connected = Boolean(walletAddress && walletProvider);
  const number = $("review-step-wallet-number");
  if (number) number.dataset.complete = String(connected);
  setText(number, connected ? "✓" : "01");
  setText($("review-step-wallet-title"), connected ? "Wallet connected" : "Connect a wallet");
  setText(
    $("review-step-wallet-copy"),
    connected ? "Ready to build an order for this wallet." : "Only needed to prepare a transaction."
  );
}

async function connectWallet() {
  if (busy) return;
  const provider = getProvider();
  if (!provider) {
    setInlineState(refs.quoteState, "No compatible wallet was found. Install Phantom, then reload this page.", "error");
    return;
  }
  refs.walletConnect.disabled = true;
  refs.walletConnect.textContent = "Connecting…";
  try {
    if (!web3) await web3Ready;
    const response = await provider.connect();
    const address = response?.publicKey?.toString() || provider.publicKey?.toString();
    if (!address || !web3?.PublicKey) throw new Error("The wallet did not return a Solana address.");
    walletProvider = provider;
    walletAddress = new web3.PublicKey(address).toBase58();
    provider.on?.("accountChanged", onWalletAccountChanged);
    renderWallet();
    updateReviewWalletStep();
    setInlineState(refs.quoteState, "Wallet connected.", "success");
    if (currentOrder?.quoteOnly) {
      refs.reviewConnectWallet.textContent = "Build transaction for review";
      refs.reviewConnectWallet.classList.remove("hidden");
      setText(refs.instructionEmptyCopy, "Your estimate is still available. Build a fresh order to inspect its transaction instructions.");
    }
    void loadBalance();
  } catch (error) {
    renderWallet();
    if (error?.code === 4001 || /reject|cancel/i.test(error?.message ?? "")) {
      setInlineState(refs.quoteState, "Wallet connection cancelled.", "");
    } else {
      setInlineState(refs.quoteState, error?.message || "Wallet connection failed. Check the wallet and retry.", "error");
    }
  }
}

function onWalletAccountChanged(publicKey) {
  walletAddress = publicKey ? new web3.PublicKey(publicKey.toString()).toBase58() : "";
  if (!walletAddress) walletProvider = null;
  scheduleQuoteRefresh("Wallet changed. Refreshing estimate…");
  renderWallet();
  updateReviewWalletStep();
  if (walletAddress) void loadBalance();
}

async function loadBalance() {
  const balanceElement = $("input-balance");
  if (refs.inputToken.value !== "SOL") {
    setText(balanceElement, `${TOKEN[refs.inputToken.value].symbol} balance not shown`);
    return;
  }
  setText(balanceElement, "SOL balance loading");
  try {
    const connection = createConnection();
    const lamports = await connection.getBalance(new web3.PublicKey(walletAddress), "confirmed");
    const formatted = numbers.tokenAmount(String(lamports), 9, null, "compact");
    setText(balanceElement, `${formatted.approximate ? "~" : ""}${formatted.display} SOL in wallet${formatted.approximate ? " · approx." : ""}`);
  } catch {
    setText(balanceElement, "SOL balance unavailable");
  }
}

function createConnection() {
  const timedFetch = (input, init = {}) => fetch(input, {
    ...init,
    signal: AbortSignal.timeout(12_000)
  });
  return new web3.Connection(SOLANA_RPC, { commitment: "confirmed", fetch: timedFetch });
}

function invalidateOrder(message = "") {
  clearTimeout(quoteRefreshTimer);
  quoteRefreshTimer = null;
  orderRequestId += 1;
  if (busyMode === "quote") {
    busy = false;
    busyMode = "";
    refs.quoteButton.disabled = false;
    refs.quoteButton.removeAttribute("aria-busy");
    refs.quoteButton.innerHTML = 'Get quote <span aria-hidden="true">↗</span>';
  }
  currentOrder = null;
  orderCreatedAt = 0;
  clearInterval(orderTimer);
  refs.quoteSummary.classList.add("hidden");
  refs.quoteHelp.classList.remove("hidden");
  refs.instructionPanel.classList.add("hidden");
  refs.instructionEmpty.classList.remove("hidden");
  refs.instructionEmptyCopy.textContent = "A transaction review appears here only after you build a wallet-bound order. Estimates never create transactions.";
  refs.reviewConnectWallet.disabled = false;
  refs.reviewConnectWallet.removeAttribute("aria-busy");
  refs.reviewConnectWallet.classList.add("hidden");
  refs.executionSuccess.classList.add("hidden");
  refs.reviewCheckbox.checked = false;
  refs.signButton.disabled = true;
  refs.outputAmount.textContent = "—";
  refs.instructionList.replaceChildren();
  setInlineState(refs.executeState, "");
  setInlineState(refs.quoteState, message);
}

function scheduleQuoteRefresh(message) {
  clearTimeout(quoteRefreshTimer);
  invalidateOrder(message);
  quoteRefreshTimer = setTimeout(() => {
    quoteRefreshTimer = null;
    refs.swapForm.requestSubmit();
  }, 700);
}

function setPairSelection(changed) {
  let input = refs.inputToken.value;
  let output = refs.outputToken.value;
  if (input === output) {
    if (input === "SOL" || input === "USDC") {
      const alternative = input === "SOL" ? "USDC" : "SOL";
      if (changed === "input") refs.outputToken.value = alternative;
      else refs.inputToken.value = alternative;
      input = refs.inputToken.value;
      output = refs.outputToken.value;
    } else {
      renderTokenIcons();
      invalidateOrder("Choose two different tokens.");
      setInlineState(refs.quoteState, "Choose two different tokens.", "error");
      return;
    }
  }
  renderTokenIcons();
  scheduleQuoteRefresh("Swap pair changed. Refreshing estimate…");
  if (walletAddress) void loadBalance();
}

function renderTokenIcons(inputKey = refs.inputToken.value, outputKey = refs.outputToken.value) {
  const setIcons = (selector, tokenKey) => {
    const icon = TOKEN[tokenKey]?.icon;
    document.querySelectorAll(selector).forEach((image) => {
      image.hidden = !icon;
      if (icon) image.src = icon;
    });
  };
  setIcons('[data-token-icon="input"], [data-summary-icon="input"]', inputKey);
  setIcons('[data-token-icon="output"], [data-summary-icon="output"]', outputKey);
}

function renderQuote(order, inputKey, outputKey, quoteOnly) {
  const inputToken = TOKEN[inputKey];
  const outputToken = TOKEN[outputKey];
  renderTokenIcons(inputKey, outputKey);
  const inputDecimals = inputToken.decimals;
  const outputDecimals = outputToken.decimals;
  const inputPrice = getTokenPrice(inputKey, order);
  const outputPrice = getTokenPrice(outputKey, order);
  const formattedInput = numbers.tokenAmount(order.inAmount, inputDecimals, inputPrice, "detailed");
  const formattedOutput = numbers.tokenAmount(order.outAmount, outputDecimals, outputPrice, "detailed");
  refs.outputAmount.textContent = formattedOutput.display;
  refs.outputAmount.setAttribute("aria-label", `${formattedOutput.ariaLabel} ${outputToken.symbol}`);
  refs.outputAmount.title = formattedOutput.raw || "";
  setText(refs.summaryInput, formattedInput.display);
  refs.summaryInput.setAttribute("aria-label", `${formattedInput.ariaLabel} ${inputToken.symbol}`);
  refs.summaryInput.title = formattedInput.raw || "";
  setText(refs.summaryInputToken, inputToken.symbol);
  setText(refs.summaryOutput, formattedOutput.display);
  refs.summaryOutput.setAttribute("aria-label", `${formattedOutput.ariaLabel} ${outputToken.symbol}`);
  refs.summaryOutput.title = formattedOutput.raw || "";
  setText(refs.summaryOutputToken, outputToken.symbol);
  setText(refs.quoteKind, quoteOnly ? "JUPITER ESTIMATE" : "JUPITER ORDER");
  setText(refs.quoteRouter, order.router ? `Router · ${String(order.router).slice(0, 40)}` : "Router not provided");
  setText(refs.quoteImpact, numbers.percent(order.priceImpact));
  setText(refs.quoteSlippage, typeof order.slippageBps === "number"
    ? numbers.percent(order.slippageBps / 100)
    : "Not provided");
  setText(refs.quoteFee, typeof order.signatureFeeLamports === "number"
    ? `${numbers.integer(order.signatureFeeLamports)} lamports (${formatAmount(String(order.signatureFeeLamports), 9)} SOL)`
    : "Not provided");
  setText(refs.quoteMode, order.mode || "Not provided");
  if (order.otherAmountThreshold) {
    const minimum = numbers.tokenAmount(order.otherAmountThreshold, outputDecimals, outputPrice, "detailed");
    setText(refs.quoteMinimum, `${minimum.display} ${outputToken.symbol}`);
    refs.quoteMinimum.setAttribute("aria-label", `${minimum.ariaLabel} ${outputToken.symbol}`);
    refs.quoteMinimum.title = minimum.raw || "";
  } else {
    setText(refs.quoteMinimum, "Not provided");
  }
  const approximate = formattedInput.approximate || formattedOutput.approximate;
  const notice = refs.quoteSummary.querySelector(".quote-notice");
  const quoteNotice = quoteOnly
    ? "Indicative Jupiter estimate only — no transaction was created. Price and availability can change."
    : "This is Jupiter’s order, not a guarantee of execution. A price can change before it lands.";
  notice.textContent = approximate
    ? `${quoteNotice} Display precision is approximate where USD reference data is unavailable.`
    : quoteNotice;
  refs.quoteHelp.classList.add("hidden");
  refs.quoteSummary.classList.remove("hidden");
}

function tokenPriceFromUsd(usdValue, rawAmount, decimals) {
  const usd = Number(usdValue);
  const raw = Number(rawAmount);
  if (!Number.isFinite(usd) || !Number.isFinite(raw) || usd <= 0 || raw <= 0) return null;
  const amount = raw / (10 ** decimals);
  const price = usd / amount;
  return Number.isFinite(price) && price > 0 ? price : null;
}

function getTokenPrice(tokenKey, order) {
  const mint = TOKEN[tokenKey].mint;
  if (latestContext?.address === mint && Number.isFinite(Number(latestContext.priceUsd)) && Number(latestContext.priceUsd) > 0) {
    return Number(latestContext.priceUsd);
  }
  if (tokenKey === order.inputKey) return tokenPriceFromUsd(order.inUsdValue, order.inAmount, TOKEN[tokenKey].decimals);
  return tokenPriceFromUsd(order.outUsdValue, order.outAmount, TOKEN[tokenKey].decimals)
    ?? tokenPriceFromUsd(order.inUsdValue, order.outAmount, TOKEN[tokenKey].decimals);
}

async function requestQuote(event) {
  event.preventDefault();
  clearTimeout(quoteRefreshTimer);
  quoteRefreshTimer = null;
  if (busy) return;
  const inputKey = refs.inputToken.value;
  const outputKey = refs.outputToken.value;
  if (inputKey === outputKey) {
    setInlineState(refs.quoteState, "Choose two different tokens.", "error");
    return;
  }

  let amount;
  try {
    amount = parseAmount(refs.inputAmount.value, TOKEN[inputKey].decimals);
  } catch (error) {
    setInlineState(refs.quoteState, error.message, "error");
    return;
  }

  invalidateOrder();
  const requestId = ++orderRequestId;
  const inputToken = TOKEN[inputKey];
  const outputToken = TOKEN[outputKey];
  const baseMints = [SOL, USDC];
  const contextToken = !baseMints.includes(outputToken.mint)
    ? outputToken
    : !baseMints.includes(inputToken.mint)
      ? inputToken
      : outputToken;
  refs.contextDisclosure.open = true;
  void loadTokenContext(contextToken.mint, { expand: true });

  busy = true;
  busyMode = "quote";
  refs.quoteButton.disabled = true;
  refs.quoteButton.setAttribute("aria-busy", "true");
  refs.quoteButton.textContent = "Requesting live estimate…";
  setInlineState(refs.quoteState, "Requesting a Jupiter estimate without building a transaction.", "loading");
  try {
    const params = new URLSearchParams({
      inputMint: inputToken.mint,
      outputMint: outputToken.mint,
      amount
    });
    const response = await fetch(`/api/order?${params}`, { headers: { Accept: "application/json" }, cache: "no-store" });
    const payload = await response.json().catch(() => null);
    if (requestId !== orderRequestId) return;
    if (!response.ok) throw new Error(payload?.error || `Jupiter request failed (${response.status}).`);
    if (payload?.source !== "Jupiter" || !payload.requestId || !/^[1-9]\d*$/.test(String(payload.outAmount))) {
      throw new Error("Jupiter did not return a complete quote.");
    }
    if (payload.inputMint !== inputToken.mint || payload.outputMint !== outputToken.mint) {
      throw new Error("The order token pair differs from your selection. No transaction is available to sign.");
    }
    const quoteOnly = true;
    const receivedAt = Date.now();
    currentOrder = { ...payload, decoded: null, inputKey, outputKey, quoteOnly };
    orderCreatedAt = receivedAt;
    renderQuote(currentOrder, inputKey, outputKey, quoteOnly);
    refs.instructionPanel.classList.add("hidden");
    refs.instructionEmpty.classList.remove("hidden");
    refs.instructionEmptyCopy.textContent = walletAddress && walletProvider
      ? "Your estimate remains visible. Build a wallet-bound order when you want to inspect its exact instructions."
      : "Your estimate is ready. Connect a wallet only if you want to build and inspect an unsigned transaction.";
    refs.reviewConnectWallet.textContent = walletAddress && walletProvider
      ? "Build transaction for review"
      : "Connect wallet to review";
    refs.reviewConnectWallet.classList.remove("hidden");
    refs.signButton.disabled = true;
    setInlineState(refs.quoteState, "Jupiter estimate ready.", "success");
    updateOrderAge();
    clearInterval(orderTimer);
    orderTimer = setInterval(updateOrderAge, 1000);
  } catch (error) {
    if (requestId === orderRequestId) {
      setInlineState(refs.quoteState, error?.message || "Could not create a Jupiter order. Retry with a fresh request.", "error");
      refs.outputAmount.textContent = "—";
      refs.instructionEmptyCopy.textContent = "No estimate is available yet. Check the amount or connection, then select Get quote to retry.";
    }
  } finally {
    if (requestId === orderRequestId) {
      busy = false;
      busyMode = "";
      refs.quoteButton.disabled = false;
      refs.quoteButton.removeAttribute("aria-busy");
      refs.quoteButton.innerHTML = 'Get quote <span aria-hidden="true">↗</span>';
    }
  }
}

async function requestExecutableOrder() {
  if (busy || !currentOrder?.quoteOnly) return;
  if (!walletAddress || !walletProvider) {
    setInlineState(refs.quoteState, "Connect a Solana wallet before building a transaction order.", "error");
    return;
  }

  const inputKey = refs.inputToken.value;
  const outputKey = refs.outputToken.value;
  const inputToken = TOKEN[inputKey];
  const outputToken = TOKEN[outputKey];
  const signingAddress = walletAddress;
  let amount;
  try {
    amount = parseAmount(refs.inputAmount.value, inputToken.decimals);
  } catch (error) {
    setInlineState(refs.quoteState, error.message, "error");
    return;
  }

  const requestId = ++orderRequestId;
  busy = true;
  busyMode = "quote";
  refs.quoteButton.disabled = true;
  refs.quoteButton.setAttribute("aria-busy", "true");
  refs.quoteButton.textContent = "Building transaction order…";
  refs.reviewConnectWallet.disabled = true;
  refs.reviewConnectWallet.setAttribute("aria-busy", "true");
  refs.reviewConnectWallet.textContent = "Building order…";
  setInlineState(refs.quoteState, "Requesting an executable order for instruction review.", "loading");

  try {
    const params = new URLSearchParams({
      inputMint: inputToken.mint,
      outputMint: outputToken.mint,
      amount,
      taker: signingAddress
    });
    const response = await fetch(`/api/order?${params}`, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    const payload = await response.json().catch(() => null);
    if (requestId !== orderRequestId) return;
    if (!response.ok) throw new Error(payload?.error || `Jupiter request failed (${response.status}).`);
    if (payload?.source !== "Jupiter"
      || !payload.requestId
      || !payload.transaction
      || !/^[1-9]\d*$/.test(String(payload.outAmount))) {
      throw new Error("Jupiter did not return an executable order. Your estimate is still shown.");
    }
    if (payload.inputMint !== inputToken.mint || payload.outputMint !== outputToken.mint) {
      throw new Error("The returned order does not match your selected pair. Your estimate is still shown.");
    }

    const decoded = await decodeOrder(payload);
    if (requestId !== orderRequestId) return;
    if (walletAddress !== signingAddress) throw new Error("The connected wallet changed. Build a fresh order.");

    currentOrder = { ...payload, decoded, inputKey, outputKey, quoteOnly: false };
    orderCreatedAt = Date.now();
    renderQuote(currentOrder, inputKey, outputKey, false);
    renderInstructions(decoded, inputKey, outputKey);
    refs.instructionEmpty.classList.add("hidden");
    refs.instructionPanel.classList.remove("hidden");
    refs.reviewConnectWallet.classList.add("hidden");
    setInlineState(refs.quoteState, "Jupiter returned a live order. Review every instruction and quote detail.", "success");
    clearInterval(orderTimer);
    updateOrderAge();
    orderTimer = setInterval(updateOrderAge, 1000);
  } catch (error) {
    if (requestId === orderRequestId) {
      const message = error?.message || "Could not build a transaction order. Your estimate is still shown.";
      setInlineState(refs.quoteState, message, "error");
      refs.instructionEmptyCopy.textContent = `No transaction was built. ${message}`;
      refs.reviewConnectWallet.textContent = "Retry transaction order";
    }
  } finally {
    if (requestId === orderRequestId) {
      busy = false;
      busyMode = "";
      refs.quoteButton.disabled = false;
      refs.quoteButton.removeAttribute("aria-busy");
      refs.quoteButton.innerHTML = 'Get quote <span aria-hidden="true">↗</span>';
      refs.reviewConnectWallet.disabled = false;
      refs.reviewConnectWallet.removeAttribute("aria-busy");
    }
  }
}

function updateOrderAge() {
  if (!currentOrder) return;
  setText(refs.quoteAge, `· ${formatAge(orderCreatedAt)}`);
  const expiredByApp = Date.now() - orderCreatedAt > MAX_QUOTE_AGE_MS;
  refs.signButton.disabled = currentOrder.quoteOnly || !refs.reviewCheckbox.checked || expiredByApp || busy;
  if (expiredByApp) {
    setInlineState(refs.executeState, "This app requires a fresh order after 30 seconds. Request a new quote before signing.", "error");
  } else if (refs.executeState.dataset.kind === "error" && !busy) {
    setInlineState(refs.executeState, "");
  }
}

function decodeBase58(value) {
  let number = 0n;
  for (const character of value) {
    const digit = BASE58.indexOf(character);
    if (digit < 0) throw new Error("Jupiter returned invalid instruction data.");
    number = number * 58n + BigInt(digit);
  }
  const bytes = [];
  while (number > 0n) {
    bytes.unshift(Number(number & 255n));
    number >>= 8n;
  }
  for (let index = 0; index < value.length && value[index] === "1"; index += 1) bytes.unshift(0);
  return Uint8Array.from(bytes);
}

function readLittleEndian(bytes, offset, length) {
  let value = 0n;
  for (let index = length - 1; index >= 0; index -= 1) {
    value = (value << 8n) | BigInt(bytes[offset + index]);
  }
  return value;
}

function accountAt(keys, index) {
  const key = keys.get(index);
  return key ? key.toBase58() : null;
}

async function decodeOrder(order) {
  if (!web3) throw new Error("The transaction decoder is still loading. Retry shortly.");
  const binary = atob(order.transaction);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const transaction = web3.VersionedTransaction.deserialize(bytes);
  if (transaction.message.version !== 0) {
    throw new Error("This order uses a transaction version the app cannot decode. Do not sign it here.");
  }
  if (transaction.signatures.some((signature) => signature.some((byte) => byte !== 0))) {
    throw new Error("The returned transaction is not unsigned. Do not sign it here.");
  }
  const lookups = transaction.message.addressTableLookups ?? [];
  let addressLookupTableAccounts = [];
  if (lookups.length) {
    const connection = createConnection();
    const resolved = await Promise.all(lookups.map((lookup) =>
      connection.getAddressLookupTable(lookup.accountKey, { commitment: "confirmed" })
    ));
    if (resolved.some((result) => !result.value)) {
      throw new Error("A transaction address lookup table is unavailable. No instruction summary was produced.");
    }
    addressLookupTableAccounts = resolved.map((result) => result.value);
  }
  const keys = transaction.message.getAccountKeys({ addressLookupTableAccounts });
  const instructions = transaction.message.compiledInstructions.map((instruction) => {
    const programId = accountAt(keys, instruction.programIdIndex);
    if (!programId) throw new Error("An instruction program address could not be resolved. Do not sign this order.");
    return {
      programId,
      accounts: instruction.accountKeyIndexes.map((index) => accountAt(keys, index)).filter(Boolean),
      data: decodeBase58(instruction.data)
    };
  });
  if (instructions.length === 0) throw new Error("The order has no top-level instructions to review. Do not sign it.");
  return { instructions, transactionVersion: 0 };
}

function createInstructionElement(index, instruction) {
  const item = document.createElement("li");
  item.className = "instruction-item";
  const heading = document.createElement("p");
  heading.className = "instruction-item-title";
  const details = document.createElement("p");
  details.className = "instruction-item-detail";
  const id = instruction.programId;
  let name = "Unknown program";
  let explanation = "This program was not decoded. Review the program address and wallet details yourself.";
  let unknown = true;

  if (id === PROGRAMS.system) {
    name = "System Program";
    unknown = false;
    if (instruction.data.length >= 12 && Number(readLittleEndian(instruction.data, 0, 4)) === 2) {
      const lamports = readLittleEndian(instruction.data, 4, 8).toString();
      const from = instruction.accounts[0];
      const to = instruction.accounts[1];
      explanation = `Transfers ${formatAmount(lamports, 9)} SOL${from ? ` from ${compactAddress(from)}` : ""}${to ? ` to ${compactAddress(to)}` : ""}.`;
    } else {
      explanation = `System instruction with ${instruction.data.length} data bytes; this instruction variant was not decoded.`;
    }
  } else if (id === PROGRAMS.compute) {
    name = "Compute Budget";
    unknown = false;
    const data = instruction.data;
    const variant = data[0];
    if (variant === 2 && data.length >= 5) {
      explanation = `Requests a compute-unit limit of ${readLittleEndian(data, 1, 4).toLocaleString()}.`;
    } else if (variant === 3 && data.length >= 9) {
      explanation = `Sets the compute-unit price to ${readLittleEndian(data, 1, 8).toString()} micro-lamports per unit.`;
    } else if (variant === 1 && data.length >= 5) {
      explanation = `Requests a heap frame of ${readLittleEndian(data, 1, 4).toLocaleString()} bytes.`;
    } else if (variant === 4 && data.length >= 5) {
      explanation = `Sets a loaded-account data limit of ${readLittleEndian(data, 1, 4).toLocaleString()} bytes.`;
    } else {
      explanation = `Compute Budget instruction with ${data.length} data bytes; variant not decoded.`;
    }
  } else if (id === PROGRAMS.token || id === PROGRAMS.token2022) {
    name = id === PROGRAMS.token2022 ? "Token-2022 Program" : "Token Program";
    unknown = false;
    const data = instruction.data;
    if (data[0] === 3 && data.length >= 9) {
      explanation = `Token transfer instruction for ${readLittleEndian(data, 1, 8).toString()} base units. Token mint and decimals are not inferred.`;
    } else if (data[0] === 12 && data.length >= 10) {
      const rawAmount = readLittleEndian(data, 1, 8);
      const decimals = data[9];
      explanation = decimals <= 18
        ? `Checked token transfer of ${formatAmount(rawAmount.toString(), decimals)} token units (${rawAmount} base units, ${decimals} decimals).`
        : `Checked token transfer of ${rawAmount} base units. The reported ${decimals} decimals exceed SwapBrief’s display range.`;
    } else {
      explanation = `Token program instruction with ${data.length} data bytes; this instruction variant was not decoded.`;
    }
  } else if (id === PROGRAMS.associated) {
    name = "Associated Token Account Program";
    unknown = false;
    explanation = `Creates or references an associated token account. Exact account effects depend on the encoded instruction and account list.`;
  } else if (id === PROGRAMS.jupiterV6) {
    name = "Jupiter v6 program";
    unknown = false;
    explanation = "Jupiter program instruction. SwapBrief does not decode this instruction’s full route semantics.";
  }

  const title = document.createElement("span");
  title.textContent = `Instruction ${index + 1} · ${name}`;
  heading.append(title);
  if (unknown) {
    const badge = document.createElement("span");
    badge.className = "unknown-tag";
    badge.textContent = "UNKNOWN";
    heading.append(badge);
  }
  details.textContent = explanation;
  const address = document.createElement("code");
  address.textContent = `Program: ${id}`;
  item.append(heading, details, address);

  if (unknown || !explanation.includes("fully")) {
    const disclosure = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `Raw instruction data · ${instruction.data.length} bytes`;
    const raw = document.createElement("code");
    raw.textContent = Array.from(instruction.data, (byte) => byte.toString(16).padStart(2, "0")).join("") || "(empty)";
    disclosure.append(summary, raw);
    item.append(disclosure);
  }
  if (instruction.accounts.length) {
    const accountList = document.createElement("p");
    accountList.className = "instruction-item-detail";
    accountList.textContent = `Account references: ${instruction.accounts.map(compactAddress).join(", ")}`;
    item.append(accountList);
  }
  return item;
}

function renderInstructions(decoded, inputKey, outputKey) {
  const inputToken = TOKEN[inputKey];
  const outputToken = TOKEN[outputKey];
  refs.instructionList.replaceChildren(...decoded.instructions.map((instruction, index) =>
    createInstructionElement(index, instruction)
  ));
  setText(refs.instructionCount, `${decoded.instructions.length} top-level instruction${decoded.instructions.length === 1 ? "" : "s"} · v0`);
  const unknownCount = decoded.instructions.filter((instruction) =>
    !Object.values(PROGRAMS).includes(instruction.programId)
  ).length;
  const output = numbers.tokenAmount(
    currentOrder?.outAmount,
    outputToken.decimals,
    getTokenPrice(outputKey, currentOrder),
    "detailed"
  );
  setText(refs.interpretation,
    `This unsigned transaction was returned with Jupiter’s order to swap ${refs.inputAmount.value} ${inputToken.symbol} for an estimated ${output.display} ${outputToken.symbol}. ${unknownCount ? `${unknownCount} program${unknownCount === 1 ? " is" : "s are"} not recognized and shown by address.` : "All top-level program IDs are recognized, but this is not a safety assessment."}`
  );
}

function formatContextField(value, formatter = String) {
  if (value === null || value === undefined || value === "") return "Unknown";
  return formatter(value);
}

function registerContextToken(token) {
  const address = String(token.address || "");
  const existingKey = Object.keys(TOKEN).find((key) => TOKEN[key].mint === address);
  if (existingKey === "SOL" || existingKey === "USDC") return existingKey;

  if (!address || token.decimals === null || token.decimals === undefined || token.decimals === "") return null;
  const decimals = Number(token.decimals);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;

  const symbol = String(token.symbol || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, "")
    .slice(0, 16) || "TOKEN";
  TOKEN[address] = {
    mint: address,
    decimals,
    symbol,
    name: String(token.name || "CoinGecko token"),
    icon: null
  };

  for (const select of [refs.inputToken, refs.outputToken]) {
    if (Array.from(select.options).some((option) => option.value === address)) continue;
    const option = document.createElement("option");
    option.value = address;
    option.textContent = `${symbol} · ${compactAddress(address, 4)}`;
    select.append(option);
  }
  return address;
}

function fillContext(payload) {
  const token = payload.token;
  const address = String(token.address || refs.contextAddress.value.trim());
  refs.contextAddress.value = address;
  const fetchedAtMs = Date.parse(payload.fetchedAt);
  latestContext = {
    address,
    priceUsd: token.priceUsd,
    fetchedAt: Number.isFinite(fetchedAtMs) ? fetchedAtMs : Date.now()
  };
  const tokenKey = registerContextToken(token);
  refs.contextActions.classList.toggle("hidden", !tokenKey);
  setText($("context-symbol"), token.symbol ? String(token.symbol).toUpperCase() : "Unknown token");
  setText($("context-name"), token.name || "Name not provided");
  const price = token.priceUsd === null || token.priceUsd === undefined
    ? { display: "Unknown", ariaLabel: "no data" }
    : numbers.tokenPrice(token.priceUsd, "detailed");
  setText($("context-price"), price.display);
  $("context-price").setAttribute("aria-label", price.ariaLabel);
  const marketCap = token.marketCapUsd ?? token.fdvUsd;
  setText($("context-market-cap-label"), token.marketCapUsd !== null && token.marketCapUsd !== undefined ? "Market cap" : token.fdvUsd !== null && token.fdvUsd !== undefined ? "FDV" : "Market cap");
  setText($("context-market-cap"), formatContextField(marketCap, formatUsd));
  setText($("context-volume"), formatContextField(token.volume24hUsd, formatUsd));
  setText($("context-reserve"), formatContextField(token.totalReserveUsd, formatUsd));
  setText($("context-verified"), token.gtVerified === true ? "Yes" : token.gtVerified === false ? "No" : "Unknown");
  setText($("context-score"), formatContextField(token.gtScore, (value) => numbers.decimal(value)));
  setText($("context-mint-authority"), formatContextField(token.mintAuthority, (value) => value === null ? "None reported" : compactAddress(String(value))));
  setText($("context-freeze-authority"), formatContextField(token.freezeAuthority, (value) => value === null ? "None reported" : compactAddress(String(value))));
  setText($("context-pool"), payload.topPool?.name || payload.topPool?.address || "Not provided");
  setText($("context-updated"), Number.isFinite(fetchedAtMs) ? `Retrieved ${new Date(fetchedAtMs).toLocaleString()}` : "Retrieval time not provided");
  const lastTrade = Date.parse(token.lastTradeTimestamp ?? "");
  const isStale = Number.isFinite(lastTrade) && Date.now() - lastTrade > 24 * 60 * 60 * 1000;
  $("context-stale").classList.toggle("hidden", !isStale);
  refs.contextData.classList.remove("hidden");
  if (currentOrder
    && [currentOrder.inputKey, currentOrder.outputKey].some((key) => TOKEN[key]?.mint === address)) {
    renderQuote(currentOrder, currentOrder.inputKey, currentOrder.outputKey, currentOrder.quoteOnly);
    if (!currentOrder.quoteOnly) renderInstructions(currentOrder.decoded, currentOrder.inputKey, currentOrder.outputKey);
  }
  return tokenKey;
}

async function loadTokenContext(addressOverride, options = {}) {
  const address = typeof addressOverride === "string"
    ? addressOverride.trim()
    : refs.contextAddress.value.trim();
  if (!address) {
    setContextState("Enter a Solana token mint address.", "error");
    return;
  }
  refs.contextAddress.value = address;
  if (options.expand) refs.contextDisclosure.open = true;
  if (latestContext?.address === address
    && Date.now() - latestContext.fetchedAt < 60_000
    && !refs.contextData.classList.contains("hidden")) {
    setContextState("CoinGecko context is loaded for this mint. It is not a safety verdict.", "");
    return;
  }
  const requestId = ++contextRequestId;
  refs.contextButton.disabled = true;
  refs.contextButton.setAttribute("aria-busy", "true");
  refs.contextButton.textContent = "Loading context…";
  refs.contextActions.classList.add("hidden");
  refs.contextData.classList.add("hidden");
  setContextState("Requesting token and pool context from CoinGecko.", "loading");
  try {
    const response = await fetch(`/api/coingecko?address=${encodeURIComponent(address)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    const payload = await response.json().catch(() => null);
    if (requestId !== contextRequestId) return;
    if (!response.ok) throw new Error(payload?.error || `CoinGecko request failed (${response.status}).`);
    if (payload?.source !== "CoinGecko" || !payload.token) throw new Error("CoinGecko returned incomplete token context.");
    if (payload.token.address && payload.token.address !== address) {
      throw new Error("CoinGecko returned context for a different mint.");
    }
    const tokenKey = fillContext(payload);
    setContextState(tokenKey
      ? "CoinGecko context is ready. Add this token to either side of your swap. This is not a safety verdict."
      : "Context is available, but token decimals are missing or unsupported; this mint cannot be added to the swap.",
    tokenKey ? "" : "error");
  } catch (error) {
    if (requestId === contextRequestId) setContextState(error?.message || "Could not load token context. Retry.", "error");
  } finally {
    if (requestId === contextRequestId) {
      refs.contextButton.disabled = false;
      refs.contextButton.removeAttribute("aria-busy");
      refs.contextButton.textContent = "Load CoinGecko context";
    }
  }
}

function useContextToken(side) {
  const address = latestContext?.address;
  const tokenKey = Object.keys(TOKEN).find((key) => TOKEN[key].mint === address);
  if (!tokenKey) {
    setContextState("Load CoinGecko context with token decimals before adding a mint to the swap.", "error");
    return;
  }
  const select = side === "input" ? refs.inputToken : refs.outputToken;
  select.value = tokenKey;
  setPairSelection(side);
}

async function signAndExecute() {
  if (!currentOrder || currentOrder.quoteOnly || !currentOrder.transaction || !walletProvider || !walletAddress || busy) return;
  if (Date.now() - orderCreatedAt > MAX_QUOTE_AGE_MS) {
    updateOrderAge();
    return;
  }
  if (!refs.reviewCheckbox.checked) {
    setInlineState(refs.executeState, "Review the quote and instructions before continuing.", "error");
    return;
  }

  busy = true;
  busyMode = "sign";
  const order = currentOrder;
  const signingWallet = walletProvider;
  const signingAddress = walletAddress;
  refs.quoteButton.disabled = true;
  refs.quoteButton.setAttribute("aria-busy", "true");
  refs.quoteButton.textContent = "Wallet approval in progress…";
  refs.signButton.disabled = true;
  refs.signButton.setAttribute("aria-busy", "true");
  refs.signButton.textContent = "Waiting for wallet approval…";
  setInlineState(refs.executeState, "Review the wallet prompt carefully. SwapBrief does not sign automatically.", "loading");
  let signedTransactionReturned = false;
  try {
    const transaction = web3.VersionedTransaction.deserialize(
      Uint8Array.from(atob(order.transaction), (character) => character.charCodeAt(0))
    );
    if (transaction.signatures.some((signature) => signature.some((byte) => byte !== 0))) {
      throw new Error("This order is no longer unsigned. Request a fresh order.");
    }
    const requiredSigners = transaction.message.staticAccountKeys
      .slice(0, transaction.message.header.numRequiredSignatures);
    const walletSignerIndex = requiredSigners.findIndex((key) => key.equals(new web3.PublicKey(signingAddress)));
    if (walletSignerIndex < 0) {
      throw new Error("Your connected wallet is not a required signer for this order. Do not approve it.");
    }
    if (typeof order.lastValidBlockHeight === "number") {
      const blockHeight = await createConnection().getBlockHeight("confirmed");
      if (blockHeight > order.lastValidBlockHeight) {
        invalidateOrder("This Jupiter order has expired. Request a fresh quote.");
        return;
      }
    }
    await signAndSubmitReviewedTransaction({
      reviewed: refs.reviewCheckbox.checked,
      wallet: signingWallet,
      transaction,
      isSignerSigned: (signed) => {
        const signature = signed.signatures?.[walletSignerIndex];
        return Boolean(signature && signature.some((byte) => byte !== 0));
      },
      submit: async (signed) => {
        signedTransactionReturned = true;
        if (currentOrder !== order || walletAddress !== signingAddress || walletProvider !== signingWallet) {
          throw new Error("The wallet or order changed while approval was open. The signed transaction was not submitted.");
        }
        setInlineState(refs.executeState, "Wallet signed. Forwarding the signed transaction to Jupiter for execution.", "loading");
        const bytes = signed.serialize();
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        const response = await fetch("/api/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ requestId: order.requestId, signedTransaction: btoa(binary) })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          const possiblySubmitted = response.status >= 500 || response.status === 504;
          throw new Error(possiblySubmitted
            ? `${result?.error || "Jupiter execution response was unavailable."} Check wallet activity before retrying.`
            : result?.error || `Jupiter execution failed (${response.status}).`);
        }
        if (result?.status !== "Success" || typeof result.signature !== "string") {
          throw new Error(result?.error || "Jupiter did not report a successful execution. Check wallet activity before retrying.");
        }
        refs.executionSuccess.classList.remove("hidden");
        refs.executionSummary.textContent = `Jupiter returned execution status “${result.status}”. This is reported separately from the token context and quote.`;
        refs.explorerLink.href = `https://solscan.io/tx/${encodeURIComponent(result.signature)}`;
        refs.instructionPanel.classList.add("hidden");
        setInlineState(refs.executeState, "");
      }
    });
  } catch (error) {
    if (error?.code === 4001 || /user rejected|user denied|rejected the request/i.test(error?.message ?? "")) {
      setInlineState(refs.executeState, "Wallet approval cancelled. No transaction was submitted by SwapBrief.", "");
    } else {
      const message = error?.message || "Could not execute the transaction. Check wallet activity before retrying.";
      if (signedTransactionReturned) {
        invalidateOrder();
        const detail = `${message} The signed order was cleared to prevent a duplicate submission. Check wallet activity, then request a fresh quote.`;
        setInlineState(refs.quoteState, detail, "error");
        setInlineState(refs.executeState, detail, "error");
      } else {
        setInlineState(refs.executeState, message, "error");
      }
    }
  } finally {
    busy = false;
    busyMode = "";
    refs.quoteButton.disabled = false;
    refs.quoteButton.removeAttribute("aria-busy");
    refs.quoteButton.innerHTML = 'Get quote <span aria-hidden="true">↗</span>';
    refs.signButton.removeAttribute("aria-busy");
    refs.signButton.textContent = "Sign and execute in wallet";
    if (currentOrder) updateOrderAge();
  }
}

refs.headerActions.addEventListener("click", async (event) => {
  const target = event.target.closest("#wallet-connect, [data-wallet-action]");
  if (!target) return;
  if (target.id === "wallet-connect") {
    event.preventDefault();
    await connectWallet();
  } else if (target.dataset.walletAction === "copy") {
    try {
      await navigator.clipboard.writeText(walletAddress);
      target.textContent = "Address copied";
    } catch {
      target.textContent = "Copy unavailable";
    }
  } else if (target.dataset.walletAction === "disconnect") {
    try {
      await walletProvider?.disconnect?.();
    } finally {
      walletProvider = null;
      walletAddress = "";
      scheduleQuoteRefresh("Wallet disconnected. Refreshing estimate…");
      renderWallet();
      updateReviewWalletStep();
      setText($("input-balance"), "Wallet balance not loaded");
    }
  }
});

refs.swapForm.addEventListener("submit", requestQuote);
refs.inputAmount.addEventListener("input", () => scheduleQuoteRefresh("Amount changed. Refreshing estimate…"));
refs.inputToken.addEventListener("change", () => setPairSelection("input"));
refs.outputToken.addEventListener("change", () => setPairSelection("output"));
renderTokenIcons();
refs.reviewCheckbox.addEventListener("change", updateOrderAge);
refs.signButton.addEventListener("click", signAndExecute);
refs.reviewConnectWallet.addEventListener("click", () => {
  if (walletAddress && walletProvider) void requestExecutableOrder();
  else void connectWallet();
});
refs.contextButton.addEventListener("click", () => { void loadTokenContext(); });
refs.contextUseInput.addEventListener("click", () => useContextToken("input"));
refs.contextUseOutput.addEventListener("click", () => useContextToken("output"));
refs.contextAddress.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    void loadTokenContext();
  }
});

web3Ready = import(DECODER_URL)
  .then((module) => {
    web3 = module;
    const provider = getProvider();
    if (provider?.publicKey) {
      walletProvider = provider;
      walletAddress = new web3.PublicKey(provider.publicKey.toString()).toBase58();
      renderWallet();
      updateReviewWalletStep();
      void loadBalance();
    }
  })
  .catch(() => {
    setInlineState(refs.quoteState, "The transaction decoder could not load. Check your connection and reload before requesting an order.", "error");
  });

setTimeout(() => {
  if (!busy && !currentOrder) refs.swapForm.requestSubmit();
}, 0);
