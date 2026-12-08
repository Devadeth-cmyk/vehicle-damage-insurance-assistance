import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Camera, ChevronDown, Cpu, FileText, Headset, ListChecks, Menu, MessageSquare,
  ReceiptText, ScanLine, ShieldCheck, UserRound, Wrench, X,
} from 'lucide-react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import './customer-home.css';

type AuthMode = 'login' | 'register';

interface CustomerHomeProps {
  onOpenAuth: (mode: AuthMode) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV = [
  { label: 'Home', href: '#top' },
  { label: 'How it works', href: '#how' },
  { label: 'Features', href: '#features' },
  { label: 'FAQs', href: '#faqs' },
];

const HIGHLIGHTS = [
  { icon: Camera, text: 'Instant damage reporting' },
  { icon: Cpu, text: 'AI-powered assessment' },
  { icon: Wrench, text: 'Repair support and tracking' },
];

const TRUST = [
  { icon: ScanLine, title: 'Photo-based detection', text: 'Damaged parts found from your photos' },
  { icon: ReceiptText, title: 'Itemised estimates', text: 'Severity and repair cost for each part' },
  { icon: Headset, title: 'Support when you need it', text: 'Ask the assistant about your policy' },
];

// Detection boxes in the 1400x900 coordinate space of /car-hero.jpg
const BOXES = [
  { x: 385, y: 415, w: 280, h: 80, d: 1.4 },
  { x: 90, y: 561, w: 372, h: 98, d: 1.3 },
  { x: 660, y: 350, w: 180, h: 110, d: 1.7 },
];

const STEPS = [
  { title: 'Create your account', text: 'Register once and add your vehicle and policy details.' },
  { title: 'Report the damage', text: 'Describe what happened and upload clear photos of the vehicle.' },
  { title: 'Get an AI assessment', text: 'Damaged parts are detected and an itemised estimate is prepared.' },
  { title: 'Track the repair', text: 'Follow your claim from review to repair in one place.' },
];

const FEATURES = [
  { icon: ScanLine, title: 'Damage detection', text: 'Finds damaged parts in your photos and marks where they are.' },
  { icon: ReceiptText, title: 'Repair estimates', text: 'Severity, confidence and an estimated cost for every finding.' },
  { icon: ListChecks, title: 'Claim tracking', text: 'A clear status for each claim, from submission to settlement.' },
  { icon: FileText, title: 'Claim documents', text: 'Keep reports and supporting documents together and download the package.' },
  { icon: MessageSquare, title: 'Insurance assistant', text: 'Ask about coverage, deductibles and the documents you need.' },
  { icon: Wrench, title: 'Service-centre handoff', text: 'Assessments go to a technician who can verify the findings.' },
];

const FAQS = [
  { q: 'How do I report vehicle damage?', a: 'Create an account, add your vehicle, then start a new claim. You will be asked for incident details and photos.' },
  { q: 'How does the AI assessment work?', a: 'The system looks for damaged parts in your photos and rates how severe each one is. You get an itemised estimate with a confidence figure for every finding.' },
  { q: 'Is the estimate final?', a: 'No. It is a starting point. A service centre can verify the findings before any repair or claim decision.' },
  { q: 'Which photos work best?', a: 'Take clear, well-lit photos from several angles, with the whole vehicle in frame and close-ups of each damaged area.' },
];

const Robot: React.FC = () => (
  <svg width="58" height="64" viewBox="0 0 58 64" fill="none" aria-hidden="true">
    <path d="M29 4v7" stroke="#1D4ED8" strokeWidth="3" strokeLinecap="round" />
    <circle cx="29" cy="4" r="3" fill="#60A5FA" />
    <rect x="7" y="11" width="44" height="34" rx="14" fill="#fff" stroke="#BFD3F8" strokeWidth="2" />
    <rect x="13" y="19" width="32" height="18" rx="9" fill="#0B1B4B" />
    <circle cx="23" cy="28" r="3" fill="#7DD3FC" /><circle cx="35" cy="28" r="3" fill="#7DD3FC" />
    <rect x="17" y="47" width="24" height="14" rx="7" fill="#fff" stroke="#BFD3F8" strokeWidth="2" />
    <rect x="1" y="22" width="5" height="12" rx="2.5" fill="#1D4ED8" /><rect x="52" y="22" width="5" height="12" rx="2.5" fill="#1D4ED8" />
  </svg>
);

export const CustomerHome: React.FC<CustomerHomeProps> = ({ onOpenAuth, theme, onToggleTheme }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeHref, setActiveHref] = useState('#top');
  const [accountOpen, setAccountOpen] = useState(false);
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setAccountOpen(false); setMenuOpen(false); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);

  return (
    <div className="ch" id="top">
      <header className="ch-header">
        <div className="ch-header-in">
          <a href="#top" className="ch-logo" aria-label="AutoInsight home"><Logo width={190} backplate={theme === 'dark'} /></a>
          <span className="ch-tag">Smarter assessment. Smoother repairs</span>

          <nav className={`ch-nav${menuOpen ? ' open' : ''}`} aria-label="Main">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} className={activeHref === item.href ? 'active' : ''} onClick={() => { setActiveHref(item.href); setMenuOpen(false); }}>{item.label}</a>
            ))}
          </nav>

          <div className="ch-actions">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <div className="ch-account" ref={accountRef}>
              <button type="button" className="ch-account-btn" aria-haspopup="menu" aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}>
                <UserRound size={16} /> My account <ChevronDown size={14} />
              </button>
              {accountOpen && (
                <div className="ch-menu" role="menu">
                  <button role="menuitem" type="button" onClick={() => onOpenAuth('login')}>Sign in</button>
                  <button role="menuitem" type="button" onClick={() => onOpenAuth('register')}>Create an account</button>
                </div>
              )}
            </div>
            <button type="button" className="ch-burger" aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="ch-hero">
          <div className="ch-hero-in">
            <div className="ch-copy">
              <h1>
                <span>Your vehicle damage</span>
                <span className="blue">assistance partner</span>
              </h1>
              <p className="ch-lede">Report damage, get an AI-powered assessment, and track your repair journey, all in one place.</p>

              <ul className="ch-highlights">
                {HIGHLIGHTS.map(({ icon: Icon, text }) => (
                  <li key={text}><span className="ch-ico"><Icon size={22} /></span>{text}</li>
                ))}
              </ul>

              <div className="ch-cta-row">
                <button type="button" className="ch-cta" onClick={() => onOpenAuth('register')}>
                  Report vehicle damage <ArrowRight size={18} />
                </button>
                <button type="button" className="ch-link" onClick={() => onOpenAuth('login')}>I already have an account</button>
                <span className="ch-hand" aria-hidden="true">
                  <svg width="46" height="22" viewBox="0 0 46 22" fill="none"><path d="M44 16C34 4 18 2 3 10m0 0l8-6M3 10l9 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  Get started in just a few clicks
                </span>
              </div>
            </div>

            <div className="ch-photo">
              <img src="/car-hero.jpg" width={1400} height={900} alt="A car with AI damage markers on the headlamp, bumper and front fender" />
              <svg className="ch-scan" viewBox="0 0 1400 900" aria-hidden="true">
                <g className="ch-beam"><rect x="-140" y="0" width="140" height="900" /><rect x="-4" y="0" width="5" height="900" /></g>
                {BOXES.map((b, i) => (
                  <g key={i} style={{ '--d': `${b.d}s` } as React.CSSProperties}>
                    <rect className="ch-box" x={b.x} y={b.y} width={b.w} height={b.h} rx="6" pathLength={1} />
                    <circle className="ch-pin" cx={b.x} cy={b.y} r="22" />
                    <text className="ch-pin-n" x={b.x} y={b.y + 8} textAnchor="middle">{i + 1}</text>
                  </g>
                ))}
              </svg>
              <div className="ch-shield" aria-hidden="true"><ShieldCheck size={46} strokeWidth={1.6} /></div>
              <div className="ch-chip"><span className="ch-dot" />AI scan complete · 3 areas found</div>
              <div className="ch-sample">
                <b>Sample assessment</b>
                <span><i>1</i>Headlamp<em>Minor</em></span>
                <span><i>2</i>Front bumper<em>Severe</em></span>
                <span><i>3</i>Left front fender<em>Moderate</em></span>
              </div>
            </div>
          </div>

          <div className="ch-trust">
            {TRUST.map(({ icon: Icon, title, text }) => (
              <div key={title}><Icon size={26} /><p><b>{title}</b>{text}</p></div>
            ))}
          </div>
        </section>

        <section className="ch-section" id="how">
          <h2>How it works</h2>
          <p className="ch-sub">From the first photo to the finished repair in four steps.</p>
          <ol className="ch-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}><span className="ch-num">{i + 1}</span><h3>{s.title}</h3><p>{s.text}</p></li>
            ))}
          </ol>
        </section>

        <section className="ch-section ch-alt" id="features">
          <h2>Features</h2>
          <p className="ch-sub">Everything you need for a vehicle damage claim.</p>
          <div className="ch-grid">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title}><span className="ch-ico"><Icon size={22} /></span><h3>{title}</h3><p>{text}</p></article>
            ))}
          </div>
        </section>

        <section className="ch-section" id="faqs">
          <h2>FAQs</h2>
          <div className="ch-faq">
            {FAQS.map((f) => (
              <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
            ))}
          </div>
        </section>
      </main>

      <footer className="ch-footer">
        <Logo width={170} backplate={theme === 'dark'} />
        <span>© 2026 AutoInsight. Smarter assessment, smoother repairs.</span>
      </footer>

      <div className="ch-chat">
        {bubbleOpen && (
          <div className="ch-bubble" role="dialog" aria-label="Chat prompt">
            <button type="button" className="ch-x" aria-label="Dismiss" onClick={() => setBubbleOpen(false)}><X size={14} /></button>
            <Robot />
            <div>
              <b>Hi there</b>
              <p>Need help with vehicle damage?</p>
              <button type="button" onClick={() => onOpenAuth('login')}>Chat with AutoInsight</button>
            </div>
          </div>
        )}
        <button type="button" className="ch-fab" aria-label={bubbleOpen ? 'Close assistant prompt' : 'Open assistant prompt'} aria-expanded={bubbleOpen} onClick={() => setBubbleOpen((v) => !v)}>
          <MessageSquare size={24} />
        </button>
      </div>
    </div>
  );
};

export default CustomerHome;
