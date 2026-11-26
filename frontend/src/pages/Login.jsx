import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Brand, useIndicator } from '../ui.jsx';

export function Login() {
  const { login } = useAuth();
  const [step, setStep] = useState('identify');   // 'identify' | 'verify'
  const [mode, setMode] = useState('healthId');   // 'healthId' | 'phone'
  const [value, setValue] = useState('');
  const [challengeId, setChallengeId] = useState(null);
  const [sentTo, setSentTo] = useState('');
  const [devOtp, setDevOtp] = useState(null);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const segRef = useIndicator(`${mode}:${step}`);

  async function requestOtp(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const payload = mode === 'healthId' ? { healthId: value.trim() } : { phone: value.trim() };
      const res = await api.requestOtp(payload);
      if (res.challengeId) {
        setChallengeId(res.challengeId);
        setSentTo(res.sentTo || '');
        setDevOtp(res.devOtp || null);
        setStep('verify');
      } else {
        // Generic response: we can't tell whether the record exists. Guide the user.
        setError('If your details match a record, a code was sent. Check your phone, then continue.');
      }
    } catch (err) {
      setError(err.data?.retryAfterSeconds
        ? `Please wait ${err.data.retryAfterSeconds}s before requesting another code.`
        : err.message);
    } finally { setBusy(false); }
  }

  async function verifyOtp(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api.verifyOtp({ challengeId, otp: otp.trim() });
      login(res.token, res.patient, res.lookup);
    } catch (err) {
      const left = err.data?.attemptsRemaining;
      setError(left != null ? `${err.message} (${left} attempts left)` : err.message);
    } finally { setBusy(false); }
  }

  const byId = mode === 'healthId';

  return (
    <div className="prs prs-login">
      <main className="prs-authcard prs-rise">
        <Brand label="Nepal Health Portal" />
        <h1>{step === 'identify' ? 'Sign in to your record' : 'Enter your code'}</h1>
        <p className="prs-muted">
          {step === 'identify' && 'View your hospital visits, lab reports and documents.'}
          {step === 'verify' && (sentTo ? <>We sent a 6-digit code to <strong>{sentTo}</strong>.</> : 'Enter the 6-digit code to continue.')}
        </p>

        {step === 'identify' && (
          <form onSubmit={requestOtp}>
            <div className="prs-seg" role="group" aria-label="Sign in with" ref={segRef}>
              {[['healthId', 'Health ID'], ['phone', 'Phone number']].map(([id, label]) => (
                <button type="button" key={id} data-on={mode === id} aria-pressed={mode === id} className={mode === id ? 'on' : ''}
                  onClick={() => { setMode(id); setValue(''); setError(''); }}>{label}</button>
              ))}
            </div>
            <label className="prs-label-text" htmlFor="login-id">{byId ? 'Health ID' : 'Mobile number'}</label>
            <div className="prs-field">
              <input
                id="login-id"
                autoFocus
                inputMode={byId ? 'numeric' : 'tel'}
                placeholder={byId ? '11-digit Health ID' : '98XXXXXXXX'}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            </div>
            <button className={`prs-btn ${busy ? 'busy' : ''}`} disabled={busy || !value.trim()}>
              {busy && <span className="prs-spinner" aria-hidden="true" />}{busy ? 'Sending' : 'Send code'}
            </button>
          </form>
        )}

        {step === 'verify' && (
          <form onSubmit={verifyOtp}>
            {devOtp && <div className="prs-devhint">Demo code<code>{devOtp}</code></div>}
            <label className="prs-label-text" htmlFor="login-code">Verification code</label>
            <div className="prs-field">
              <input
                id="login-code"
                className="prs-code"
                autoFocus
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={8}
                placeholder="000000"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>
            <button className={`prs-btn ${busy ? 'busy' : ''}`} disabled={busy || otp.length < 4}>
              {busy && <span className="prs-spinner" aria-hidden="true" />}{busy ? 'Verifying' : 'Verify and sign in'}
            </button>
            <button type="button" className="prs-btn ghost" onClick={() => { setStep('identify'); setOtp(''); setDevOtp(null); setError(''); }}>
              Use a different ID
            </button>
          </form>
        )}

        {error && <div className="prs-alert" role="alert">{error}</div>}
      </main>
      <p className="prs-authfoot">Your records are private. This session ends when you close the tab.</p>
    </div>
  );
}
