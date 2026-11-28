"""Semantic search over the ChromaDB policy index, built on LangChain.

Replaces the hand-written chromadb + SentenceTransformer code with:
    * HuggingFaceEmbeddings   (query/document embeddings)
    * langchain_chroma.Chroma (vector store, opens your EXISTING collection)
    * PolicyRetriever         (a BaseRetriever: company filter, similarity
                               threshold, GENERAL EXCEPTIONS shortcut)

The public functions (search_knowledge_base, get_companies, resolve_company and
the two exceptions) keep their old signatures, so app.py, rag_chat.py and
evaluate_retrieval.py need no changes.
"""

import argparse
import threading
from typing import Any, List, Optional

import chromadb
from langchain_chroma import Chroma
from langchain_core.callbacks import CallbackManagerForRetrieverRun
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever
from langchain_huggingface import HuggingFaceEmbeddings

try:
    from . import rag_config as cfg
except ImportError:
    import rag_config as cfg


class KnowledgeBaseNotReady(RuntimeError):
    """The vector database has not been built yet."""


class UnknownCompany(ValueError):
    """The requested insurer does not exist in the index."""


_lock = threading.Lock()
_state = {}

GENERAL_EXCLUSION_TERMS = (
    "general exclusion",
    "general exclusions",
    "general exception",
    "general exceptions",
)


def _norm(text):
    return " ".join(str(text).split())


# ------------------------------------------------------------------ embeddings

def get_embeddings(model_name=None):
    """Same model + normalisation as the index was built with."""
    return HuggingFaceEmbeddings(
        model_name=model_name or cfg.EMBEDDING_MODEL,
        encode_kwargs={"normalize_embeddings": True},
    )


# ------------------------------------------------------------------ vector store

def _init():
    """Open the existing Chroma collection once (thread-safe)."""
    if _state:
        return _state
    with _lock:
        if _state:
            return _state

        client = chromadb.PersistentClient(path=str(cfg.VECTOR_DB_DIR))
        try:
            collection = client.get_collection(cfg.COLLECTION_NAME)
        except Exception as exc:
            raise KnowledgeBaseNotReady(
                f"Vector collection '{cfg.COLLECTION_NAME}' not found in {cfg.VECTOR_DB_DIR}. "
                "Run: python scripts/chunk_text.py && python scripts/build_vector_db.py"
            ) from exc

        # Always embed queries with the model that built the index.
        model_name = (collection.metadata or {}).get("embedding_model", cfg.EMBEDDING_MODEL)

        store = Chroma(
            client=client,
            collection_name=cfg.COLLECTION_NAME,
            embedding_function=get_embeddings(model_name),
        )

        company_map = {}
        for m in store.get(include=["metadatas"])["metadatas"] or []:
            name = _norm(m.get("company", ""))
            if not name:
                continue
            if any(marker in name for marker in cfg.EXCLUDED_COMPANY_MARKERS):
                continue
            company_map[name.lower()] = name

        _state.update(
            store=store,
            company_map=company_map,
            companies=sorted(company_map.values()),
        )
        return _state


def get_vectorstore():
    return _init()["store"]


def get_companies():
    """Sorted list of selectable insurers."""
    return list(_init()["companies"])


def resolve_company(company):
    """Canonical company name (case/space-insensitive) or raise UnknownCompany."""
    canon = _init()["company_map"].get(_norm(company).lower())
    if canon is None:
        raise UnknownCompany(f"Unknown insurance company: {company!r}")
    return canon


# ------------------------------------------------------------------ retriever

class PolicyRetriever(BaseRetriever):
    """LangChain retriever over the policy index.

    - optional company filter (exact, canonical name)
    - cosine similarity = 1 - distance, weak matches dropped
    - questions about "general exclusions" bypass vector search and return the
      whole GENERAL EXCEPTIONS section, in document order
    """

    store: Any
    company: Optional[str] = None
    top_k: int = cfg.TOP_K
    min_similarity: float = cfg.SIMILARITY_THRESHOLD

    def _get_relevant_documents(
        self, query: str, *, run_manager: CallbackManagerForRetrieverRun
    ) -> List[Document]:
        query = (query or "").strip()
        if not query:
            return []

        if any(term in query.lower() for term in GENERAL_EXCLUSION_TERMS):
            return self._section_lookup("GENERAL EXCEPTIONS")

        where = {"company": self.company} if self.company else None
        pairs = self.store.similarity_search_with_score(query, k=self.top_k, filter=where)

        docs = []
        for doc, distance in pairs:
            similarity = 1.0 - float(distance)  # collection uses cosine distance
            if similarity < self.min_similarity:
                continue  # don't hand weak matches to the LLM
            doc.metadata["similarity"] = similarity
            if not doc.metadata.get("chunk_id"):
                doc.metadata["chunk_id"] = getattr(doc, "id", None) or ""
            docs.append(doc)
        docs.sort(key=lambda d: d.metadata["similarity"], reverse=True)
        return docs

    def _section_lookup(self, section: str) -> List[Document]:
        conditions = [{"section": section}]
        if self.company:
            conditions.append({"company": self.company})
        where = conditions[0] if len(conditions) == 1 else {"$and": conditions}

        data = self.store.get(where=where, include=["documents", "metadatas"])
        docs = [
            Document(
                page_content=text,
                metadata={**meta, "chunk_id": chunk_id, "similarity": None},
            )
            for chunk_id, text, meta in zip(data["ids"], data["documents"], data["metadatas"])
        ]
        docs.sort(key=lambda d: d.metadata.get("chunk_number", 0))
        return docs


def get_retriever(company=None, top_k=None, min_similarity=None) -> PolicyRetriever:
    state = _init()
    return PolicyRetriever(
        store=state["store"],
        company=resolve_company(company) if company else None,
        top_k=top_k or cfg.TOP_K,
        min_similarity=cfg.SIMILARITY_THRESHOLD if min_similarity is None else min_similarity,
    )


# ------------------------------------------------------------------ backward-compatible API

def doc_to_result(doc: Document) -> dict:
    m = doc.metadata
    return {
        "chunk_id": m.get("chunk_id", ""),
        "company": m.get("company", ""),
        "document": m.get("document", "Unknown"),
        "page_start": m.get("page_start", 0),
        "page_end": m.get("page_end", 0),
        "content": doc.page_content,
        "similarity": m.get("similarity"),
    }


def search_knowledge_base(question, company=None, top_k=None, min_similarity=None):
    """Dict results, same shape as before (used by /search and the evaluator)."""
    question = (question or "").strip()
    if not question:
        return []
    retriever = get_retriever(company, top_k=top_k, min_similarity=min_similarity)
    return [doc_to_result(d) for d in retriever.invoke(question)]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Search the insurance knowledge base")
    parser.add_argument("question")
    parser.add_argument("--company", default=None)
    parser.add_argument("--top-k", type=int, default=cfg.TOP_K)
    args = parser.parse_args()

    for i, hit in enumerate(search_knowledge_base(args.question, args.company, args.top_k), 1):
        sim = f"{hit['similarity']:.3f}" if hit["similarity"] is not None else "section match"
        print(f"{i}. {hit['company']} | {hit['document']} | "
              f"pp.{hit['page_start']}-{hit['page_end']} | sim={sim}")
        print(f"   {hit['content'][:200]}...\n")