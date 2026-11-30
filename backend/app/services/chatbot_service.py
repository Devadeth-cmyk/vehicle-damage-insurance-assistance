import logging
import re

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db.models.chat import ChatMessage, ChatRole
from app.schemas.chatbot import ChatRequest, ChatResponse

logger = logging.getLogger(__name__)


def _immediate_reply(message: str, history: list[dict]) -> str | None:
    """Handle conversational and clearly unrelated intents without invoking RAG."""
    text = re.sub(r"[^a-z0-9\s']", "", message.lower()).strip()
    text = re.sub(r"\s+", " ", text)

    if re.fullmatch(r"(hi|hello|hey|good morning|good afternoon|good evening|how are you)", text):
        return "Hi! I'm doing well, thanks for asking. I can help with motor insurance and accident claims. What would you like to know?"
    if re.fullmatch(r"(thanks|thank you|thanks a lot|thx)", text):
        return "You're welcome! Feel free to ask if you need help with your policy or an accident claim."
    if re.fullmatch(r"(bye|goodbye|see you|thats all)", text):
        return "Take care! I'm here whenever you need help with vehicle insurance or an accident claim."
    if re.search(r"\b(who are you|what are you|your name|who (made|created|developed|built) you|who is your developer)\b", text):
        return "I'm AutoInsight Assistant, designed to help customers understand motor insurance policies and accident claim procedures."
    if re.search(r"\b(what can you do|how can you help|what do you help with|your capabilities)\b", text):
        return "I can explain policy coverage, deductibles, exclusions, claim documents, and accident claim steps using the available policy guidance. I can't make coverage decisions or look up live claim status."
    if re.search(r"\b(check|track|find|view)\b.{0,25}\b(claim|case)\b|\b(claim|case)\b.{0,15}\b(status|progress|update)\b|\bwhere\s+(is|are)\s+(my|the)\s+(claim|case)\b", text):
        return "I can't see live claim updates in this chat. Please open My Claims in your dashboard to check the latest status. I can still explain what a claim status means or help with the next steps."

    insurance_terms = re.compile(
        r"\b(insurance|insurer|policy|claim|accident|crash|collision|deductible|excess|premium|coverage|covered|cover|vehicle|car|bike|motor|damage|repair|garage|workshop|cashless|third.party|own.damage|no.claim.bonus|ncb|idv|depreciation|claim.form|document|paperwork|proof|settlement|liability|towing|injury|personal.accident|renewal|expiry|insured|driving.licen[cs]e|registration.certificate)\b"
    )
    has_insurance_context = any(
        item["role"] == "user" and insurance_terms.search(item["content"])
        for item in history
    )
    if insurance_terms.search(text) or has_insurance_context:
        return None
    return "I'm here to help with vehicle insurance and accident claims. Ask me about coverage, deductibles, exclusions, claim documents, or the steps to report an accident."


def _save_turn(db: Session, user_id: int, session_id: str, question: str, answer: str) -> None:
    db.add_all(
        [
            ChatMessage(user_id=user_id, session_id=session_id, role=ChatRole.USER, content=question),
            ChatMessage(user_id=user_id, session_id=session_id, role=ChatRole.ASSISTANT, content=answer),
        ]
    )
    db.commit()


def process_chat_message(
    db: Session, user_id: int, request: ChatRequest
) -> ChatResponse:
    """Answer through the project's shared policy RAG pipeline.

    Keep this import lazy so the rest of the API can start even if optional RAG
    dependencies have not been installed. The endpoint then returns a useful
    setup error instead of silently answering from a canned generic fallback.
    """
    session_id = request.session_id or "default"
    previous_messages = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.user_id == user_id,
            ChatMessage.session_id == session_id,
        )
        .order_by(ChatMessage.id.desc())
        .limit(10)
        .all()
    )
    history = [
        {"role": message.role.value, "content": message.content}
        for message in reversed(previous_messages)
        if message.role in (ChatRole.USER, ChatRole.ASSISTANT)
    ]
    immediate_reply = _immediate_reply(request.message, history)
    if immediate_reply is not None:
        _save_turn(db, user_id, session_id, request.message, immediate_reply)
        return ChatResponse(
            response=immediate_reply,
            session_id=session_id,
            sources=[],
        )

    try:
        from rag_pipeline.scripts.rag_pipeline import answer_question
    except ImportError as exc:
        logger.exception("RAG chatbot dependencies or package are unavailable")
        raise HTTPException(
            status_code=503,
            detail="The policy knowledge base is unavailable. Install backend/rag_pipeline/requirements-rag.txt and restart the backend.",
        ) from exc

    user_msg = ChatMessage(
        user_id=user_id,
        session_id=session_id,
        role=ChatRole.USER,
        content=request.message,
    )

    try:
        result = answer_question(
            request.message,
            company=request.company,
            history=history,
        )
    except Exception as exc:
        logger.exception("Policy RAG query failed")
        raise HTTPException(
            status_code=503,
            detail="The policy knowledge base could not answer this question. Check that its vector index is built and the backend has been restarted.",
        ) from exc

    answer = str(result.get("answer") or "The policy knowledge base returned no answer.")
    sources = [
        (
            f"{source.get('company', 'Policy')}: {source.get('document', 'Document')} "
            f"(pp. {source.get('page_start', '?')}-{source.get('page_end', '?')})"
        )
        for source in result.get("sources", [])
    ]

    db.add(user_msg)
    db.add(
        ChatMessage(
            user_id=user_id,
            session_id=session_id,
            role=ChatRole.ASSISTANT,
            content=answer,
        )
    )
    db.commit()

    return ChatResponse(
        response=answer,
        session_id=session_id,
        sources=sources,
    )
