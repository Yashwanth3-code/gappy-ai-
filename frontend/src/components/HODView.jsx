import React, { useState, useEffect } from 'react';

export default function HODView({ hodId, apiBase }) {
  const [analytics, setAnalytics] = useState(null);
  const [odRequests, setOdRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resolvingOD, setResolvingOD] = useState(null);

  // Defaulters roster state
  const [defaulters, setDefaulters] = useState([]);

  // Report generation state
  const [selectedReportType, setSelectedReportType] = useState('Attendance');
  const [generatingReport, setGeneratingReport] = useState(false);
  const [generatedReportData, setGeneratedReportData] = useState(null);
  const [pastReports, setPastReports] = useState([]);

  useEffect(() => {
    fetchHODData();
  }, []);

  const fetchHODData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { 'Authorization': `Bearer ${token}` };

      // 1. Fetch Department aggregate analytics
      const analyticRes = await fetch(`${apiBase}/analytics/department`, { headers });
      if (!analyticRes.ok) throw new Error('Failed to load department analytics.');
      const analyticData = await analyticRes.json();
      setAnalytics(analyticData);

      // 2. Fetch OD Requests
      const odRes = await fetch(`${apiBase}/od-requests`, { headers });
      if (odRes.ok) {
        const odData = await odRes.json();
        setOdRequests(odData);
      }

      // 3. Fetch Students list to extract Defaulters (attendance < 75%)
      const stRes = await fetch(`${apiBase}/students`, { headers });
      if (stRes.ok) {
        const stData = await stRes.json();
        setDefaulters(stData.filter(s => s.attendance_current < 75.0));
      }

      // 4. Fetch History of Generated Reports log
      const repRes = await fetch(`${apiBase}/reports`, { headers });
      if (repRes.ok) {
        const repData = await repRes.json();
        setPastReports(repData);
      }

      setLoading(false);
    } catch (err) {
      alert("Error loading HOD metrics: " + err.message);
      setLoading(false);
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
      if (!res.ok) throw new Error('Failed to approve OD request.');
      alert(`OD Request resolved: ${decision === 'Approved' ? 'Approved' : 'Rejected'}`);
      fetchHODData();
    } catch (err) {
      alert(err.message);
    } finally {
      setResolvingOD(null);
    }
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/reports/generate`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          report_type: selectedReportType,
          generated_by: 'Prof. HOD (Head of Department)'
        })
      });

      if (!res.ok) throw new Error('Failed to generate report.');
      const data = await res.json();
      setGeneratedReportData(data);
      alert(`${selectedReportType} Report compiled successfully. Review printable preview below.`);
      fetchHODData();
    } catch (err) {
      alert(err.message);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handlePrintReport = () => {
    if (!generatedReportData) return;
    
    // Create temporary print window to render beautiful report for PDF saving
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <html>
        <head>
          <title>${generatedReportData.title}</title>
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #1e293b; }
            h1 { font-size: 24px; color: #0f172a; margin-bottom: 5px; border-bottom: 2px solid #4f46e5; padding-bottom: 10px; }
            .meta { font-size: 13px; color: #64748b; margin-bottom: 30px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th { padding: 12px; border-bottom: 2px solid #e2e8f0; text-align: left; font-size: 12px; text-transform: uppercase; color: #475569; }
            td { padding: 12px; border-bottom: 1px solid #f1f5f9; font-size: 14px; color: #334155; }
            tr:nth-child(even) td { background-color: #f8fafc; }
            .footer { margin-top: 50px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px dashed #e2e8f0; padding-top: 15px; }
          </style>
        </head>
        <body>
          <h1>${generatedReportData.title}</h1>
          <div class="meta">
            Compiled By: ${generatedReportData.generated_by || 'Head of Department'} <br />
            Timestamp: ${generatedReportData.timestamp} <br />
            System: DeptFlow Academic Department OS
          </div>
          <table>
            <thead>
              <tr>
                ${generatedReportData.headers.map(h => `<th>${h}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${generatedReportData.data.map(row => `
                <tr>
                  ${row.map(cell => `<td>${cell}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="footer">
            Confidential Academic Document - Generated via DeptFlow Department OS
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.close();
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (loading || !analytics) return <div className="text-center p-8">Loading HOD Workspace...</div>;

  return (
    <div>
      <div className="content-header">
        <div className="header-title">
          <h1>Department Head Dashboard</h1>
          <p>Academic overview, student guidance status, and OD request approvals queue</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={fetchHODData}>Refresh Analytics</button>
      </div>

      {/* Aggregate department metrics */}
      <div className="stats-grid">
        <div className="glass-panel stat-card">
          <div className="stat-header">Total Enrolled</div>
          <div className="stat-value">{analytics.total_students}</div>
          <div className="stat-desc">Students in active courses</div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-header">Dept Engagement Index</div>
          <div className="stat-value text-info">{analytics.average_success_score}/100</div>
          <div className="stat-desc">Average student academic standing</div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-header">Dept Avg Attendance</div>
          <div className="stat-value text-success">{analytics.average_attendance}%</div>
          <div className="stat-desc">Min target threshold is 75% average</div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-header">Project Guidance Watchlist</div>
          <div className="stat-value text-danger">{analytics.project_delays_count} Students</div>
          <div className="stat-desc">Students needing support with project milestones</div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="content-grid">
        
        {/* Left Column: OD Approvals, Defaulters List, SVG Chart */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* Pending OD approvals (HOD stage) */}
          <div className="glass-panel table-card">
            <h2 className="card-title">HOD On-Duty Approvals Queue</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th>Activity</th>
                    <th>Certificate</th>
                    <th>Verification Feedback</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {odRequests.filter(r => r.status === 'Pending HOD').length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center" style={{ color: 'var(--text-muted)' }}>No pending approvals routed to HOD.</td>
                    </tr>
                  ) : (
                    odRequests.filter(r => r.status === 'Pending HOD').map(od => (
                      <tr key={od.id}>
                        <td><code>{od.student_id}</code></td>
                        <td><strong>{od.student_name}</strong></td>
                        <td>{od.activity}</td>
                        <td><code>{od.doc_name}</code></td>
                        <td style={{ fontSize: '0.8rem', maxWidth: '220px', color: 'var(--text-secondary)' }}>
                          <strong>{od.decision}</strong>: {od.reason}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button 
                              className="btn btn-success btn-sm" 
                              onClick={() => handleResolveOD(od.id, 'Approved')}
                              disabled={resolvingOD !== null}
                            >
                              Approve
                            </button>
                            <button 
                              className="btn btn-danger btn-sm" 
                              onClick={() => handleResolveOD(od.id, 'Rejected')}
                              disabled={resolvingOD !== null}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Defaulters list */}
          <div className="glass-panel table-card">
            <h2 className="card-title">Attendance Guidance Watchlist (Below 75%)</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th>Current Attendance</th>
                    <th>Estimated Attendance</th>
                    <th>Mentoring Status</th>
                  </tr>
                </thead>
                <tbody>
                  {defaulters.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center" style={{ color: 'var(--text-muted)' }}>All students in good standing. No watchlist flags.</td>
                    </tr>
                  ) : (
                    defaulters.map(def => (
                      <tr key={def.student_id}>
                        <td><code>{def.student_id}</code></td>
                        <td><strong>{def.name}</strong></td>
                        <td style={{ color: 'var(--danger-color)', fontWeight: 600 }}>{def.attendance_current}%</td>
                        <td style={{ 
                          fontWeight: 600,
                          color: def.predicted_end_attendance >= 75 ? 'var(--warning-color)' : 'var(--danger-color)'
                        }}>{def.predicted_end_attendance}%</td>
                        <td>
                          <span className={`badge ${
                            def.risk_level === 'High' ? 'badge-high' : 
                            def.risk_level === 'Medium' ? 'badge-medium' : 'badge-low'
                          }`}>
                            {def.risk_level === 'High' ? 'Priority Mentoring' : def.risk_level === 'Medium' ? 'Watchlist' : 'Good Standing'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Syllabus Learning Gaps Chart */}
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <h2 className="card-title">Curriculum Review & Academic Feedback</h2>
            <div style={{ padding: '1rem 0' }} className="flex-center">
              {/* Custom SVG Chart */}
              <svg width="100%" height="240" viewBox="0 0 500 240" style={{ maxWidth: '500px' }}>
                {/* Background Grid Lines */}
                <line x1="50" y1="40" x2="450" y2="40" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                <line x1="50" y1="90" x2="450" y2="90" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                <line x1="50" y1="140" x2="450" y2="140" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                <line x1="50" y1="190" x2="450" y2="190" stroke="rgba(255,255,255,0.06)" strokeWidth="2" />
                
                {/* Y Axis Labels */}
                <text x="35" y="45" fill="var(--text-muted)" fontSize="10" textAnchor="end">100%</text>
                <text x="35" y="95" fill="var(--text-muted)" fontSize="10" textAnchor="end">75%</text>
                <text x="35" y="145" fill="var(--text-muted)" fontSize="10" textAnchor="end">50%</text>
                <text x="35" y="195" fill="var(--text-muted)" fontSize="10" textAnchor="end">0%</text>

                {/* Bars */}
                <g>
                  <rect x="100" y="88" width="50" height="102" fill="url(#grad1)" rx="6" />
                  <text x="125" y="80" fill="var(--warning-color)" fontSize="12" fontWeight="700" textAnchor="middle">68%</text>
                  <text x="125" y="210" fill="var(--text-secondary)" fontSize="10" textAnchor="middle">Midterms</text>
                </g>

                <g>
                  <rect x="225" y="60" width="50" height="130" fill="url(#grad2)" rx="6" />
                  <text x="250" y="52" fill="var(--success-color)" fontSize="12" fontWeight="700" textAnchor="middle">82%</text>
                  <text x="250" y="210" fill="var(--text-secondary)" fontSize="10" textAnchor="middle">Practical Labs</text>
                </g>

                <g>
                  <rect x="350" y="82" width="50" height="108" fill="url(#grad1)" rx="6" />
                  <text x="375" y="74" fill="var(--warning-color)" fontSize="12" fontWeight="700" textAnchor="middle">71%</text>
                  <text x="375" y="210" fill="var(--text-secondary)" fontSize="10" textAnchor="middle">Assignments</text>
                </g>

                {/* Gradients */}
                <defs>
                  <linearGradient id="grad1" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="var(--warning-color)" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--warning-color)" stopOpacity="0.2" />
                  </linearGradient>
                  <linearGradient id="grad2" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="var(--success-color)" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="var(--success-color)" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: '0.5rem' }}>
              * Core concepts in Midterm Assessments indicate the highest curriculum focus area.
            </p>
          </div>
        </div>

        {/* Right Column: PDF Report Generator & Risk distribution details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* PDF Report Generator */}
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <h2 className="card-title">Academic Reports Manager</h2>
            
            <div className="form-group">
              <label>Select Report Category</label>
              <select value={selectedReportType} onChange={(e) => setSelectedReportType(e.target.value)}>
                <option value="Attendance">Attendance Summary</option>
                <option value="Internal Marks">Internal Marks Ledger</option>
                <option value="Defaulters">Defaulters List</option>
                <option value="Project Status">Capstone Projects Log</option>
              </select>
            </div>

            <button 
              className="btn btn-primary" 
              style={{ width: '100%', marginBottom: '1.5rem' }}
              onClick={handleGenerateReport}
              disabled={generatingReport}
            >
              {generatingReport ? 'Compiling Report Details...' : 'Compile Academic Report'}
            </button>

            {/* Generated Report Preview Area */}
            {generatedReportData && (
              <div className="glass-panel" style={{ padding: '1.25rem', border: '1px dashed var(--accent-color)', background: 'rgba(79,70,229,0.02)', marginBottom: '1.5rem', animation: 'fadeIn 0.3s ease' }}>
                <div className="flex-between" style={{ marginBottom: '0.75rem' }}>
                  <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{generatedReportData.title}</strong>
                  <span className="badge badge-low" style={{ fontSize: '0.65rem' }}>Compiled</span>
                </div>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                  Records: {generatedReportData.data.length} <br />
                  Timestamp: {generatedReportData.timestamp}
                </p>
                <button className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={handlePrintReport}>
                  Download Styled PDF Report
                </button>
              </div>
            )}

            <h3 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.75rem' }}>Past Reports Archive</h3>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingLeft: 0, listStyleType: 'none', fontSize: '0.8rem' }}>
              {pastReports.slice(0, 4).map(r => (
                <li key={r.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.4rem', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <span>📋 {r.report_type} Summary</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{r.created_at.split(' ')[0]}</span>
                </li>
              ))}
              {pastReports.length === 0 && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', textAlign: 'center' }}>No archived reports yet.</p>
              )}
            </ul>
          </div>

          {/* Department ML Risk Distribution */}
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <h2 className="card-title">Academic Standing Distribution</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <div className="flex-between" style={{ fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                  <span>Priority Mentoring (Needs Support)</span>
                  <strong className="text-danger">{analytics.risk_distribution.High} students</strong>
                </div>
                <div className="progress-container" style={{ height: '8px' }}>
                  <div 
                    className="progress-bar" 
                    style={{ 
                      width: `${(analytics.risk_distribution.High / analytics.total_students) * 100}%`,
                      backgroundColor: 'var(--danger-color)'
                    }} 
                  />
                </div>
              </div>

              <div>
                <div className="flex-between" style={{ fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                  <span>Advisory Watchlist (Attention Suggested)</span>
                  <strong className="text-warning">{analytics.risk_distribution.Medium} students</strong>
                </div>
                <div className="progress-container" style={{ height: '8px' }}>
                  <div 
                    className="progress-bar" 
                    style={{ 
                      width: `${(analytics.risk_distribution.Medium / analytics.total_students) * 100}%`,
                      backgroundColor: 'var(--warning-color)'
                    }} 
                  />
                </div>
              </div>

              <div>
                <div className="flex-between" style={{ fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                  <span>Good Standing (On Track)</span>
                  <strong className="text-success">{analytics.risk_distribution.Low} students</strong>
                </div>
                <div className="progress-container" style={{ height: '8px' }}>
                  <div 
                    className="progress-bar" 
                    style={{ 
                      width: `${(analytics.risk_distribution.Low / analytics.total_students) * 100}%`,
                      backgroundColor: 'var(--success-color)'
                    }} 
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
