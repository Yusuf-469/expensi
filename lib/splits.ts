import type { SplitMember, SplitMethod } from "../types";

/**
 * Turn an amount and per-person inputs into splits that add up to the amount exactly, in paise.
 * Leftover paise from rounding go to the payer (or the first person when the payer is not splitting).
 */
export function computeSplits(
  method: SplitMethod,
  amount: number,
  participantIds: string[],
  inputs: Record<string, number>,
  payerId: string,
): { splits: SplitMember[]; error: string | null } {
  const total = Math.round(amount * 100);
  if (!(total > 0)) return { splits: [], error: "Enter an amount above zero." };
  if (participantIds.length === 0) return { splits: [], error: "Choose at least one person to split with." };

  const absorb = participantIds.includes(payerId) ? payerId : participantIds[0];
  const distribute = (weights: number[]): number[] => {
    const sum = weights.reduce((a, b) => a + b, 0);
    const parts = weights.map((w) => Math.floor((total * w) / sum));
    const leftover = total - parts.reduce((a, b) => a + b, 0);
    const payerIdx = participantIds.indexOf(absorb);
    // The leftover goes to the payer, unless the payer carries no weight in this split.
    parts[weights[payerIdx] > 0 ? payerIdx : weights.findIndex((w) => w > 0)] += leftover;
    return parts;
  };

  let paise: number[];
  const extra: Partial<SplitMember>[] = participantIds.map(() => ({}));

  switch (method) {
    case "equal":
      paise = distribute(participantIds.map(() => 1));
      break;
    case "exact": {
      paise = participantIds.map((id) => Math.round((inputs[id] ?? 0) * 100));
      if (paise.some((p) => p < 0)) return { splits: [], error: "Amounts cannot be negative." };
      const diff = total - paise.reduce((a, b) => a + b, 0);
      if (diff !== 0) {
        const word = diff > 0 ? "left to assign" : "over the total";
        return { splits: [], error: `${(Math.abs(diff) / 100).toFixed(2)} ${word}.` };
      }
      break;
    }
    case "percentage": {
      const pct = participantIds.map((id) => inputs[id] ?? 0);
      if (pct.some((p) => p < 0)) return { splits: [], error: "Percentages cannot be negative." };
      const sum = pct.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > 0.001) return { splits: [], error: `Percentages add up to ${+sum.toFixed(2)}%, not 100%.` };
      paise = distribute(pct);
      pct.forEach((p, i) => (extra[i].percentage = p));
      break;
    }
    case "shares": {
      const shares = participantIds.map((id) => Math.max(0, Math.floor(inputs[id] ?? 0)));
      if (shares.reduce((a, b) => a + b, 0) === 0) return { splits: [], error: "Give at least one person a share." };
      paise = distribute(shares);
      shares.forEach((s, i) => (extra[i].shares = s));
      break;
    }
  }

  return {
    splits: participantIds.map((userId, i) => ({ userId, amount: paise[i] / 100, ...extra[i] })),
    error: null,
  };
}
