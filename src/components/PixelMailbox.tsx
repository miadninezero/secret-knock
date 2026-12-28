/** Friendly pixel mailbox used in empty inbox states. */
export function PixelMailbox({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* flag */}
      <rect x="11" y="0" width="1" height="3" fill="#0A0A0A" />
      <rect x="12" y="0" width="2" height="2" fill="#FF5A5A" />
      {/* mailbox outline */}
      <rect x="2" y="2" width="12" height="1" fill="#0A0A0A" />
      <rect x="2" y="2" width="1" height="8" fill="#0A0A0A" />
      <rect x="13" y="2" width="1" height="8" fill="#0A0A0A" />
      <rect x="2" y="9" width="12" height="1" fill="#0A0A0A" />
      {/* body */}
      <rect x="3" y="3" width="10" height="6" fill="var(--sodium)" />
      {/* slot and envelope corner */}
      <rect x="4" y="4" width="8" height="1" fill="#0A0A0A" />
      <rect x="4" y="5" width="6" height="3" fill="#FFFFFF" />
      <rect x="4" y="5" width="1" height="1" fill="#0A0A0A" />
      <rect x="5" y="6" width="1" height="1" fill="#0A0A0A" />
      <rect x="6" y="7" width="1" height="1" fill="#0A0A0A" />
      <rect x="7" y="6" width="1" height="1" fill="#0A0A0A" />
      <rect x="8" y="5" width="1" height="1" fill="#0A0A0A" />
      <rect x="9" y="5" width="1" height="3" fill="#0A0A0A" />
      {/* post */}
      <rect x="7" y="10" width="2" height="5" fill="#0A0A0A" />
      <rect x="5" y="14" width="6" height="1" fill="#0A0A0A" />
    </svg>
  );
}
