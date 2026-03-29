# Methodology

## 1. Study Scope and Objective

This project presents an offline, case-specific brain tumor MRI decision-support prototype. Its purpose is not to make an autonomous diagnosis, but to transform segmentation outputs into measurable, anatomically interpretable, and clinically readable artifacts. The system is designed as a post-segmentation interpretation pipeline that links tumor masks to quantitative metrics, approximate atlas-based localization, structured question answering, and draft reporting.

The core methodological principle is grounded generation. Numeric findings are derived deterministically from case data, while natural-language fluency is added only in a controlled secondary layer. This separation reduces hallucination risk and keeps the main clinical content traceable to explicit structured fields.

## 2. Overall Workflow

The pipeline can be summarized as:

`MRI case package -> segmentation mask -> quantitative tumor metrics -> atlas-backed localization -> grounded report and QA generation`

At the case level, multimodal MRI sequences are collected and converted into a structured `patient_context`. If a segmentation mask is available, the system extracts volumetric and lesion-centric measurements, enriches them with approximate neuroanatomic descriptors, and then uses the resulting structured representation to generate reports and question-answering outputs.

Methodologically, this is a hybrid system:

- A deterministic layer computes metrics, lesion counts, structured descriptors, and safety-critical content.
- An optional local language model improves readability only after the structured layer has been assembled.

## 3. Data Preparation and Case Context

Each case is stored in a dedicated folder containing MRI data, typically in NIfTI format, with support for DICOM metadata when available. The system scans the case directory, identifies available sequences, and builds a shared `patient_context` object containing patient ID, study ID, study date, modality, imaging summaries, and segmentation-derived findings when present.

This context object is central to the methodology because both report generation and question answering operate on the same case-locked data structure. As a result, the system answers from the currently loaded case package rather than from unconstrained background medical knowledge.

## 4. Segmentation and Quantitative Measurement

Segmentation is treated as a prerequisite layer rather than the main scientific contribution. In the current implementation, the workflow follows an nnU-Net-style inference setup and consumes tumor masks as NIfTI outputs.

After segmentation, the system converts the mask into physically meaningful measurements using voxel spacing information. The extracted outputs include:

- total segmented tumor volume
- maximum segmented lesion diameter
- label-specific component volumes
- lesion list
- merged lesion-group count
- segmented component count

The distinction between lesion groups and raw connected components is methodologically important. Compatible tumor labels are merged before lesion counting so that the tumor count better reflects lesion groups rather than fragmented label components. Very small fragments are filtered with a minimum lesion threshold of 20 voxels in the current configuration.

Each meaningful component is preserved in a `lesion_list` with lesion ID, label type, volume, maximum diameter, centroid, and anatomic descriptor. This lesion-centric representation supports downstream tasks such as identifying the dominant lesion, comparing lesion burden, and localizing the largest component.

## 5. Atlas-Backed Localization

Quantitative values alone are not sufficient for clinically useful explanation. For this reason, the system includes an atlas-backed anatomic mapping layer. In the current implementation, lesion localization is derived through MNI152 registration and Harvard-Oxford atlas lookup, using the registration setting `simpleitk_rigid_affine_histmatch_mattes_mi`.

The resulting descriptors may include hemisphere, lobe, depth, superior-middle-inferior level, and atlas-linked regional labels. However, this stage is explicitly treated as approximate localization rather than definitive neuroanatomic truth.

To reflect uncertainty, the system retains registration quality metadata and atlas confidence indicators. These signals are propagated into the final language layer so that localization claims can be softened when support is weak. This design prevents the pipeline from presenting an atlas-derived region label as if it were direct expert annotation.

## 6. Structured Descriptor Layer

Before any optional language-model step, the system compresses the raw case data into a compact `report_descriptor`. This intermediate representation includes a case overview, segmentation overview, dominant lesion summary, component profile, and narrative hints.

This layer has three methodological benefits:

- it reduces prompt size
- it organizes the case into semantically meaningful fields
- it constrains narrative generation to grounded structured inputs

In practice, this descriptor layer is one of the main mechanisms used to preserve numerical consistency and reduce drift in generated text.

## 7. Hybrid Report Generation and Controlled QA

The reporting pipeline is intentionally hybrid. The deterministic layer defines the report structure, quantitative findings, and safety boundaries. The current report template includes the following fixed sections:

- Clinical Context
- Findings
- Impression
- Limitations
- Suggested Clinical Correlation
- Disclaimer

