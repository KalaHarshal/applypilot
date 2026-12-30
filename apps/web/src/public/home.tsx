import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  FileText,
} from "lucide-react";
export function Brand() {
  return (
    <a className="brand" href="#home">
      <svg viewBox="0 0 36 34" aria-hidden="true">
        <path
          fill="currentColor"
          d="M1 27 18 2h8L10 27zm14 0 11-17 9 17h-9l-2-5-3 5z"
        />
      </svg>
      ApplyPilot
    </a>
  );
}
export function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 1440 500"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#ff955f" />
          <stop offset="1" stopColor="#ffda93" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="#ffe4ab" />
          <stop offset="1" stopColor="#8ec5b5" />
        </linearGradient>
        <g id="pine">
          <path d="M0 0l-8 19 4-2-9 17 5-2-9 18 15-3v8h4v-8l15 3-10-18 6 2-9-17 4 2Z" />
        </g>
      </defs>
      <circle cx="1110" cy="210" r="108" fill="url(#sun)" />
      <g fill="#fff9e6" className="clouds">
        <path d="M5 129q39-7 60-28 28-38 73-9 18-15 43-6 20 7 29 22l101 16zM935 178q23-9 55-13 54-35 96 0l95 12zM1240 72q45-3 80-22 24-17 52-3l68 25z" />
      </g>
      <path
        fill="#adcfc3"
        d="M0 154L132 198 247 170 378 235 470 214 592 265 680 242 812 273 992 200 1060 252 1170 216 1270 244 1386 152 1440 172V500H0Z"
      />
      <path
        fill="#77a99b"
        d="M0 64L161 155 220 144 365 226 458 252 572 300 654 273 785 319 952 271 1084 298 1206 242 1250 254 1440 110V500H0Z"
      />
      <path
        fill="#488579"
        d="M0 155Q202 166 340 250T720 346Q1080 342 1265 252L1440 218V500H0Z"
      />
      <path fill="url(#water)" d="M222 345H1310L1280 500H150z" />
      <path
        d="M632 354h246m64 8h97m-664 24h212m111-8h132m-122 25h130m-200 39h227"
        stroke="#fff0c4"
        strokeWidth="3"
        opacity=".7"
      />
      {[0, 1].map((n) => (
        <g key={n} fill={n ? "#103d38" : "#24675c"}>
          <path
            d={
              n
                ? "M0 310Q270 345 421 438L700 500H0ZM1440 288Q1210 410 1050 430L810 500H1440Z"
                : "M0 240L640 388H0ZM1440 242L858 383H1440Z"
            }
          />
          {[0, 1].map((side) => (
            <g
              key={side}
              transform={side ? "translate(1440 0) scale(-1 1)" : ""}
            >
              {Array.from({ length: 85 }, (_, i) => {
                const x = i * 6.2,
                  scale =
                    (1.15 +
                      Math.sin(i * 46) * 0.55 +
                      Math.sin(i * 3.4) * 0.28) *
                    (1 - x / 595) *
                    (n ? 1.6 : 1);
                return (
                  <use
                    href="#pine"
                    key={i}
                    transform={
                      "translate(" +
                      x +
                      " " +
                      ((n ? 339 : 254) + x * (n ? 0.31 : 0.24) - scale * 42) +
                      ") scale(" +
                      scale +
                      ")"
                    }
                  />
                );
              })}
            </g>
          ))}
        </g>
      ))}
      <path
        className="trail"
        d="M-12 207C168 281 308 54 288 47C230 12 181 175 345 178S520 330 749 252C909 197 953 36 884 64C832 83 963 167 1170 85"
        fill="none"
        stroke="#194c42"
        strokeWidth="2.5"
        strokeDasharray="6 9"
      />
      <g className="glider">
        <path
          fill="#fffaf0"
          stroke="#1b4642"
          strokeWidth="3"
          strokeLinejoin="round"
          d="M1166 62 1298 16 1228 119 1212 85 1189 96 1194 73Z"
        />
        <path
          fill="#ff8455"
          stroke="#1b4642"
          strokeWidth="2"
          d="M1194 73 1298 16 1212 85 1189 96Z"
        />
        <path d="M1212 85 1298 16 1200 80 1189 96Z" fill="#1b4642" />
      </g>
    </svg>
  );
}
export function Home({ signed }: { signed: boolean }) {
  const start = signed ? "#applications" : "#signup";
  return (
    <div className="home">
      <div className="hero">
        <div className="frame top">
          <Brand />
          {!signed && <a href="#login">Sign in</a>}
          <a className="primary" href={start}>
            {signed ? "My workspace" : "Sign up"}
            <ArrowUpRight />
          </a>
        </div>
        <div className="intro">
          <h1>
            Your job search,
            <br />
            <em>all in one place.</em>
          </h1>
          <p>
            Track applications, tailor a résumé for each role and know exactly
            when to follow up.
          </p>
          <div className="actions">
            <a className="primary" href={start}>
              {signed ? "Open workspace" : "Create free account"}
              <ArrowRight />
            </a>
            {!signed && <a href="#applications">Continue as guest</a>}
          </div>
        </div>
        <Landscape />
      </div>
      <section className="steps frame">
        <h2>From the first save to the final interview.</h2>
        <div>
          {[
            [
              Bookmark,
              "Save the posting",
              "Bring a listing from a Greenhouse board or paste the description. Move each job through your own application board.",
              "#discover",
            ],
            [
              FileText,
              "Tailor your résumé",
              "Compare skills, pick public GitHub projects and export a job-specific copy as LaTeX or PDF. Your master stays intact.",
              "#resume",
            ],
            [
              CalendarDays,
              "Plan your next move",
              "Keep interview notes beside the job and add follow-up dates to your calendar.",
              "#follow",
            ],
          ].map(([Icon, title, body, link]) => {
            const Symbol = Icon as typeof Bookmark;
            return (
              <a href={String(link)} key={String(title)}>
                <Symbol />
                <h3>
                  {String(title)} <ArrowUpRight />
                </h3>
                <p>{String(body)}</p>
              </a>
            );
          })}
        </div>
        <section className="spread">
          <Brand />
          <small>
            Guest work stays in this browser. Sign in to use your account across
            devices.
          </small>
          <a href="https://github.com/KalaHarshal/applypilot">GitHub ↗</a>
        </section>
      </section>
    </div>
  );
}
