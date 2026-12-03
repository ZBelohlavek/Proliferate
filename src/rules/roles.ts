// What a card is for (removal, ramp, a threat...), read from its classified
// effects. Shared by the decision tracker and the bot's playstyles.

import type { SimCard } from '../engine/types';
import { WINCON_NAMES } from './wincons';

/** What a card is for, read from its classified effects. A card can have several. */
export type Role = 'wincon' | 'wipe' | 'removal' | 'counter' | 'protection' | 'ramp' | 'draw' | 'tutor' | 'recursion' | 'threat' | 'creature' | 'other';
/** What a play is trying to do. */
export type Intent = 'answer' | 'protect' | 'advance' | 'develop' | 'other';

const ROLE_ORDER: Role[] = ['wincon', 'wipe', 'removal', 'counter', 'protection', 'ramp', 'draw', 'tutor', 'recursion', 'threat', 'creature', 'other'];
export const ROLE_OF: Record<string, Role> = {
  winGame: 'wincon', winIf: 'wincon', winOnEmptyDraw: 'wincon', chargeWin: 'wincon', approach: 'wincon', extraTurn: 'wincon',
  wipe: 'wipe', landWipe: 'wipe',
  removal: 'removal', steal: 'removal', pacify: 'removal', sacrificeHalf: 'removal', bountyDestroy: 'removal',
  counter: 'counter', counterFree: 'counter',
  protect: 'protection', protectColor: 'protection', deathShield: 'protection', redirect: 'protection', preventNext: 'protection', fog: 'protection', playerHexproof: 'protection',
  mana: 'ramp', ramp: 'ramp', treasure: 'ramp', extraLand: 'ramp', costReduction: 'ramp', manaBoost: 'ramp',
  draw: 'draw', wheel: 'draw', wheelAll: 'draw', takeCard: 'draw',
  tutor: 'tutor',
  recursion: 'recursion', returnDied: 'recursion', millReanimate: 'recursion',
  anthem: 'threat', overrun: 'threat', extraCombat: 'threat', tokens: 'threat', tokenCopy: 'threat', drain: 'threat', damagePlayer: 'threat', doubler: 'threat',
};

/** The roles of a card, most telling first. */
export function cardRoles(card: SimCard): Role[] {
  const roles = new Set<Role>();
  if (WINCON_NAMES.has(card.name)) roles.add('wincon');
  for (const e of card.effects) {
    const r = ROLE_OF[e.kind];
    if (r) roles.add(r);
    if (e.kind === 'pump' && card.isInstant) roles.add('protection');
  }
  if (card.isCreature) roles.add(card.power >= 4 || card.value >= 6 ? 'threat' : 'creature');
  if (card.isPlaneswalker) roles.add('threat');
  if (!roles.size) roles.add('other');
  return ROLE_ORDER.filter((r) => roles.has(r));
}

export function intentOf(roles: Role[]): Intent {
  const r = roles[0];
  if (r === 'wipe' || r === 'removal' || r === 'counter') return 'answer';
  if (r === 'protection') return 'protect';
  if (r === 'wincon' || r === 'threat' || r === 'creature') return 'advance';
  if (r === 'ramp' || r === 'draw' || r === 'tutor' || r === 'recursion') return 'develop';
  return 'other';
}
