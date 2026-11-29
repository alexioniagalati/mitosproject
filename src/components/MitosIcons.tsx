import { useId } from 'react';

interface MascotProps {
  size?: number;
  showSparkles?: boolean;
  animate?: boolean;
  className?: string;
}

/**
 * Exact mitos. Buddy mascot rendered with the uploaded SVG vector geometry and gradients.
 */
export function MitosBuddyMascot({
  size = 180,
  showSparkles = true,
  animate = true,
  className = '',
}: MascotProps) {
  const uid = useId().replace(/:/g, '');
  const gBody = `body-${uid}`;
  const gEarL = `earL-${uid}`;
  const gEarR = `earR-${uid}`;
  const gFace = `face-${uid}`;

  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="55 128 292 178"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Floating ground shadow */}
      <ellipse cx="201" cy="291" rx="43" ry="7" fill="var(--icon-circle-bg)" opacity="0.85" />

      <g className={animate ? 'mitos-float' : ''}>
        {/* Main soft cloud/head silhouette */}
        <path
          d="M130 196C130 174 142.333 162.333 167 161C172.333 143 184 135.333 202 138C218.667 138 230.667 146 238 162C263.333 164 276.333 177.333 277 202V228C276.333 256 252 270.333 204 271C154.667 271 130 256.667 130 228V196Z"
          fill={`url(#${gBody})`}
        />
        {/* Left headphone ear */}
        <ellipse cx="130" cy="221" rx="21" ry="31" fill="#8A7FA7" />
        <ellipse cx="125" cy="220" rx="18" ry="29" fill={`url(#${gEarL})`} />
        {/* Right headphone ear */}
        <ellipse cx="275" cy="220" rx="19" ry="29" fill="#8A7FA7" />
        <ellipse cx="280" cy="219" rx="14" ry="28" fill={`url(#${gEarR})`} />

        {/* Visor face screen */}
        <path
          d="M153 215C153 189.667 170 176.667 204 176C239.333 176 257 189 257 215V226C256.333 246 238.667 256.333 204 257C170 256.333 153 246 153 226V215Z"
          fill={`url(#${gFace})`}
          stroke="#E4D5ED"
          strokeWidth="2"
        />

        {/* Happy smiling eyes */}
        <path
          d="M172 216C178 204.667 184.333 204.667 191 216M218 216C224 204.667 230.333 204.667 237 216"
          stroke="#FFFDF3"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Rosy cheeks */}
        <ellipse cx="171" cy="232" rx="6" ry="3" fill="#EDB8BB" />
        <ellipse cx="238" cy="232" rx="6" ry="3" fill="#EDB8BB" />

        {/* Gentle smile */}
        <path
          d="M196 235C201.333 239 206.667 239 212 235"
          stroke="#FCDDEC"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      {showSparkles && (
        <g opacity="0.75">
          <path d="M70 170H74V175H79V179H74V184H70V179H65V175H70V170Z" fill="#B17EAB" />
          <path d="M323 235H326V239H330V242H326V246H323V242H319V239H323V235Z" fill="#B17EAB" />
        </g>
      )}

      <defs>
        <linearGradient id={gBody} x1="130" y1="137" x2="234" y2="281" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E5D7F0" />
          <stop offset="1" stopColor="#A09DC8" />
        </linearGradient>
        <linearGradient id={gEarL} x1="107" y1="191" x2="153" y2="227" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E9D7F0" />
          <stop offset="1" stopColor="#AA9DC8" />
        </linearGradient>
        <linearGradient id={gEarR} x1="266" y1="191" x2="307" y2="217" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E9D7F0" />
          <stop offset="1" stopColor="#AA9DC8" />
        </linearGradient>
        <linearGradient id={gFace} x1="153" y1="176" x2="232" y2="277" gradientUnits="userSpaceOnUse">
          <stop stopColor="#525677" />
          <stop offset="1" stopColor="#372D4D" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Exact stepped 3-node icon from Guide Me tile */
export function GuideStepsIcon({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="18" height="15" rx="5" stroke="currentColor" strokeWidth="3.2" />
      <rect x="29" y="29" width="18" height="15" rx="5" stroke="currentColor" strokeWidth="3.2" />
      <rect x="50" y="50" width="18" height="15" rx="5" stroke="currentColor" strokeWidth="3.2" />
      <path
        d="M26 15.5H33C36.3 15.5 38 17.2 38 20.5V29"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M47 36.5H54C57.3 36.5 59 38.2 59 41.5V50"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Exact compass icon from I am Lost tile */
export function CompassLostIcon({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
      <circle cx="36" cy="36" r="28" stroke="currentColor" strokeWidth="3.2" />
      <path d="M36 8V14M36 58V64M8 36H14M58 36H64" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M46 26L40 40L26 46L32 32L46 26Z"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Exact graduation cap icon from Study Help tile */
export function StudyCapIcon({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
      <path
        d="M36 14L62 26L36 38L10 26L36 14Z"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M20 31V47C20 51 27 56 36 56C45 56 52 51 52 47V31"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M58 28V48" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="55" y="48" width="6" height="8" rx="2" stroke="currentColor" strokeWidth="2.8" />
    </svg>
  );
}

/** Exact checklist icon from To-do list tile */
export function TodoChecklistIcon({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="14" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="3.2" />
      <path d="M14.5 23L18.5 27L25 19.5" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36 23H62" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="10" y="42" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="3.2" />
      <path d="M36 51H62" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

/** Bottom dock Home icon */
export function DockHomeIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 13L14 4L24 13V24H17V17H11V24H4V13Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bottom dock Buddy cute face icon */
export function DockBuddyIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 32" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="6" width="28" height="20" rx="10" stroke="currentColor" strokeWidth="2.1" />
      <path d="M12 16C13.3 14 14.7 14 16 16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M21 16C22.3 14 23.7 14 25 16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M33 6L36.5 2.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M35.5 11.5L39.5 10.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/** Bottom dock Sliders icon */
export function DockSlidersIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 28" fill="none" className={className} aria-hidden="true">
      <path d="M2 9H30" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="20" cy="9" r="3.6" fill="var(--dock-bg)" stroke="currentColor" strokeWidth="2.1" />
      <path d="M2 20H30" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="11" cy="20" r="3.6" fill="var(--dock-bg)" stroke="currentColor" strokeWidth="2.1" />
    </svg>
  );
}
