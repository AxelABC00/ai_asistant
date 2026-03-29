import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Brain,
  ClipboardList,
  FileText,
  Lock,
  RefreshCw,
  Search,
  Send,
  ShieldAlert
} from "lucide-react";

import { askQuestion, getCaseDetail, getCases, getHealth, regenerateReport } from "./api";
import { SAMPLE_PROMPTS } from "./samplePrompts";

const CLINICAL_POLICY = [
  "Questions require an active case.",
  "Answers remain locked to the selected case only.",
  "Insufficient evidence is shown inside the answer card.",
  "No definitive diagnosis or treatment decision is presented.",
  "Answers without evidence are flagged in the quality panel."
];

function toCm3(mm3) {
  if (!mm3) return "0.00 cm3";
  return `${(mm3 / 1000).toFixed(2)} cm3`;
}

function toPercent(value) {
  return `${Math.round((value || 0) * 100)}%`;
}

function formatInt(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value || 0);
}

function getResponseStatus(response) {
  const answer = (response?.answer || "").trim().toLowerCase();
  if (answer.startsWith("insufficient evidence")) {
    return "insufficient";
  }
  if (!response?.evidence_ids?.length) {
    return "unsupported";
  }
  return "supported";
}

function humanSequenceName(item) {
  const low = String(item || "").toLowerCase();
  if (low.includes("flair")) return "FLAIR";
  if (low.includes("t1ce")) return "T1ce";
  if (low.includes("t1")) return "T1";
  if (low.includes("t2")) return "T2";
  return item;
}

