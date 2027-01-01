"use client"

import { useState } from "react"

export function Wordmark({ name }: { name: string }) {
  const [position, setPosition] = useState(63)
  const x = position * 12
  return (
    <h1 className="press-word">
      <span className="sr-only">{name}</span>
      <svg aria-hidden="true" viewBox="0 0 1200 183">
        <defs>
          <text id="masthead" x="-6" y="151" textLength="1212" lengthAdjust="spacingAndGlyphs">
            autoresearch
          </text>
          <clipPath id="registration">
            <rect x={x - 41} y="6" width="82" height="170" />
          </clipPath>
        </defs>
        <use href="#masthead" fill="currentColor" />
        <g clipPath="url(#registration)">
          <rect width="1200" height="183" fill="var(--ar-brand)" />
          <use href="#masthead" fill="white" />
        </g>
        <path
          d={"M" + String(x - 6) + " 13h12m-12 4h12"}
          stroke="white"
          opacity=".9"
          strokeWidth="1.5"
        />
      </svg>
      <input
        type="range"
        min="4"
        max="96"
        step=".25"
        aria-label="Move the red print overlay"
        value={position}
        onChange={(event) => {
          setPosition(event.currentTarget.valueAsNumber)
        }}
      />
    </h1>
  )
}
