import csv
import random
import os

FIRST_NAMES = ["Aarav", "Aditi", "Arjun", "Ananya", "Bhavya", "Dev", "Diya", "Ishaan", "Kavya", "Kabir", "Meera", "Nikhil", "Neha", "Pranav", "Pooja", "Rahul", "Riya", "Rohan", "Sanjana", "Siddharth"]
LAST_NAMES = ["Sharma", "Verma", "Gupta", "Iyer", "Nair", "Patel", "Reddy", "Joshi", "Rao", "Kumar", "Singh", "Choudhury", "Mehta", "Sen", "Das", "Mishra", "Pandey", "Bose", "Pillai", "Deshmukh"]

def generate_student_data(output_path, num_students=200):
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    headers = [
        "student_id", "name", "attendance_current", "attendance_velocity", 
        "grades_midterm", "grades_assignments", "project_completion_rate", 
        "predicted_end_attendance", "risk_level"
    ]
    
    random.seed(42)
    students = []
    
    for i in range(1, num_students + 1):
        student_id = f"DEP2026{i:03d}"
        name = f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}"
        
        # Core features
        attendance_current = round(random.uniform(50.0, 100.0), 2)
        attendance_velocity = round(random.uniform(-4.0, 4.0), 2)
        grades_midterm = round(random.uniform(40.0, 100.0), 2)
        grades_assignments = round(random.uniform(45.0, 100.0), 2)
        project_completion_rate = round(random.uniform(10.0, 100.0), 2)
        
        # Correlated outcome: predicted end attendance
        # Final attendance is projected based on velocity (over remaining weeks, say 5 weeks)
        noise = random.uniform(-3.0, 3.0)
        predicted_end_attendance = attendance_current + (attendance_velocity * 4.0) + noise
        predicted_end_attendance = max(0.0, min(100.0, round(predicted_end_attendance, 2)))
        
        # Correlated outcome: risk level classification
        # Criteria: failing grades or attendance below 75%
        avg_grade = (grades_midterm + grades_assignments) / 2.0
        
        if predicted_end_attendance < 75.0 or avg_grade < 55.0 or project_completion_rate < 40.0:
            risk_level = "High"
        elif predicted_end_attendance < 80.0 or avg_grade < 70.0 or project_completion_rate < 60.0:
            risk_level = "Medium"
        else:
            risk_level = "Low"
            
        students.append({
            "student_id": student_id,
            "name": name,
            "attendance_current": attendance_current,
            "attendance_velocity": attendance_velocity,
            "grades_midterm": grades_midterm,
            "grades_assignments": grades_assignments,
            "project_completion_rate": project_completion_rate,
            "predicted_end_attendance": predicted_end_attendance,
            "risk_level": risk_level
        })
        
    with open(output_path, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=headers)
        writer.writeheader()
        writer.writerows(students)
        
    print(f"Successfully generated {num_students} student records at {output_path}")

if __name__ == "__main__":
    csv_path = os.path.join(os.path.dirname(__file__), "student_academic_records.csv")
    generate_student_data(csv_path)
