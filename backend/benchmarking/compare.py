"""Compare two benchmark result files.

    python compare.py results_before.json results_after.json
Writes side_by_side.md with every answer next to each other for manual review.
"""

import json
import statistics
import sys
from collections import Counter


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def pct(values, p):
    if not values:
        return None
    values = sorted(values)
    return values[min(len(values) - 1, int(round(p / 100 * (len(values) - 1))))]


def fmt(v, unit=""):
    return "-" if v is None else f"{v:.3g}{unit}" if isinstance(v, float) else f"{v}{unit}"


def row(name, a, b, unit="", lower_better=None):
    note = ""
    if lower_better is not None and isinstance(a, (int, float)) and isinstance(b, (int, float)) and a != b:
        better = (b < a) if lower_better else (b > a)
        note = "  better" if better else "  WORSE"
    print(f"{name:<34}{fmt(a, unit):>14}{fmt(b, unit):>14}{note}")


def summary(r):
    ret = r["retrieval"]
    ranks = [x["first_hit_rank"] for x in ret]
    s = {
        "hit": sum(x["hit"] for x in ret) / len(ret),
        "mrr": statistics.mean(1 / k if k else 0 for k in ranks),
        "ret_p50": pct([x["latency_ms"] for x in ret], 50),
        "ret_p95": pct([x["latency_ms"] for x in ret], 95),
        "cold": r["cold_start_s"],
    }
    if r["e2e"]:
        lat = [x["latency_s"] for x in r["e2e"]]
        s.update(
            e2e_p50=pct(lat, 50), e2e_p95=pct(lat, 95),
            llm_rate=sum(x["mode"] == "llm" for x in r["e2e"]) / len(r["e2e"]),
            cite=sum(x["has_citation"] for x in r["e2e"]) / len(r["e2e"]),
            notfound=sum("does not clearly specify" in x["answer"] for x in r["e2e"]) / len(r["e2e"]),
            avg_len=statistics.mean(len(x["answer"]) for x in r["e2e"]),
        )
    fu = r["followups"]
    s["fu_hit"] = sum(x["hit"] for x in fu) / len(fu)
    if not r["no_llm"]:
        s["fu_p50"] = pct([x["latency_s"] for x in fu], 50)
    return s


def main(a_path, b_path):
    A, B = load(a_path), load(b_path)
    sa, sb = summary(A), summary(B)
    print(f"\n{'':<34}{A['label']:>14}{B['label']:>14}")
    print("-" * 64)
    print("RETRIEVAL")
    row("hit rate", sa["hit"], sb["hit"], lower_better=False)
    row("MRR (first-hit rank)", sa["mrr"], sb["mrr"], lower_better=False)
    row("search latency p50", sa["ret_p50"], sb["ret_p50"], " ms", True)
    row("search latency p95", sa["ret_p95"], sb["ret_p95"], " ms", True)
    row("cold start", sa["cold"], sb["cold"], " s", True)

    # parity: same chunks retrieved?
    jac, diffs = [], []
    for x, y in zip(A["retrieval"], B["retrieval"]):
        ka, kb = set(x["keys"]), set(y["keys"])
        j = len(ka & kb) / len(ka | kb) if (ka | kb) else 1.0
        jac.append(j)
        if j < 1.0:
            diffs.append((x["question"], j))
    row("top-k overlap (Jaccard)", 1.0, statistics.mean(jac))
    for q, j in diffs:
        print(f"   differs: {q}  (overlap {j:.2f})")

    if "e2e_p50" in sa and "e2e_p50" in sb:
        print("\nEND-TO-END (single turn)")
        row("answer latency p50", sa["e2e_p50"], sb["e2e_p50"], " s", True)
        row("answer latency p95", sa["e2e_p95"], sb["e2e_p95"], " s", True)
        row("LLM success rate", sa["llm_rate"], sb["llm_rate"], lower_better=False)
        row("answers with citations", sa["cite"], sb["cite"], lower_better=False)
        row("'not clearly specified' rate", sa["notfound"], sb["notfound"])
        row("avg answer length (chars)", sa["avg_len"], sb["avg_len"])
        print("   models used before:", dict(Counter(x["model"] for x in A["e2e"])))
        print("   models used after: ", dict(Counter(x["model"] for x in B["e2e"])))

    print("\nMULTI-TURN FOLLOW-UPS")
    row("follow-up answered on-topic", sa["fu_hit"], sb["fu_hit"], lower_better=False)
    if "fu_p50" in sa and "fu_p50" in sb:
        row("follow-up latency p50", sa["fu_p50"], sb["fu_p50"], " s", True)

    # side-by-side file for human review
    with open("side_by_side.md", "w", encoding="utf-8") as f:
        f.write(f"# {A['label']} vs {B['label']}\n\n")
        for x, y in zip(A["e2e"], B["e2e"]):
            f.write(f"## {x['question']}\n\n**{A['label']}** ({x['mode']}, {x['latency_s']}s)\n\n{x['answer']}\n\n"
                    f"**{B['label']}** ({y['mode']}, {y['latency_s']}s)\n\n{y['answer']}\n\n---\n\n")
        for x, y in zip(A["followups"], B["followups"]):
            f.write(f"## Follow-up: {x['first']} -> {x['followup']}\n\n**{A['label']}**\n\n{x['answer']}\n\n"
                    f"**{B['label']}**\n\n{y['answer']}\n\n---\n\n")
    print("\nWrote side_by_side.md (read this - numbers can't judge answer quality).")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python compare.py results_before.json results_after.json")
    main(sys.argv[1], sys.argv[2])
