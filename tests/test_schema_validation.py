"""Schema validation tests for tumor_metrics.json and QA output."""
import json
from pathlib import Path

from ai_assistant.core.paths import default_runs_root

CASES_ROOT = Path(__file__).resolve().parents[1] / "outputs" / "cases"
RUNS_ROOT = Path(default_runs_root())


# ── tumor_metrics.json schema ─────────────────────────────────────

TUMOR_METRICS_REQUIRED_KEYS = [
    "patient_id", "study_id", "tumor_count", "lesion_list",
    "total_tumor_volume_mm3", "max_diameter_mm", "label_volumes_mm3",
]

LESION_REQUIRED_KEYS = [
    "lesion_id", "label_name", "voxel_count", "volume_mm3", "max_diameter_mm",
]

QA_ROW_REQUIRED_KEYS = ["question", "answer", "evidence_ids", "confidence", "safety_note"]


class TestTumorMetricsSchema:
    def _find_metrics_files(self):
        files = []
        for root in [CASES_ROOT, RUNS_ROOT]:
            if root.exists():
                files.extend(root.rglob("tumor_metrics.json"))
        return files

    def test_at_least_one_metrics_file_exists(self):
        files = self._find_metrics_files()
        assert len(files) > 0, "No tumor_metrics.json found anywhere"

    def test_required_keys_present(self):
        for path in self._find_metrics_files():
            data = json.loads(path.read_text(encoding="utf-8"))
            for key in TUMOR_METRICS_REQUIRED_KEYS:
                assert key in data, f"{path}: missing key '{key}'"

    def test_types_correct(self):
        for path in self._find_metrics_files():
            data = json.loads(path.read_text(encoding="utf-8"))
            assert isinstance(data["patient_id"], str)
            assert isinstance(data["tumor_count"], int)
            assert isinstance(data["total_tumor_volume_mm3"], (int, float))
            assert isinstance(data["max_diameter_mm"], (int, float))
            assert isinstance(data["lesion_list"], list)
            assert isinstance(data["label_volumes_mm3"], dict)

    def test_lesion_list_schema(self):
        for path in self._find_metrics_files():
            data = json.loads(path.read_text(encoding="utf-8"))
            for lesion in data["lesion_list"]:
                for key in LESION_REQUIRED_KEYS:
                    assert key in lesion, f"{path}: lesion missing '{key}'"
                assert isinstance(lesion["volume_mm3"], (int, float))
                assert lesion["volume_mm3"] >= 0

    def test_volumes_consistent(self):
        for path in self._find_metrics_files():
            data = json.loads(path.read_text(encoding="utf-8"))
            lesion_sum = sum(l["volume_mm3"] for l in data["lesion_list"])
            total = data["total_tumor_volume_mm3"]
            # Allow small floating point difference
            assert abs(lesion_sum - total) < 1.0, (
                f"{path}: lesion sum {lesion_sum} != total {total}"
            )


class TestQAOutputSchema:
    def _find_qa_files(self):
        files = []
        if RUNS_ROOT.exists():
            files.extend(RUNS_ROOT.rglob("qa_results.jsonl"))
        return files

    def test_at_least_one_qa_file_exists(self):
        files = self._find_qa_files()
        assert len(files) > 0, "No qa_results.jsonl found"

    def test_qa_row_schema(self):
        for path in self._find_qa_files():
            for line in path.read_text(encoding="utf-8").strip().split("\n"):
                if not line.strip():
                    continue
                row = json.loads(line)
                for key in QA_ROW_REQUIRED_KEYS:
                    assert key in row, f"{path}: QA row missing '{key}'"
                assert isinstance(row["answer"], str) and len(row["answer"]) > 0
                assert isinstance(row["evidence_ids"], list)
                assert isinstance(row["confidence"], (int, float))
                assert 0 <= row["confidence"] <= 1.0