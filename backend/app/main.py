import os
import sqlite3
import math
import time
import hashlib
import base64
import json
import hmac
import pandas as pd
from typing import List, Optional
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Import ML and SDK helpers
from app.ml.model import predict_student_metrics
from app.sdk.lemma_client import lemma_client

app = FastAPI(title="DeptFlow AI Backend", version="1.0.0")

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# File Paths
BACKEND_DIR = os.path.dirname(os.path.dirname(__file__))
DB_PATH = os.path.join(BACKEND_DIR, "deptflow.db")
CSV_PATH = os.path.join(BACKEND_DIR, "app", "ml", "student_academic_records.csv")

# JWT Helper Variables
JWT_SECRET = "deptflow_super_secret_key_2026"

def base64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode('utf-8').replace('=', '')

def base64url_decode(data: str) -> bytes:
    padding = '=' * (4 - (len(data) % 4))
    return base64.urlsafe_b64decode(data + padding)

def encode_jwt(payload: dict) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = base64url_encode(json.dumps(header).encode('utf-8'))
    payload_b64 = base64url_encode(json.dumps(payload).encode('utf-8'))
    message = f"{header_b64}.{payload_b64}"
    signature = hmac.new(JWT_SECRET.encode('utf-8'), message.encode('utf-8'), hashlib.sha256).digest()
    signature_b64 = base64url_encode(signature)
    return f"{message}.{signature_b64}"

def decode_jwt(token: str) -> Optional[dict]:
    try:
        parts = token.split('.')
        if len(parts) != 3:
            return None
        header_b64, payload_b64, signature_b64 = parts
        message = f"{header_b64}.{payload_b64}"
        signature = hmac.new(JWT_SECRET.encode('utf-8'), message.encode('utf-8'), hashlib.sha256).digest()
        if base64url_encode(signature) != signature_b64:
            return None
        return json.loads(base64url_decode(payload_b64).decode('utf-8'))
    except Exception:
        return None

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# Geofence parameters
CAMPUS_LAT = 12.9716
CAMPUS_LNG = 77.5946
CAMPUS_RADIUS_METERS = 500.0

def calculate_distance(lat1, lon1, lat2, lon2):
    R = 6371000  # radius of Earth in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    a = math.sin(delta_phi/2.0)**2 + math.cos(phi1)*math.cos(phi2)*math.sin(delta_lambda/2.0)**2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0-a))
    return R * c

def calculate_success_score(attendance_current: float, grades_midterm: float, grades_assignments: float) -> float:
    # 35% attendance + 40% midterm + 25% assignments
    score = (0.35 * attendance_current) + (0.40 * grades_midterm) + (0.25 * grades_assignments)
    return round(score, 1)

