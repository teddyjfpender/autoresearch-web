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
            <circle cx="2" cy="2" r="1" fill="#363640" />
          </pattern>
        </defs>
        <rect width="1160" height="210" fill="url(#domain-grid)" />
        <g strokeWidth="4" fill="none">
          <path stroke="#ffa562" d="M70 107H1080" />
          <path stroke="#61dcca" strokeDasharray="6 6" d="M245 107V58Q245 36 267 36H460" />
          <path stroke="#86c7ff" d="M640 179H1056Q1080 179 1080 155V107" />
        </g>
        {[156, 352, 565, 756, 966].map((x) => (
          <path key={x} fill="#ffa562" d={"M" + String(x) + " 98l13 9-13 9z"} />
        ))}
        <g fontSize="17" textAnchor="middle" fill="#f5f4ee">
          {["RPC", "Admission", "Block production", "Execution", "Consensus", "State"].map(
            (name, index) => (
              <g
                key={name}
                transform={"translate(" + String([70, 245, 460, 660, 860, 1080][index]) + " 107)"}
              >
                <circle r="9" fill="#101014" stroke="#ffa562" strokeWidth="4" />
                <text y="34">{name}</text>
              </g>
            ),
          )}
          <circle cx="460" cy="36" r="8" fill="#101014" stroke="#61dcca" strokeWidth="4" />
          <text x="488" y="42" textAnchor="start" fill="#61dcca">
            Signature checks
          </text>
          <circle cx="640" cy="179" r="8" fill="#101014" stroke="#86c7ff" strokeWidth="4" />
          <text x="613" y="185" textAnchor="end" fill="#86c7ff">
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
