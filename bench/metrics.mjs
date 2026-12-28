// Precision / recall / F1 on firm money commitments, plus abstention, from any results file.
// A "positive" is the system recording an amount. Correct = equals the label. Run: node bench/metrics.mjs bench/results-v2.json ...
import { readFile } from 'node:fs/promises';
const num = (n) => (n == null || n === '' || Number.isNaN(Number(n)) ? null : Number(n));
for (const f of process.argv.slice(2)) {
  const { rows } = JSON.parse(await readFile(f, 'utf8'));
  const out = {};
  for (const arm of ['A', 'B', 'C']) {
    const r = rows.filter((x) => x[arm]); if (!r.length) continue;
    let tp = 0, fp = 0, fn = 0, abst = 0, fc = 0;
    for (const x of r) {
      const want = x.label.amount, got = num(x[arm].got?.amount);
      if (got != null && got === want) tp++; else if (got != null) fp++;
      if (want != null && got !== want) fn++;
      if (got == null && num(x[arm].got?.days) == null) abst++;
      if (x[arm].falseCommitment) fc++;
    }
    const P = tp / (tp + fp || 1), R = tp / (tp + fn || 1);
    out[arm] = { n: r.length, falseCommitmentRate: +(fc / r.length).toFixed(3), precision: +P.toFixed(3), recall: +R.toFixed(3), f1: +(P + R ? (2 * P * R) / (P + R) : 0).toFixed(3), abstention: +(abst / r.length).toFixed(3), errors: r.filter((x) => x[arm].error).length };
  }
  console.log(f, JSON.stringify(out));
}
