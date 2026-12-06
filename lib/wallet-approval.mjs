export async function signAndSubmitReviewedTransaction({
  reviewed,
  wallet,
  transaction,
  isSignerSigned,
  submit
}) {
  if (!reviewed) {
    throw new Error("Review the quote and instructions before continuing.");
  }
  if (typeof wallet?.signTransaction !== "function") {
    throw new Error("A connected wallet is required to approve this transaction.");
  }
  if (typeof isSignerSigned !== "function" || typeof submit !== "function") {
    throw new TypeError("Signed-transaction validation and submit handlers are required.");
  }

  const signed = await wallet.signTransaction(transaction);
  if (typeof signed?.serialize !== "function") {
    throw new Error("The wallet did not return a signed transaction.");
  }
  if (!isSignerSigned(signed)) {
    throw new Error("The wallet returned the transaction without a signature. It was not submitted.");
  }

  return submit(signed);
}
