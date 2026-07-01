# DeptFlow AI
### AI-Powered Department Automation & Academic Intelligence Platform

---

## 1. Project Overview
**DeptFlow AI** is a next-generation department automation and academic intelligence platform built using the **Lemma SDK**. It centralizes fragmented departmental operations—such as attendance tracking, On-Duty (OD) workflows, internal marks management, and project tracking—into a unified digital hub. By integrating predictive machine learning models directly into administrative workflows, DeptFlow AI transitions academic management from a reactive state (handling failures and attendance shortages after they occur) to a predictive state (identifying at-risk students and operational bottlenecks weeks in advance).

---

## 2. Problem Statement
Modern academic departments operate in administrative chaos. Fragmented tools like spreadsheets, paper forms, and legacy databases are used to track attendance, internal marks, OD requests, and capstone projects. This operational fragmentation causes:
* **Administrative Overhead:** Faculty spend up to 30% of their time on manual records and physical signature chasing.
* **Delayed Interventions:** Academic risks (e.g., attendance drops, failing grades) are only identified at the end of a semester when it is too late.
* **Lack of Predictive Insights:** HODs and faculty operate purely reactively, lacking automated tools to predict which students will fail, miss attendance criteria, or fall behind on project milestones.

---

## 3. Solution
**DeptFlow AI** centralizes all departmental workflows into a single dashboard. Rather than just digitizing records, the platform embeds predictive intelligence into everyday operations to generate risk alerts, forecast outcomes, and automate mundane approval loops. HODs receive department-wide health metrics, faculty get targeted student risk alerts, and students gain clear, transparent tracking of their academic status.

---

## 4. Key Features
The platform delivers value through two integrated feature sets:

### Academic Intelligence Layer
* **Student Risk Prediction:** Classifies student risk levels (High, Medium, Low) for failing or dropping out.
* **Attendance Forecasting:** Projects end-of-term attendance percentages based on current attendance velocity.
* **Weak Subject Detection:** Pinpoints specific courses where a student is struggling relative to their peers.
* **Learning Gap Analysis:** Evaluates test scores on a conceptual level to highlight syllabus areas that require reinforcement.
* **Project Delay Prediction:** Tracks milestone completions to predict which student groups will miss project deadlines.
* **Academic Success Score:** A composite 1–100 index tracking a student's holistic performance.

### Department Automation Layer
* **Smart Attendance Management:** A digital roster enabling quick updates, automated calculations, and warning indicators.
* **Digital OD Workflow:** A paperless, automated approval loop for On-Duty student requests.
* **Marks Management:** Simplified grade entry with automated class performance distribution analysis.
* **Project Tracking:** Milestone-based boards for senior design and capstone projects.
* **Automated Reports:** One-click generation of transcripts, attendance warnings, and compliance reports.

---

## 5. Technology Stack
* **Frontend:** React (SPA architecture with Vanilla CSS for responsive, modern UI layouts).
* **Backend:** FastAPI (Python-based, high-performance asynchronous REST API).
* **Database:** MySQL (Relational storage for academic profiles and workflow logs).
* **Data Processing:** Pandas and NumPy (High-speed data cleaning and features engineering).
* **Machine Learning:** Scikit-Learn (Random Forest classifiers and regressors for risk prediction).
* **AI Orchestration:** Lemma SDK (Orchestrating agents, automation workflows, and document indexing).

---

## 6. Lemma SDK Utilization
The **Lemma SDK** acts as the core orchestration and automation backbone:
* **Workflow Automation & Agents:** Triggers event-driven agents. For instance, when a digital OD request is submitted, a Lemma agent verifies the document metadata and routes it to the correct advisor with a summarized recommendation.
* **Function Execution:** Automatically runs Scikit-Learn models on student data updates, updating databases and flagging risk changes in real-time.
* **Document Intelligence:** Indexes syllabi, university rules, and OD proof documents, enabling the system to evaluate policy compliance automatically.

---

## 7. AI Workflow
DeptFlow AI processes student telemetry through a structured, predictive pipeline:
1. **Data Ingestion & Cleaning:** Daily attendance records, grades, and project milestone updates are preprocessed using Pandas and NumPy.
2. **Feature Engineering:** Computes dynamic features like *Attendance Velocity* and *Grade Deviation* relative to class averages.
3. **Predictive Engine:** A Scikit-Learn Random Forest model processes the features. It runs a Classifier to determine the student's risk category and a Regressor to forecast end-of-term attendance.
4. **Orchestrated Actions:** If a student's metrics cross critical thresholds (e.g., projected attendance < 75%), the Lemma SDK flags the student and alerts their faculty advisor.

---

## 8. Product Impact
* **For Students:** Empowers self-correction with 3-week attendance shortage forecasts and cuts OD processing time from days to hours.
* **For Faculty:** Eliminates 4 to 5 hours of manual admin tasks weekly, redirecting focus to high-risk students.
* **For Administrators (HODs):** Offers single-pane visibility into department pass percentages, project completion rates, and system workloads, facilitating data-driven decision-making.

---

## 9. Future Scope
* **Enterprise ERP Integration:** Direct sync with systems like Canvas, Moodle, or Banner.
* **Conversational AI Chatbot:** Natural language queries (via Lemma SDK) for instant student/faculty assistance.
* **Automated Parent Alerts:** WhatsApp/SMS notifications when student risk levels turn critical.
* **Placement Readiness Predictor:** Skill-set and capstone analysis to forecast employment outcomes.
* **Personalized Learning Recommendations:** Tailored study recommendations matching detected learning gaps.
* **Mobile App Support:** Native iOS and Android versions for notifications and quick approvals on-the-go.

---

## 10. Why DeptFlow AI Matters
DeptFlow AI changes the status quo by converting passive institutional data into active, preventative interventions. By pairing workflow automation with predictive machine learning via the Lemma SDK, it ensures administrative tasks run smoothly while making sure no student falls through the cracks. It shifts the department's role from managing academic failure to active engineering of student success.
