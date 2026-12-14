import { t } from "@/utils/lang";

/** Decorative thesis revision vignette, independent of the document renderer. */
export const SplashDocumentPreview = () => (
  <svg
    className="splash-thesis"
    viewBox="0 0 500 414"
    aria-hidden="true"
    fill="var(--background)"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <g transform="matrix(.94 .23 -.44 .82 165 12)">
      {/* Vertical offsets in screen space keep the bound edges aligned. */}
      {Array.from({ length: 8 }, (_, i) => (
        <rect
          key={i}
          x={2 * (8 - i)}
          y={4.27 * (8 - i)}
          width="284"
          height="340"
          rx="3"
          fill={i === 0 ? "currentColor" : undefined}
        />
      ))}
      <rect width="284" height="340" rx="3" />
      <path d="M0 0H15V340H0Z" fill="currentColor" />
      <path d="M226 0h30v54l-15-10-15 10Z" fill="var(--workspace-brand)" />
      <g fill="currentColor" stroke="none" textAnchor="middle" fontFamily="Times New Roman, serif" fontWeight="bold">
        <text x="146" y="61" fontSize="16">{t("splash.preview.chapter")}</text>
        <text x="146" y="85" fontSize="17">{t("splash.preview.title")}</text>
      </g>
      <path d="M47 122h84" strokeWidth="6" />
      <path d="M70 146h177M47 160h200M47 174h174M47 188h87" strokeWidth="3" />
      <path d="M47 222h74" strokeWidth="6" />
      <path
        className="splash-revision"
        d="M68 246h118"
        stroke="var(--workspace-brand)"
        strokeLinecap="butt"
        strokeWidth="15"
        pathLength="1"
      />
      <path d="M70 246h116M47 260h200M47 274h200M47 288h124" strokeWidth="3" />
    </g>

    <g transform="translate(232 257) rotate(-35)">
      <g className="splash-pencil">
        <path d="M0 0 37-16H226Q235-16 235-7V7Q235 16 226 16H37Z" />
        <path d="M0 0 14-6V6Z" fill="currentColor" />
        <path d="M37-16H201V16H37L43 6 37-5 43-11Z" fill="var(--workspace-brand)" />
        <path d="M38-5H201M43 6H201" fill="none" stroke="var(--workspace-brand-ink)" />
        <path d="M201-16H212V16H201Z" fill="currentColor" />
      </g>
    </g>

    <g className="splash-feedback">
      <path
        d="M365 221h99q14 0 14 14v53q0 14-14 14h-60l-32 23v-23h-7q-14 0-14-14v-53q0-14 14-14Z"
        fill="var(--workspace-brand)"
      />
      <path
        className="splash-check"
        d="m389 261 17 17 34-36"
        fill="none"
        stroke="var(--workspace-brand-ink)"
        strokeWidth="7"
        pathLength="1"
      />
    </g>
  </svg>
);
