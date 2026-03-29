import os

from fastapi import APIRouter, HTTPException

from ai_assistant.api.schemas import CaseDetailResponse, CaseListItem
from ai_assistant.core.case_repository import list_cases, load_case_detail
from ai_assistant.core.paths import default_contexts_root, default_runs_root

router = APIRouter()


@router.get("", response_model=list[CaseListItem])
def get_cases() -> list[CaseListItem]:
    contexts_root = os.getenv("AI_CONTEXTS_ROOT", default_contexts_root())
    runs_root = os.getenv("AI_RUNS_ROOT", default_runs_root())
    return list_cases(contexts_root, runs_root)


@router.get("/{case_id}", response_model=CaseDetailResponse)
def get_case_detail(case_id: str) -> CaseDetailResponse:
    contexts_root = os.getenv("AI_CONTEXTS_ROOT", default_contexts_root())
    runs_root = os.getenv("AI_RUNS_ROOT", default_runs_root())
    try:
        return load_case_detail(case_id, contexts_root, runs_root)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
