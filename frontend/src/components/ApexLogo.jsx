export function ApexLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="APEX OEM CR Logo"
      className="shrink-0"
    >
      <path
        d="M20 2.5L35.155 11.25V28.75L20 37.5L4.845 28.75V11.25L20 2.5Z"
        fill="#09090B"
        stroke="#6D28D9"
        strokeWidth="2"
      />
      <path
        d="M20 9.5L29 26.5H23.6L20 19.2L16.4 26.5H11L20 9.5Z"
        fill="#FFFFFF"
      />
      <circle cx="20" cy="27.5" r="2.4" fill="#9D00FF" />
    </svg>
  );
}

export default ApexLogo;
