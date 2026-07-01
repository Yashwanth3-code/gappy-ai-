import React, { useState, useEffect } from 'react';

export default function FacultyView({ facultyId, apiBase }) {
  const [students, setStudents] = useState([]);
  const [filterRisk, setFilterRisk] = useState('All');
  const [loading, setLoading] = useState(true);

  // Mark entry states
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [subjectInput, setSubjectInput] = useState('Object Oriented Programming');
  const [testInput, setTestInput] = useState('');
  const [assignmentInput, setAssignmentInput] = useState('');
  const [labInput, setLabInput] = useState('');
  const [updatingMarks, setUpdatingMarks] = useState(false);

  // Project review states
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [completionInput, setCompletionInput] = useState('');
  const [commentsInput, setCommentsInput] = useState('');
  const [gradeInput, setGradeInput] = useState('A');
  const [savingReview, setSavingReview] = useState(false);

  // Device Requests state
  const [deviceRequests, setDeviceRequests] = useState([]);
  const [resolvingDevice, setResolvingDevice] = useState(null);

  // OD approvals state
  const [odRequests, setOdRequests] = useState([]);
  const [resolvingOD, setResolvingOD] = useState(null);

  // Attendance approvals state
  const [pendingAttendance, setPendingAttendance] = useState([]);
  const [resolvingAtt, setResolvingAtt] = useState(null);

  useEffect(() => {
    fetchFacultyData();
  }, []);

  const fetchFacultyData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { 'Authorization': `Bearer ${token}` };

      // 1. Fetch Students
      const stRes = await fetch(`${apiBase}/students`, { headers });
      if (stRes.ok) {
        const stData = await stRes.json();
        setStudents(stData);
      }

      // 2. Fetch Projects
      const projRes = await fetch(`${apiBase}/projects`, { headers });
      if (projRes.ok) {
        const projData = await projRes.json();
        setProjects(projData);
      }

      // 3. Fetch Device Requests
      const devRes = await fetch(`${apiBase}/device-requests`, { headers });
      if (devRes.ok) {
        const devData = await devRes.json();
        setDeviceRequests(devData);
      }

      // 4. Fetch OD Requests
      const odRes = await fetch(`${apiBase}/od-requests`, { headers });
      if (odRes.ok) {
        const odData = await odRes.json();
        setOdRequests(odData);
      }

      // 5. Fetch Remote Attendance Pending Approvals
      const attRes = await fetch(`${apiBase}/attendance/pending-approvals`, { headers });
      if (attRes.ok) {
        const attData = await attRes.json();
        setPendingAttendance(attData);
      }

      setLoading(false);
    } catch (err) {
      alert("Error loading faculty workspace: " + err.message);
      setLoading(false);
    }
  };

  const handleEditMarks = (student) => {
    setSelectedStudent(student);
    setTestInput('');
    setAssignmentInput('');
    setLabInput('');
  };

  const handleUpdateMarks = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !subjectInput) return;
    setUpdatingMarks(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/marks/update`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          student_id: selectedStudent.student_id,
          subject: subjectInput,
          test: parseFloat(testInput),
          assignment: parseFloat(assignmentInput),
          lab: parseFloat(labInput)
        })
      });
      if (!res.ok) throw new Error('Failed to update student grades.');
      
      const data = await res.json();
      
      // Friendly Notification alert
      if (data.alert_routing && data.alert_routing.alert_sent) {
        const friendlyActions = data.alert_routing.actions_triggered
          .map(act => act.replace("EMAIL_TO_ADVISOR", "Advisor Emailed").replace("ALERT_HOD_DASHBOARD", "HOD Dashboard Flagged").replace("SMS_TO_STUDENT", "Student Advisory Message Sent"))
          .join(', ');
          
        alert(
          `[Academic Guidance Update]\n` +
          `Student ${selectedStudent.name}'s standing has updated to: ${data.risk_level}.\n` +
          `Advisory actions triggered: ${friendlyActions}`
        );
      } else {
        alert('Student academic records updated successfully.');
      }
      
      setSelectedStudent(null);
      fetchFacultyData();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdatingMarks(false);
    }
  };

  const handleResolveDevice = async (id, status) => {
    setResolvingDevice(id);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/device-requests/${id}/resolve`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status })
      });
      if (!res.ok) throw new Error('Failed to update device status.');
      alert(`Device request resolved: ${status}`);
      fetchFacultyData();
    } catch (err) {
      alert(err.message);
    } finally {
      setResolvingDevice(null);
    }
  };

  const handleResolveOD = async (id, decision) => {
    setResolvingOD(id);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/od-requests/${id}/approve`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ decision })
      });
      if (!res.ok) throw new Error('Failed to route OD request approval.');
      alert(`OD request resolved: ${decision === 'Approved' ? 'Approved' : 'Rejected'}.`);
      fetchFacultyData();
    } catch (err) {
      alert(err.message);
    } finally {
      setResolvingOD(null);
    }
  };

  const handleResolveAttendance = async (id) => {
    setResolvingAtt(id);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/attendance/${id}/approve`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to approve attendance.');
      alert('Remote attendance override approved.');
      fetchFacultyData();
    } catch (err) {
      alert(err.message);
    } finally {
      setResolvingAtt(null);
    }
  };

  const handleReviewProject = (proj) => {
    setSelectedProject(proj);
    setCompletionInput(proj.completion_rate);
    setCommentsInput(proj.faculty_comments || '');
    setGradeInput(proj.grade || 'A');
  };

  const handleSaveProjectReview = async (e) => {
    e.preventDefault();
    if (!selectedProject) return;
    setSavingReview(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/projects/${selectedProject.id}/review`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          completion_rate: parseFloat(completionInput),
          comments: commentsInput,
          grade: gradeInput
        })
      });
      if (!res.ok) throw new Error('Failed to save project evaluation.');
      alert('Capstone comments and grades saved.');
      setSelectedProject(null);
      fetchFacultyData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingReview(false);
    }
  };

  const filteredStudents = students.filter(s => {
    if (filterRisk === 'All') return true;
    return s.risk_level === filterRisk;
  });

  const getRiskBadgeClass = (risk) => {
    if (risk === 'High') return 'badge-high';
    if (risk === 'Medium') return 'badge-medium';
    return 'badge-low';
  };

  const getFriendlyStandingLabel = (risk) => {
    if (risk === 'High') return 'Priority Mentoring';
    if (risk === 'Medium') return 'Watchlist';
    return 'Good Standing';
  };

  if (loading) return <div className="text-center p-8">Loading Faculty Portal...</div>;

  return (
    <div>
      <div className="content-header">
        <div className="header-title">
          <h1>Student Mentorship & Guidance Hub</h1>
          <p>Record student assessment marks, verify remote attendance, and review project milestones</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <select 
            style={{ width: 'auto' }} 
            value={filterRisk} 
            onChange={(e) => setFilterRisk(e.target.value)}
          >
            <option value="All">All Standings</option>
            <option value="High">Priority Mentoring Only</option>
            <option value="Medium">Watchlist Only</option>
            <option value="Low">Good Standing Only</option>
          </select>
          <button className="btn btn-secondary btn-sm" onClick={fetchFacultyData}>Refresh</button>
        </div>
      </div>

      {/* Forms Drawer for entering Marks */}
      {selectedStudent && (
        <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2.5rem', borderLeft: '4px solid var(--accent-color)' }}>
          <h3 style={{ fontSize: '1.1rem', marginBottom: '1.25rem', fontWeight: 700 }}>
            Record Term Assessment: {selectedStudent.name} ({selectedStudent.student_id})
          </h3>
          <form onSubmit={handleUpdateMarks}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Subject Course</label>
                <select value={subjectInput} onChange={(e) => setSubjectInput(e.target.value)}>
                  <option value="Object Oriented Programming">Object Oriented Programming</option>
                  <option value="Database Systems">Database Systems</option>
                  <option value="Software Engineering">Software Engineering</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Midterm Grade (0 - 50)</label>
                <input 
                  type="number" 
                  step="0.1" 
                  min="0" 
                  max="50" 
                  placeholder="Max 50"
                  value={testInput} 
                  onChange={(e) => setTestInput(e.target.value)} 
                  required 
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Assignments (0 - 20)</label>
                <input 
                  type="number" 
                  step="0.1" 
                  min="0" 
                  max="20" 
                  placeholder="Max 20"
                  value={assignmentInput} 
                  onChange={(e) => setAssignmentInput(e.target.value)} 
                  required 
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Practical Lab (0 - 30)</label>
                <input 
                  type="number" 
                  step="0.1" 
                  min="0" 
                  max="30" 
                  placeholder="Max 30"
                  value={labInput} 
                  onChange={(e) => setLabInput(e.target.value)} 
                  required 
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button type="submit" className="btn btn-primary" disabled={updatingMarks}>
                {updatingMarks ? 'Saving...' : 'Publish Assessment Marks'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedStudent(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Forms Drawer for Project Review */}
      {selectedProject && (
        <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2.5rem', borderLeft: '4px solid var(--accent-secondary)' }}>
          <h3 style={{ fontSize: '1.1rem', marginBottom: '1.25rem', fontWeight: 700 }}>
            Evaluate Capstone Project: {selectedProject.student_name} - "{selectedProject.title}"
          </h3>
          <form onSubmit={handleSaveProjectReview}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Project Grade</label>
                <select value={gradeInput} onChange={(e) => setGradeInput(e.target.value)}>
                  <option value="A+">A+</option>
                  <option value="A">A</option>
                  <option value="B+">B+</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D (Needs Revision)</option>
                  <option value="F">F (Incomplete)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Estimated Progress ({completionInput}%)</label>
                <input 
                  type="number" 
                  min="0" 
                  max="100" 
                  value={completionInput} 
                  onChange={(e) => setCompletionInput(e.target.value)} 
                  required 
                />
              </div>
            </div>

            <div className="form-group">
              <label>Review Comments / Feedback</label>
              <textarea 
                rows="2" 
                placeholder="Give constructive feedback on code, layout, or slides..."
                value={commentsInput} 
                onChange={(e) => setCommentsInput(e.target.value)} 
                required 
              />
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button type="submit" className="btn btn-primary" disabled={savingReview}>
                {savingReview ? 'Saving...' : 'Submit Comments & Grade'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedProject(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Main Grid */}
      <div className="content-grid">
        
        {/* Left Column: Assigned students directory & Capstone reviews */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* Assigned Students directory */}
          <div className="glass-panel table-card">
            <h2 className="card-title">My Mentoring Directory</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th>Midterm Avg</th>
                    <th>Assignment Avg</th>
                    <th>Current Att.</th>
                    <th>Estimated Att.</th>
                    <th>Standing</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center" style={{ color: 'var(--text-muted)' }}>No students match this criteria.</td>
                    </tr>
                  ) : (
                    filteredStudents.map(s => (
                      <tr key={s.student_id}>
                        <td><code>{s.student_id}</code></td>
                        <td><strong>{s.name}</strong></td>
                        <td>{s.grades_midterm}%</td>
                        <td>{s.grades_assignments}%</td>
                        <td>{s.attendance_current}%</td>
                        <td>
                          <span style={{ 
                            fontWeight: 600,
                            color: s.predicted_end_attendance >= 80 ? 'var(--success-color)' : 
                                   s.predicted_end_attendance >= 75 ? 'var(--warning-color)' : 'var(--danger-color)'
                          }}>{s.predicted_end_attendance}%</span>
                        </td>
                        <td>
                          <span className={`badge ${getRiskBadgeClass(s.risk_level)}`}>
                            {getFriendlyStandingLabel(s.risk_level)}
                          </span>
                        </td>
                        <td>
                          <button className="btn btn-secondary btn-sm" onClick={() => handleEditMarks(s)}>
                            Record Marks
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Capstone Projects list */}
          <div className="glass-panel table-card">
            <h2 className="card-title">Capstone Projects Roster</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Project Focus</th>
                    <th>Attachments</th>
                    <th>Milestone Progress</th>
                    <th>Grade</th>
                    <th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center" style={{ color: 'var(--text-muted)' }}>No capstone project submissions logged.</td>
                    </tr>
                  ) : (
                    projects.map(p => (
                      <tr key={p.id}>
                        <td><strong>{p.student_name}</strong></td>
                        <td>{p.title}</td>
                        <td style={{ fontSize: '0.8rem' }}>
                          {p.ppt_name && <div style={{ color: 'var(--accent-color)' }}>Slides: 📁 {p.ppt_name}</div>}
                          {p.report_name && <div style={{ color: 'var(--accent-secondary)' }}>Report: 📁 {p.report_name}</div>}
                          {p.code_repo && <div style={{ color: 'var(--text-muted)' }}>Repo: 🔗 {p.code_repo}</div>}
                        </td>
                        <td>
                          <strong>{p.completion_rate}%</strong>
                          <div className="progress-container" style={{ height: '6px', marginTop: '0.25rem' }}>
                            <div className="progress-bar" style={{ width: `${p.completion_rate}%`, backgroundColor: 'var(--success-color)' }} />
                          </div>
                        </td>
                        <td><strong>{p.grade || 'N/A'}</strong></td>
                        <td>
                          <button className="btn btn-secondary btn-sm" onClick={() => handleReviewProject(p)}>
                            Review
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Approvals Centers (Device requests, OD requests, Remote Geolocation approvals) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* Device Requests */}
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 className="card-title" style={{ fontSize: '1.1rem', marginBottom: '1.25rem' }}>Device Change Approvals</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {deviceRequests.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center' }}>No pending device updates.</p>
              ) : (
                deviceRequests.map(dev => (
                  <div key={dev.id} style={{ padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.01)' }}>
                    <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
                      <strong style={{ fontSize: '0.85rem' }}>{dev.name} ({dev.role.toUpperCase()})</strong>
                      <span className="badge badge-high" style={{ fontSize: '0.65rem' }}>Pending Review</span>
                    </div>
                    <code style={{ fontSize: '0.75rem', wordBreak: 'break-all', display: 'block', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                      {dev.device_fingerprint}
                    </code>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button 
                        className="btn btn-success btn-sm" 
                        style={{ flex: 1 }}
                        disabled={resolvingDevice === dev.id}
                        onClick={() => handleResolveDevice(dev.id, 'Approved')}
                      >
                        Approve
                      </button>
                      <button 
                        className="btn btn-danger btn-sm" 
                        style={{ flex: 1 }}
                        disabled={resolvingDevice === dev.id}
                        onClick={() => handleResolveDevice(dev.id, 'Rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* OD Approvals Center */}
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 className="card-title" style={{ fontSize: '1.1rem', marginBottom: '1.25rem' }}>On-Duty (OD) Approval Queue</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {odRequests.filter(r => r.status === 'Pending Advisor' || r.status === 'Pending Faculty').length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center' }}>No pending OD approvals.</p>
              ) : (
                odRequests.filter(r => r.status === 'Pending Advisor' || r.status === 'Pending Faculty').map(od => (
                  <div key={od.id} style={{ padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.01)' }}>
                    <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
                      <strong style={{ fontSize: '0.85rem' }}>{od.student_name}</strong>
                      <span className="badge badge-pending" style={{ fontSize: '0.65rem' }}>{od.status}</span>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Activity: {od.activity}</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>Proof: <code>{od.doc_name}</code></p>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button 
                        className="btn btn-success btn-sm" 
                        style={{ flex: 1 }}
                        disabled={resolvingOD === od.id}
                        onClick={() => handleResolveOD(od.id, 'Approved')}
                      >
                        Verify & Forward
                      </button>
                      <button 
                        className="btn btn-danger btn-sm" 
                        style={{ flex: 1 }}
                        disabled={resolvingOD === od.id}
                        onClick={() => handleResolveOD(od.id, 'Rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Remote Geolocation Approvals */}
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 className="card-title" style={{ fontSize: '1.1rem', marginBottom: '1.25rem' }}>Remote Attendance Overrides</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {pendingAttendance.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center' }}>No pending override requests.</p>
              ) : (
                pendingAttendance.map(att => (
                  <div key={att.id} style={{ padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.01)' }}>
                    <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
                      <strong style={{ fontSize: '0.85rem' }}>{att.student_name}</strong>
                      <span className="badge badge-high" style={{ fontSize: '0.65rem' }}>Remote Log</span>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Type: <strong>{att.status}</strong></p>
                    <code style={{ fontSize: '0.75rem', display: 'block', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                      GPS: {att.gps_lat?.toFixed(4)}, {att.gps_lng?.toFixed(4)}
                    </code>
                    <button 
                      className="btn btn-success btn-sm" 
                      style={{ width: '100%' }}
                      disabled={resolvingAtt === att.id}
                      onClick={() => handleResolveAttendance(att.id)}
                    >
                      Authorize Session Attendance
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
