"""Build the ChromaDB index from processed/chunks/all_chunks.json using LangChain.

Same behaviour as before (cosine space, normalised embeddings, oversized chunks
split by tokens, whitespace-normalised company names) but indexing goes through
langchain_chroma.Chroma + HuggingFaceEmbeddings, and every chunk now also stores
its `chunk_id` in metadata so retrieved Documents carry it.

You only need to re-run this if you want chunk_id in metadata or you change the
embedding model; your existing index already works with the new retriever.
"""

import json

import chromadb
from langchain_chroma import Chroma
from langchain_core.documents import Document
from sentence_transformers import SentenceTransformer  # only used for tokenizer / token limit

try:
    from . import rag_config as cfg
    from .search_knowledge_base import get_embeddings
except ImportError:
    import rag_config as cfg
    from search_knowledge_base import get_embeddings

ADD_BATCH = 256


def load_chunks():
    if not cfg.CHUNKS_FILE.exists():
        raise FileNotFoundError(f"Chunks file not found: {cfg.CHUNKS_FILE}")
    with cfg.CHUNKS_FILE.open("r", encoding="utf-8") as f:
        chunks = json.load(f)
    if not chunks:
        raise ValueError("No chunks found in all_chunks.json")
    return chunks


def prepare(chunks):
    ids, docs, metas, seen = [], [], [], set()
    skipped = 0
    for chunk in chunks:
        content = str(chunk.get("content") or chunk.get("text") or "").strip()
        chunk_id = str(chunk.get("chunk_id", "")).strip()
        if not content or not chunk_id or chunk_id in seen:
            skipped += 1
            continue
        seen.add(chunk_id)
        ids.append(chunk_id)
        docs.append(content)
        metas.append(
            {
                "document": str(chunk.get("document", "")),
                "company": " ".join(str(chunk.get("company", "")).split()),
                "page_start": int(chunk.get("page_start", 0) or 0),
                "page_end": int(chunk.get("page_end", 0) or 0),
                "chunk_number": int(chunk.get("chunk_number", 0) or 0),
                "word_count": int(chunk.get("word_count", 0) or 0),
                "section": str(chunk.get("section", "") or ""),
            }
        )
    return ids, docs, metas, skipped


def _token_ids(tokenizer, text):
    backend = getattr(tokenizer, "backend_tokenizer", None)
    if backend is not None:
        return backend.encode(text, add_special_tokens=False).ids
    return tokenizer.encode(text, add_special_tokens=False)


def split_oversized_chunks(ids, docs, metas, st_model):
    """Split pathological PDF/OCR chunks so the embedder never truncates silently."""
    tokenizer = st_model.tokenizer
    max_tokens = max(1, st_model.max_seq_length - 32)
    out_ids, out_docs, out_metas, split_count = [], [], [], 0

    for chunk_id, text, meta in zip(ids, docs, metas):
        token_ids = _token_ids(tokenizer, text)
        pieces = [token_ids[s:s + max_tokens] for s in range(0, len(token_ids), max_tokens)] or [[]]
        if len(pieces) == 1:
            out_ids.append(chunk_id); out_docs.append(text); out_metas.append(meta)
            continue
        split_count += 1
        for n, piece in enumerate(pieces, 1):
            out_ids.append(f"{chunk_id}_part_{n}")
            out_docs.append(tokenizer.decode(piece, skip_special_tokens=True))
            out_metas.append({**meta, "source_chunk_id": chunk_id, "token_part": n, "token_parts": len(pieces)})

    print(f"Split {split_count} oversized source chunks into {len(out_ids)} index chunks.")
    return out_ids, out_docs, out_metas


def main():
    print("=" * 80)
    print("INSURANCE KNOWLEDGE BASE - VECTOR DATABASE BUILDER (LangChain)")
    print("=" * 80)

    chunks = load_chunks()
    ids, texts, metas, skipped = prepare(chunks)
    print(f"✓ Loaded {len(chunks)} chunks ({len(ids)} usable, {skipped} skipped)")
    if not ids:
        raise SystemExit("Nothing to index.")

    print(f"\nLoading embedding model: {cfg.EMBEDDING_MODEL}")
    st_model = SentenceTransformer(cfg.EMBEDDING_MODEL)
    ids, texts, metas = split_oversized_chunks(ids, texts, metas, st_model)

    documents = [
        Document(page_content=t, metadata={**m, "chunk_id": i})
        for i, t, m in zip(ids, texts, metas)
    ]

    cfg.VECTOR_DB_DIR.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(cfg.VECTOR_DB_DIR))
    try:
        client.delete_collection(cfg.COLLECTION_NAME)
        print("✓ Existing collection removed")
    except Exception:
        pass

    store = Chroma(
        client=client,
        collection_name=cfg.COLLECTION_NAME,
        embedding_function=get_embeddings(cfg.EMBEDDING_MODEL),
        collection_metadata={
            "description": "Insurance policy knowledge base",
            "embedding_model": cfg.EMBEDDING_MODEL,
            "hnsw:space": "cosine",
        },
    )

    print(f"\nEmbedding + indexing {len(documents)} chunks...")
    for start in range(0, len(documents), ADD_BATCH):
        end = start + ADD_BATCH
        store.add_documents(documents[start:end], ids=ids[start:end])
        print(f"  {min(end, len(documents))}/{len(documents)}")

    count = len(store.get()["ids"])
    if count != len(ids):
        raise RuntimeError(f"Vector count mismatch: expected {len(ids)}, got {count}")

    companies = sorted({m["company"] for m in metas if m["company"]})
    print("\n" + "=" * 80)
    print(f"BUILD COMPLETE | vectors={count} | companies={len(companies)} | db={cfg.VECTOR_DB_DIR}")
    print("RESULT: PASS")


if __name__ == "__main__":
    main()