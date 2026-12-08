import React, { useEffect, useState } from 'react';
import { api, saveAuthToken, type User } from './api';
import { ArrowLeft, ArrowRight, Building2, CarFront, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { Logo } from './Logo';

type Portal = 'customer' | 'service_center' | 'admin';

interface AuthModalProps {
  portal: Portal;
  initialMode?: 'login' | 'register';
  onLoginSuccess: (user: User, token: string) => void;
  onBack?: () => void;
}

const portalCopy = {
  customer: {
    description: 'Access your vehicles, claims, and claim updates.',
    eyebrow: 'POLICYHOLDER PORTAL',
    icon: CarFront,
  },
  service_center: {
    description: 'Review assigned claims and manage repair assessments.',
    eyebrow: 'TECHNICIAN WORKSPACE',
    icon: Building2,
  },
  admin: {
    description: 'Sign in to manage service-center organizations and platform access.',
    eyebrow: 'PLATFORM ADMINISTRATION',
    icon: LockKeyhole,
  },
} as const;

export const AuthModal: React.FC<AuthModalProps> = ({ portal, initialMode = 'login', onLoginSuccess, onBack }) => {
  const [isRegister, setIsRegister] = useState(initialMode === 'register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceCenters, setServiceCenters] = useState<Array<{ id: number; name: string; city?: string | null; state?: string | null }>>([]);
  const [serviceCenterId, setServiceCenterId] = useState('');
  const [serviceCenterCode, setServiceCenterCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Please wait...');
  const [rememberMe, setRememberMe] = useState(false);
  const [showResetHelp, setShowResetHelp] = useState(false);
  const registrationDisabled = portal === 'admin';

  useEffect(() => {
    setIsRegister(initialMode === 'register');
    setError('');
  }, [portal, initialMode]);

  useEffect(() => {
    if (portal !== 'service_center' || !isRegister) return;
    api.get('/service-centers/options')
      .then((response) => setServiceCenters(response.data))
      .catch(() => setError('Could not load registered service centers. Please try again later.'));
  }, [portal, isRegister]);

  const formatErrorMsg = (detail: unknown): string => {
    if (!detail) return '';
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return detail.map((item: any) => item.msg || JSON.stringify(item)).join(', ');
    return JSON.stringify(detail);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    setLoadingMessage(isRegister ? 'Creating your account...' : 'Signing you in...');
    // Public API instances can take several seconds to wake after inactivity.
    // Keep the customer informed while Axios waits, and fail with a clear
    // message instead of leaving the submit button spinning indefinitely.
    const slowConnectionTimer = window.setTimeout(() => {
      setLoadingMessage('Connecting to the account service...');
    }, 5000);
    const wakingServiceTimer = window.setTimeout(() => {
      setLoadingMessage('The service is starting up. This can take a little longer...');
    }, 15000);

    try {
      if (isRegister && !registrationDisabled) {
        const response = await api.post('/auth/register', {
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          phone: phone.trim() || undefined,
          portal,
          ...(portal === 'service_center' ? { service_center_id: Number(serviceCenterId) } : {}),
          ...(portal === 'service_center' ? { service_center_code: serviceCenterCode.trim() } : {}),
        }, { timeout: 90000 });
        const token = response.data?.access_token;
        if (!token) {
          setError('Your account was created, but sign-in could not be completed. Please sign in.');
          setIsRegister(false);
          return;
        }
        saveAuthToken(token, true);
        const profile = await api.get('/users/me', { headers: { Authorization: `Bearer ${token}` }, timeout: 90000 });
        onLoginSuccess(profile.data, token);
      } else {
        const response = await api.post('/auth/login', {
          email: email.trim(),
          password,
          portal: portal === 'admin' ? 'admin' : portal,
        }, { timeout: 90000 });
        const token = response.data.access_token;
        saveAuthToken(token, rememberMe);
        const profile = await api.get('/users/me', { headers: { Authorization: `Bearer ${token}` }, timeout: 90000 });
        onLoginSuccess(profile.data, token);
      }
    } catch (requestError: any) {
      const detail = requestError.response?.data?.detail;
      setError(requestError.code === 'ECONNABORTED'
        ? 'The account service did not respond within 90 seconds. It may be waking up; please try again. If you were registering, try signing in first in case the account was created.'
        : detail
        ? formatErrorMsg(detail)
        : isRegister
          ? requestError.response
            ? 'Account creation failed. Please check the details and try again.'
            : 'Could not reach the account service. Check your connection and try again.'
          : requestError.response
            ? 'We could not sign you in. Check your details and make sure you selected the correct portal.'
            : 'Could not reach the account service. Check your connection and try again.');
    } finally {
      window.clearTimeout(slowConnectionTimer);
      window.clearTimeout(wakingServiceTimer);
      setLoading(false);
      setLoadingMessage('Please wait...');
    }
  };

  const copy = portalCopy[portal];
  const PortalIcon = copy.icon;
  return (
    <main className="auth-shell">
      <section className={`auth-card ${portal}`}>
        {onBack && (
          <a
            className="auth-back-home"
            href="/"
            onClick={(event) => {
              event.preventDefault();
              onBack();
            }}
          >
            <span className="auth-back-home-icon"><ArrowLeft size={14} aria-hidden="true" /></span>
            <span>Back to home</span>
          </a>
        )}
        <div className="auth-card-heading">
          <span className={`auth-large-icon ${portal}`}><PortalIcon size={27} /></span>
          <span className="auth-eyebrow">{copy.eyebrow}</span>
          <h1><Logo width={165} backplate /></h1>
          <p>{isRegister
            ? portal === 'customer'
              ? 'Create your customer policyholder account.'
              : 'Create an account for your service center team.'
            : copy.description}</p>
        </div>

        {error && <div className="auth-error" role="alert">{error}</div>}

        <form className="auth-form" onSubmit={handleSubmit}>
        {isRegister && !registrationDisabled && (
            <>
              <label className="auth-field">
                <span>Full name</span>
                <span className="auth-input-wrap"><UserRound size={17} /><input required autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your name" /></span>
              </label>
              <label className="auth-field">
                <span>Mobile number <small>Optional</small></span>
                <span className="auth-input-wrap"><Phone size={17} /><input autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Your phone number" /></span>
              </label>
            </>
          )}
        {isRegister && !registrationDisabled && portal === 'service_center' && (
            <label className="auth-field">
              <span>Service center organization</span>
              <span className="auth-input-wrap"><Building2 size={17} /><select required value={serviceCenterId} onChange={(event) => setServiceCenterId(event.target.value)}>
                <option value="">Choose your organization</option>
                {serviceCenters.map((center) => <option key={center.id} value={center.id}>{center.name}{center.city ? ` - ${center.city}` : ''}{center.state ? `, ${center.state}` : ''}</option>)}
              </select></span>
              {serviceCenters.length === 0 && <small>Organizations must be created by a platform administrator before staff can register.</small>}
            </label>
          )}
        {isRegister && !registrationDisabled && portal === 'service_center' && (
            <label className="auth-field">
              <span>Organization invitation code</span>
              <span className="auth-input-wrap"><LockKeyhole size={17} /><input required value={serviceCenterCode} onChange={(event) => setServiceCenterCode(event.target.value)} placeholder="Provided by your service-center administrator" /></span>
            </label>
          )}
          <label className="auth-field">
            <span>Email address</span>
            <span className="auth-input-wrap"><Mail size={17} /><input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></span>
          </label>
          <label className="auth-field">
            <span>Password</span>
            <span className="auth-input-wrap"><LockKeyhole size={17} /><input required type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /></span>
          </label>
          {!isRegister && (
            <div className="auth-login-options">
              <label className="auth-remember">
                <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
                <span>Remember me</span>
              </label>
              <button className="auth-forgot-link" type="button" onClick={() => setShowResetHelp((visible) => !visible)}>Forgot password?</button>
            </div>
          )}
          {showResetHelp && !isRegister && (
            <p className="auth-reset-help" role="status">Self-service password reset isn’t configured yet. Please contact your account administrator for help.</p>
          )}
          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? loadingMessage : isRegister && !registrationDisabled ? (portal === 'customer' ? 'Create customer account' : 'Create service center account') : 'Sign in securely'}
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>

        {!registrationDisabled && <div className="auth-card-footer">
          <button type="button" onClick={() => { setError(''); setIsRegister((current) => !current); }}>
            {isRegister
              ? 'Already registered? Sign in'
              : portal === 'customer'
                ? 'New to AutoInsight? Create a customer account'
                : 'New service center? Register your team'}
          </button>
        </div>}
        <p className="auth-privacy-note"><LockKeyhole size={13} /> Protected sign-in · Access is limited by account role</p>
      </section>
    </main>
  );
};
