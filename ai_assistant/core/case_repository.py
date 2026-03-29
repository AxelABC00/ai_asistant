import json
from pathlib import Path
from typing import Any

from ai_assistant.api.schemas import (
    CaseAnswerSummary,
    CaseDetailResponse,
    CaseListItem,
    CaseQualityPanel,
    FindingsStructured,
    PatientContext,
    SegmentationMetrics,
)
from ai_assistant.core.context_loader import load_patient_context


def _existing_dir(path_like: str | Path) -> Path | None:
    path = Path(path_like)
    return path if path.exists() else None


def _read_json(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8-sig") as f:
        data = json.load(f)
    return data if isinstance(data, dict) else {}


def _read_text(path: Path) -> str | None:
    if not path.exists():
        return None
    return path.read_text(encoding="utf-8-sig")


def _read_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(item, dict):
            rows.append(item)
    return rows


def _is_insufficient(answer: str) -> bool:
    low = (answer or "").strip().lower()
    return low.startswith("insufficient evidence")


def _artifact_dir(case_id: str, contexts_root: str, runs_root: str | None = None) -> Path:
    runs_path = _existing_dir(runs_root) if runs_root else None
    if runs_path:
        preferred = runs_path / case_id
        if preferred.exists():
            return preferred
    return Path(contexts_root) / case_id


def _merge_model(existing: Any, incoming: dict[str, Any], model_cls: type) -> Any:
    if not incoming:
        return existing

    base: dict[str, Any] = {}
    if existing is not None:
        if hasattr(existing, "model_dump"):
            base = existing.model_dump()
        elif isinstance(existing, dict):
            base = existing

    return model_cls(**{**base, **incoming})


def load_case_context(case_id: str, contexts_root: str, runs_root: str | None = None) -> PatientContext:
    root = Path(contexts_root)
    context_dir = root / case_id
    if not context_dir.exists():
        raise FileNotFoundError(f"case not found: {context_dir}")

    context = load_patient_context(case_id, str(root))
    artifact_dir = _artifact_dir(case_id, contexts_root, runs_root)

    findings_structured = _read_json(artifact_dir / "findings_structured.json")
    if findings_structured:
        context.findings_structured = _merge_model(
            context.findings_structured,
            findings_structured,
            FindingsStructured,
        )

    tumor_metrics = _read_json(artifact_dir / "tumor_metrics.json")
    if tumor_metrics:
        context.segmentation_metrics = _merge_model(
            context.segmentation_metrics,
            tumor_metrics,
            SegmentationMetrics,
        )

    return context


def list_cases(contexts_root: str, runs_root: str | None = None) -> list[CaseListItem]:
    root = Path(contexts_root)
    if not root.exists():
        return []

    cases: list[CaseListItem] = []
    for case_dir in sorted((p for p in root.iterdir() if p.is_dir()), key=lambda p: p.name):
        try:
            context = load_case_context(case_dir.name, str(root), runs_root)
        except Exception:
            continue

        seg = context.segmentation_metrics
        artifact_dir = _artifact_dir(case_dir.name, contexts_root, runs_root)
        cases.append(
            CaseListItem(
                case_id=case_dir.name,
                patient_id=context.patient_id,
                study_id=context.study_id,
                study_date=context.study_date,
                modality=context.modality,
                has_report=(artifact_dir / "report_draft.md").exists(),
                has_quality_report=(artifact_dir / "quality_report.json").exists(),
                has_evidence_index=(artifact_dir / "evidence.json").exists(),
                tumor_count=int(seg.tumor_count if seg else 0),
                segmented_component_count=int(seg.segmented_component_count if seg else 0),
                total_tumor_volume_mm3=float(seg.total_tumor_volume_mm3 if seg else 0.0),
                max_diameter_mm=float(seg.max_diameter_mm if seg else 0.0),
            )
        )
    return cases


def load_case_detail(case_id: str, contexts_root: str, runs_root: str | None = None) -> CaseDetailResponse:
    context = load_case_context(case_id, contexts_root, runs_root)
    case_dir = _artifact_dir(case_id, contexts_root, runs_root)
    qa_rows = _read_jsonl(case_dir / "qa_results.jsonl")

    question_results: list[CaseAnswerSummary] = []
    unsupported_answer_qids: list[int] = []

    for row in qa_rows:
        qid_raw = row.get("qid")
        qid = int(qid_raw) if isinstance(qid_raw, int) else None
        evidence_ids = row.get("evidence_ids", [])
        if not isinstance(evidence_ids, list):
            evidence_ids = []
        answer = str(row.get("answer", "") or "")
        insufficient = _is_insufficient(answer)

        if insufficient:
            evidence_status = "insufficient"
        elif evidence_ids:
            evidence_status = "supported"
        else:
            evidence_status = "missing"
            if qid is not None:
                unsupported_answer_qids.append(qid)

        question_results.append(
            CaseAnswerSummary(
                qid=qid,
                question=str(row.get("question", "") or ""),
                answer=answer,
                evidence_ids=evidence_ids,
                confidence=float(row.get("confidence", 0.0) or 0.0),
                safety_note=str(row.get("safety_note", "") or ""),
                evidence_status=evidence_status,
                insufficient=insufficient,
            )
        )

    total_questions = len(question_results)
    insufficient_count = sum(1 for row in question_results if row.insufficient)
    supported_count = sum(1 for row in question_results if row.evidence_status == "supported")
    evidence_coverage_rate = (supported_count / total_questions) if total_questions else 0.0

    return CaseDetailResponse(
        case_id=case_id,
        context=context,
        report_markdown=_read_text(case_dir / "report_draft.md"),
        quality_report=_read_json(case_dir / "quality_report.json"),
        eval_summary=_read_json(case_dir / "eval_summary.json"),
        findings_structured=_read_json(case_dir / "findings_structured.json"),
        tumor_metrics=_read_json(case_dir / "tumor_metrics.json"),
        question_results=question_results,
        evidence_index=_read_json(case_dir / "evidence.json"),
        quality_panel=CaseQualityPanel(
            total_questions=total_questions,
            insufficient_count=insufficient_count,
            evidence_coverage_rate=round(evidence_coverage_rate, 4),
            unsupported_answer_count=len(unsupported_answer_qids),
            unsupported_answer_qids=unsupported_answer_qids,
        ),
    )
