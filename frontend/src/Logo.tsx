import React from 'react';

export const LogoMark: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect width="48" height="48" rx="11" fill="#1D4ED8" />
    <path d="M8 16v-5a3 3 0 0 1 3-3h5M32 8h5a3 3 0 0 1 3 3v5M40 32v5a3 3 0 0 1-3 3h-5M16 40h-5a3 3 0 0 1-3-3v-5"
      stroke="#9DC1FF" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M12 31v-3.6c0-1 .6-1.8 1.5-2.1L17 24l2.4-3.8c.4-.7 1.1-1 1.8-1h5.6c.7 0 1.4.3 1.8 1L31 24l4.5 1.3c.9.3 1.5 1.1 1.5 2.1V31z" fill="#fff" />
    <circle cx="17.5" cy="31" r="3.2" fill="#1D4ED8" stroke="#fff" strokeWidth="1.8" />
    <circle cx="30.5" cy="31" r="3.2" fill="#1D4ED8" stroke="#fff" strokeWidth="1.8" />
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.3 }}>
    <LogoMark size={size} />
    <span style={{ font: `800 ${size * 0.62}px/1 var(--font-family, system-ui)`, letterSpacing: '-0.03em', color: 'var(--ch-navy, #0B1B4B)' }}>
      Auto<span style={{ color: 'var(--ch-blue, #1D4ED8)' }}>Insight</span>
    </span>
  </span>
);
