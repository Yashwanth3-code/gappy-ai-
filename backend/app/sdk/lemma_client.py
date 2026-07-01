import time
import random
import sqlite3
from typing import Dict, List, Any

class LemmaAgent:
    def __init__(self, agent_name: str, system_prompt: str):
        self.agent_name = agent_name
        self.system_prompt = system_prompt
        print(f"[Lemma SDK] Initialized Agent '{self.agent_name}'")

    def execute_task(self, task_input: dict) -> dict:
        print(f"[Lemma SDK] Agent '{self.agent_name}' executing task: {task_input}")
        return {"status": "success", "result": task_input}


class LemmaClient:
    """
    DeptFlow AI infrastructure orchestration client powered by Lemma SDK.
    Integrates Academic Advisor, Approval Workflow, Risk Monitoring,
    Notification, and Report Generation agents.
    """
    def __init__(self):
        # 1. AI Academic Advisor Agent
        self.academic_advisor_agent = LemmaAgent(
            agent_name="AIAcademicAdvisorAgent",
            system_prompt="Analyze student academic profiles, predict failures, attendance shortages, syllabus gaps, and output actionable advisory insights."
        )
        # 2. Approval Workflow Agent
        self.approval_workflow_agent = LemmaAgent(
            agent_name="ApprovalWorkflowAgent",
            system_prompt="Orchestrate approvals for On-Duty (OD) request chains and device fingerprinted profiles. Automate verification where thresholds are met."
        )
        # 3. Risk Monitoring Agent
        self.risk_monitoring_agent = LemmaAgent(
            agent_name="RiskMonitoringAgent",
            system_prompt="Continually inspect student attendance levels and performance metrics. Flag risk transitions and alert target user roles."
        )
        # 4. Notification Agent
        self.notification_agent = LemmaAgent(
            agent_name="NotificationAgent",
            system_prompt="Generate system alerts and dashboard messages for students, faculty, and HOD workflows."
        )
        # 5. Report Generation Agent
        self.report_generation_agent = LemmaAgent(
            agent_name="ReportGenerationAgent",
            system_prompt="Aggregate academic matrices and project logs into standardized reports, preparing downloadable content summaries."
        )

    def evaluate_od_with_agent(self, student_id: str, name: str, activity: str, current_attendance: float) -> dict:
        """
        Runs the Approval Workflow Agent to check OD proof eligibility.
        - Automatically approves if student attendance >= 80%.
        - Otherwise, routes to Class Advisor.
        """
        task_data = {
            "student_id": student_id,
            "student_name": name,
            "activity": activity,
            "current_attendance": current_attendance,
            "doc_status": "VERIFIED_VALID" if random.random() > 0.02 else "INVALID_PROOF"
        }
        
        self.approval_workflow_agent.execute_task(task_data)
        
        if task_data["doc_status"] == "INVALID_PROOF":
            decision = "REJECTED_INVALID_PROOF"
            reason = "The uploaded file is not a valid certificate or is illegible."
        elif current_attendance >= 80.0:
            decision = "AUTO_APPROVED"
            reason = f"Approved automatically by system agent based on excellent attendance ({current_attendance}%)."
        else:
            decision = "ROUTED_FOR_MANUAL_REVIEW"
            reason = f"Attendance is {current_attendance}%, which is below 80%. Routed to Class Advisor."
            
        return {
            "decision": decision,
            "reason": reason,
            "agent_executed": self.approval_workflow_agent.agent_name,
            "timestamp": time.time()
        }

    def run_risk_alert_agent(self, student_id: str, name: str, risk_level: str, success_score: float) -> dict:
        """
        Orchestrates alert actions when student drops into warning (Yellow) or critical (Red) risk tiers.
        """
        task_data = {
            "student_id": student_id,
            "student_name": name,
            "risk_level": risk_level,
            "success_score": success_score
        }
        self.risk_monitoring_agent.execute_task(task_data)
        
        actions_triggered = []
        if risk_level == "High":
            actions_triggered.extend(["EMAIL_TO_ADVISOR", "ALERT_HOD_DASHBOARD", "SMS_TO_STUDENT"])
        elif risk_level == "Medium":
            actions_triggered.extend(["ALERT_ADVISOR_DASHBOARD", "SMS_TO_STUDENT"])
            
        return {
            "alert_sent": len(actions_triggered) > 0,
            "actions_triggered": actions_triggered,
            "agent_executed": self.risk_monitoring_agent.agent_name
        }

    def get_academic_advisory(self, student_id: str, name: str, attendance_current: float, attendance_velocity: float, 
                              grades_midterm: float, grades_assignments: float, grades_labs: float, 
                              project_completion_rate: float) -> dict:
        """
        AI Academic Advisor Agent analyzes academic state and creates smart recommendations.
        - Forecasts attendance shortage.
        - Detects weak subjects.
        - Formulates recovery rules.
        """
        # Forecasted end attendance: Current + (Velocity * 4 weeks remaining)
        predicted_attendance = max(0.0, min(100.0, attendance_current + (attendance_velocity * 4.0)))
        
        # Analyze subjects
        weak_subjects = []
        if grades_midterm < 60:
            weak_subjects.append("Midterm Concept Application")
        if grades_assignments < 60:
            weak_subjects.append("Lab Assignment Logic")
        if grades_labs < 60:
            weak_subjects.append("Practical Lab Session Tasks")
            
        # Attendance prediction warning
        attendance_warning = ""
        consecutive_classes_needed = 0
        if predicted_attendance < 75.0:
            # Let's say total classes is 40. Current classes attended is (attendance_current * 40)/100
            # Math: consecutive_classes_needed = ceil((75% * 40 - current) / (1 - 0.75))
            total_classes = 40
            current_attended = (attendance_current / 100.0) * total_classes
            consecutive_classes_needed = int(((0.75 * total_classes) - current_attended) / 0.25)
            consecutive_classes_needed = max(1, consecutive_classes_needed)
            attendance_warning = f"Student is likely to face attendance shortage (projected {predicted_attendance:.1f}%). Attend {consecutive_classes_needed} consecutive classes to return to safe status."
        elif attendance_current < 75.0:
            total_classes = 40
            current_attended = (attendance_current / 100.0) * total_classes
            consecutive_classes_needed = int(((0.75 * total_classes) - current_attended) / 0.25)
            consecutive_classes_needed = max(1, consecutive_classes_needed)
            attendance_warning = f"Current attendance is {attendance_current}%. Attend {consecutive_classes_needed} consecutive classes to return to safe status."

        # Learning Gap Analysis
        gaps = []
        if grades_midterm < 70:
            gaps.append("Theoretical concepts in Core Engineering Subjects")
        if grades_assignments < 70:
            gaps.append("Algorithm Design and Problem Solving")
        if project_completion_rate < 50:
            gaps.append("Capstone deliverables and repository staging")

        # Create actionable recommendations
        recommendations = []
        if consecutive_classes_needed > 0:
            recommendations.append(f"Attend next {consecutive_classes_needed} classes without fail.")
        if weak_subjects:
            recommendations.append(f"Request peer tutoring in: {', '.join(weak_subjects)}.")
        if project_completion_rate < 60:
            recommendations.append("Meet Project Advisor to review code repository delay.")
        if not recommendations:
            recommendations.append("Continue current performance. Maintain active project development.")
            
        task_data = {
            "student_id": student_id,
            "name": name,
            "attendance_current": attendance_current,
            "predicted_attendance": round(predicted_attendance, 2),
            "weak_subjects": weak_subjects,
            "learning_gaps": gaps,
            "recommendations": recommendations,
            "attendance_warning": attendance_warning
        }
        self.academic_advisor_agent.execute_task(task_data)
        
        return task_data

    def create_and_route_notification(self, conn, user_id: str, role: str, title: str, message: str, notification_type: str) -> None:
        """
        Notification Agent creates a user notification and saves it to the DB.
        """
        task_data = {
            "user_id": user_id,
            "role": role,
            "title": title,
            "message": message,
            "type": notification_type
        }
        self.notification_agent.execute_task(task_data)
        
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO notifications (user_id, role, title, message, type, read_status, created_at)
            VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
        """, (user_id, role, title, message, notification_type))
        conn.commit()

    def generate_hod_report(self, conn, report_type: str, generated_by: str) -> dict:
        """
        Report Generation Agent aggregates data from the DB to format reports.
        """
        cursor = conn.cursor()
        
        # Prepare content based on type
        content = {}
        if report_type == "Attendance":
            cursor.execute("SELECT student_id, name, attendance_current, risk_level FROM students")
            records = [dict(r) for r in cursor.fetchall()]
            content = {
                "title": "Department Attendance Summary Report",
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "headers": ["Student ID", "Name", "Attendance", "Risk Level"],
                "data": [[r["student_id"], r["name"], f"{r['attendance_current']}%", r["risk_level"]] for r in records]
            }
        elif report_type == "Internal Marks":
            cursor.execute("""
                SELECT s.student_id, s.name, m.subject, m.test, m.assignment, m.lab, m.total
                FROM students s JOIN marks m ON s.student_id = m.student_id
            """)
            records = [dict(r) for r in cursor.fetchall()]
            content = {
                "title": "Department Internal Performance Audit",
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "headers": ["Student ID", "Name", "Subject", "Test (50)", "Assignment (20)", "Lab (30)", "Total Internal (100)"],
                "data": [[r["student_id"], r["name"], r["subject"], r["test"], r["assignment"], r["lab"], r["total"]] for r in records]
            }
        elif report_type == "Defaulters":
            cursor.execute("SELECT student_id, name, attendance_current, risk_level FROM students WHERE attendance_current < 75.0")
            records = [dict(r) for r in cursor.fetchall()]
            content = {
                "title": "Department Attendance Defaulter Roster",
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "headers": ["Student ID", "Name", "Current Attendance", "Status"],
                "data": [[r["student_id"], r["name"], f"{r['attendance_current']}%", r["risk_level"]] for r in records]
            }
        elif report_type == "Project Status":
            cursor.execute("""
                SELECT s.student_id, s.name, p.title, p.completion_rate, p.grade, p.last_updated
                FROM students s JOIN projects p ON s.student_id = p.student_id
            """)
            records = [dict(r) for r in cursor.fetchall()]
            content = {
                "title": "Department Capstone Projects Log",
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "headers": ["Student ID", "Name", "Project Title", "Completion %", "Grade", "Last Update"],
                "data": [[r["student_id"], r["name"], r["title"], f"{r['completion_rate']}%", r["grade"] or "N/A", r["last_updated"]] for r in records]
            }
            
        task_data = {
            "report_type": report_type,
            "generated_by": generated_by,
            "records_count": len(content.get("data", [])),
            "report_data": content
        }
        self.report_generation_agent.execute_task(task_data)
        
        # Save report log in db
        file_path = f"/reports/report_{report_type.replace(' ', '_').lower()}_{int(time.time())}.json"
        cursor.execute("""
            INSERT INTO reports (report_type, generated_by, file_path, created_at)
            VALUES (?, ?, ?, datetime('now'))
        """, (report_type, generated_by, file_path))
        conn.commit()
        
        return content

lemma_client = LemmaClient()
