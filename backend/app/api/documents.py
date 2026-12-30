"""The signed-in user's saved documents (saved by ``POST /api/chat``)."""

from fastapi import APIRouter, HTTPException

from app import store
from app.api.chat import ChatMessage
from app.api.deps import CurrentUser, Db
from app.documents import CamelModel, DocValues

router = APIRouter(prefix="/documents")
NOT_FOUND = "Document not found."


class DocumentSummary(CamelModel):
    id: int
    title: str
    document_type: str
    created_at: str
    updated_at: str


class SavedDocument(DocumentSummary):
    values: DocValues
    messages: list[ChatMessage]


class DocumentList(CamelModel):
    documents: list[DocumentSummary]  # most recently updated first


@router.get("")
def list_documents(user: CurrentUser, db: Db) -> DocumentList:
    docs = store.list_documents(db, user.id)
    return DocumentList(documents=[DocumentSummary.model_validate(d, from_attributes=True) for d in docs])


@router.get("/{document_id}")
def get_document(document_id: int, user: CurrentUser, db: Db) -> SavedDocument:
    # Someone else's document is "not found", so ids reveal nothing.
    if (d := store.get_document(db, user.id, document_id)) is None:
        raise HTTPException(404, NOT_FOUND)
    return SavedDocument.model_validate(d, from_attributes=True)


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: int, user: CurrentUser, db: Db) -> None:
    if not store.delete_document(db, user.id, document_id):
        raise HTTPException(404, NOT_FOUND)
