// The flight poster scales independently of the greeting.
export function Landscape() {
  return (
    <svg
      className="scene"
      viewBox="0 0 740 300"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="air" x2="0" y2="1">
          <stop stopColor="var(--air)" />
          <stop offset="1" stopColor="var(--horizon)" />
        </linearGradient>
        <linearGradient id="haze">
          <stop stopColor="var(--sky)" />
          <stop offset=".42" stopColor="var(--sky)" stopOpacity="0" />
        </linearGradient>
        <pattern
          id="hatch"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(38)"
        >
          <path d="M0 0v5" stroke="#233b66" opacity=".22" strokeWidth="2" />
        </pattern>
        <g id="fir">
          <path
            fill="#132745"
            d="M0 0l-6 21h3l-7 16h5l-9 19h12v10h4V56h12L6 37h4L3 21h3Z"
          />
        </g>
      </defs>
      <path fill="url(#air)" d="M0 0h740v300H0z" />
      <circle cx="554" cy="130" r="99" fill="#ff7949" />
      <path
        fill="#fff2d3"
        opacity=".82"
        d="M218 108h171l-54-6c-8-14-29-15-40-10-8-19-41-22-53-4-15-3-30 4-32 12l-53 8zm327-27h195V41q-19-8-38 10-33-5-48 17zM364 156h281l-75-7q-15-19-45-6l-13 5z"
      />
      <path
        fill="#94b6cc"
        d="m0 227 171-65 61 31 113-48 88 39 65-17 34 6 110-65 98 44v148H0z"
      />
      <path
        fill="#547aa1"
        d="m50 270 187-56 93-29 82-49 50 23 42 34 82 12 112-84 42 25v154H50z"
      />
      <path
        fill="#e2e6d8"
        d="m329 186 83-50 50 23 27 24-44-15 6 12-40-30-22 23 4-11z"
      />
      <path
        fill="#31517f"
        d="m168 274 155-41 131-34 42 15 63-28 96-63 27-8 58-35v220H168z"
      />
      <path
        fill="#9db5ca"
        d="m496 214 63-28 96-63 27-8 58-35-66 63-14-9-46 59 8-30-66 40 10-10z"
      />
      <path
        fill="url(#hatch)"
        d="m345 255 101-51 23 12 90-30 96-63 27-8 58-35v180H345Z"
      />
      <path
        fill="#1c365c"
        d="m0 246 176-44 50 10 61-1 86 19 57 6 45 14 265-80v130H0z"
      />
      <path fill="#80acbf" d="m130 256 290-13 210 5-225 17 81 5-33 30H130z" />
      <path fill="#ffda9c" d="m345 260 105-6 33 2-89 5 50 6-12 2z" />
      <path
        fill="#132745"
        d="M0 249q210-28 402 51H0zm400 51q60-43 128-49 87-18 212-80v129z"
      />
      {Array.from({ length: 37 }, (_, i) => (
        <use
          key={i}
          href="#fir"
          transform={
            "translate(" +
            (529 + i * 6) +
            " " +
            (245 - i * 1.93 - ((i * 37) % 18) * (1 + i / 20)) +
            ") scale(" +
            (0.24 + ((i * 19) % 14) / 31 + i / 92) +
            ")"
          }
        />
      ))}
      <path fill="url(#haze)" d="M0 0h740v300H0z" />
      <path
        className="trail"
        d="M72 239C166 237 318 165 290 129c-27-34-97 45-9 45 49 0 113-26 206-81"
        stroke="var(--route)"
        strokeWidth="2"
        strokeDasharray="6 6"
      />
      <g className="plane">
        <path fill="#fffdf1" d="M440 66 621 26l-94 110-27-45z" />
        <path fill="#243962" d="m500 91 121-65-105 74-16 38z" />
        <path fill="#94abc1" d="m500 138 16-38 11 36-9-13z" />
        <path fill="#e6e7da" d="m516 100 105-74-94 110z" />
        <path fill="#fffdf1" d="m516 100 105-74-84 83z" />
      </g>
    </svg>
  );
}
