import os
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.model_selection import train_test_split
import joblib

MODEL_DIR = os.path.dirname(__file__)
CLASSIFIER_PATH = os.path.join(MODEL_DIR, "risk_classifier.joblib")
REGRESSOR_PATH = os.path.join(MODEL_DIR, "attendance_regressor.joblib")
CSV_PATH = os.path.join(MODEL_DIR, "student_academic_records.csv")

def train_models():
    if not os.path.exists(CSV_PATH):
        print("Dataset not found. Generating first...")
        from app.ml.data_generator import generate_student_data
        generate_student_data(CSV_PATH)
        
    df = pd.read_csv(CSV_PATH)
    
    # 1. Train Risk Level Classifier
    # Features: attendance_current, attendance_velocity, grades_midterm, grades_assignments, project_completion_rate
    X_cls = df[["attendance_current", "attendance_velocity", "grades_midterm", "grades_assignments", "project_completion_rate"]]
    y_cls = df["risk_level"]
    
    X_train_cls, X_test_cls, y_train_cls, y_test_cls = train_test_split(X_cls, y_cls, test_size=0.2, random_state=42)
    
    clf = RandomForestClassifier(n_estimators=50, random_state=42)
    clf.fit(X_train_cls, y_train_cls)
    
    # Evaluate
    score_cls = clf.score(X_test_cls, y_test_cls)
    print(f"Risk Classifier Accuracy: {score_cls:.2%}")
    joblib.dump(clf, CLASSIFIER_PATH)
    
    # 2. Train Attendance Regressor
    # Features: attendance_current, attendance_velocity
    X_reg = df[["attendance_current", "attendance_velocity"]]
    y_reg = df["predicted_end_attendance"]
    
    X_train_reg, X_test_reg, y_train_reg, y_test_reg = train_test_split(X_reg, y_reg, test_size=0.2, random_state=42)
    
    reg = RandomForestRegressor(n_estimators=50, random_state=42)
    reg.fit(X_train_reg, y_train_reg)
    
    # Evaluate
    score_reg = reg.score(X_test_reg, y_test_reg)
    print(f"Attendance Regressor R^2 Score: {score_reg:.2f}")
    joblib.dump(reg, REGRESSOR_PATH)
    
    print("Models trained and saved successfully.")

def predict_student_metrics(attendance_current, attendance_velocity, grades_midterm, grades_assignments, project_completion_rate):
    # Safe rule-based fallback if model files do not exist
    if not os.path.exists(CLASSIFIER_PATH) or not os.path.exists(REGRESSOR_PATH):
        # Deterministic fallback
        proj_attendance = max(0.0, min(100.0, attendance_current + (attendance_velocity * 4.0)))
        avg_grade = (grades_midterm + grades_assignments) / 2.0
        
        if proj_attendance < 75.0 or avg_grade < 55.0 or project_completion_rate < 40.0:
            risk = "High"
        elif proj_attendance < 80.0 or avg_grade < 70.0 or project_completion_rate < 60.0:
            risk = "Medium"
        else:
            risk = "Low"
            
        return {
            "predicted_end_attendance": round(proj_attendance, 2),
            "risk_level": risk,
            "fallback_used": True
        }
        
    try:
        clf = joblib.load(CLASSIFIER_PATH)
        reg = joblib.load(REGRESSOR_PATH)
        
        # Wrap in DataFrames with column names to prevent UserWarnings from scikit-learn
        X_cls = pd.DataFrame([[attendance_current, attendance_velocity, grades_midterm, grades_assignments, project_completion_rate]], 
                             columns=["attendance_current", "attendance_velocity", "grades_midterm", "grades_assignments", "project_completion_rate"])
        X_reg = pd.DataFrame([[attendance_current, attendance_velocity]], 
                             columns=["attendance_current", "attendance_velocity"])
        
        risk_level = clf.predict(X_cls)[0]
        predicted_attendance = reg.predict(X_reg)[0]
        
        return {
            "predicted_end_attendance": round(float(predicted_attendance), 2),
            "risk_level": risk_level,
            "fallback_used": False
        }
    except Exception as e:
        print(f"Error executing predictions: {e}. Using fallback...")
        proj_attendance = max(0.0, min(100.0, attendance_current + (attendance_velocity * 4.0)))
        return {
            "predicted_end_attendance": round(proj_attendance, 2),
            "risk_level": "High" if proj_attendance < 75 else "Medium" if proj_attendance < 80 else "Low",
            "fallback_used": True
        }

if __name__ == "__main__":
    train_models()
