import rawCards from '../data/cards.json'

export const cards = rawCards

export const cardsByNumber = new Map(cards.map((card) => [card.number, card]))

export const sortedCards = [...cards].sort((a, b) => a.name.localeCompare(b.name))

export function isMonster(card) {
  return card.type !== undefined
}

export function searchCards(query, limit = 25) {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return sortedCards.filter((card) => card.name.toLowerCase().includes(q)).slice(0, limit)
}
