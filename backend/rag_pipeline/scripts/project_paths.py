"""Shared paths for the RAG scripts in this repository layout."""

from pathlib import Path


def _find_project_root() -> Path:
    """Find the repository root from either supported RAG artifact layout."""
    for candidate in Path(__file__).resolve().parents:
        if (candidate / "data").is_dir() and (
            (candidate / "processed").is_dir()
            or (candidate / "backend" / "rag_pipeline" / "processed").is_dir()
        ):
            return candidate
    raise RuntimeError("Could not find project root containing data/ and RAG processed files.")


PROJECT_ROOT = _find_project_root()
DATA_DIR = PROJECT_ROOT / "data"
ROOT_PROCESSED_DIR = PROJECT_ROOT / "processed"
PROCESSED_DIR = (
    ROOT_PROCESSED_DIR
    if ROOT_PROCESSED_DIR.is_dir()
    else PROJECT_ROOT / "backend" / "rag_pipeline" / "processed"
)
