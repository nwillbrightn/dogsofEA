export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="9.5" cy="11" r="2.7" fill="currentColor" />
      <circle cx="16" cy="8.2" r="2.8" fill="currentColor" />
      <circle cx="22.5" cy="11" r="2.7" fill="currentColor" />
      <circle cx="25.2" cy="16.4" r="2.3" fill="currentColor" />
      <circle cx="6.8" cy="16.4" r="2.3" fill="currentColor" />
      <path
        d="M16 14.2C12.2 14.2 9.2 17.5 9.2 21.1C9.2 23.8 11.4 25.4 13.7 25.1C14.7 25 15.3 24.6 16 24.6C16.7 24.6 17.3 25 18.3 25.1C20.6 25.4 22.8 23.8 22.8 21.1C22.8 17.5 19.8 14.2 16 14.2Z"
        fill="currentColor"
      />
    </svg>
  );
}
