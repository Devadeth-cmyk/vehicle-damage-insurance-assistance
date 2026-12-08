import React, { useState } from 'react';
import {
  ArrowRight, Camera, ClipboardCheck, FileText, Menu, ShieldCheck,
  Wrench, ScanLine, ClipboardList, X, Gauge,
} from 'lucide-react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import './customer-home.css';

interface ServiceCenterHomeProps {
  onOpenLogin: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV = [
  { label: 'Home', href: '#service-top' },
  { label: 'Workflow', href: '#service-workflow' },
  { label: 'Tools', href: '#service-tools' },
  { label: 'FAQs', href: '#service-faqs' },
];

const HIGHLIGHTS = [
  { icon: ClipboardCheck, text: 'Review assigned claims' },
  { icon: Camera, text: 'Capture vehicle evidence' },
  { icon: Wrench, text: 'Prepare repair estimates' },
];

const TRUST = [
  { icon: ScanLine, title: 'AI-assisted assessment', text: 'Review detected damage and supporting findings' },
  { icon: ClipboardList, title: 'Technician-led review', text: 'Confirm findings and record workshop observations' },
  { icon: FileText, title: 'Structured claim package', text: 'Keep assessment and repair details together' },
];

const STEPS = [
  { title: 'Sign in to your workspace', text: 'Access the service-center portal using your authorized account.' },
  { title: 'Open an assigned claim', text: 'Review the customer’s incident details and submitted documents.' },
  { title: 'Capture and assess damage', text: 'Use the technician workflow to capture vehicle photos and run the AI assessment.' },
  { title: 'Review and prepare', text: 'Verify findings, enter repair details and prepare the claim package.' },
];

const FEATURES = [
  { icon: ClipboardCheck, title: 'Claim workspace', text: 'View claims assigned to your service center and inspect their current progress.' },
  { icon: Camera, title: 'Vehicle photo capture', text: 'Capture damage evidence from the technician workflow using a supported camera.' },
  { icon: ScanLine, title: 'AI damage assessment', text: 'Run an AI-assisted assessment and inspect detected parts, damage types and severity.' },
  { icon: Wrench, title: 'Technician review', text: 'Review AI findings, record observations and confirm the items that need attention.' },
  { icon: Gauge, title: 'Repair estimation', text: 'Prepare repair line items with parts and labour costs for workshop review.' },
  { icon: FileText, title: 'Claim package', text: 'Review the assessment and repair information assembled for the claim package.' },
];

const FAQS = [
  { q: 'Who can access the Service Center portal?', a: 'The portal is intended for authorized service-center users. Sign in with the account credentials provided for your service center.' },
  { q: 'What happens after I sign in?', a: 'You will enter the existing Service Center workspace, where you can view assigned claims and continue the available assessment and technician workflows.' },
  { q: 'Can the AI assessment replace technician review?', a: 'No. AI findings are intended to assist the process. A technician should review the findings and enter or confirm workshop details.' },
  { q: 'Can I prepare a repair estimate?', a: 'The portal includes a repair-estimation workflow where the service center can review repair items and enter parts and labour costs.' },
];

export const ServiceCenterHome: React.FC<ServiceCenterHomeProps> = ({
  onOpenLogin, theme, onToggleTheme,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="ch" id="service-top">
      <header className="ch-header">
        <div className="ch-header-in">
          <a href="#service-top" className="ch-logo" aria-label="AutoInsight Service Center home">
            <Logo width={190} backplate={theme === 'dark'} />
          </a>
          <span className="ch-tag">Service Center Workspace</span>

          <nav className={`ch-nav${menuOpen ? ' open' : ''}`} aria-label="Main navigation">
            {NAV.map((item, index) => (
              <a
                key={item.href}
                href={item.href}
                className={index === 0 ? 'active' : ''}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="ch-actions">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button type="button" className="ch-account-btn" onClick={onOpenLogin}>
              Service Center Login <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="ch-burger"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((value) => !value)}
            >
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
                <span>Smarter vehicle</span>
                <span className="blue">assessment starts here</span>
              </h1>
              <p className="ch-lede">
                Manage assigned insurance claims, capture vehicle damage evidence,
                review AI-assisted findings and prepare repair estimates through one
                connected service-center workspace.
              </p>

              <ul className="ch-highlights">
                {HIGHLIGHTS.map(({ icon: Icon, text }) => (
                  <li key={text}>
                    <span className="ch-ico"><Icon size={22} /></span>
                    {text}
                  </li>
                ))}
              </ul>

              <div className="ch-cta-row">
                <button type="button" className="ch-cta" onClick={onOpenLogin}>
                  Open Service Center Portal <ArrowRight size={18} />
                </button>
                <span className="ch-hand" aria-hidden="true">
                  <ShieldCheck size={22} /> Authorized service-center access
                </span>
              </div>
            </div>

            <div className="ch-photo">
              <img
                src="/car-hero.jpg"
                width={1400}
                height={900}
                alt="Vehicle inspection visual representing damage assessment"
              />
              <div className="ch-shield" aria-hidden="true">
                <ShieldCheck size={46} strokeWidth={1.6} />
              </div>
              <div className="ch-chip"><span className="ch-dot" />Service Center Workflow</div>
              <div className="ch-sample">
                <b>Assessment workflow</b>
                <span><i>1</i>Evidence capture<em>Photos</em></span>
                <span><i>2</i>AI assessment<em>Review</em></span>
                <span><i>3</i>Repair estimate<em>Workshop</em></span>
              </div>
            </div>
          </div>

          <div className="ch-trust">
            {TRUST.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon size={26} />
                <p><b>{title}</b>{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="ch-section" id="service-workflow">
          <h2>How the service-center workflow works</h2>
          <p className="ch-sub">A guided process from assigned claim to repair documentation.</p>
          <ol className="ch-steps">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <span className="ch-num">{index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="ch-section ch-alt" id="service-tools">
          <h2>Tools for your service team</h2>
          <p className="ch-sub">The key workflows available in the AutoInsight Service Center portal.</p>
          <div className="ch-grid">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <span className="ch-ico"><Icon size={22} /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="ch-section" id="service-faqs">
          <h2>Frequently asked questions</h2>
          <div className="ch-faq">
            {FAQS.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
          <div className="ch-cta-row" style={{ marginTop: 32 }}>
            <button type="button" className="ch-cta" onClick={onOpenLogin}>
              Sign in to continue <ArrowRight size={18} />
            </button>
          </div>
        </section>
      </main>

      <footer className="ch-footer">
        <Logo width={170} backplate={theme === 'dark'} />
        <span>© 2026 AutoInsight. Smarter assessment, smoother repairs.</span>
      </footer>
    </div>
  );
};

export default ServiceCenterHome;
