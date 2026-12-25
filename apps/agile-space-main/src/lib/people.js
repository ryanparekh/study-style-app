// Who is shown where, and in what colour. "You" always comes last, as in the design.
const FACES = [['#dde3e9', '#141a20'], ['#f7dfe5', '#141a20'], ['#e6dff5', '#141a20'], ['#f4e7d3', '#141a20'], ['#d7ebe0', '#141a20']]
const YOU_FACE = ['linear-gradient(135deg,#8d9cab,#4f5f70)', '#ffffff']
export const FORMER = 'Former member'

// Newest joiners first, you at the end.
export function orderPeople(members, meId) {
  const others = members.filter(m => m.user_id !== meId).sort((a, b) => (b.joined_at || '').localeCompare(a.joined_at || ''))
  const me = members.filter(m => m.user_id === meId)
  return [...others, ...me].map((m, i) => {
    const [bg, fg] = m.user_id === meId ? YOU_FACE : FACES[i % FACES.length]
    return { ...m, bg, fg }
  })
}

export function firstName(full) { return (full || '').trim().split(/\s+/)[0] || '' }
export function initialOf(full) { return (firstName(full)[0] || '?').toUpperCase() }

// A name for display: "You" for yourself, the first name for teammates, "Former member" for anyone who left.
export function makeNamer(members, meId) {
  const byId = new Map(members.map(m => [m.user_id, m]))
  return {
    short: id => (id && id === meId ? 'You' : id && byId.has(id) ? firstName(byId.get(id).full_name) || 'A teammate' : FORMER),
    first: id => (id && byId.has(id) ? firstName(byId.get(id).full_name) || 'A teammate' : FORMER),
    member: id => byId.get(id) || null,
  }
}
