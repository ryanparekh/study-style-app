// All decorative (aria-hidden); the button or link around them carries the label.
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
export const Plus = () => <svg viewBox="0 0 20 20" width="18" height="18" strokeWidth="2.6" {...line}><path d="M10 4v12M4 10h12" /></svg>
export const Cross = () => <svg viewBox="0 0 20 20" width="18" height="18" strokeWidth="2" {...line}><path d="M5 5l10 10M15 5L5 15" /></svg>
export const Back = () => <svg viewBox="0 0 20 20" width="18" height="18" strokeWidth="2.2" {...line}><path d="M12 4l-6 6 6 6" /></svg>
export const Picture = () => <svg viewBox="0 0 20 20" width="18" height="18" strokeWidth="1.9" {...line}><path d="M10 3v9M6.5 8.5L10 12l3.5-3.5M4 14v2.5h12V14" /></svg>
export const Dots = () => <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="10" r="1.7" /><circle cx="10" cy="10" r="1.7" /><circle cx="15.5" cy="10" r="1.7" /></svg>
