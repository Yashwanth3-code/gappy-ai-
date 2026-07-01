import React, { useState, useEffect } from 'react';

export default function StudentView({ studentId, deviceFingerprint, apiBase }) {
  const [student, setStudent] = useState(null);
  const [odRequests, setOdRequests] = useState([]);
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [marksList, setMarksList] = useState([]);
  
  // OD Submission form
  const [activity, setActivity] = useState('');
  const [docName, setDocName] = useState('');
  const [odDate, setOdDate] = useState(new Date().toISOString().split('T')[0]);
  const [submittingOD, setSubmittingOD] = useState(false);

  // Attendance logging form
  const [gpsLocation, setGpsLocation] = useState('inside'); // 'inside', 'outside'
  const [attendanceStatus, setAttendanceStatus] = useState('Present'); // 'Present', 'Online Session', 'Internship', 'Medical Leave', 'OD'
  const [markingAttendance, setMarkingAttendance] = useState(false);

  // Project upload form
  const [projectTitle, setProjectTitle] = useState('');
  const [projectPpt, setProjectPpt] = useState('');
  const [projectReport, setProjectReport] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [projectProgress, setProjectProgress] = useState(0);
  const [savingProject, setSavingProject] = useState(false);
  const [projectDetail, setProjectDetail] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDashboardData();
  }, [studentId]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { 'Authorization': `Bearer ${token}` };

      // 1. Fetch student profile
      const profileRes = await fetch(`${apiBase}/students/${studentId}`, { headers });
      if (!profileRes.ok) throw new Error('Failed to load student profile.');
      const profileData = await profileRes.json();
      setStudent(profileData);

      // 2. Fetch OD requests
      const odRes = await fetch(`${apiBase}/od-requests`, { headers });
      if (odRes.ok) {
        const odData = await odRes.json();
        setOdRequests(odData.filter(r => r.student_id === studentId));
      }

      // 3. Fetch Attendance log
      const attRes = await fetch(`${apiBase}/attendance/history/${studentId}`, { headers });
      if (attRes.ok) {
        const attData = await attRes.json();
        setAttendanceHistory(attData);
      }

      // 4. Fetch Marks
      const marksRes = await fetch(`${apiBase}/marks/${studentId}`, { headers });
      if (marksRes.ok) {
        const marksData = await marksRes.json();
        setMarksList(marksData);
      }

      // 5. Fetch Projects
      const projRes = await fetch(`${apiBase}/projects`, { headers });
      if (projRes.ok) {
        const projs = await projRes.json();
        const p = projs.find(pr => pr.student_id === studentId);
        if (p) {
          setProjectDetail(p);
          setProjectTitle(p.title);
          setProjectPpt(p.ppt_name || '');
          setProjectReport(p.report_name || '');
          setProjectCode(p.code_repo || '');
          setProjectProgress(p.completion_rate);
        }
      }
      
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleMarkAttendance = async () => {
    setMarkingAttendance(true);
    try {
      const lat = gpsLocation === 'inside' ? 12.9716 : 12.9000;
      const lng = gpsLocation === 'inside' ? 77.5946 : 77.5000;
      const dateStr = new Date().toISOString().split('T')[0];
      const timeStr = new Date().toLocaleTimeString();

      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/attendance/mark`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          student_id: studentId,
          status: attendanceStatus,
          gps_lat: lat,
          gps_lng: lng,
          device_id: deviceFingerprint,
          date: dateStr,
          timestamp: `${dateStr} ${timeStr}`
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to record attendance.');
      }

      const data = await res.json();
      alert(
        `[Attendance Logged Successfully]\n` +
        `Campus Geolocation Match: ${data.inside_campus ? 'Inside Boundary' : 'Remote location'}\n` +
        `Entry Status: ${data.approved ? 'Verified' : 'Submitted for Mentoring Review'}\n` +
        `Updated Attendance Rate: ${data.new_percentage}%\n` +
        `Advisory Standing: ${data.risk_level === 'High' ? 'Guidance Suggested' : 'Excellent Standing'}`
      );
      fetchDashboardData();
    } catch (err) {
      alert(err.message);
    } finally {
      setMarkingAttendance(false);
    }
  };

  const handleSubmitOD = async (e) => {
    e.preventDefault();
    if (!activity || !docName || !odDate) return;
    setSubmittingOD(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/od-request`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          student_id: studentId,
          activity,
          doc_name: docName,
          date: odDate
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to file OD.');
      }

      const data = await res.json();
      alert(`OD Request filed successfully. Current Status: ${data.status}`);
      setActivity('');
      setDocName('');
      fetchDashboardData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmittingOD(false);
    }
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    if (!projectTitle) return;
    setSavingProject(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/projects/upload`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          student_id: studentId,
          title: projectTitle,
          ppt_name: projectPpt,
          report_name: projectReport,
          code_repo: projectCode,
          completion_rate: parseFloat(projectProgress)
        })
      });

      if (!res.ok) throw new Error('Failed to save project records.');
      alert('Capstone progress records saved.');
      fetchDashboardData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingProject(false);
    }
  };

  if (loading || !student) return <div className="text-center p-8">Loading Student Workspace...</div>;
  if (error) return <div className="text-center p-8 text-danger">Error: {error}</div>;

  const attendanceZone = student.attendance_current >= 80 ? 'Green' : student.attendance_current >= 70 ? 'Yellow' : 'Red';
  const getRiskBadgeClass = (risk) => risk === 'High' ? 'badge-high' : risk === 'Medium' ? 'badge-medium' : 'badge-low';
  const getAttendanceZoneColor = (zone) => zone === 'Green' ? 'var(--success-color)' : zone === 'Yellow' ? 'var(--warning-color)' : 'var(--danger-color)';

  const priorityLabel = student.risk_level === 'High' 
    ? 'Mentoring Support Recommended' 
    : student.risk_level === 'Medium' 
      ? 'Advisory Attention Suggested' 
      : 'Excellent Academic Standing';

  return (
    <div>
      <div className="content-header">
        <div className="header-title">
          <h1>Welcome back, {student.name}</h1>
          <p>Student Portal | DeptFlow Academic Mentoring System</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <div className={`badge ${getRiskBadgeClass(student.risk_level)}`} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
            Academic Standing: {priorityLabel}
          </div>
          <div className="badge" style={{ 
            backgroundColor: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', 
            fontSize: '0.75rem', color: 'var(--text-secondary)'
          }}>
            Secure Device Logged In
          </div>
        </div>
      </div>

      {/* Aggregate Stats */}
      <div className="stats-grid">
        <div className="glass-panel stat-card">
          <div className="stat-header">Engagement Index</div>
          <div className="stat-value text-info">{student.academic_success_score}/100</div>
          <div className="stat-desc">Overall review of assessments, attendance & practicals</div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-header">Current Attendance</div>
          <div className="stat-value" style={{ color: getAttendanceZoneColor(attendanceZone) }}>
            {student.attendance_current}%
          </div>
          <div className="stat-desc">
            Status: <strong style={{ color: getAttendanceZoneColor(attendanceZone) }}>{attendanceZone === 'Green' ? 'Excellent' : attendanceZone === 'Yellow' ? 'Needs Attention' : 'Below Target'}</strong> (Min Target: 75%)
          </div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-header">Estimated Term Attendance</div>
          <div className="stat-value" style={{ 
            color: student.predicted_end_attendance >= 80 ? 'var(--success-color)' : 
                   student.predicted_end_attendance >= 75 ? 'var(--warning-color)' : 'var(--danger-color)'
          }}>
            {student.predicted_end_attendance}%
          </div>
          <div className="stat-desc">Estimated attendance based on recent course participation</div>
          <div className="progress-container">
            <div 
              className="progress-bar" 
              style={{ 
                width: `${student.predicted_end_attendance}%`, 
                backgroundColor: student.predicted_end_attendance >= 80 ? 'var(--success-color)' : 
                                 student.predicted_end_attendance >= 75 ? 'var(--warning-color)' : 'var(--danger-color)'
              }}
            />
          </div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-header">Term Rank Position</div>
          <div className="stat-value text-success">#{marksList[0]?.rank || 'N/A'}</div>
          <div className="stat-desc">Academic ranking in subject cohorts</div>
        </div>
      </div>

      {/* Guidance Advisory Note */}
      {student.ai_advisory?.attendance_warning && (
        <div className="glass-panel" style={{ 
          padding: '1.5rem', marginBottom: '2.5rem', 
          borderLeft: `5px solid ${getAttendanceZoneColor(attendanceZone)}`,
          background: 'rgba(255, 255, 255, 0.01)'
        }}>
          <h3 className="text-warning" style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem', color: getAttendanceZoneColor(attendanceZone) }}>
            📚 Attendance Advisory Note
          </h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
            {student.ai_advisory.attendance_warning.replace("consecutive classes to return to safe status", "consecutive sessions to restore recommended standing")}
          </p>
        </div>
      )}

      {/* Main Grid */}
      <div className="content-grid">
        {/* Left Column: Attendance, Projects, OD Forms */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* Geofenced Attendance Marker */}
          <div className="glass-panel table-card" style={{ padding: '2rem' }}>
            <h2 className="card-title">Record Daily Attendance</h2>
            
            <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
              <div className="form-group" style={{ flex: 1, minWidth: '160px', marginBottom: 0 }}>
                <label>GPS Location Boundary</label>
                <select value={gpsLocation} onChange={(e) => setGpsLocation(e.target.value)}>
                  <option value="inside">Inside Campus Boundary (Classrooms)</option>
                  <option value="outside">Outside Campus Boundary (Remote location)</option>
                </select>
              </div>

              <div className="form-group" style={{ flex: 1, minWidth: '160px', marginBottom: 0 }}>
                <label>Attendance Type / Session category</label>
                <select value={attendanceStatus} onChange={(e) => setAttendanceStatus(e.target.value)}>
                  <option value="Present">Present (Regular class)</option>
                  <option value="Online Session">Online Session</option>
                  <option value="Internship">Internship</option>
                  <option value="Medical Leave">Medical Leave</option>
                  <option value="OD">On-Duty (OD)</option>
                </select>
              </div>
            </div>

            <button 
              type="button" 
              className="btn btn-primary" 
              onClick={handleMarkAttendance} 
              disabled={markingAttendance}
              style={{ width: '100%' }}
            >
              {markingAttendance ? 'Verifying coordinates...' : 'Submit Attendance Entry'}
            </button>

            {/* Attendance logs history */}
            <h3 style={{ fontSize: '1rem', marginTop: '2rem', marginBottom: '1rem', fontWeight: 600 }}>Your Attendance Log</h3>
            <div className="table-wrapper">
              <table style={{ minWidth: '400px' }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                    <th>GPS Log</th>
                    <th>Device Checked</th>
                    <th>Verification</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceHistory.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center" style={{ color: 'var(--text-muted)' }}>No logs recorded.</td>
                    </tr>
                  ) : (
                    attendanceHistory.map(h => (
                      <tr key={h.id}>
                        <td>{h.date}</td>
                        <td><strong>{h.status}</strong></td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {h.gps_lat ? `${h.gps_lat.toFixed(4)}, ${h.gps_lng.toFixed(4)}` : '0.0000, 0.0000'}
                        </td>
                        <td><code style={{ fontSize: '0.75rem' }}>{h.device_id || 'N/A'}</code></td>
                        <td>
                          <span className={`badge ${h.approved === 1 ? 'badge-approved' : 'badge-pending'}`}>
                            {h.approved === 1 ? 'Verified' : 'Pending Mentor Review'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Capstone Project Portfolio */}
          <div className="glass-panel table-card" style={{ padding: '2rem' }}>
            <h2 className="card-title">Capstone Project Portfolio</h2>
            <form onSubmit={handleSaveProject}>
              <div className="form-group">
                <label>Project Title</label>
                <input 
                  type="text" 
                  placeholder="e.g., IoT Smart Irrigation Node"
                  value={projectTitle} 
                  onChange={(e) => setProjectTitle(e.target.value)} 
                  required 
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Proposal Slides (PPT filename)</label>
                  <input 
                    type="text" 
                    placeholder="proposal_presentation.pptx"
                    value={projectPpt} 
                    onChange={(e) => setProjectPpt(e.target.value)} 
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Project Report (PDF filename)</label>
                  <input 
                    type="text" 
                    placeholder="project_report.pdf"
                    value={projectReport} 
                    onChange={(e) => setProjectReport(e.target.value)} 
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Source Code Repository URL</label>
                <input 
                  type="text" 
                  placeholder="github.com/username/project"
                  value={projectCode} 
                  onChange={(e) => setProjectCode(e.target.value)} 
                />
              </div>

              <div className="form-group">
                <label>Estimated Progress Completion ({projectProgress}%)</label>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={projectProgress} 
                  onChange={(e) => setProjectProgress(e.target.value)} 
                />
              </div>

              {projectDetail?.faculty_comments && (
                <div className="glass-panel" style={{ padding: '1rem', background: 'rgba(255,255,255,0.01)', borderLeft: '4px solid var(--accent-secondary)', marginBottom: '1.5rem' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    Mentor Review Comments:
                  </span>
                  <p style={{ fontSize: '0.85rem', fontWeight: 600 }}>"{projectDetail.faculty_comments}"</p>
                  <span style={{ fontSize: '0.8rem', color: 'var(--success-color)', display: 'block', marginTop: '0.5rem' }}>
                    Assigned Grade: <strong>{projectDetail.grade || 'Not Graded yet'}</strong>
                  </span>
                </div>
              )}

              <button type="submit" className="btn btn-secondary" disabled={savingProject} style={{ width: '100%' }}>
                {savingProject ? 'Saving progress...' : 'Update Project Progress & Links'}
              </button>
            </form>
          </div>

          {/* OD Support Center */}
          <div className="glass-panel table-card" style={{ padding: '2rem' }}>
            <h2 className="card-title">On-Duty (OD) Support Center</h2>
            
            <form onSubmit={handleSubmitOD} className="glass-panel" style={{ padding: '1.25rem', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', marginBottom: '2rem' }}>
              <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', fontWeight: 600 }}>Submit OD Request</h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Event / Activity Details</label>
                  <input 
                    type="text" 
                    placeholder="National Sports Meet or SIH Hackathon" 
                    value={activity} 
                    onChange={(e) => setActivity(e.target.value)} 
                    required 
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Date of Event</label>
                  <input 
                    type="date" 
                    value={odDate} 
                    onChange={(e) => setOdDate(e.target.value)} 
                    required 
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Upload Supporting Certificate (mock file name)</label>
                <input 
                  type="text" 
                  placeholder="invitation_letter.pdf" 
                  value={docName} 
                  onChange={(e) => setDocName(e.target.value)} 
                  required 
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  * The system automatically verifies documentation and routes it to class advisors.
                </span>
              </div>

              <button type="submit" className="btn btn-primary btn-sm" disabled={submittingOD}>
                {submittingOD ? 'Submitting request...' : 'File OD Request'}
              </button>
            </form>

            <h3 style={{ fontSize: '1rem', marginBottom: '1rem', fontWeight: 600 }}>Submitted OD Requests</h3>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Event</th>
                    <th>Verification Feedback</th>
                    <th>Current Step</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {odRequests.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center" style={{ color: 'var(--text-muted)' }}>No requests filed yet.</td>
                    </tr>
                  ) : (
                    odRequests.map(r => (
                      <tr key={r.id}>
                        <td>{r.date}</td>
                        <td>{r.activity}</td>
                        <td style={{ fontSize: '0.8rem', maxWidth: '200px', color: 'var(--text-secondary)' }}>
                          <strong>{r.decision}</strong>: {r.reason}
                        </td>
                        <td><span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{r.current_step}</span></td>
                        <td>
                          <span className={`badge ${
                            r.status === 'Approved' ? 'badge-approved' : 
                            r.status === 'Rejected' ? 'badge-rejected' : 'badge-pending'
                          }`}>{r.status}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Grades breakdown & AI advisor recommendations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* Subject grades breakdown */}
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <h2 className="card-title">Academic Report Card</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {marksList.map(m => (
                <div key={m.id} style={{ paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
                  <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
                    <strong style={{ fontSize: '0.9rem' }}>{m.subject}</strong>
                    <span className="text-info" style={{ fontWeight: 700 }}>{m.total}/100</span>
                  </div>
                  <div className="flex-between" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    <span>Test: {m.test}/50</span>
                    <span>Assign: {m.assignment}/20</span>
                    <span>Lab: {m.lab}/30</span>
                  </div>
                </div>
              ))}
              {marksList.length === 0 && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>Grades have not been published yet.</p>
              )}
            </div>
          </div>

          {/* AI Advisor Recommendations */}
          <div className="glass-panel" style={{ padding: '2rem', borderLeft: '4px solid var(--accent-color)' }}>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              🎓 Mentor Advisory Hub
            </h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Guidance Suggestions
                </span>
                <ul style={{ listStyleType: 'disc', paddingLeft: '1.25rem', marginTop: '0.5rem', fontSize: '0.85rem' }}>
                  {student.ai_advisory?.recommendations.map((rec, i) => (
                    <li key={i} style={{ marginBottom: '0.4rem', color: 'var(--text-primary)' }}>{rec}</li>
                  ))}
                </ul>
              </div>

              {student.ai_advisory?.weak_subjects.length > 0 && (
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Subjects Needing Focus
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    {student.ai_advisory.weak_subjects.map((subj, i) => (
                      <span key={i} className="badge badge-medium" style={{ fontSize: '0.7rem' }}>
                        {subj}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {student.ai_advisory?.learning_gaps.length > 0 && (
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Focus Areas to Improve
                  </span>
                  <ul style={{ listStyleType: 'square', paddingLeft: '1.25rem', marginTop: '0.5rem', fontSize: '0.85rem' }}>
                    {student.ai_advisory.learning_gaps.map((gap, i) => (
                      <li key={i} style={{ marginBottom: '0.4rem', color: 'var(--text-secondary)' }}>{gap}</li>
                    ))}
                  </ul>
                </div>
              )}
              
              <div style={{ padding: '0.85rem', borderRadius: '10px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                * Guidance details compiled by Department Mentor Advisory system.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
