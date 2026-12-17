/** The name, drawn instead of typeset: three letters, all made of one line and one circle. Takes the colour of the text around it. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <svg role="img" aria-label="nomono" viewBox="0 0 732 100" fill="none" stroke="currentColor" strokeWidth={20} className={className}>
      <path d="M10 0V100M10 50A40 40 0 0 1 90 50V100" />
      <circle cx="166" cy="50" r="40" />
      <path d="M242 0V100M242 43A33 33 0 0 1 308 43V100M308 43A33 33 0 0 1 374 43V100" />
      <circle cx="450" cy="50" r="40" />
      <path d="M526 0V100M526 50A40 40 0 0 1 606 50V100" />
      <circle cx="682" cy="50" r="40" />
    </svg>
  );
}
