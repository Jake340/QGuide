// Sign-in screen for staff and administrators.
import { useState } from "react";
import { getErrorMessage } from "../utils/queueHelpers.js";
import loginBg from "../assets/qguide-login-bg-clear.jpg";

export function LoginScreen({ onLogin }) {
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit(event) {
        event.preventDefault();
        setError("");
        setBusy(true);
        try {
            await onLogin(identifier.trim(), password);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="login-shell" style={{ "--login-bg": `url(${loginBg})` }}>
            <aside className="login-hero" aria-hidden="true">
                <span className="login-hero-pill">
                    <span className="login-hero-dot" />
                    Q-GUIDE · SMART PATIENT QUEUING
                </span>
                <p className="login-hero-title">
                    Smarter Queues.
                    <span>Shorter Waits.</span>
                </p>
                <span className="login-hero-bar" />
                <p className="login-hero-sub">Eastern Visayas Medical Center • Outpatient Department</p>
            </aside>
            <section className="login-card">
                <div className="login-brand">
                    <img className="login-logo" src="/q-guide-logo.png" alt="" />
                    <div>
                        <p className="eyebrow">EVMC · OUTPATIENT DEPARTMENT</p>
                        <h1>Q-Guide Dashboard</h1>
                    </div>
                </div>
                <p className="muted">Sign in with your authorized staff or administrator account.</p>
                <form onSubmit={submit} className="form-stack">
                    <label>
                        Username or email
                        <input
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            autoComplete="username"
                            required
                        />
                    </label>
                    <label>
                        Password
                        <div className="password-field">
                            <input
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="current-password"
                                required
                            />
                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword((shown) => !shown)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                title={showPassword ? "Hide password" : "Show password"}
                            >
                                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
                                    <circle cx="12" cy="12" r="3" />
                                    {showPassword && <path d="M4 4l16 16" />}
                                </svg>
                            </button>
                        </div>
                    </label>
                    {error && (
                        <div className="alert error" role="alert">
                            {error}
                        </div>
                    )}
                    <button type="submit" className="button primary full" disabled={busy}>
                        {busy ? "Signing in…" : "Sign in"}
                    </button>
                </form>
                <p className="login-footnote">
                    Development dashboard · Use fictional records during testing.
                </p>
            </section>
        </main>
    );
}
