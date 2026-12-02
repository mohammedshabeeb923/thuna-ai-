import React from 'react';

export function ThunaLogo({
  size = 40,
  inverted = false,
  className = '',
}: {
  size?: number;
  inverted?: boolean;
  className?: string;
}) {
  const bg = inverted ? '#FFFFFF' : '#0A0A0A';
  const fg = inverted ? '#0A0A0A' : '#FFFFFF';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="THUNA AI Logo"
    >
      <rect width="48" height="48" rx="14" fill={bg} />
      {/* Outer protective shield contour */}
      <path
        d="M24 9.5L36.5 14.5V23.8C36.5 31.1 31.1 36.8 24 39.2C16.9 36.8 11.5 31.1 11.5 23.8V14.5L24 9.5Z"
        stroke={fg}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Companion heartbeat / voice wave + supportive core */}
      <path
        d="M16.5 24.5H20.2L22.3 19.2L25.6 29.4L28.1 24.5H31.5"
        stroke={fg}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="15.5" r="1.6" fill={fg} />
    </svg>
  );
}
