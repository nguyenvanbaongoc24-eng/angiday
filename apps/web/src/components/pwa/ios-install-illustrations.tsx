import * as React from 'react';

interface IllustrationProps {
  className?: string;
}

/**
 * Step 1: Safari bottom toolbar with the Share button highlighted.
 */
export function IosStepShareArt({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 92"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="88"
        rx="14"
        fill="var(--surface-2)"
        stroke="var(--line)"
        strokeWidth="1.5"
      />
      {/* Address bar */}
      <rect
        x="18"
        y="14"
        width="184"
        height="22"
        rx="8"
        fill="var(--surface)"
        stroke="var(--line)"
        strokeWidth="1"
      />
      <rect
        x="72"
        y="22"
        width="76"
        height="6"
        rx="3"
        fill="var(--muted)"
        fillOpacity="0.5"
      />
      {/* Bottom Safari bar icons */}
      <path
        d="M34 62l-6 5 6 5"
        stroke="var(--muted)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M66 62l6 5-6 5"
        stroke="var(--muted)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.45"
      />
      {/* Highlighted Share button */}
      <circle
        cx="110"
        cy="66"
        r="16"
        fill="var(--accent)"
        fillOpacity="0.18"
        stroke="var(--accent)"
        strokeWidth="1.5"
      />
      <path
        d="M110 57v13M105 62l5-5 5 5"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M103 67v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Bookmarks & Tabs placeholders */}
      <rect
        x="148"
        y="60"
        width="12"
        height="12"
        rx="2"
        stroke="var(--muted)"
        strokeWidth="1.75"
      />
      <rect
        x="180"
        y="60"
        width="12"
        height="12"
        rx="2"
        stroke="var(--muted)"
        strokeWidth="1.75"
      />
    </svg>
  );
}

/**
 * Step 2: iOS Share Sheet row "Thêm vào Màn hình chính".
 */
export function IosStepAddHomeArt({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 92"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="88"
        rx="14"
        fill="var(--surface-2)"
        stroke="var(--line)"
        strokeWidth="1.5"
      />
      {/* Sheet grabber */}
      <rect
        x="92"
        y="10"
        width="36"
        height="4"
        rx="2"
        fill="var(--muted)"
        fillOpacity="0.4"
      />
      {/* Previous muted row */}
      <rect
        x="18"
        y="22"
        width="184"
        height="18"
        rx="6"
        fill="var(--surface)"
        fillOpacity="0.7"
      />
      <rect
        x="28"
        y="29"
        width="72"
        height="4"
        rx="2"
        fill="var(--muted)"
        fillOpacity="0.4"
      />
      {/* Highlighted "Add to Home Screen" row */}
      <rect
        x="18"
        y="46"
        width="184"
        height="32"
        rx="9"
        fill="var(--accent)"
        fillOpacity="0.14"
        stroke="var(--accent)"
        strokeWidth="1.5"
      />
      <rect
        x="28"
        y="59"
        width="108"
        height="6"
        rx="3"
        fill="var(--fg)"
        fillOpacity="0.88"
      />
      <rect
        x="170"
        y="53"
        width="18"
        height="18"
        rx="4"
        stroke="var(--accent)"
        strokeWidth="1.8"
      />
      <path
        d="M179 57v10M174 62h10"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Step 3: Home Screen with Angiday app icon ready to launch.
 */
export function IosStepLaunchArt({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 92"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="88"
        rx="14"
        fill="var(--surface-2)"
        stroke="var(--line)"
        strokeWidth="1.5"
      />
      {/* Other muted app icons */}
      <rect
        x="24"
        y="22"
        width="34"
        height="34"
        rx="9"
        fill="var(--surface)"
        stroke="var(--line)"
      />
      <rect
        x="162"
        y="22"
        width="34"
        height="34"
        rx="9"
        fill="var(--surface)"
        stroke="var(--line)"
      />
      {/* Highlighted Angiday app icon */}
      <rect
        x="86"
        y="16"
        width="48"
        height="48"
        rx="12"
        fill="#0b1736"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <path
        d="M99 36h22c0 8-5 13-11 13s-11-5-11-13Z"
        fill="var(--accent)"
      />
      <path
        d="M106 31c0-2 2-3 2-5M114 31c0-2 2-3 2-5"
        stroke="var(--violet)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* App label */}
      <rect
        x="94"
        y="71"
        width="32"
        height="5"
        rx="2.5"
        fill="var(--fg)"
        fillOpacity="0.85"
      />
    </svg>
  );
}
