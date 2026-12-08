// The dashboard shell: sign-in, left menu, top bar, and which page is showing.
import { useCallback, useEffect, useState } from "react";
import { apiRequest, DISPLAY_URL } from "./api/apiClient.js";
import { ConfirmDialog } from "./components/common.jsx";
import { ConnectedDevicesCard } from "./components/ConnectedDevicesCard.jsx";
import { Icon } from "./components/Icon.jsx";
import { LoginScreen } from "./pages/LoginPage.jsx";
import { QueuePage } from "./pages/QueuePage.jsx";
import { WalkInPage } from "./pages/WalkInPage.jsx";
import { HistoryPage } from "./pages/HistoryPage.jsx";
import { ClinicsPage } from "./pages/ClinicsPage.jsx";
import { StaffPage } from "./pages/StaffPage.jsx";
import { PatientsPage } from "./pages/PatientsPage.jsx";
import { AuditPage } from "./pages/AuditPage.jsx";
import topbarImg from "./assets/qguide-topbar.jpg";
import "./App.css";

const TOKEN_KEY = "qguide_dashboard_token";

// "Good afternoon, Eljake · Sunday, December 6, 2026" for the top bar.
function greetingLine(user) {
    const now = new Date();
    const hour = now.getHours();
    const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
    const firstName = (user.fullName || user.username || "").trim().split(/\s+/)[0];
    const date = now.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
    });
    return `Good ${part}${firstName ? `, ${firstName}` : ""} · ${date}`;
}