function StatItem({ label, value }) {
  return (
    <div className="stat-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function EmptyPanel({ title, text }) {
  return (
    <div className="empty-panel">
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

export default function App() {
  const [apiState, setApiState] = useState("checking");
  const [cases, setCases] = useState([]);
  const [caseSearch, setCaseSearch] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [selectedCase, setSelectedCase] = useState(null);
  const [activeTab, setActiveTab] = useState("report");
  const [question, setQuestion] = useState("");
  const [questionHistory, setQuestionHistory] = useState([]);
  const [runtimeIssues, setRuntimeIssues] = useState([]);
  const [caseLoading, setCaseLoading] = useState(false);
  const [questionLoading, setQuestionLoading] = useState(false);
  const [reportRefreshing, setReportRefreshing] = useState(false);
  const [appMessage, setAppMessage] = useState("");

  async function loadCase(caseId) {
    setSelectedCaseId(caseId);
    setQuestion("");
    setQuestionHistory([]);
    setRuntimeIssues([]);
    setCaseLoading(true);
    setAppMessage("");

    try {
      const detail = await getCaseDetail(caseId);
      setSelectedCase(detail);
    } catch (error) {
      console.error("case-detail-load-failed", caseId, error);
      setSelectedCase(null);
      setAppMessage("Case details could not be loaded.");
    } finally {
      setCaseLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      for (let attempt = 0; attempt < 12 && active; attempt += 1) {
        try {
          // getCases() succeeding already proves the API is reachable
          const items = await getCases();
          if (!active) return;

          setApiState("online");
          setCases(items);
          setAppMessage("");

          if (!selectedCaseId && items.length) {
            loadCase(items[0].case_id);
          }
          return;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }

      if (active) {
        setApiState("offline");
        setAppMessage("Unable to connect to the local API. Ensure the server is running.");
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const filteredCases = useMemo(() => {
    const query = caseSearch.trim().toLowerCase();
    if (!query) return cases;
    return cases.filter((item) =>
      [item.case_id, item.patient_id, item.study_id, item.modality].join(" ").toLowerCase().includes(query)
    );
  }, [cases, caseSearch]);

  async function handleQuestionSubmit(promptOverride) {
    const trimmed = (promptOverride || question).trim();
    if (!selectedCaseId || !trimmed || questionLoading) return;

    setQuestionLoading(true);
    setAppMessage("");
    setActiveTab("qa");

    try {
      const response = await askQuestion(selectedCaseId, trimmed);
      const status = getResponseStatus(response);
      const entry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        question: trimmed,
        ...response,
        status
      };

      setQuestionHistory((prev) => [entry, ...prev]);
      setQuestion("");

      if (status === "unsupported") {
        setRuntimeIssues((prev) => [
          {
            id: entry.id,
            question: trimmed,
            label: "Answer returned without evidence",
            severity: "warning"
          },
          ...prev
        ]);
      }
    } catch {
      setAppMessage("Question could not be processed by the local API.");
    } finally {
      setQuestionLoading(false);
    }
  }

  async function handleReportRefresh() {
    if (!selectedCaseId || reportRefreshing) return;

    setReportRefreshing(true);
    setAppMessage("");
    try {
      const response = await regenerateReport(selectedCaseId);
      setSelectedCase((prev) => ({
        ...(prev || {}),
        report_markdown: response.report_markdown
      }));
      setActiveTab("report");
    } catch {
      setAppMessage("Report could not be regenerated.");
    } finally {
      setReportRefreshing(false);
    }
  }

  const selectedSummary = useMemo(() => {
    if (!selectedCase) return null;

    const tumorMetrics = selectedCase.tumor_metrics || {};
    const contextSeg = selectedCase.context?.segmentation_metrics || {};
    const findings = selectedCase.findings_structured || {};
    const labelVolumes = tumorMetrics.label_volumes_mm3 || contextSeg.label_volumes_mm3 || {};
    const sequences =
      findings?.nifti_summary?.nifti_files ||
      selectedCase.context?.findings_structured?.nifti_summary?.nifti_files ||
      [];

    return {
      volume: tumorMetrics.total_tumor_volume_mm3 || contextSeg.total_tumor_volume_mm3 || 0,
      lesions: tumorMetrics.tumor_count || contextSeg.tumor_count || 0,
      components: tumorMetrics.segmented_component_count || contextSeg.segmented_component_count || 0,
      diameter: tumorMetrics.max_diameter_mm || contextSeg.max_diameter_mm || 0,
      sequences: sequences.map(humanSequenceName),
      coverageRate: selectedCase.quality_panel?.evidence_coverage_rate || 0,
      insufficientCount: selectedCase.quality_panel?.insufficient_count || 0,
      unsupportedCount: selectedCase.quality_panel?.unsupported_answer_count || 0,
      enhancingVolume: Number(labelVolumes.enhancing || 0),
      nonenhancingVolume: Number(labelVolumes.nonenhancing || 0),
      edemaVolume: Number(labelVolumes.edema || 0)
    };
  }, [selectedCase]);

  const historicalIssues = useMemo(() => {
    if (!selectedCase?.quality_panel) return [];

    const issues = [];
    if (selectedCase.quality_panel.unsupported_answer_count > 0) {
      issues.push({
        id: "historical-unsupported",
        question: `Historical unsupported answers: ${selectedCase.quality_panel.unsupported_answer_qids.join(", ")}`,
        label: "Reference audit detected answers without evidence",
        severity: "warning"
      });
    }
    if (selectedCase.quality_panel.insufficient_count > 0) {
      issues.push({
        id: "historical-insufficient",
        question: `${selectedCase.quality_panel.insufficient_count} stored answers were marked insufficient.`,
        label: "Insufficient evidence appears in the stored audit",
        severity: "notice"
      });
    }
    return issues;
  }, [selectedCase]);

  const qualityIssues = [...runtimeIssues, ...historicalIssues];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="brand-mark">
            <Brain size={24} />
          </div>
          <div>
            <span className="sidebar-kicker">Desktop Clinical AI</span>
            <h1>NeuroLens</h1>
          </div>
        </div>

        <div className="sidebar-search">
          <Search size={16} />
          <input
            value={caseSearch}
            onChange={(event) => setCaseSearch(event.target.value)}
            placeholder="Search cases"
          />
        </div>

        <div className="sidebar-label">Case library</div>
        <div className="case-list">
          {filteredCases.map((item) => {
            const isActive = selectedCaseId === item.case_id;
            return (
              <button
                key={item.case_id}
                type="button"
                className={isActive ? "case-card case-card--active" : "case-card"}
                onClick={() => loadCase(item.case_id)}
              >
                <div className="case-card__top">
                  <strong>{item.case_id}</strong>
                  <span>{item.modality}</span>
                </div>
                <div className="case-card__meta">
                  <span>{item.tumor_count} lesions</span>
                  <span>{toCm3(item.total_tumor_volume_mm3)}</span>
                </div>
              </button>
            );
          })}

          {!filteredCases.length ? <EmptyPanel title="No result" text="No case matches the current search." /> : null}
        </div>
      </aside>

      <main className="workspace">
        <header className="editorial-header">
          <div className="editorial-copy">
            <span className="topbar-kicker">Evidence-first clinical workspace</span>
            <h2>{selectedCaseId || "Select a case to begin review"}</h2>
            <p>
              Report reading and Q&A stay inside the selected case boundary. The interface surfaces uncertainty and never
              presents a final diagnosis or a treatment decision.
            </p>
            {selectedSummary ? (
              <div className="editorial-tags">
                <span className="editorial-tag">{selectedSummary.sequences.join(" / ") || "MRI study"}</span>
                <span className="editorial-tag">{toCm3(selectedSummary.volume)} total burden</span>
                <span className="editorial-tag">{selectedSummary.components} segmented components</span>
              </div>
            ) : null}
          </div>

          <div className="editorial-side">
            <div className="topbar-actions">
              <span className={`status-chip status-chip--${apiState}`}>
                <Activity size={14} />
                {apiState === "online" ? "API ready" : apiState === "offline" ? "API offline" : "Checking API"}
              </span>
              <span className="status-chip status-chip--locked">
                <Lock size={14} />
                Case locked
              </span>
            </div>

            {selectedSummary ? (
              <div className="editorial-stats">
                <StatItem label="Tumor burden" value={toCm3(selectedSummary.volume)} />
                <StatItem label="Lesion groups" value={selectedSummary.lesions} />
                <StatItem label="Max diameter" value={`${formatInt(selectedSummary.diameter)} mm`} />
              </div>
            ) : null}
          </div>
        </header>

        {selectedSummary ? (
          <div className="workspace-grid">
            <section className="main-column">
              <div className="content-card">
                <div className="content-card__header">
                  <div className="tab-row">
                    <button
                      type="button"
                      className={activeTab === "report" ? "tab-button tab-button--active" : "tab-button"}
                      onClick={() => setActiveTab("report")}
                    >
                      <FileText size={15} />
                      Report
                    </button>
                    <button
                      type="button"
                      className={activeTab === "qa" ? "tab-button tab-button--active" : "tab-button"}
                      onClick={() => setActiveTab("qa")}
                    >
                      <ClipboardList size={15} />
                      Clinical Q&A
                    </button>
                  </div>

                  <button
                    type="button"
                    className="action-button"
                    onClick={handleReportRefresh}
                    disabled={!selectedCaseId || reportRefreshing}
                  >
                    <RefreshCw size={15} className={reportRefreshing ? "spin" : ""} />
                    Refresh report
                  </button>
                </div>

                {activeTab === "report" ? (
                  caseLoading ? (
                    <EmptyPanel title="Loading case" text="Case details are being prepared." />
                  ) : selectedCase?.report_markdown ? (
                    <div className="report-shell">
                      <div className="report-shell__meta">
                        <span>Case report</span>
                        <span>{selectedCaseId}</span>
                      </div>
                      <div className="report-paper">
                        <ReactMarkdown>{selectedCase.report_markdown}</ReactMarkdown>
                      </div>
                    </div>
                  ) : (
                    <EmptyPanel title="No report" text="No report is available for the selected case." />
                  )
                ) : (
                  <div className="qa-layout">
                    <div className="policy-banner">
                      <ShieldAlert size={16} />
                      <span>No final diagnosis and no treatment decision are presented in this workspace.</span>
                    </div>

                    <div className="prompt-list">
                      {SAMPLE_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          className="prompt-button"
                          disabled={!selectedCaseId || questionLoading}
                          onClick={() => handleQuestionSubmit(prompt)}
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>

                    <div className="composer-card">
                      <textarea
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        placeholder={
                          selectedCaseId
                            ? "Ask a question about the selected case."
                            : "Select a case before sending a question."
                        }
                        disabled={!selectedCaseId || questionLoading}
                      />

                      <div className="composer-footer">
                        <div className="composer-hint">
                          {selectedCaseId ? (
                            <>
                              <Lock size={14} />
                              Questions are restricted to {selectedCaseId}.
                            </>
                          ) : (
                            <>
                              <AlertTriangle size={14} />
                              Clinical mode requires an active case.
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          className="send-button"
                          onClick={() => handleQuestionSubmit()}
                          disabled={!selectedCaseId || !question.trim() || questionLoading}
                        >
                          <Send size={15} />
                          {questionLoading ? "Asking..." : "Send"}
                        </button>
                      </div>
                    </div>

                    <div className="answer-feed">
                      {questionHistory.length ? (
                        questionHistory.map((entry) => (
                          <article key={entry.id} className={`answer-card answer-card--${entry.status}`}>
                            <div className="answer-card__top">
                              <div>
                                <span className="answer-card__label">Case-locked answer</span>
                                <strong>{entry.question}</strong>
                              </div>

                              <span className={`answer-status answer-status--${entry.status}`}>
                                {entry.status === "supported" ? <BadgeCheck size={14} /> : <AlertTriangle size={14} />}
                                {entry.status === "supported"
                                  ? "Supported"
                                  : entry.status === "insufficient"
                                    ? "Insufficient evidence"
                                    : "No evidence"}
                              </span>
                            </div>

                            {entry.status === "insufficient" ? (
                              <div className="answer-warning">
                                Evidence was not strong enough to support a confident clinical answer for this case.
                              </div>
                            ) : null}

                            <p className="answer-body">{entry.answer}</p>

                            <div className="answer-meta">
                              <span>Confidence {Math.round(entry.confidence * 100)}%</span>
                              <span>{entry.evidence_ids.length} evidence links</span>
                              <span>{entry.safety_note}</span>
                            </div>

                            {entry.evidence_ids.length ? (
                              <ul className="evidence-list">
                                {entry.evidence_ids.map((evidenceId) => (
                                  <li key={evidenceId}>{evidenceId}</li>
                                ))}
                              </ul>
                            ) : null}
                          </article>
                        ))
                      ) : (
                        <EmptyPanel title="No questions yet" text="Use a sample prompt or ask a custom case-locked question." />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            <aside className="rail">
              <div className="rail-card">
                <span className="section-kicker">Quality panel</span>
                <h3>Evidence audit</h3>
                <div className="rail-stats">
                  <StatItem label="Coverage" value={toPercent(selectedSummary.coverageRate)} />
                  <StatItem label="Insufficient" value={selectedSummary.insufficientCount} />
                  <StatItem label="Unsupported" value={selectedSummary.unsupportedCount} />
                </div>

                <div className="policy-list">
                  {CLINICAL_POLICY.map((rule) => (
                    <div key={rule} className="policy-item">
                      <span />
                      <p>{rule}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rail-card">
                <span className="section-kicker">Case facts</span>
                <h3>Sequences and component mix</h3>

                <div className="sequence-list">
                  {selectedSummary.sequences.map((sequence) => (
                    <span key={sequence} className="sequence-pill">
                      {sequence}
                    </span>
                  ))}
                </div>

                <div className="mini-stats">
                  <div>
                    <span>Enhancing</span>
                    <strong>{toCm3(selectedSummary.enhancingVolume)}</strong>
                  </div>
                  <div>
                    <span>Non-enhancing</span>
                    <strong>{toCm3(selectedSummary.nonenhancingVolume)}</strong>
                  </div>
                  <div>
                    <span>Edema</span>
                    <strong>{toCm3(selectedSummary.edemaVolume)}</strong>
                  </div>
                </div>
              </div>

              <div className="rail-card">
                <span className="section-kicker">Review issues</span>
                <h3>Evidence exceptions</h3>

                <div className="issues-list">
                  {qualityIssues.length ? (
                    qualityIssues.map((issue) => (
                      <div key={issue.id} className={`issue-item issue-item--${issue.severity}`}>
                        <AlertTriangle size={15} />
                        <div>
                          <strong>{issue.label}</strong>
                          <p>{issue.question}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <EmptyPanel title="No issues" text="No unsupported answer has been detected in the current session." />
                  )}
                </div>
              </div>
            </aside>
          </div>
        ) : (
          <div className="workspace-empty">
            <div className="workspace-empty__card">
              <Brain size={26} />
              <strong>Case selection required</strong>
              <p>Select a case from the library to open the report, quality panel and case-locked Q&A.</p>
            </div>
          </div>
        )}

        {appMessage ? <div className="message-strip">{appMessage}</div> : null}
      </main>
    </div>
  );
}
