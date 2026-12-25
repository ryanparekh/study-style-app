import { ThumbUp } from './icons.jsx'

// The buttons inside Huddle cards.
export const Act = ({ on, onClick, children }) => (
  <button type="button" className="ag-act ag-btn" aria-pressed={on === undefined ? undefined : !!on} onClick={onClick}>{children}</button>
)

// A thumbs up with how many people have liked it. Green once you have.
export const Like = ({ on, count, title, onClick }) => (
  <button type="button" className="ag-act ag-btn ag-like" aria-pressed={on} aria-label={`Like ${title}, ${count} ${count === 1 ? 'like' : 'likes'}`} title={on ? 'You like this' : 'Like'} onClick={onClick}><ThumbUp />{count}</button>
)