function App() {
    const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || "");
    const [user, setUser] = useState(null);
    const [authChecking, setAuthChecking] = useState(Boolean(sessionStorage.getItem(TOKEN_KEY)));
    const [page, setPage] = useState("queue");
    const [notice, setNotice] = useState(null);
    const [logoutConfirm, setLogoutConfirm] = useState(false);

    const request = useCallback((path, options = {}) => apiRequest(path, { ...options, token }), [token]);

    const showNotice = useCallback((type, message) => {
        setNotice({ type, message });
        window.setTimeout(() => setNotice(null), 5000);
    }, []);

    const signOut = useCallback(() => {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken("");
        setUser(null);
        setPage("queue");
        setLogoutConfirm(false);
    }, []);

    useEffect(() => {
        let cancelled = false;
        async function restoreSession() {
            if (!token) {
                setAuthChecking(false);
                return;
            }
            try {
                const result = await apiRequest("/auth/me", { token });
                if (cancelled) return;
                if (!result?.user || !["ADMIN", "STAFF"].includes(result.user.role)) {
                    sessionStorage.removeItem(TOKEN_KEY);
                    setToken("");
                    setUser(null);
                } else {
                    setUser(result.user);
                }
            } catch {
                if (!cancelled) {
                    sessionStorage.removeItem(TOKEN_KEY);
                    setToken("");
                    setUser(null);
                }
            } finally {
                if (!cancelled) setAuthChecking(false);
            }
        }
        restoreSession();
        return () => {
            cancelled = true;
        };
    }, [token]);

    // Staff: the TV link opens the board for the clinic of their assigned room.
    // Admins get the clinic picker. Re-read on page change in case the room changed.
    const [staffClinicCode, setStaffClinicCode] = useState("");
    const isStaffUser = user?.role === "STAFF";
    useEffect(() => {
        if (!isStaffUser || !token) {
            setStaffClinicCode("");
            return;
        }
        let cancelled = false;
        request("/queues")
            .then((result) => {
                if (!cancelled) setStaffClinicCode(result?.assignedRoom?.clinicCode || "");
            })
            .catch(() => {
                if (!cancelled) setStaffClinicCode("");
            });
        return () => {
            cancelled = true;
        };
    }, [isStaffUser, token, request, page]);

    async function login(identifier, password) {
        const result = await apiRequest("/auth/login", {
            method: "POST",
            body: { identifier, password }
        });
        if (!result?.accessToken || !result?.user) {
            throw new Error("The API did not return a valid login response.");
        }
        if (!["ADMIN", "STAFF"].includes(result.user.role)) {
            throw new Error("This dashboard is available only to authorized staff and administrators.");
        }
        sessionStorage.setItem(TOKEN_KEY, result.accessToken);
        setToken(result.accessToken);
        setUser(result.user);
        setPage("queue");
    }

    if (authChecking) {
        return (
            <main className="loading-shell">
                <div className="spinner" />
                <p>Checking your session…</p>
            </main>
        );
    }
    if (!user || !token) return <LoginScreen onLogin={login} />;

    const isAdmin = user.role === "ADMIN";
    const navItems = [
        { key: "queue", label: "Queue dashboard", icon: "queue" },
        { key: "walkin", label: "Walk-in", icon: "walkin" },
        { key: "history", label: "History", icon: "history" },
        ...(isAdmin
            ? [
                  { key: "patients", label: "Registered patients", icon: "patients" },
                  { key: "clinics", label: "Clinic management", icon: "clinic" },
                  { key: "staff", label: "Staff management", icon: "staff" },
                  { key: "audit", label: "Audit logs", icon: "audit" }
              ]
            : [])
    ];

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <div className="brand-row">
                    <img className="brand-mark" src="/q-guide-logo.png" alt="" />
                    <div>
                        <strong>Q-Guide</strong>
                        <span>OPD management</span>
                    </div>
                </div>
                <div className="nav-label">WORKSPACE</div>
                <nav className="side-nav" aria-label="Main navigation">
                    {navItems.map((item) => (
                        <button
                            key={item.key}
                            className={`nav-item ${page === item.key ? "active" : ""}`}
                            onClick={() => setPage(item.key)}
                        >
                            <span className="nav-icon" aria-hidden="true">
                                <Icon name={item.icon} />
                            </span>
                            <span>{item.label}</span>
                        </button>
                    ))}
                    <a
                        className="nav-item display-link"
                        href={
                            !isAdmin && staffClinicCode
                                ? `${DISPLAY_URL}?clinic=${encodeURIComponent(staffClinicCode)}`
                                : DISPLAY_URL
                        }
                        target="_blank"
                        rel="noreferrer"
                        title={
                            !isAdmin && staffClinicCode
                                ? "Open the Now Serving board for your clinic"
                                : "Open the Now Serving board for the waiting-area TV"
                        }
                    >
                        <span className="nav-icon" aria-hidden="true">
                            <Icon name="tv" />
                        </span>
                        <span>TV display ↗</span>
                    </a>
                </nav>
                <div className="sidebar-bottom">
                    <div className="user-chip">
                        <div className="avatar">
                            {(user.fullName || user.username || "U").slice(0, 1).toUpperCase()}
                        </div>
                        <div className="user-info">
                            <strong>{user.fullName || user.username}</strong>
                            <span>{user.role}</span>
                        </div>
                    </div>
                    <button className="nav-item logout" onClick={() => setLogoutConfirm(true)}>
                        <span className="nav-icon" aria-hidden="true">
                            <Icon name="logout" />
                        </span>
                        <span>Sign out</span>
                    </button>
                    <p className="sidebar-note">
                        Local development build
                        <br />
                        Use approved hospital data only.
                    </p>
                </div>
            </aside>

            <main className="main-panel">
                <header className="topbar" style={{ "--topbar-bg": `url(${topbarImg})` }}>
                    <div>
                        <p className="eyebrow">EASTERN VISAYAS MEDICAL CENTER · OPD</p>
                        <h1>{navItems.find((item) => item.key === page)?.label || "Q-Guide"}</h1>
                        <p className="topbar-greeting">{greetingLine(user)}</p>
                    </div>
                    {isAdmin && <ConnectedDevicesCard request={request} />}
                    <div className="topbar-right">
                        <span className="session-pill">
                            <span className="connection-dot" /> API session active
                        </span>
                        <span className="role-pill">{user.role}</span>
                    </div>
                </header>
                {notice && (
                    <div className={`alert ${notice.type}`} role="status">
                        {notice.message}
                    </div>
                )}
                <div className="page-content">
                    {page === "queue" && (
                        <QueuePage request={request} showNotice={showNotice} isAdmin={isAdmin} />
                    )}
                    {page === "walkin" && <WalkInPage request={request} isAdmin={isAdmin} />}
                    {page === "history" && <HistoryPage request={request} isAdmin={isAdmin} />}
                    {page === "patients" && isAdmin && (
                        <PatientsPage request={request} showNotice={showNotice} />
                    )}
                    {page === "clinics" && isAdmin && (
                        <ClinicsPage request={request} showNotice={showNotice} />
                    )}
                    {page === "staff" && isAdmin && (
                        <StaffPage request={request} showNotice={showNotice} currentUser={user} />
                    )}
                    {page === "audit" && isAdmin && <AuditPage request={request} showNotice={showNotice} />}
                </div>
                <footer className="page-footer">
                    Q-Guide · Development interface · Confirm clinic locations with authorized EVMC personnel.
                </footer>
            </main>

            {logoutConfirm && (
                <ConfirmDialog
                    title="Sign out?"
                    message="Your dashboard session will be cleared from this browser tab."
                    onCancel={() => setLogoutConfirm(false)}
                    onConfirm={signOut}
                    confirmLabel="Sign out"
                />
            )}
        </div>
    );
}

export default App;