def init_db():
    print(f"[Database] Initializing SQLite database at {DB_PATH}")
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Check for schema updates
    try:
        cursor.execute("SELECT email FROM students LIMIT 1")
    except sqlite3.OperationalError:
        print("[Database] Schema check failed (outdated/empty database). Dropping old tables to recreate...")
        tables = ["students", "faculty", "hod", "attendance", "marks", "assignments", 
                  "projects", "od_requests", "notifications", "device_requests", 
                  "risk_scores", "reports"]
        for t in tables:
            cursor.execute(f"DROP TABLE IF EXISTS {t}")
        conn.commit()
    
    # 1. Create students table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS students (
            student_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            class_advisor_id TEXT NOT NULL,
            attendance_current REAL NOT NULL,
            attendance_velocity REAL NOT NULL,
            grades_midterm REAL NOT NULL,
            grades_assignments REAL NOT NULL,
            grades_labs REAL NOT NULL,
            project_completion_rate REAL NOT NULL,
            device_fingerprint TEXT,
            success_score REAL NOT NULL,
            risk_level TEXT NOT NULL
        )
    """)
    
    # 2. Create faculty table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS faculty (
            faculty_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            device_fingerprint TEXT
        )
    """)
    
    # 3. Create HOD table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS hod (
            hod_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            device_fingerprint TEXT
        )
    """)
    
    # 4. Create attendance table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            date TEXT NOT NULL,
            status TEXT NOT NULL,
            gps_lat REAL,
            gps_lng REAL,
            device_id TEXT,
            timestamp TEXT NOT NULL,
            approved INTEGER DEFAULT 1,
            FOREIGN KEY (student_id) REFERENCES students (student_id)
        )
    """)
    
    # 5. Create marks table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS marks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            subject TEXT NOT NULL,
            test REAL NOT NULL,
            assignment REAL NOT NULL,
            lab REAL NOT NULL,
            total REAL NOT NULL,
            rank INTEGER,
            FOREIGN KEY (student_id) REFERENCES students (student_id)
        )
    """)
    
    # 6. Create assignments table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            title TEXT NOT NULL,
            subject TEXT NOT NULL,
            status TEXT NOT NULL,
            grade TEXT,
            submitted_at TEXT,
            FOREIGN KEY (student_id) REFERENCES students (student_id)
        )
    """)
    
    # 7. Create projects table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            title TEXT NOT NULL,
            ppt_name TEXT,
            report_name TEXT,
            code_repo TEXT,
            completion_rate REAL NOT NULL,
            faculty_comments TEXT,
            grade TEXT,
            last_updated TEXT NOT NULL,
            FOREIGN KEY (student_id) REFERENCES students (student_id)
        )
    """)
    
    # 8. Create od_requests table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS od_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            student_name TEXT NOT NULL,
            activity TEXT NOT NULL,
            doc_name TEXT NOT NULL,
            current_attendance REAL NOT NULL,
            status TEXT NOT NULL,
            decision TEXT NOT NULL,
            reason TEXT NOT NULL,
            date TEXT NOT NULL,
            current_step TEXT NOT NULL,
            FOREIGN KEY (student_id) REFERENCES students (student_id)
        )
    """)
    
    # 9. Create notifications table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            role TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            type TEXT NOT NULL,
            read_status INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        )
    """)
    
    # 10. Create device_requests table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS device_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            device_fingerprint TEXT NOT NULL,
            requested_at TEXT NOT NULL,
            status TEXT NOT NULL
        )
    """)
    
    # 11. Create risk_scores table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS risk_scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            risk_level TEXT NOT NULL,
            predicted_end_attendance REAL NOT NULL,
            success_score REAL NOT NULL,
            recommendations TEXT NOT NULL,
            calculated_at TEXT NOT NULL,
            FOREIGN KEY (student_id) REFERENCES students (student_id)
        )
    """)
    
    # 12. Create reports table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            report_type TEXT NOT NULL,
            generated_by TEXT NOT NULL,
            file_path TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    """)
    
    conn.commit()
    
    # Seeding Faculty
    cursor.execute("SELECT COUNT(*) FROM faculty")
    if cursor.fetchone()[0] == 0:
        print("[Database] Seeding default Faculty...")
        cursor.execute("""
            INSERT INTO faculty (faculty_id, name, email, password_hash, device_fingerprint)
            VALUES (?, ?, ?, ?, ?)
        """, ("FAC2026001", "Dr. Rajesh K.", "rajesh@deptflow.ai", hash_password("password123"), "dev_faculty_123"))
        conn.commit()
        
    # Seeding HOD
    cursor.execute("SELECT COUNT(*) FROM hod")
    if cursor.fetchone()[0] == 0:
        print("[Database] Seeding default HOD...")
        cursor.execute("""
            INSERT INTO hod (hod_id, name, email, password_hash, device_fingerprint)
            VALUES (?, ?, ?, ?, ?)
        """, ("HOD2026001", "Prof. HOD", "hod@deptflow.ai", hash_password("password123"), "dev_hod_123"))
        conn.commit()
        
    # Populate students from CSV if table is empty
    cursor.execute("SELECT COUNT(*) FROM students")
    if cursor.fetchone()[0] == 0:
        if os.path.exists(CSV_PATH):
            print(f"[Database] Populating students table from CSV: {CSV_PATH}")
            df = pd.read_csv(CSV_PATH)
            for _, row in df.iterrows():
                student_id = row["student_id"]
                name = row["name"]
                if student_id == "DEP2026001":
                    email = "aarav@deptflow.ai"
                else:
                    email = f"{name.lower().replace(' ', '')}.{student_id.lower()}@deptflow.ai"
                pw_hash = hash_password("password123")
                
                # Mock grades_labs: 80.0
                grades_labs = 80.0
                
                attendance_current = float(row["attendance_current"])
                attendance_velocity = float(row["attendance_velocity"])
                grades_midterm = float(row["grades_midterm"])
                grades_assignments = float(row["grades_assignments"])
                project_completion_rate = float(row["project_completion_rate"])
                
                success_score = calculate_success_score(attendance_current, grades_midterm, grades_assignments)
                risk_level = row["risk_level"]
                
                # Use predefined fingerprint for student 1 to auto-match, others NULL to set at first login
                fingerprint = "dev_student_123" if student_id == "DEP2026001" else None
                
                cursor.execute("""
                    INSERT INTO students (student_id, name, email, password_hash, class_advisor_id, 
                                          attendance_current, attendance_velocity, grades_midterm, 
                                          grades_assignments, grades_labs, project_completion_rate, 
                                          device_fingerprint, success_score, risk_level)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    student_id, name, email, pw_hash, "FAC2026001",
                    attendance_current, attendance_velocity, grades_midterm,
                    grades_assignments, grades_labs, project_completion_rate,
                    fingerprint, success_score, risk_level
                ))
                
                # Seed mock Subject Marks for each student
                subjects = [
                    ("Object Oriented Programming", 0.9),
                    ("Database Systems", 1.0),
                    ("Software Engineering", 0.95)
                ]
                for subj, factor in subjects:
                    # Let marks reflect midterm/assignment factor
                    s_test = round(min(50.0, max(15.0, (grades_midterm / 2.0) * factor + (row.name % 5))), 1)
                    s_assign = round(min(20.0, max(5.0, (grades_assignments / 5.0) * factor)), 1)
                    s_lab = round(min(30.0, max(10.0, grades_labs * 0.3)), 1)
                    s_total = s_test + s_assign + s_lab
                    cursor.execute("""
                        INSERT INTO marks (student_id, subject, test, assignment, lab, total)
                        VALUES (?, ?, ?, ?, ?, ?)
                    """, (student_id, subj, s_test, s_assign, s_lab, s_total))
                    
                # Seed mock projects
                if student_id == "DEP2026001":
                    cursor.execute("""
                        INSERT INTO projects (student_id, title, ppt_name, report_name, code_repo, completion_rate, faculty_comments, grade, last_updated)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                    """, (student_id, "AI-Powered Irrigation System", "irrigation_proposal.pptx", "irrigation_report.pdf", "github.com/aarav/smart-irrigation", 82.5, "Excellent progress on the sensor backend.", "A"))
                elif student_id == "DEP2026004":
                    cursor.execute("""
                        INSERT INTO projects (student_id, title, ppt_name, report_name, code_repo, completion_rate, faculty_comments, grade, last_updated)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                    """, (student_id, "Blockchain Voting Node", "blockchain_node.pptx", "blockchain_node.pdf", "github.com/ananya/blockchain-voting", 72.1, "Needs to complete the frontend dashboard integration.", "B"))
                elif student_id == "DEP2026005":
                    cursor.execute("""
                        INSERT INTO projects (student_id, title, ppt_name, report_name, code_repo, completion_rate, faculty_comments, grade, last_updated)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                    """, (student_id, "Distributed Logging Agent", "dist_logging.pptx", "dist_logging.pdf", "github.com/bhavya/dist-logs", 45.0, "Milestones delayed. Immediate review required.", None))
            conn.commit()
            
            # Update Marks Rank list
            cursor.execute("SELECT student_id, sum(total) as net_total FROM marks GROUP BY student_id ORDER BY net_total DESC")
            ranks = cursor.fetchall()
            for rank_idx, r in enumerate(ranks, 1):
                cursor.execute("UPDATE marks SET rank = ? WHERE student_id = ?", (rank_idx, r["student_id"]))
            conn.commit()
        else:
            print("[Database] Warning: CSV dataset not found. Cannot populate students table.")
            
    # Populate default OD requests if empty
    cursor.execute("SELECT COUNT(*) FROM od_requests")
    if cursor.fetchone()[0] == 0:
        print("[Database] Populating default OD requests")
        default_ods = [
            ("DEP2026001", "Aarav Sharma", "National Level Hackathon", "hackathon_invite.pdf", 82.5, "Approved", "AUTO_APPROVED", "Approved automatically by system agent based on excellent attendance (82.5%).", "2026-06-28", "HOD"),
            ("DEP2026004", "Ananya Iyer", "Inter-college Sports Meet", "sports_participation_letter.jpg", 72.1, "Pending Advisor", "ROUTED_FOR_MANUAL_REVIEW", "Attendance is 72.1%, which is below 80%. Routed to Class Advisor.", "2026-06-29", "Class Advisor")
        ]
        for od in default_ods:
            cursor.execute("""
                INSERT INTO od_requests (student_id, student_name, activity, doc_name, current_attendance, status, decision, reason, date, current_step)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, od)
        conn.commit()
        
    # Populate sample device request
    cursor.execute("SELECT COUNT(*) FROM device_requests")
    if cursor.fetchone()[0] == 0:
        print("[Database] Populating default device request")
        cursor.execute("""
            INSERT INTO device_requests (user_id, name, role, device_fingerprint, requested_at, status)
            VALUES (?, ?, ?, ?, datetime('now'), ?)
        """, ("DEP2026002", "Aditi Verma", "student", "dev_aditi_chrome_new", "Pending"))
        conn.commit()
        
    conn.close()

