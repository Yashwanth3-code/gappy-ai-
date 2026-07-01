import React, { useState, useEffect } from 'react';
import StudentView from './components/StudentView';
import FacultyView from './components/FacultyView';
import HODView from './components/HODView';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [currentUser, setCurrentUser] = useState(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginRole, setLoginRole] = useState('student'); // 'student', 'faculty', 'hod'
  const [deviceFingerprint, setDeviceFingerprint] = useState('');
  const [loginStatus, setLoginStatus] = useState(''); // '', 'new_device_detected', 'pending'
  const [errorMsg, setErrorMsg] = useState('');
  
  // Real-time Notifications state
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // Generate or retrieve mock device fingerprint
  useEffect(() => {
    let finger = localStorage.getItem('device_fingerprint');
    if (!finger) {
      // Simulate fingerprint generation
      const platform = navigator.platform || 'Unknown';
      const screenDetails = `${window.screen.width}x${window.screen.height}`;
      finger = `dev_${platform.toLowerCase().replace(/[^a-z0-9]/g, '')}_${screenDetails}_${Math.floor(Math.random() * 10000)}`;
      localStorage.setItem('device_fingerprint', finger);
    }
    setDeviceFingerprint(finger);
  }, []);

  // Sync current user if token exists
  useEffect(() => {
    if (token) {
      fetchCurrentUser();
    } else {
      setCurrentUser(null);
    }
  }, [token]);

  // Fetch notifications regularly if logged in
  useEffect(() => {
    if (currentUser) {
      fetchNotifications();
      const interval = setInterval(fetchNotifications, 5000);
      return () => clearInterval(interval);
    }
  }, [currentUser]);

  const fetchCurrentUser = async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/verify`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        handleLogout();
        return;
      }
      const data = await res.json();
      setCurrentUser(data);
      setErrorMsg('');
    } catch (err) {
      handleLogout();
    }
  };

  const fetchNotifications = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch(`${API_BASE}/notifications/${currentUser.user_id}`);
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
      }
    } catch (err) {
      console.error("Failed to load notifications", err);
    }
  };

  const markNotificationRead = async (id) => {
    try {
      await fetch(`${API_BASE}/notifications/${id}/read`, { method: 'POST' });
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          device_fingerprint: deviceFingerprint
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Login failed.');
      }

      const data = await res.json();
      if (data.status === 'new_device_detected') {
        setLoginStatus('new_device_detected');
        return;
      }

      localStorage.setItem('token', data.token);
      setToken(data.token);
      setLoginStatus('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setCurrentUser(null);
    setNotifications([]);
    setLoginEmail('');
    setLoginPassword('');
  };

  if (!currentUser) {
    return (
      <div className="login-wrapper flex-center" style={{ minHeight: '100vh', background: 'var(--bg-primary)' }}>
        <div className="glass-panel login-card" style={{ padding: '2.5rem', width: '100%', maxWidth: '480px' }}>
          <div className="brand flex-center" style={{ marginBottom: '2rem' }}>
            <div className="brand-logo">D</div>
            <div className="brand-name">DeptFlow AI</div>
          </div>
          <p className="text-center text-muted" style={{ marginTop: '-1.5rem', marginBottom: '2rem', fontSize: '0.85rem' }}>
            Predict. Prevent. Perform.
          </p>

          {loginStatus === 'new_device_detected' ? (
            <div className="text-center" style={{ animation: 'fadeIn 0.4s ease' }}>
              <div className="badge badge-high" style={{ padding: '0.5rem 1rem', marginBottom: '1.5rem' }}>
                New Device Detected
              </div>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>Approval Required</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                Each account is locked to a single active device. A request for this fingerprint has been routed to Faculty/HOD.
              </p>
              
              <div className="glass-panel" style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', textAlign: 'left', marginBottom: '1.5rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Fingerprint ID:</span>
                <code style={{ display: 'block', fontSize: '0.8rem', color: 'var(--accent-secondary)', wordBreak: 'break-all' }}>
                  {deviceFingerprint}
                </code>
              </div>

              <button className="btn btn-secondary" style={{ width: '100%' }} onClick={() => setLoginStatus('')}>
                Return to Login
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '1.5rem', fontWeight: 700 }} className="text-center">
                Sign in to Department OS
              </h2>

              {errorMsg && (
                <div className="badge badge-high" style={{ width: '100%', padding: '0.75rem', marginBottom: '1.25rem', borderRadius: '10px' }}>
                  {errorMsg}
                </div>
              )}

              <div className="form-group">
                <label>Email Address</label>
                <input 
                  type="email" 
                  placeholder="e.g., aarav@deptflow.ai" 
                  value={loginEmail} 
                  onChange={(e) => setLoginEmail(e.target.value)} 
                  required 
                />
              </div>

              <div className="form-group">
                <label>Password</label>
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  value={loginPassword} 
                  onChange={(e) => setLoginPassword(e.target.value)} 
                  required 
                />
              </div>

              <div className="form-group">
                <label>Device ID (Editable to simulate new device)</label>
                <input 
                  type="text" 
                  value={deviceFingerprint} 
                  onChange={(e) => setDeviceFingerprint(e.target.value)} 
                  required 
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.25rem' }}>
                  * Change a character above to test "New Device Approval" block.
                </span>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }}>
                Sign In
              </button>

              <div style={{ marginTop: '1.5rem', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                <strong>Demo Credentials:</strong><br />
                Student: <code>aarav@deptflow.ai</code> / <code>password123</code> (Fing: <code>dev_student_123</code>)<br />
                Faculty: <code>rajesh@deptflow.ai</code> / <code>password123</code><br />
                HOD: <code>hod@deptflow.ai</code> / <code>password123</code>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter(n => n.read_status === 0).length;

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <div className="sidebar">
        <div className="brand">
          <div className="brand-logo">D</div>
          <div className="brand-name">DeptFlow AI</div>
        </div>

        <nav className="nav-menu">
          <div className="nav-item active">
            <span>🖥️</span>
            <span>{currentUser.role.toUpperCase()} Workspace</span>
          </div>

          <div 
            className="nav-item" 
            onClick={() => setShowNotifications(!showNotifications)}
            style={{ position: 'relative' }}
          >
            <span>🔔</span>
            <span>Alerts</span>
            {unreadCount > 0 && (
              <span className="badge badge-high" style={{ 
                position: 'absolute', right: '15px', padding: '0.2rem 0.5rem', 
                fontSize: '0.7rem', borderRadius: '50%' 
              }}>
                {unreadCount}
              </span>
            )}
          </div>
        </nav>

        {/* User Identity at bottom */}
        <div className="user-profile" style={{ cursor: 'pointer' }} onClick={handleLogout}>
          <div className="avatar">
            {currentUser.name.split(' ').map(n => n[0]).join('')}
          </div>
          <div className="user-info">
            <span className="user-name">{currentUser.name}</span>
            <span className="user-role" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              {currentUser.role.toUpperCase()} • <span style={{ color: 'var(--danger-color)', fontSize: '0.65rem' }}>Logout</span>
            </span>
          </div>
        </div>
      </div>

      {/* Notifications Drawer */}
      {showNotifications && (
        <div className="glass-panel" style={{
          position: 'fixed', top: '20px', right: '20px', width: '360px', 
          maxHeight: '80vh', overflowY: 'auto', zIndex: 1000, padding: '1.5rem',
          borderLeft: '4px solid var(--accent-color)'
        }}>
          <div className="flex-between" style={{ marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Real-Time System Logs</h3>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowNotifications(false)}>Close</button>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {notifications.length === 0 ? (
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>No system notifications.</p>
            ) : (
              notifications.map(n => (
                <div key={n.id} style={{ 
                  padding: '0.75rem', borderRadius: '10px', 
                  background: n.read_status === 0 ? 'rgba(99,102,241,0.08)' : 'rgba(255,255,255,0.01)',
                  border: '1px solid var(--border-color)', fontSize: '0.8rem'
                }}>
                  <div className="flex-between" style={{ marginBottom: '0.25rem' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{n.title}</strong>
                    {n.read_status === 0 && (
                      <span 
                        style={{ color: 'var(--accent-color)', cursor: 'pointer', fontSize: '0.7rem' }}
                        onClick={() => markNotificationRead(n.id)}
                      >
                        Mark read
                      </span>
                    )}
                  </div>
                  <p style={{ color: 'var(--text-secondary)' }}>{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main content pane */}
      <main className="main-content">
        {currentUser.role === 'student' && (
          <StudentView studentId={currentUser.user_id} deviceFingerprint={deviceFingerprint} apiBase={API_BASE} />
        )}
        
        {currentUser.role === 'faculty' && (
          <FacultyView facultyId={currentUser.user_id} apiBase={API_BASE} />
        )}
        
        {currentUser.role === 'hod' && (
          <HODView hodId={currentUser.user_id} apiBase={API_BASE} />
        )}
      </main>
    </div>
  );
}
