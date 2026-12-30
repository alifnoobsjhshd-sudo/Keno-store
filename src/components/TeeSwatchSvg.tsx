interface TeeSwatchSvgProps {
  bodyHex: string;
  trimHex: string;
  className?: string;
}

export function TeeSwatchSvg({
  bodyHex,
  trimHex,
  className = 'h-12 w-12',
}: TeeSwatchSvgProps) {
  const isLight = bodyHex.toLowerCase() === '#ffffff' || bodyHex.toLowerCase() === '#fbf8fa';
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle soft drop shadow */}
      <ellipse cx="32" cy="57" rx="16" ry="3" fill="rgba(225,29,116,0.12)" />
      {/* Garment silhouette */}
      <path
        d="M22.5 11.5L13 15.5L5.5 26L14 31.5L18.5 25.5V52.5C18.5 53.6 19.4 54.5 20.5 54.5H43.5C44.6 54.5 45.5 53.6 45.5 52.5V25.5L50 31.5L58.5 26L51 15.5L41.5 11.5C39.2 15.4 35.8 17 32 17C28.2 17 24.8 15.4 22.5 11.5Z"
        fill={bodyHex}
        stroke={isLight ? '#e4c7d3' : 'rgba(24,24,27,0.12)'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Left/Right fold shading */}
      <path
        d="M18.5 25.5V52.5H23V23L18.5 25.5Z"
        fill="rgba(0,0,0,0.045)"
      />
      <path
        d="M45.5 25.5V52.5H41V23L45.5 25.5Z"
        fill="rgba(0,0,0,0.045)"
      />
      {/* Ribbed collar curve */}
      <path
        d="M22.5 11.5C24.8 15.4 28.2 17 32 17C35.8 17 39.2 15.4 41.5 11.5"
        stroke={trimHex}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Mini Keno chest mark */}
      <path
        d="M28.5 28V38M35 28.5L29.5 33L35.5 37.8"
        stroke={trimHex}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
