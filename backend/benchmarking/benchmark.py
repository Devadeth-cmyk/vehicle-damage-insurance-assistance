"""Benchmark a RAG scripts/ folder (old OR LangChain version) and save results as JSON.

    python benchmark.py --scripts-dir /path/to/old/rag_pipeline/scripts --label before
    python benchmark.py --scripts-dir /path/to/new/rag_pipeline/scripts --label after

Add --no-llm to measure retrieval only (free, deterministic, no Groq key needed).
Add --company "HDFC ERGO" to scope every question to one insurer.
"""

import argparse
import json
import re
import statistics
import sys
import time
from pathlib import Path

# (first question, follow-up, keywords expected in retrieved text for the follow-up)
FOLLOWUPS = [
    ("Is engine damage covered?", "What about the deductible?", ["deductible", "excess"]),
    ("What is zero depreciation?", "Which parts does it apply to?", ["depreciation", "parts"]),
    ("What is the claim procedure?", "And what documents do I need?", ["document", "claim form", "licen"]),
    ("What is roadside assistance?", "Is towing included?", ["tow", "roadside"]),
    ("What happens in case of total loss?", "How is the IDV used?", ["idv", "insured declared"]),
]

CITATION_RE = re.compile(r"\(.+?,\s*pp?\.\s*\d+", re.IGNORECASE)


def key_of(hit):
    """Stable chunk identity across versions (chunk_id may differ/be empty)."""
    return f"{hit['document']}|{hit['page_start']}-{hit['page_end']}|{' '.join(hit['content'].split())[:80]}"


def first_hit_rank(hits, keywords):
    for rank, h in enumerate(hits, 1):
        text = h["content"].lower()
        if any(k in text for k in keywords):
            return rank
    return None


def pct(values, p):
    if not values:
        return None
    values = sorted(values)
    return values[min(len(values) - 1, int(round(p / 100 * (len(values) - 1))))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scripts-dir", required=True)
    ap.add_argument("--label", required=True)
    ap.add_argument("--company", default=None)
    ap.add_argument("--no-llm", action="store_true")
    ap.add_argument("--repeats", type=int, default=3, help="timing repeats per retrieval query")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    sys.path.insert(0, str(Path(args.scripts_dir).resolve()))
    from evaluate_retrieval import TESTS
    from search_knowledge_base import search_knowledge_base
    import rag_pipeline

    company = args.company
    result = {"label": args.label, "company": company, "no_llm": args.no_llm,
              "retrieval": [], "followups": [], "e2e": []}

    # ---- cold start (model + index load) -----------------------------------
    t0 = time.perf_counter()
    search_knowledge_base("warm up", company=company)
    result["cold_start_s"] = round(time.perf_counter() - t0, 3)

    # ---- retrieval quality + latency -------------------------------------
    for question, keywords in TESTS:
        times, hits = [], []
        for _ in range(args.repeats):
            t = time.perf_counter()
            hits = search_knowledge_base(question, company=company)
            times.append((time.perf_counter() - t) * 1000)
        rank = first_hit_rank(hits, keywords)
        result["retrieval"].append({
            "question": question, "hit": rank is not None, "first_hit_rank": rank,
            "n_results": len(hits), "latency_ms": round(statistics.median(times), 2),
            "keys": [key_of(h) for h in hits],
            "top_similarity": hits[0]["similarity"] if hits else None,
        })

    # ---- end-to-end answers (single turn) ------------------------------------
    if not args.no_llm:
        for question, _ in TESTS:
            t = time.perf_counter()
            r = rag_pipeline.answer_question(question, company=company)
            result["e2e"].append({
                "question": question, "latency_s": round(time.perf_counter() - t, 3),
                "mode": r["mode"], "model": r.get("model"), "answer": r["answer"],
                "has_citation": bool(CITATION_RE.search(r["answer"])),
                "llm_error": r.get("llm_error"),
            })

    # ---- multi-turn follow-ups ------------------------------------------------
    for first_q, follow_q, keywords in FOLLOWUPS:
        history = []
        if not args.no_llm:
            r1 = rag_pipeline.answer_question(first_q, company=company)
            if r1["mode"] == "llm":
                history = [{"role": "user", "content": first_q},
                           {"role": "assistant", "content": r1["answer"]}]
        t = time.perf_counter()
        if args.no_llm:
            # retrieval-only proxy: the old heuristic's query vs the raw follow-up
            hits = search_knowledge_base(f"{first_q} {follow_q}", company=company)
            answer, mode, model = None, "retrieval_only", None
        else:
            r2 = rag_pipeline.answer_question(follow_q, company=company, history=history)
            hits = []
            answer, mode, model = r2["answer"], r2["mode"], r2.get("model")
        elapsed = time.perf_counter() - t
        entry = {"first": first_q, "followup": follow_q, "latency_s": round(elapsed, 3),
                 "mode": mode, "model": model, "answer": answer, "keywords": keywords}
        if args.no_llm:
            entry["hit"] = first_hit_rank(hits, keywords) is not None
        else:
            # judge follow-up by whether the *answer* mentions a keyword (sources hold no text)
            entry["hit"] = any(k in (answer or "").lower() for k in keywords)
        result["followups"].append(entry)

    out = Path(args.out or f"results_{args.label}.json")
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {out}")


if __name__ == "__main__":
    main()
