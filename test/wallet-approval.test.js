"use strict";

const { before, test } = require("node:test");
const assert = require("node:assert/strict");
let signAndSubmitReviewedTransaction;

before(async () => {
  ({ signAndSubmitReviewedTransaction } = await import("../lib/wallet-approval.mjs"));
});

function signedTransaction(signature = [1, 2, 3]) {
  return {
    signatures: [signature],
    serialize: () => Uint8Array.from([1, 2, 3])
  };
}

const isSigned = (transaction) => Boolean(
  transaction.signatures?.[0]?.some((byte) => byte !== 0)
);

test("does not request wallet approval or submit an unreviewed order", async () => {
  let signCalls = 0;
  let submitCalls = 0;

  await assert.rejects(signAndSubmitReviewedTransaction({
    reviewed: false,
    wallet: { signTransaction: async () => { signCalls += 1; } },
    transaction: {},
    isSignerSigned: isSigned,
    submit: async () => { submitCalls += 1; }
  }), /Review the quote and instructions/);

  assert.equal(signCalls, 0);
  assert.equal(submitCalls, 0);
});

test("does not submit when the user rejects the wallet prompt", async () => {
  let submitCalls = 0;
  const rejection = Object.assign(new Error("User rejected the request"), { code: 4001 });

  await assert.rejects(signAndSubmitReviewedTransaction({
    reviewed: true,
    wallet: { signTransaction: async () => { throw rejection; } },
    transaction: {},
    isSignerSigned: isSigned,
    submit: async () => { submitCalls += 1; }
  }), (error) => error === rejection);

  assert.equal(submitCalls, 0);
});

test("does not submit a wallet response without the required signer signature", async () => {
  let submitCalls = 0;

  await assert.rejects(signAndSubmitReviewedTransaction({
    reviewed: true,
    wallet: { signTransaction: async () => signedTransaction([0, 0, 0]) },
    transaction: {},
    isSignerSigned: isSigned,
    submit: async () => { submitCalls += 1; }
  }), /without a signature/);

  assert.equal(submitCalls, 0);
});

test("submits only after the wallet returns a signed transaction", async () => {
  const calls = [];
  const expected = signedTransaction();

  await signAndSubmitReviewedTransaction({
    reviewed: true,
    wallet: {
      signTransaction: async () => {
        calls.push("wallet-sign");
        return expected;
      }
    },
    transaction: {},
    isSignerSigned: isSigned,
    submit: async (signed) => {
      calls.push("execute");
      assert.equal(signed, expected);
    }
  });

  assert.deepEqual(calls, ["wallet-sign", "execute"]);
});