# Initialize DB on server start
init_db()

# Pydantic Schema Declarations
class LoginSchema(BaseModel):
    email: str
    password: str
    device_fingerprint: str

class DeviceApprovalSchema(BaseModel):
    status: str  # "Approved" or "Rejected"

class AttendanceMarkSchema(BaseModel):
    student_id: str
    status: str
    gps_lat: float
    gps_lng: float
    device_id: str
    date: str
    timestamp: str

class ODRequestSchema(BaseModel):
    student_id: str
    activity: str
    doc_name: str
    date: str

class ApproveODSchema(BaseModel):
    decision: str  # "Approved" or "Rejected"

class ProjectUploadSchema(BaseModel):
    student_id: str
    title: str
    ppt_name: str
    report_name: str
    code_repo: str
    completion_rate: float

class ProjectReviewSchema(BaseModel):
    completion_rate: float
    comments: str
    grade: Optional[str] = None

class MarksUpdateSchema(BaseModel):
    student_id: str
    subject: str
    test: float
    assignment: float
    lab: float

class GenerateReportSchema(BaseModel):
    report_type: str
    generated_by: str

# API ENDPOINTS

@app.get("/")
def read_root():
    return {"message": "DeptFlow AI Academic Intelligence Platform API (SQLite-backed) is online."}

