# Methodology

## 1. Study Scope and Methodological Objective

This study presents an offline, case-specific brain tumor MRI decision-support prototype that transforms segmentation outputs into quantitative, anatomically grounded, and clinically readable artifacts. The system is not designed as an autonomous diagnostic tool. Instead, it acts as a post-segmentation interpretation framework that connects tumor masks to measurable descriptors, approximate neuroanatomic explanations, structured question-answering outputs, and draft clinical reports.

The central methodological principle of the project is grounded generation. In practice, this means that the system should remain anchored to explicit case data while still producing outputs that are readable and useful for clinicians. For that reason, the architecture deliberately separates the deterministic measurement layer from the controlled narrative layer. Quantitative measurements, lesion counts, and structured descriptors are produced deterministically, whereas natural-language fluency is added selectively through a constrained local language model.

## 2. Overall System Workflow

At a high level, the pipeline can be summarized as follows:

`MRI case package -> segmentation mask -> quantitative tumor metrics -> atlas-aware anatomic descriptors -> grounded report and QA generation`

The workflow begins with the organization of MRI sequences at the case level. After segmentation is available, the mask is converted into clinically relevant volumetric and lesion-centric measurements. These measurements are then enriched with approximate anatomic localization through atlas-based mapping. Finally, the resulting structured case representation is used for report generation and question answering.

Methodologically, this is a hybrid system. The numeric truth layer is deterministic, reproducible, and traceable to structured fields. The explanatory layer is partially generative but constrained by curated descriptors, safety rules, and validation logic.

## 3. Case Discovery and Data Preparation

### 3.1 Case-Level Packaging

Each case is stored in a dedicated folder containing multimodal MRI sequences, typically including T1, T1ce, T2, and FLAIR images in NIfTI format. The system scans the case directory, identifies available files, and derives a minimal study-level description of the input package. This stage does not perform medical reasoning; its purpose is to create a stable and reproducible case context for all downstream stages.

### 3.2 Structured Patient Context

The discovered imaging inputs are transformed into a structured `patient_context` representation. This object stores identifiers such as patient ID, study ID, study date, modality, and imaging availability summaries. It also acts as the shared case-level substrate for both reporting and question answering. Because both downstream components read from the same context object, the system remains case-locked: outputs are produced from the currently loaded case package rather than from unconstrained general medical knowledge.

## 4. Segmentation Layer

### 4.1 Segmentation as a Prerequisite Layer

The segmentation stage follows an nnU-Net-style inference workflow. MRI sequences are prepared in the expected channel format, and segmentation masks are generated as NIfTI outputs. In this project, segmentation is treated as a prerequisite computational layer rather than the main scientific contribution. This design choice is consistent with the literature, where nnU-Net has become a strong baseline for biomedical segmentation and where multimodal glioma MRI segmentation has been extensively studied through the BraTS benchmark ecosystem.

### 4.2 Methodological Role of Segmentation

The main contribution of this study is therefore not a new segmentation model. Instead, the contribution lies in what happens after segmentation: the conversion of a mask into measurable, explainable, and reportable clinical artifacts. This positioning is important, because it defines the project as an integrative interpretation system rather than as a benchmark-optimizing segmentation paper.

## 5. Quantitative Tumor Metrics Extraction

### 5.1 From Mask to Physical Measurements

Once a segmentation mask is available, the system computes quantitative tumor metrics directly from it. This stage is one of the most important parts of the methodology because it converts a voxelwise label image into clinically interpretable measurements. The mask is read together with voxel spacing information so that all volumetric values can be expressed in physical units such as cubic millimeters and cubic centimeters.

### 5.2 Core Metrics

The extracted metrics include:

- total segmented tumor volume
- maximum segmented lesion diameter
- label-specific component volumes
- lesion list
- merged lesion-group count
- segmented component count

Label-specific burden is computed separately for enhancing tumor, non-enhancing tumor, and edema. These quantities are preserved both as absolute measurements and as proportions of the total segmented burden.

### 5.3 Lesion Groups Versus Raw Components

An important design decision is the distinction between lesion groups and segmented components. The system does not simply count every connected fragment as an independent lesion. Instead, compatible tumor labels are merged first so that the resulting lesion-group count better reflects biologically meaningful lesion structure. This reduces the risk of overcalling multifocal disease when a single heterogeneous lesion appears fragmented in the segmentation mask. In addition, very small fragments can be filtered using a minimum voxel threshold so that obvious segmentation debris does not dominate the case interpretation.

## 6. Lesion-Centric Representation

Beyond global case-level summaries, the system preserves a lesion-centric data model. Each meaningful component in the segmentation is represented in a `lesion_list` with fields such as lesion ID, label type, volume, maximum diameter, centroid, and anatomic descriptor. This design is methodologically important because it avoids collapsing the entire case into a single summary number.

The lesion-centric representation supports clinically meaningful downstream questions, including:

- identification of the largest lesion
- characterization of the dominant component
- assessment of whether the burden is concentrated in one dominant lesion with satellite groups
- localization of specific lesion components

This intermediate representation is also reused in both the reporting and QA stages, improving consistency across system outputs.

## 7. Atlas-Backed Anatomic Mapping

### 7.1 Approximate Neuroanatomic Localization

Quantitative measurements alone are not sufficient for clinically useful explanation. For this reason, the pipeline includes an atlas-backed anatomic mapping stage. Lesions are approximately aligned into standard space and sampled against the Harvard-Oxford atlas. This produces descriptors such as hemisphere, lobe, depth, superior-middle-inferior level, and, when supported, atlas-linked regional labels.

### 7.2 Uncertainty-Aware Localization Language

The project does not treat these localization outputs as exact anatomical truth. Instead, atlas confidence and registration quality are explicitly preserved and then propagated into the final language layer. When localization support is limited, the final wording becomes more cautious and uses terms such as "approximate atlas-supported overlap." This is methodologically significant because uncertainty is modeled as part of the pipeline itself rather than hidden beneath a single definitive region name.

## 8. Registration Quality Awareness

Atlas mapping is not treated as a binary success-or-failure step. Instead, the system retains registration quality signals, overlap-related indicators, and related mapping quality metadata. These values do not function merely as hidden debug fields; they inform how strongly localization statements may be expressed in the final outputs.

When localization support is relatively strong, the report may describe the dominant component as atlas-backed but approximate. When support is weak, the language is downgraded accordingly. This makes confidence-sensitive reporting part of the explanatory design rather than an afterthought.

## 9. Structured Descriptor Layer

### 9.1 Compact Intermediate Representation

The system does not pass the entire raw case context directly into the language model. Instead, it builds a compact `report_descriptor` containing semantically meaningful intermediate abstractions such as:

- case overview
- segmentation overview
- component profile
- dominant lesion summary
- spatial distribution
- semantic segmentation summary
- narrative hints

### 9.2 Why the Descriptor Layer Matters

This descriptor layer serves several purposes at once. It reduces prompt size, improves semantic organization, lowers truncation risk, and constrains the language model to grounded intermediate variables rather than loosely structured raw metadata. In practice, this is one of the main reasons the system maintains better numerical discipline than a fully free-form report generator.

This design is also aligned with recent grounded medical report-generation literature, where explainable intermediate representations are used to stabilize downstream natural-language output.

## 10. Hybrid Report Generation

### 10.1 Division of Responsibilities

The reporting methodology is intentionally hybrid. The deterministic layer is responsible for report structure, mandatory section headings, quantitative findings, safety-critical wording, and disclaimer boundaries. The language model is then used in a constrained role to improve fluency in selected narrative sections, especially `Clinical Context`, `Findings`, and `Impression`.

### 10.2 Report Structure

The report is organized under fixed high-level sections:

- Clinical Context
- Findings
- Impression
- Limitations
- Suggested Clinical Correlation
- Disclaimer

Within `Findings`, the system may further present localization, regional distribution, enhancement pattern, multiplicity, and related automatically derived descriptors. In current versions of the project, heuristic burden-related statements are deliberately softened and presented as secondary automated flags rather than direct radiologic measurements.

### 10.3 Soft Repair Instead of Hard Rejection

An important refinement in the report pipeline is the move from hard rejection to soft repair. Earlier versions of the system tended to discard generated narrative entirely when it contained unsafe or overly strong wording. In the current design, the report layer first attempts to repair such text while preserving useful narrative content. This produces a more readable report without giving up deterministic control over core measurements and safety boundaries.

## 11. Controlled Question Answering

### 11.1 QA Decision Process

The QA engine follows a structured pipeline:

1. normalize the incoming question
2. classify the question type
3. retrieve the relevant structured fields
4. generate a deterministic answer when possible
5. optionally add constrained narrative support
6. attach evidence IDs, confidence, and safety notes

### 11.2 Conservative Behavior for High-Risk Questions

For quantitative questions, answers are produced directly from structured metrics. For higher-risk questions, especially those involving diagnosis, treatment, prognosis, chemotherapy, surgery, or cure rate, the system applies explicit guardrails. In these situations, the system either refuses to make a definitive claim or explains what is known from the current case package and what additional information would be required for valid clinical decision-making.

This makes the QA layer intentionally stricter than the report layer. Methodologically, that asymmetry is deliberate: reports benefit from broader narrative continuity, whereas question answering must prioritize direct evidence linkage, traceability, and conservative safety behavior.

## 12. Evidence Tracking and Evaluation

### 12.1 Evidence-Linked Outputs

A major strength of the methodology lies in evidence tracking. Each QA response stores the answer text, evidence identifiers, confidence, and safety notes. Evidence identifiers can then be resolved back to the exact structured context fields from which the answer was derived. This gives the project an auditable path from output text back to case-level source data.

### 12.2 Run-Level Artifacts

Each report run is accompanied by a full artifact set, including:

- report draft
- QA outputs
- evidence mappings
- quality summaries
- evaluation logs
- comparison outputs
- run metadata

The run metadata additionally stores prompt policy, model version, question-set provenance, and run fingerprinting information. This transforms the system from a one-off demo into a reproducible workflow.

### 12.3 Evaluation Scope

The evaluation layer measures report and QA quality through metrics such as:

- section completeness
- QA evidence coverage
- unsupported statement rate
- contradiction detection
- readability
- lexical diversity

These metrics do not prove clinical validity by themselves, but they do provide a structured way to assess consistency, traceability, and output quality at the system level.

## 13. Methodological Positioning in the Literature

Within the existing literature, the project should be positioned as an integrative contribution rather than a foundational algorithmic one. It does not introduce a new segmentation architecture beyond established approaches such as nnU-Net, nor does it attempt to outperform benchmark-oriented segmentation studies such as BraTS.

Its contribution lies instead in the integration of:

- segmentation-derived quantitative metrics
- lesion-centric representation
- atlas-aware explanation
- structured reporting
- grounded question answering
- safety controls
- reproducible artifact generation

Compared with structured reporting frameworks such as BT-RADS, the system is less clinically mature but more automated at the case-processing level. Compared with LLM-first report-generation approaches, it is more conservative and more tightly grounded in deterministic case data. Compared with segmentation-only studies, it contributes less at the model-innovation level but more at the level of explainability and downstream usability.

## 14. Limitations

Several methodological limitations remain. First, the system does not directly measure mass effect or midline shift through dedicated image analysis; these remain heuristic secondary flags rather than validated imaging biomarkers. Second, atlas localization is approximate and may become unstable when registration quality is poor. Third, the report generator still retains some template structure, especially around quantitative support lines and mandatory safety statements. Fourth, all downstream explanation quality depends on segmentation quality. If the mask is incorrect, the explanation may remain internally consistent while still being clinically misleading.

For these reasons, the system should be presented as a research or educational decision-support prototype rather than as a clinical diagnostic system.

## 15. Conclusion of the Methodological Design

In summary, the methodology of this project is built around a hybrid, safety-aware, segmentation-driven interpretation pipeline for brain tumor MRI. Its key contribution is the integration of deterministic quantitative analysis, approximate atlas-based localization, controlled narrative generation, evidence-linked QA, and reproducible evaluation into a single offline workflow.

This makes the project well suited to a final-year engineering context: not because it introduces a completely new algorithmic paradigm, but because it meaningfully combines multiple strands of current literature into a practical and explainable prototype.

## 16. References

[1] Isensee F, Jaeger PF, Kohl SAA, Petersen J, Maier-Hein KH. nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods. 2021;18(2):203-211. DOI: 10.1038/s41592-020-01008-z. https://doi.org/10.1038/s41592-020-01008-z

[2] Menze BH, Jakab A, Bauer S, et al. The Multimodal Brain Tumor Image Segmentation Benchmark (BRATS). IEEE Transactions on Medical Imaging. 2015;34(10):1993-2024. DOI: 10.1109/TMI.2014.2377694. https://doi.org/10.1109/TMI.2014.2377694

[3] Abidi SA, Hoch MJ, Hu R, et al. Using Brain Tumor MRI Structured Reporting to Quantify the Impact of Imaging on Brain Tumor Boards. Tomography. 2023;9(2):859-870. DOI: 10.3390/tomography9020070. https://pubmed.ncbi.nlm.nih.gov/37104141/

[4] Manas-Garcia A, Gonzalez-Valverde I, Camacho-Ramos E, et al. Radiological Structured Report Integrated with Quantitative Imaging Biomarkers and Qualitative Scoring Systems. Journal of Digital Imaging. 2022;35(3):396-407. DOI: 10.1007/s10278-022-00589-9. https://pubmed.ncbi.nlm.nih.gov/35106674/

[5] Valerio AG, Trufanova K, de Benedictis S, Vessio G, Castellano G. From segmentation to explanation: Generating textual reports from MRI with LLMs. Computer Methods and Programs in Biomedicine. 2025;270:108922. DOI: 10.1016/j.cmpb.2025.108922. https://dblp.org/rec/journals/cmpb/ValerioTBVC25

[6] Essien M, Cooper ME, Gore A, et al. Interrater Agreement of BT-RADS for Evaluation of Follow-up MRI in Patients with Treated Primary Brain Tumor. AJNR American Journal of Neuroradiology. 2024;45(9):1308-1315. DOI: 10.3174/ajnr.A8322. https://pubmed.ncbi.nlm.nih.gov/38684320/

[7] Lei J, Zhang X, Wu C, et al. AutoRG-Brain: Grounded Report Generation for Brain MRI. CoRR abs/2407.16684. 2024. DOI: 10.48550/arXiv.2407.16684. https://dblp.org/rec/journals/corr/abs-2407-16684
