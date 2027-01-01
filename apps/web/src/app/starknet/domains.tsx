/** Conceptual flow, not a trace or an assertion of internal crate dependencies. */
export function Domains() {
  return (
    <figure className="domain-map">
      <svg
        viewBox="0 0 1160 210"
        role="img"
        aria-label="RPC submissions reach admission, block production, execution, consensus and state. Signatures support validation. Peer sync also feeds state."
      >
        <defs>
          <pattern id="domain-grid" width="15" height="15" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="var(--ar-line-strong)" />
          </pattern>
        </defs>
        <rect width="1160" height="210" fill="url(#domain-grid)" />
        <g strokeWidth="6" fill="none">
          <path stroke="var(--line-central)" d="M70 107H1080" />
          <path
            stroke="var(--line-district)"
            strokeDasharray="7 5"
            d="M245 107V58Q245 36 267 36H460"
          />
          <path stroke="var(--line-dlr)" d="M640 179H1056Q1080 179 1080 155V107" />
        </g>
        {[156, 352, 565, 756, 966].map((x) => (
          <path key={x} fill="var(--line-central)" d={"M" + String(x) + " 95l17 12-17 12z"} />
        ))}
        <g fontSize="17" textAnchor="middle" fill="var(--ar-fg)">
          {["RPC", "Admission", "Block production", "Execution", "Consensus", "State"].map(
            (name, index) => (
              <g
                key={name}
                transform={"translate(" + String([70, 245, 460, 660, 860, 1080][index]) + " 107)"}
              >
                <circle
                  r="9"
                  fill="var(--ar-bg-raised)"
                  stroke="var(--line-central)"
                  strokeWidth="4"
                />
                <text y={index === 5 ? -22 : 34}>{name}</text>
              </g>
            ),
          )}
          <circle
            cx="460"
            cy="36"
            r="8"
            fill="var(--ar-bg-raised)"
            stroke="var(--line-district)"
            strokeWidth="4"
          />
          <text x="488" y="42" textAnchor="start" fill="var(--ar-fg)">
            Signature checks
          </text>
          <circle
            cx="640"
            cy="179"
            r="8"
            fill="var(--ar-bg-raised)"
            stroke="var(--line-dlr)"
            strokeWidth="4"
          />
          <text x="613" y="185" textAnchor="end" fill="var(--ar-fg-muted)">
            Peer sync
          </text>
        </g>
      </svg>
      <figcaption>
        One proposed block path. Signature checks also apply at other protocol boundaries.
      </figcaption>
    </figure>
  )
}