# Auth Endpoints
@app.post("/api/auth/login")
def login(req: LoginSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    user = None
    role = None
    user_id = None
    name = None
    
    # 1. Search in HOD
    cursor.execute("SELECT * FROM hod WHERE email = ?", (req.email,))
    row = cursor.fetchone()
    if row:
        user = dict(row)
        role = "hod"
        user_id = user["hod_id"]
        name = user["name"]
    else:
        # 2. Search in Faculty
        cursor.execute("SELECT * FROM faculty WHERE email = ?", (req.email,))
        row = cursor.fetchone()
        if row:
            user = dict(row)
            role = "faculty"
            user_id = user["faculty_id"]
            name = user["name"]
        else:
            # 3. Search in Students
            cursor.execute("SELECT * FROM students WHERE email = ?", (req.email,))
            row = cursor.fetchone()
            if row:
                user = dict(row)
                role = "student"
                user_id = user["student_id"]
                name = user["name"]
                
    if not user:
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid email or password.")
        
    # Verify password hash
    pw_hash = hash_password(req.password)
    if user["password_hash"] != pw_hash:
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid email or password.")
        
    # Check device fingerprint
    stored_fingerprint = user["device_fingerprint"]
    
    if not stored_fingerprint:
        # Device is empty, lock this as first device
        tbl = "students" if role == "student" else "faculty" if role == "faculty" else "hod"
        id_col = f"{role}_id"
        cursor.execute(f"UPDATE {tbl} SET device_fingerprint = ? WHERE {id_col} = ?", (req.device_fingerprint, user_id))
        conn.commit()
        stored_fingerprint = req.device_fingerprint
        
    if stored_fingerprint != req.device_fingerprint:
        # Block login and generate approval request if not already pending
        cursor.execute("""
            SELECT * FROM device_requests 
            WHERE user_id = ? AND device_fingerprint = ? AND status = 'Pending'
        """, (user_id, req.device_fingerprint))
        existing = cursor.fetchone()
        
        if not existing:
            cursor.execute("""
                INSERT INTO device_requests (user_id, name, role, device_fingerprint, requested_at, status)
                VALUES (?, ?, ?, ?, datetime('now'), 'Pending')
            """, (user_id, name, role, req.device_fingerprint))
            conn.commit()
            
        conn.close()
        return {
            "status": "new_device_detected",
            "message": "New Device Detected – Approval Required",
            "user_id": user_id,
            "role": role,
            "name": name,
            "device_fingerprint": req.device_fingerprint
        }
        
    conn.close()
    token = encode_jwt({"user_id": user_id, "role": role, "name": name})
    return {
        "status": "success",
        "token": token,
        "user_id": user_id,
        "role": role,
        "name": name
    }

@app.get("/api/auth/verify")
def verify_token(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication credentials missing.")
    token = authorization.split(" ")[1]
    payload = decode_jwt(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Token is invalid or has expired.")
    return payload

# Device Requests Endpoints
@app.get("/api/device-requests")
def get_device_requests():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM device_requests WHERE status = 'Pending' ORDER BY id DESC")
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.post("/api/device-requests/{req_id}/resolve")
def resolve_device_request(req_id: int, req: DeviceApprovalSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM device_requests WHERE id = ?", (req_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Device request not found.")
    device_req = dict(row)
    
    if req.status == "Approved":
        # Update user's table fingerprint
        role = device_req["role"]
        tbl = "students" if role == "student" else "faculty" if role == "faculty" else "hod"
        id_col = f"{role}_id"
        cursor.execute(f"""
            UPDATE {tbl}
            SET device_fingerprint = ?
            WHERE {id_col} = ?
        """, (device_req["device_fingerprint"], device_req["user_id"]))
        
        # Mark request as approved
        cursor.execute("UPDATE device_requests SET status = 'Approved' WHERE id = ?", (req_id,))
        
        # Notify user
        lemma_client.create_and_route_notification(
            conn, 
            device_req["user_id"], 
            role, 
            "Device Access Approved", 
            f"Your new device fingerprint ({device_req['device_fingerprint']}) has been activated. Old device access removed.", 
            "DeviceRequest"
        )
    else:
        cursor.execute("UPDATE device_requests SET status = 'Rejected' WHERE id = ?", (req_id,))
        lemma_client.create_and_route_notification(
            conn, 
            device_req["user_id"], 
            role, 
            "Device Access Rejected", 
            f"Your request to activate new device ({device_req['device_fingerprint']}) was rejected by faculty/HOD.", 
            "DeviceRequest"
        )
        
    conn.commit()
    conn.close()
    return {"message": f"Device request resolved as {req.status}."}

# Student Management Endpoints
def get_predicted_student(row, conn=None) -> dict:
    pred = predict_student_metrics(
        attendance_current=row["attendance_current"],
        attendance_velocity=row["attendance_velocity"],
        grades_midterm=row["grades_midterm"],
        grades_assignments=row["grades_assignments"],
        project_completion_rate=row["project_completion_rate"]
    )
    
    success_score = calculate_success_score(
        row["attendance_current"],
        row["grades_midterm"],
        row["grades_assignments"]
    )
    
    # Trigger notifications if risk changes on the fly
    if conn and row["risk_level"] != pred["risk_level"]:
        # Update db record
        cursor = conn.cursor()
        cursor.execute("UPDATE students SET risk_level = ?, success_score = ? WHERE student_id = ?", 
                       (pred["risk_level"], success_score, row["student_id"]))
        conn.commit()
        
        # Send alerts via Lemma SDK
        lemma_client.run_risk_alert_agent(row["student_id"], row["name"], pred["risk_level"], success_score)
        
        # Notification trigger
        msg = f"Your academic performance risk level has updated to {pred['risk_level']}. Success Score: {success_score}."
        lemma_client.create_and_route_notification(conn, row["student_id"], "student", "Academic Risk Level Changed", msg, "RiskAlert")
        lemma_client.create_and_route_notification(conn, "FAC2026001", "faculty", f"Risk Alert: {row['name']}", f"Student {row['name']} ({row['student_id']}) shifted to {pred['risk_level']} risk.", "RiskAlert")
        if pred["risk_level"] == "High":
            lemma_client.create_and_route_notification(conn, "HOD2026001", "hod", f"Critical Risk: {row['name']}", f"{row['name']} has flagged CRITICAL risk status.", "RiskAlert")
            
    return {
        "student_id": row["student_id"],
        "name": row["name"],
        "email": row["email"],
        "attendance_current": row["attendance_current"],
        "attendance_velocity": row["attendance_velocity"],
        "grades_midterm": row["grades_midterm"],
        "grades_assignments": row["grades_assignments"],
        "grades_labs": row["grades_labs"],
        "project_completion_rate": row["project_completion_rate"],
        "predicted_end_attendance": pred["predicted_end_attendance"],
        "risk_level": pred["risk_level"],
        "academic_success_score": success_score,
        "device_fingerprint": row["device_fingerprint"],
        "fallback_used": pred.get("fallback_used", False)
    }

@app.get("/api/students")
def get_students():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM students")
    rows = cursor.fetchall()
    
    students = []
    for r in rows:
        students.append(get_predicted_student(r, conn))
    conn.close()
    return students

@app.get("/api/students/{student_id}")
def get_student(student_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM students WHERE student_id = ?", (student_id,))
    row = cursor.fetchone()
    
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found")
        
    s_data = get_predicted_student(row, conn)
    
    # Generate AI recommendations from Lemma Advisor Agent
    advisory = lemma_client.get_academic_advisory(
        student_id=s_data["student_id"],
        name=s_data["name"],
        attendance_current=s_data["attendance_current"],
        attendance_velocity=s_data["attendance_velocity"],
        grades_midterm=s_data["grades_midterm"],
        grades_assignments=s_data["grades_assignments"],
        grades_labs=s_data["grades_labs"],
        project_completion_rate=s_data["project_completion_rate"]
    )
    
    s_data["ai_advisory"] = advisory
    conn.close()
    return s_data

# Smart Attendance Geofenced Endpoints
@app.post("/api/attendance/mark")
def mark_attendance(req: AttendanceMarkSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Verify student exists
    cursor.execute("SELECT * FROM students WHERE student_id = ?", (req.student_id,))
    student_row = cursor.fetchone()
    if not student_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found.")
    student = dict(student_row)
    
    # 2. Check Device fingerprint matches
    if student["device_fingerprint"] and student["device_fingerprint"] != req.device_id:
        conn.close()
        raise HTTPException(status_code=403, detail="Device ID mismatch. Attendance must match logged-in fingerprint.")

    # 3. Calculate distance
    dist = calculate_distance(req.gps_lat, req.gps_lng, CAMPUS_LAT, CAMPUS_LNG)
    inside_campus = dist <= CAMPUS_RADIUS_METERS
    
    approved = 1
    status = req.status
    
    if not inside_campus:
        # Outside campus - only allowed for pre-approved remote classes/OD/Internships
        # Else must request approval
        if status in ["Internship", "OD", "Medical Leave", "Online Session"]:
            # Check if an OD exists for today
            cursor.execute("""
                SELECT * FROM od_requests 
                WHERE student_id = ? AND date = ? AND status = 'Approved'
            """, (req.student_id, req.date))
            od_exists = cursor.fetchone()
            if od_exists:
                approved = 1
            else:
                # Requires faculty approval for remote location
                approved = 0
        else:
            # Normal class marked outside campus is set as Absent or pending approval
            approved = 0
            
    # Check if attendance already marked for today
    cursor.execute("SELECT * FROM attendance WHERE student_id = ? AND date = ?", (req.student_id, req.date))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Attendance already logged for this date.")
        
    cursor.execute("""
        INSERT INTO attendance (student_id, date, status, gps_lat, gps_lng, device_id, timestamp, approved)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (req.student_id, req.date, status, req.gps_lat, req.gps_lng, req.device_id, req.timestamp, approved))
    conn.commit()
    
    # Recalculate attendance stats
    cursor.execute("SELECT COUNT(*) FROM attendance WHERE student_id = ?", (req.student_id,))
    total_slots = cursor.fetchone()[0]
    
    cursor.execute("""
        SELECT COUNT(*) FROM attendance 
        WHERE student_id = ? AND (status = 'Present' OR status = 'OD' OR status = 'Internship' OR status = 'Online Session' OR (status = 'Medical Leave' AND approved = 1))
    """, (req.student_id,))
    attended_slots = cursor.fetchone()[0]
    
    new_pct = round((attended_slots / total_slots) * 100.0, 2)
    
    # Calculate velocity: simple trend adjustment
    velocity = student["attendance_velocity"]
    if status in ["Present", "OD", "Internship", "Online Session"]:
        velocity = min(4.0, velocity + 0.5)
    else:
        velocity = max(-4.0, velocity - 0.5)
        
    # Predict risk metrics
    pred = predict_student_metrics(
        attendance_current=new_pct,
        attendance_velocity=velocity,
        grades_midterm=student["grades_midterm"],
        grades_assignments=student["grades_assignments"],
        project_completion_rate=student["project_completion_rate"]
    )
    
    success_score = calculate_success_score(new_pct, student["grades_midterm"], student["grades_assignments"])
    
    # Update Student table
    cursor.execute("""
        UPDATE students 
        SET attendance_current = ?, attendance_velocity = ?, success_score = ?, risk_level = ? 
        WHERE student_id = ?
    """, (new_pct, velocity, success_score, pred["risk_level"], req.student_id))
    conn.commit()
    
    # Trigger notifications based on risk transition (Yellow & Red alerts)
    if new_pct < 70.0:
        # Critical
        msg = f"CRITICAL: Your attendance dropped to {new_pct}%. Attend consecutive classes to restore eligibility."
        lemma_client.create_and_route_notification(conn, req.student_id, "student", "Defaulter Attendance Drop", msg, "RiskAlert")
        lemma_client.create_and_route_notification(conn, student["class_advisor_id"], "faculty", f"Critical Attendance: {student['name']}", f"{student['name']}'s attendance has dropped to {new_pct}%.", "RiskAlert")
        lemma_client.create_and_route_notification(conn, "HOD2026001", "hod", f"Critical Defaulter Flag: {student['name']}", f"{student['name']} is below 70% attendance ({new_pct}%).", "RiskAlert")
    elif new_pct < 80.0:
        # Warning
        msg = f"WARNING: Your attendance is {new_pct}%. Keep it above 75% to avoid blocklists."
        lemma_client.create_and_route_notification(conn, req.student_id, "student", "Attendance Warning Alert", msg, "RiskAlert")
        lemma_client.create_and_route_notification(conn, student["class_advisor_id"], "faculty", f"Attendance Warning: {student['name']}", f"{student['name']} is at {new_pct}% attendance.", "RiskAlert")
        
    conn.commit()
    conn.close()
    
    return {
        "message": "Attendance recorded.",
        "inside_campus": inside_campus,
        "approved": approved == 1,
        "new_percentage": new_pct,
        "risk_level": pred["risk_level"]
    }

@app.get("/api/attendance/history/{student_id}")
def get_attendance_history(student_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM attendance WHERE student_id = ? ORDER BY date DESC", (student_id,))
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.get("/api/attendance/pending-approvals")
def get_pending_attendance():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT a.*, s.name as student_name 
        FROM attendance a JOIN students s ON a.student_id = s.student_id 
        WHERE a.approved = 0 
        ORDER BY a.date DESC
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.post("/api/attendance/{att_id}/approve")
def approve_remote_attendance(att_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM attendance WHERE id = ?", (att_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Attendance record not found.")
        
    att = dict(row)
    cursor.execute("UPDATE attendance SET approved = 1 WHERE id = ?", (att_id,))
    conn.commit()
    
    # Recalculate student percentage
    student_id = att["student_id"]
    cursor.execute("SELECT COUNT(*) FROM attendance WHERE student_id = ?", (student_id,))
    total_slots = cursor.fetchone()[0]
    
    cursor.execute("""
        SELECT COUNT(*) FROM attendance 
        WHERE student_id = ? AND (status = 'Present' OR status = 'OD' OR status = 'Internship' OR status = 'Online Session' OR (status = 'Medical Leave' AND approved = 1))
    """, (student_id,))
    attended_slots = cursor.fetchone()[0]
    
    new_pct = round((attended_slots / total_slots) * 100.0, 2)
    cursor.execute("UPDATE students SET attendance_current = ? WHERE student_id = ?", (new_pct, student_id))
    conn.commit()
    
    conn.close()
    return {"message": "Attendance request approved."}

# OD Automations Endpoints
@app.post("/api/od-request")
def apply_od_request(req: ODRequestSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Get student info
    cursor.execute("SELECT * FROM students WHERE student_id = ?", (req.student_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found.")
    student = dict(row)
    
    # Check if duplicate OD exists for that date
    cursor.execute("SELECT * FROM od_requests WHERE student_id = ? AND date = ?", (req.student_id, req.date))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="OD request already submitted for this date.")
        
    # Evaluate with Lemma Agent
    eval_result = lemma_client.evaluate_od_with_agent(
        student_id=student["student_id"],
        name=student["name"],
        activity=req.activity,
        current_attendance=student["attendance_current"]
    )
    
    status = "Approved" if eval_result["decision"] == "AUTO_APPROVED" else "Pending Advisor"
    current_step = "HOD" if status == "Approved" else "Class Advisor"
    
    if eval_result["decision"] == "REJECTED_INVALID_PROOF":
        status = "Rejected"
        current_step = "Completed"
        
    cursor.execute("""
        INSERT INTO od_requests (student_id, student_name, activity, doc_name, current_attendance, status, decision, reason, date, current_step)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        req.student_id, student["name"], req.activity, req.doc_name, student["attendance_current"],
        status, eval_result["decision"], eval_result["reason"], req.date, current_step
    ))
    
    od_id = cursor.lastrowid
    conn.commit()
    
    # Notify Student and Advisor
    lemma_client.create_and_route_notification(
        conn, req.student_id, "student", "OD Request Filed", 
        f"Your OD request for '{req.activity}' is {status}. Lemma verdict: {eval_result['reason']}", 
        "ODStatus"
    )
    
    if status == "Approved":
        # Auto-update attendance
        cursor.execute("""
            INSERT INTO attendance (student_id, date, status, gps_lat, gps_lng, device_id, timestamp, approved)
            VALUES (?, ?, 'OD', 0.0, 0.0, 'SYSTEM_AGENT', datetime('now'), 1)
        """, (req.student_id, req.date))
        conn.commit()
        
        # Recalculate percentage
        cursor.execute("SELECT COUNT(*) FROM attendance WHERE student_id = ?", (req.student_id,))
        total_slots = cursor.fetchone()[0]
        
        cursor.execute("""
            SELECT COUNT(*) FROM attendance 
            WHERE student_id = ? AND (status = 'Present' OR status = 'OD' OR status = 'Internship' OR status = 'Online Session' OR (status = 'Medical Leave' AND approved = 1))
        """, (req.student_id,))
        attended_slots = cursor.fetchone()[0]
        
        new_pct = round((attended_slots / total_slots) * 100.0, 2)
        cursor.execute("UPDATE students SET attendance_current = ? WHERE student_id = ?", (new_pct, req.student_id))
        conn.commit()
    else:
        lemma_client.create_and_route_notification(
            conn, student["class_advisor_id"], "faculty", "New OD Approval Routing", 
            f"{student['name']} requested OD for '{req.activity}'. Requires Class Advisor review.", 
            "ODStatus"
        )
        
    conn.close()
    return {"message": "OD Request submitted.", "status": status, "id": od_id}

@app.get("/api/od-requests")
def get_od_requests():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM od_requests ORDER BY id DESC")
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.post("/api/od-requests/{od_id}/approve")
def approve_od_request(od_id: int, req: ApproveODSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM od_requests WHERE id = ?", (od_id,))
    od_row = cursor.fetchone()
    if not od_row:
        conn.close()
        raise HTTPException(status_code=404, detail="OD request not found")
    od = dict(od_row)
    
    if req.decision == "Rejected":
        cursor.execute("UPDATE od_requests SET status = 'Rejected', current_step = 'Completed', reason = 'Manually rejected by Faculty/HOD.' WHERE id = ?", (od_id,))
        conn.commit()
        lemma_client.create_and_route_notification(conn, od["student_id"], "student", "OD Request Rejected", f"Your OD for '{od['activity']}' on {od['date']} has been rejected.", "ODStatus")
        conn.close()
        return {"message": "OD Request rejected."}
        
    # Moving along steps: Class Advisor -> Faculty -> HOD -> Approved
    next_step = ""
    next_status = ""
    
    if od["current_step"] == "Class Advisor":
        next_step = "Faculty"
        next_status = "Pending Faculty"
        # Notify Subject Teacher
        lemma_client.create_and_route_notification(conn, "FAC2026001", "faculty", "OD Pending Faculty Approval", f"Review OD for {od['student_name']} - '{od['activity']}'", "ODStatus")
    elif od["current_step"] == "Faculty":
        next_step = "HOD"
        next_status = "Pending HOD"
        # Notify HOD
        lemma_client.create_and_route_notification(conn, "HOD2026001", "hod", "OD Pending HOD Approval", f"Review OD for {od['student_name']} - '{od['activity']}'", "ODStatus")
    elif od["current_step"] == "HOD":
        next_step = "Completed"
        next_status = "Approved"
        # Automatically update Attendance!
        cursor.execute("SELECT * FROM attendance WHERE student_id = ? AND date = ?", (od["student_id"], od["date"]))
        exists = cursor.fetchone()
        if not exists:
            cursor.execute("""
                INSERT INTO attendance (student_id, date, status, gps_lat, gps_lng, device_id, timestamp, approved)
                VALUES (?, ?, 'OD', 0.0, 0.0, 'SYSTEM_AGENT', datetime('now'), 1)
            """, (od["student_id"], od["date"]))
        else:
            cursor.execute("UPDATE attendance SET status = 'OD', approved = 1 WHERE student_id = ? AND date = ?", (od["student_id"], od["date"]))
        conn.commit()
        
        # Recalculate percentage
        cursor.execute("SELECT COUNT(*) FROM attendance WHERE student_id = ?", (od["student_id"],))
        total_slots = cursor.fetchone()[0]
        
        cursor.execute("""
            SELECT COUNT(*) FROM attendance 
            WHERE student_id = ? AND (status = 'Present' OR status = 'OD' OR status = 'Internship' OR status = 'Online Session' OR (status = 'Medical Leave' AND approved = 1))
        """, (od["student_id"],))
        attended_slots = cursor.fetchone()[0]
        
        new_pct = round((attended_slots / total_slots) * 100.0, 2)
        cursor.execute("UPDATE students SET attendance_current = ? WHERE student_id = ?", (new_pct, od["student_id"]))
        conn.commit()
        
        lemma_client.create_and_route_notification(conn, od["student_id"], "student", "OD Request Approved", f"Your OD request for '{od['activity']}' is fully approved. Attendance updated.", "ODStatus")
        
    cursor.execute("""
        UPDATE od_requests 
        SET status = ?, current_step = ?, reason = ? 
        WHERE id = ?
    """, (next_status, next_step, f"Approved at step: {od['current_step']}.", od_id))
    conn.commit()
    conn.close()
    
    return {"message": "OD approval advanced.", "next_status": next_status, "next_step": next_step}

# Project Management Endpoints
@app.post("/api/projects/upload")
def upload_project(req: ProjectUploadSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Check if student project exists
    cursor.execute("SELECT * FROM projects WHERE student_id = ?", (req.student_id,))
    exists = cursor.fetchone()
    
    if exists:
        cursor.execute("""
            UPDATE projects 
            SET title = ?, ppt_name = ?, report_name = ?, code_repo = ?, completion_rate = ?, last_updated = datetime('now')
            WHERE student_id = ?
        """, (req.title, req.ppt_name, req.report_name, req.code_repo, req.completion_rate, req.student_id))
    else:
        cursor.execute("""
            INSERT INTO projects (student_id, title, ppt_name, report_name, code_repo, completion_rate, faculty_comments, grade, last_updated)
            VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, datetime('now'))
        """, (req.student_id, req.title, req.ppt_name, req.report_name, req.code_repo, req.completion_rate))
        
    conn.commit()
    
    # Notify Advisor
    cursor.execute("SELECT name FROM students WHERE student_id = ?", (req.student_id,))
    st_name = cursor.fetchone()["name"]
    lemma_client.create_and_route_notification(conn, "FAC2026001", "faculty", "Project Artifact Uploaded", f"Student {st_name} updated Capstone artifacts for: '{req.title}'", "General")
    
    conn.close()
    return {"message": "Project materials synced."}

@app.get("/api/projects")
def get_projects():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT p.*, s.name as student_name 
        FROM projects p JOIN students s ON p.student_id = s.student_id
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.post("/api/projects/{proj_id}/review")
def review_project(proj_id: int, req: ProjectReviewSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM projects WHERE id = ?", (proj_id,))
    proj_row = cursor.fetchone()
    if not proj_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Project not found.")
    proj = dict(proj_row)
    
    cursor.execute("""
        UPDATE projects 
        SET completion_rate = ?, faculty_comments = ?, grade = ?, last_updated = datetime('now')
        WHERE id = ?
    """, (req.completion_rate, req.comments, req.grade, proj_id))
    conn.commit()
    
    # Update completion rate in students table too
    cursor.execute("UPDATE students SET project_completion_rate = ? WHERE student_id = ?", (req.completion_rate, proj["student_id"]))
    conn.commit()
    
    # Notify Student
    lemma_client.create_and_route_notification(conn, proj["student_id"], "student", "Project Reviewed", f"Your capstone project review update: Grade {req.grade or 'N/A'}, Completion {req.completion_rate}%", "General")
    
    conn.close()
    return {"message": "Project evaluation updated."}

@app.get("/api/projects/analytics")
def get_project_analytics():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM projects")
    projects = [dict(p) for p in cursor.fetchall()]
    conn.close()
    
    total = len(projects)
    completed = len([p for p in projects if p["completion_rate"] >= 100.0])
    pending = len([p for p in projects if p["completion_rate"] < 100.0])
    # Delayed: completion < 60%
    delayed = len([p for p in projects if p["completion_rate"] < 60.0])
    
    return {
        "total_projects": total,
        "completed": completed,
        "pending": pending,
        "delayed": delayed,
        "projects_list": projects
    }

# Marks & Analytics Endpoints
@app.get("/api/marks/{student_id}")
def get_student_marks(student_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM marks WHERE student_id = ?", (student_id,))
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.post("/api/marks/update")
def update_marks(req: MarksUpdateSchema):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Verify student
    cursor.execute("SELECT * FROM students WHERE student_id = ?", (req.student_id,))
    st_row = cursor.fetchone()
    if not st_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Student not found.")
    student = dict(st_row)
    
    # Calculate total
    total = (req.test * 0.5) + (req.assignment * 0.25) + (req.lab * 0.25)
    
    # Check if subject marks exist
    cursor.execute("SELECT * FROM marks WHERE student_id = ? AND subject = ?", (req.student_id, req.subject))
    exists = cursor.fetchone()
    
    if exists:
        cursor.execute("""
            UPDATE marks 
            SET test = ?, assignment = ?, lab = ?, total = ?
            WHERE student_id = ? AND subject = ?
        """, (req.test, req.assignment, req.lab, total, req.student_id, req.subject))
    else:
        cursor.execute("""
            INSERT INTO marks (student_id, subject, test, assignment, lab, total)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (req.student_id, req.subject, req.test, req.assignment, req.lab, total))
    conn.commit()
    
    # Update Rank
    cursor.execute("SELECT student_id, sum(total) as net_total FROM marks GROUP BY student_id ORDER BY net_total DESC")
    ranks = cursor.fetchall()
    for rank_idx, r in enumerate(ranks, 1):
        cursor.execute("UPDATE marks SET rank = ? WHERE student_id = ?", (rank_idx, r["student_id"]))
    conn.commit()
    
    # Recalculate Student averages
    cursor.execute("SELECT AVG(test)*2 as mid, AVG(assignment)*5 as assign, AVG(lab)*3.33 as lab FROM marks WHERE student_id = ?", (req.student_id,))
    avgs = cursor.fetchone()
    
    # Update midterm/assignments averages in students table
    cursor.execute("""
        UPDATE students 
        SET grades_midterm = ?, grades_assignments = ?, grades_labs = ?
        WHERE student_id = ?
    """, (round(avgs["mid"], 1), round(avgs["assign"], 1), round(avgs["lab"], 1), req.student_id))
    conn.commit()
    
    # Fetch updated student profile to compute Risk and Success Score
    cursor.execute("SELECT * FROM students WHERE student_id = ?", (req.student_id,))
    updated_student = dict(cursor.fetchone())
    
    # Predict risk metrics
    pred = predict_student_metrics(
        attendance_current=updated_student["attendance_current"],
        attendance_velocity=updated_student["attendance_velocity"],
        grades_midterm=updated_student["grades_midterm"],
        grades_assignments=updated_student["grades_assignments"],
        project_completion_rate=updated_student["project_completion_rate"]
    )
    
    success_score = calculate_success_score(
        updated_student["attendance_current"],
        updated_student["grades_midterm"],
        updated_student["grades_assignments"]
    )
    
    cursor.execute("UPDATE students SET risk_level = ?, success_score = ? WHERE student_id = ?", (pred["risk_level"], success_score, req.student_id))
    conn.commit()
    
    # Trigger notifications & Lemma Alerts
    alert_info = lemma_client.run_risk_alert_agent(
        student_id=req.student_id,
        name=updated_student["name"],
        risk_level=pred["risk_level"],
        success_score=success_score
    )
    
    if pred["risk_level"] in ["High", "Medium"]:
        lemma_client.create_and_route_notification(
            conn, req.student_id, "student", "Risk Watchlist Triggered", 
            f"AI evaluation flagged your academic risk level as {pred['risk_level']}. Success Score: {success_score}.", 
            "RiskAlert"
        )
        lemma_client.create_and_route_notification(
            conn, student["class_advisor_id"], "faculty", f"Risk Warning: {updated_student['name']}", 
            f"Student is at {pred['risk_level']} risk with score {success_score}.", 
            "RiskAlert"
        )
        
    conn.close()
    return {
        "message": "Marks logged.",
        "success_score": success_score,
        "risk_level": pred["risk_level"],
        "alert_routing": alert_info
    }

@app.get("/api/marks-analytics/department")
def get_marks_analytics():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT s.student_id, s.name, sum(m.total) as total_internal, s.success_score FROM students s JOIN marks m ON s.student_id = m.student_id GROUP BY s.student_id ORDER BY total_internal DESC")
    rank_list = [dict(r) for r in cursor.fetchall()]
    
    if not rank_list:
        conn.close()
        return {"rank_list": [], "pass_percentage": 0, "weak_students_count": 0}
        
    total_students = len(rank_list)
    # Passed = total internal >= 150 (out of 3 subjects * 100 max = 300, 50% average is 150)
    passed_students = len([s for s in rank_list if s["total_internal"] >= 150.0])
    pass_pct = round((passed_students / total_students) * 100.0, 2)
    
    cursor.execute("SELECT COUNT(*) FROM students WHERE success_score < 60.0")
    weak_count = cursor.fetchone()[0]
    
    conn.close()
    return {
        "rank_list": rank_list,
        "pass_percentage": pass_pct,
        "weak_students_count": weak_count
    }

# Department-wide Analytics
@app.get("/api/analytics/department")
def get_department_analytics():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM students")
    rows = cursor.fetchall()
    conn.close()
    
    if not rows:
        return {
            "total_students": 0,
            "risk_distribution": {"High": 0, "Medium": 0, "Low": 0},
            "average_attendance": 0,
            "average_success_score": 0,
            "project_delays_count": 0,
            "learning_gaps": []
        }
        
    students = []
    for r in rows:
        pred = predict_student_metrics(
            attendance_current=r["attendance_current"],
            attendance_velocity=r["attendance_velocity"],
            grades_midterm=r["grades_midterm"],
            grades_assignments=r["grades_assignments"],
            project_completion_rate=r["project_completion_rate"]
        )
        students.append({
            "risk_level": pred["risk_level"],
            "attendance_current": r["attendance_current"],
            "success_score": r["success_score"],
            "project_completion_rate": r["project_completion_rate"],
            "grades_midterm": r["grades_midterm"],
            "grades_assignments": r["grades_assignments"]
        })
        
    df = pd.DataFrame(students)
    
    risk_counts = df["risk_level"].value_counts().to_dict()
    avg_attendance = float(df["attendance_current"].mean())
    avg_success_score = float(df["success_score"].mean())
    
    avg_midterm = float(df["grades_midterm"].mean())
    avg_assignments = float(df["grades_assignments"].mean())
    
    learning_gaps = []
    if avg_midterm < 70.0:
        learning_gaps.append({"subject": "Midterm Concept Application", "average_score": round(avg_midterm, 1), "severity": "Medium"})
    if avg_assignments < 72.0:
        learning_gaps.append({"subject": "Practical Lab Assignments", "average_score": round(avg_assignments, 1), "severity": "Low"})
        
    project_delays = int(df[df["project_completion_rate"] < 60.0].shape[0])
    
    return {
        "total_students": len(students),
        "risk_distribution": {
            "High": risk_counts.get("High", 0),
            "Medium": risk_counts.get("Medium", 0),
            "Low": risk_counts.get("Low", 0),
        },
        "average_attendance": round(avg_attendance, 2),
        "average_success_score": round(avg_success_score, 2),
        "project_delays_count": project_delays,
        "learning_gaps": learning_gaps
    }

# Notifications Endpoints
@app.get("/api/notifications/{user_id}")
def get_user_notifications(user_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC", (user_id,))
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

@app.post("/api/notifications/{n_id}/read")
def read_notification(n_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE notifications SET read_status = 1 WHERE id = ?", (n_id,))
    conn.commit()
    conn.close()
    return {"message": "Notification read status synced."}

# Reports Endpoints
@app.post("/api/reports/generate")
def create_department_report(req: GenerateReportSchema):
    conn = get_db_connection()
    report_data = lemma_client.generate_hod_report(conn, req.report_type, req.generated_by)
    conn.close()
    return report_data

@app.get("/api/reports")
def get_all_reports():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM reports ORDER BY id DESC")
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows
