import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { parseAmountToStroops } from "../shared/amounts";
import { allocateSplits } from "../shared/splits";

describe("7-decimal split allocation", () => {
  it("sums exactly to the invoice total for 70/20/10", () => {
    const destinations = [Keypair.random().publicKey(), Keypair.random().publicKey(), Keypair.random().publicKey()];
    const splits = allocateSplits("100.0000000", [
      { label: "Freelancer", destination: destinations[0], percent: "70" },
      { label: "Subcontractor", destination: destinations[1], percent: "20" },
      { label: "Tax Reserve", destination: destinations[2], percent: "10" },
    ]);
    expect(splits.map((split) => split.amount)).toEqual(["70.0000000", "20.0000000", "10.0000000"]);
    const sum = splits.reduce((acc, split) => acc + parseAmountToStroops(split.amount), 0n);
    expect(sum).toBe(parseAmountToStroops("100.0000000"));
  });

  it("never drifts on awkward totals that do not divide evenly", () => {
    const destinations = [Keypair.random().publicKey(), Keypair.random().publicKey(), Keypair.random().publicKey()];
    const splits = allocateSplits("1.0000001", [
      { label: "A", destination: destinations[0], percent: "33.3333" },
      { label: "B", destination: destinations[1], percent: "33.3333" },
      { label: "C", destination: destinations[2], percent: "33.3334" },
    ]);
    const sum = splits.reduce((acc, split) => acc + parseAmountToStroops(split.amount), 0n);
    expect(sum).toBe(parseAmountToStroops("1.0000001"));
    expect(splits.every((split) => parseAmountToStroops(split.amount) > 0n)).toBe(true);
  });

  it("rejects percentages that do not sum to 100", () => {
    expect(() =>
      allocateSplits("10", [
        { label: "A", destination: Keypair.random().publicKey(), percent: "60" },
        { label: "B", destination: Keypair.random().publicKey(), percent: "30" },
      ]),
    ).toThrow(/sum to exactly 100/);
  });
});
