import rawFusions from '../data/fusions.json'
import { cardsByNumber } from './cards'

export const fusions = rawFusions

function isMaterialMatch(materialList, cardNumber) {
  return materialList.some((m) => m.number === cardNumber)
}

/** Every fusion that `numberA` + `numberB` can produce. */
export function findFusionsForPair(numberA, numberB) {
  const matches = []
  for (const fusion of fusions) {
    for (const group of fusion.material_groups) {
      const forward = isMaterialMatch(group.material_1, numberA) && isMaterialMatch(group.material_2, numberB)
      const backward = isMaterialMatch(group.material_1, numberB) && isMaterialMatch(group.material_2, numberA)
      if (forward || backward) {
        matches.push(fusion)
        break // one hit per fusion per pair is enough
      }
    }
  }
  return matches
}

function derivationKey(node) {
  if (node.type === 'card') return `c${node.card.number}`
  const childKeys = [derivationKey(node.a), derivationKey(node.b)].sort()
  return `f${node.result.number}(${childKeys.join(',')})`
}

/**
 * Given up to 5 selected cards, find every fusion producible from them —
 * including chains, where the result of one fusion becomes material for
 * another (e.g. A + B = D, then D + C = E). Each derivation is kept as a
 * tree (see `isLinearDerivation` / `linearLeaves` below for rendering it).
 */
export function computeFusions(selectedCards) {
  const resultsByCardNumber = new Map() // cardNumber -> { resultCard, derivations: [], seenKeys: Set }

  function recordResult(resultCard, derivationNode) {
    const key = derivationKey(derivationNode)
    if (!resultsByCardNumber.has(resultCard.number)) {
      resultsByCardNumber.set(resultCard.number, { resultCard, derivations: [], seenKeys: new Set() })
    }
    const bucket = resultsByCardNumber.get(resultCard.number)
    if (bucket.seenKeys.has(key)) return
    bucket.seenKeys.add(key)
    bucket.derivations.push(derivationNode)
  }

  function explore(tokens) {
    for (let i = 0; i < tokens.length; i++) {
      for (let j = i + 1; j < tokens.length; j++) {
        const a = tokens[i]
        const b = tokens[j]
        const matchedFusions = findFusionsForPair(a.cardNumber, b.cardNumber)

        for (const fusion of matchedFusions) {
          const resultCard = cardsByNumber.get(fusion.number) ?? {
            number: fusion.number,
            name: fusion.result,
          }
          const derivationNode = { type: 'fusion', result: resultCard, a: a.derivation, b: b.derivation }
          recordResult(resultCard, derivationNode)

          const newToken = {
            cardNumber: resultCard.number,
            sourceMask: a.sourceMask | b.sourceMask,
            derivation: derivationNode,
          }
          const remaining = tokens.filter((_, idx) => idx !== i && idx !== j)
          explore([...remaining, newToken])
        }
      }
    }
  }

  const initialTokens = selectedCards.map((card, idx) => ({
    cardNumber: card.number,
    sourceMask: 1 << idx,
    derivation: { type: 'card', card },
  }))

  explore(initialTokens)

  return [...resultsByCardNumber.values()]
    .map(({ resultCard, derivations }) => ({ resultCard, derivations }))
    .sort((a, b) => a.resultCard.number - b.resultCard.number)
}

/**
 * A derivation is "linear" when every fusion step combines the
 * still-growing result with exactly one more original card — the same way
 * fusion works in-game: select card 1 + card 2, fuse, then select that
 * result + card 3, fuse again, and so on.
 */
export function isLinearDerivation(node) {
  if (node.type === 'card') return true
  const aIsFusion = node.a.type === 'fusion'
  const bIsFusion = node.b.type === 'fusion'
  if (aIsFusion && bIsFusion) return false // two independent sub-fusions merged together
  return isLinearDerivation(aIsFusion ? node.a : node.b)
}

/** Every leaf card in a derivation, regardless of order — used when a derivation
 *  is consumed (e.g. removing the used cards from hand). */
export function collectLeafCards(node, out = []) {
  if (node.type === 'card') {
    out.push(node.card)
    return out
  }
  collectLeafCards(node.a, out)
  collectLeafCards(node.b, out)
  return out
}

/**
 * Board monsters can't fuse with each other, and a board monster can only
 * ever be part of the *first* fusion performed in a chain — you can't fuse
 * two hand cards together and then bring a board monster in partway through.
 */
export function boardLeafIsValid(node) {
  const boardLeaves = collectLeafCards(node).filter((c) => c.__source === 'board')
  if (boardLeaves.length === 0) return true
  if (boardLeaves.length > 1) return false
  if (!isLinearDerivation(node)) return false

  // Walk down the accumulator spine to the base (first-performed) fusion —
  // the board monster must be one of that pair's two direct materials.
  let base = node
  while (base.a.type === 'fusion' || base.b.type === 'fusion') {
    base = base.a.type === 'fusion' ? base.a : base.b
  }
  return base.a.card.__source === 'board' || base.b.card.__source === 'board'
}

/** Leaf cards of a linear derivation, in the order they'd be selected in-game. */
export function linearLeaves(node, out = []) {
  if (node.type === 'card') {
    out.push(node.card)
    return out
  }
  const aIsFusion = node.a.type === 'fusion'
  const bIsFusion = node.b.type === 'fusion'
  if (aIsFusion) {
    linearLeaves(node.a, out)
    linearLeaves(node.b, out)
  } else if (bIsFusion) {
    linearLeaves(node.b, out)
    linearLeaves(node.a, out)
  } else if (node.b.card.__source === 'board' && node.a.card.__source !== 'board') {
    // Base pair: a board monster is already on the field, so it's listed
    // (and selected) first even though it happened to land as `b` here.
    linearLeaves(node.b, out)
    linearLeaves(node.a, out)
  } else {
    linearLeaves(node.a, out)
    linearLeaves(node.b, out)
  }
  return out
}