The optional local language model is used only to improve fluency in selected sections. If generated text fails internal validation checks, the system falls back to deterministic template-driven output. This fallback mechanism is methodologically important because it preserves safe and reproducible output even when generation quality is inconsistent.

The current local model configuration recorded by the harness is `embedded_llama_qwen2.5_7b_q4_k_m`, although the architecture is designed so that the deterministic layer remains valid even when the language model is disabled.

The question-answering engine follows a structured sequence: question normalization, intent classification, structured field retrieval, deterministic answering when possible, optional constrained narrative support, and attachment of evidence IDs, confidence, and safety notes. High-risk questions involving diagnosis, treatment, prognosis, chemotherapy, surgery, or cure rate are handled conservatively through explicit guardrails.

## 8. Experimental Setup and Reproducibility

The project is configured around a BraTS 2020 Validation manifest containing 50 brain MRI cases. For question-answering evaluation, the codebase includes both a broader default question set and a shorter thesis-oriented set of representative questions covering quantitative, localization, summary, and high-risk clinical prompts.

Each run exports a reproducible artifact bundle that includes:

- structured findings
- tumor metrics
- report draft
- QA results
- evidence mappings
- quality summaries
- evaluation summaries
- error logs
- comparison outputs
- run metadata

Run metadata also records model version, prompt version, question-set provenance, and a run fingerprint. This turns the system into a reproducible evaluation workflow rather than a one-off demonstration.

## 9. Evaluation Protocol

The evaluation layer is designed to assess internal consistency, traceability, and output quality rather than direct clinical validity. The implemented metrics include:

- section completeness
- QA evidence coverage
- unsupported statement rate
- contradiction flagging
- readability
- lexical diversity

These metrics should be interpreted carefully. In the current implementation, some of them are heuristic rather than clinically validated. For example, unsupported statement rate is derived from evidence coverage rules, contradiction detection is based on pattern-level checks, readability is measured using Flesch-style text statistics, and lexical diversity is computed from word-level variation. Therefore, the evaluation layer is best understood as an engineering validation framework for groundedness and consistency, not as proof of radiologic correctness.

## 10. Limitations and Methodological Positioning

Several limitations remain.

First, the system does not directly measure mass effect or midline shift through dedicated imaging biomarkers; these are treated as secondary heuristic flags. Second, atlas localization is approximate and may degrade when registration quality is poor. Third, downstream explanation quality is entirely dependent on segmentation quality. Fourth, the evaluation framework measures internal reliability more strongly than external clinical validity, because no radiologist-grounded reference standard is built into the current pipeline.

For these reasons, the system should be presented as a research and educational decision-support prototype rather than a diagnostic product. Its contribution is not a new segmentation architecture, but the integration of deterministic quantitative analysis, lesion-centric representation, atlas-aware explanation, controlled narrative generation, evidence-linked QA, and reproducible artifact tracking into a single offline workflow.

## References

[1] Isensee F, Jaeger PF, Kohl SAA, Petersen J, Maier-Hein KH. nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods. 2021;18(2):203-211. DOI: 10.1038/s41592-020-01008-z.

[2] Menze BH, Jakab A, Bauer S, et al. The Multimodal Brain Tumor Image Segmentation Benchmark (BRATS). IEEE Transactions on Medical Imaging. 2015;34(10):1993-2024. DOI: 10.1109/TMI.2014.2377694.

[3] Abidi SA, Hoch MJ, Hu R, et al. Using Brain Tumor MRI Structured Reporting to Quantify the Impact of Imaging on Brain Tumor Boards. Tomography. 2023;9(2):859-870. DOI: 10.3390/tomography9020070.

[4] Valerio AG, Trufanova K, de Benedictis S, Vessio G, Castellano G. From segmentation to explanation: Generating textual reports from MRI with LLMs. Computer Methods and Programs in Biomedicine. 2025;270:108922. DOI: 10.1016/j.cmpb.2025.108922.

[5] Essien M, Cooper ME, Gore A, et al. Interrater Agreement of BT-RADS for Evaluation of Follow-up MRI in Patients with Treated Primary Brain Tumor. AJNR American Journal of Neuroradiology. 2024;45(9):1308-1315. DOI: 10.3174/ajnr.A8322.

[6] Lei J, Zhang X, Wu C, et al. AutoRG-Brain: Grounded Report Generation for Brain MRI. CoRR abs/2407.16684. 2024. DOI: 10.48550/arXiv.2407.16684.
