import React from 'react';

interface LogoProps {
  width?: number;
  backplate?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ width = 190, backplate = false }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: backplate ? 4 : 0,
      borderRadius: backplate ? 7 : 0,
      background: backplate ? '#fff' : 'transparent',
      flex: '0 0 auto',
    }}
  >
    <img
      src="/autoinsight-logo.png"
      alt="AutoInsight"
      width={width}
      style={{ display: 'block', width, maxWidth: '100%', height: 'auto', objectFit: 'contain' }}
    />
  </span>
);
