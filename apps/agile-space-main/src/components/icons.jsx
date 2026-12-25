// Icons from the design. All are decorative (aria-hidden); the button or link around them carries the label.
const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

export function StudyStyleMark({ size = 21 }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
      <rect x="64" y="10" width="46" height="46" rx="13" fill="#f07a30" />
      <rect x="64" y="64" width="46" height="46" rx="13" fill="#fff" stroke="#d3dae1" strokeWidth="3" />
      <rect x="10" y="10" width="46" height="100" rx="13" fill="#fff" stroke="#d3dae1" strokeWidth="3" />
    </svg>
  )
}

export function SearchMark() {
  return (
    <svg className="ag-ico" viewBox="0 0 100 100" width="19" height="19" aria-hidden="true">
      <rect x="8" y="14" width="84" height="72" rx="17" fill="#141110" />
      <rect x="20" y="27" width="16" height="46" rx="5" fill="#fff" />
      <rect x="64" y="27" width="16" height="46" rx="5" fill="#fff" />
      <rect className="mv" x="42" y="34" width="16" height="26" rx="5" fill="#e8742f" />
    </svg>
  )
}

export const OpenArrow = () => <svg viewBox="0 0 20 20" width="16" height="16" strokeWidth="2.2" {...line}><path d="M6 14L14 6M7 6h7v7" /></svg>
export const Plus = () => <svg viewBox="0 0 20 20" width="18" height="18" strokeWidth="2.6" {...line}><path d="M10 4v12M4 10h12" /></svg>
export const ThumbUp = () => <svg viewBox="0 0 24 24" width="18" height="18" strokeWidth="2.1" {...line}><path d="M7 10.5v10M3.5 10.5H7l4.2-7.6a2.4 2.4 0 0 1 2.9 2.9L13.2 9.5h5.5a2 2 0 0 1 2 2.4l-1.3 6.9a2 2 0 0 1-2 1.7H3.5z" /></svg>
export const Cross = () => <svg viewBox="0 0 20 20" width="18" height="18" strokeWidth="2" {...line} stroke="#141110"><path d="M5 5l10 10M15 5L5 15" /></svg>
export const Expand = () => <svg viewBox="0 0 20 20" width="17" height="17" strokeWidth="2" {...line} stroke="#141110"><path d="M11.5 4H16v4.5M16 4l-5 5M8.5 16H4v-4.5M4 16l5-5" /></svg>
export const Shrink = () => <svg viewBox="0 0 20 20" width="17" height="17" strokeWidth="2" {...line} stroke="#141110"><path d="M15.5 9H11V4.5M11 9l5-5M4.5 11H9v4.5M9 11l-5 5" /></svg>
export const Pencil = () => <svg viewBox="0 0 20 20" width="15" height="15" strokeWidth="2" {...line}><path d="M4 16l.8-3.4L13 4.4l2.6 2.6-8.2 8.2z" /></svg>
export const Chevron = () => <svg viewBox="0 0 12 12" width="10" height="10" strokeWidth="2" {...line}><path d="M2 4l4 4 4-4" /></svg>
export const Tick = () => <svg viewBox="0 0 20 20" width="14" height="14" strokeWidth="3" {...line} stroke={undefined}><path d="M4 10.5l4 4 8-9" /></svg>
export const Check = ({ size = 16, width = 3 }) => <svg viewBox="0 0 20 20" width={size} height={size} strokeWidth={width} {...line}><path d="M4 10.5l4 4 8-9" /></svg>
export const Squiggle = () => (
  <svg className="ag-join" viewBox="0 0 16 40" width="16" height="26" fill="none" stroke="#e8742f" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M9 3C3 9 13 13 8 19S4 29 9 36" /></svg>
)

const PATHS = {
  meeting: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4',
  idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  ask: 'M4 4.5h16v11.5H11l-5 4.5V16H4zM8.5 10.2h.01M12 10.2h.01M15.5 10.2h.01',
  poll: 'M5 20V11M12 20V4M19 20v-6',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5.7 5.7l3.8 3.8M14.5 14.5l3.8 3.8M18.3 5.7l-3.8 3.8M9.5 14.5l-3.8 3.8',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5',
  link: 'M10 14a4.200 4.200 0 0 0 6 0l3.200-3.200a4.200 4.200 0 0 0-6-6L11.800 6.200M14 10a4.200 4.200 0 0 0-6 0l-3.200 3.200a4.200 4.200 0 0 0 6 6l1.400-1.400',
  bullets: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  checklist: 'M12 6h9M12 12h9M12 18h9M3 6l2 2 3-4M3 15l2 2 3-4',
  sketch: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3M13 20h8',
}
export function Icon({ name, size = 21, width = 1.9 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} strokeWidth={width} {...line}><path d={PATHS[name]} /></svg>
}

export function UploadMark() {
  return (
    <svg viewBox="0 0 64 56" width="58" height="51" fill="none" stroke="#141110" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 32v12a7 7 0 0 0 7 7h38a7 7 0 0 0 7-7V32" />
      <path className="arrow" d="M32 5v29M21 24l11 11 11-11" strokeWidth="4.4" />
    </svg>
  )
}
