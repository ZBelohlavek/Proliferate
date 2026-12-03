// A playstyle for the bot, learned from a person's recorded decisions.
//
// `personaFrom` reads a profile (profile.ts) and sets each dial by how the
// person differed from the plain bot at the same decisions: someone who
// attacked in half the spots the bot would have gets a bot that holds back
// half the time. A dial with too little behind it stays where the plain bot
// has it, so a persona from two games changes little and one from twenty
// changes a lot. A Bot given a persona (BotOptions.persona, or the pilot of
// the deck it plays) uses these dials; without one it plays as before.

import type { ProfileNumbers } from './profile';
import type { Role } from './roles';

export interface Persona {
  /** Opening hands: the fewest and the most lands it keeps. */
  keepMin?: number;
  keepMax?: number;
  /** How eagerly it attacks into blockers: about 0.6 (careful) to 1.5 (reckless). */
  aggression?: number;
  /** Chance it attacks at all when the plain bot would (1 = always). */
  attacks?: number;
  /** Chance it blocks when the plain bot would (1 = always). Lethal damage is always blocked. */
  blocks?: number;
  /** How much more (above 1) or less (below 1) than the plain bot it goes after the player who is furthest ahead. */
  leader?: number;
  /** The same for whoever has attacked it most. */
  grudge?: number;
  /** The same for the player on the lowest life. */
  weakest?: number;
  /** How much more or less it likes casting each kind of card. */
  roles?: Partial<Record<Role, number>>;
  /** How much more or less readily it answers opposing spells. */
  responds?: number;
  /** Holds its commander and best cards until the protection in its hand can be cast as well. */
  waitsForProtection?: boolean;
}

/** A deck's pilot: whose playstyle its bot uses. */
export interface Pilot {
  playerId: string;
  name: string;
  persona: Persona;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * How the person compares with the bot: their count over the bot's, pulled towards 1 (no difference)
 * by `weight` imaginary decisions on which they agreed. `of` is how many decisions the counts come from.
 */
function ratio(mine: number, bots: number, of: number, weight = 4): number {
  if (!of) return 1;
  const shared = weight * Math.max(0.15, bots / of);
  return (mine + shared) / (bots + shared);
}

export function personaFrom(n: ProfileNumbers): Persona {
  const c = n.counts;
  const p: Persona = {};

  // Opening hands, once a few have been kept.
  if (c.kept >= 3) {
    p.keepMin = clamp(c.pickyLight ? 3 : Math.min(2, c.keptMin), 1, 3);
    p.keepMax = clamp(c.pickyHeavy ? 4 : Math.max(5, c.keptMax), 4, 6);
  }

  // Combat.
  if (c.attackAble >= 3) {
    const r = ratio(c.attackWent, c.botWent, c.attackAble);
    p.attacks = round2(clamp(r, 0.1, 1));
    // Attacking more often than the bot, and with everything: press harder into blockers too.
    p.aggression = round2(clamp(1.05 * r * (0.85 + 0.3 * c.allInShare), 0.6, 1.5));
  }
  if (c.blockAble >= 3) p.blocks = round2(clamp(ratio(c.blocked, c.botBlocked, c.blockAble), 0.1, 1));

  // Who it goes after.
  if (c.pointed >= 4) {
    p.leader = round2(clamp(ratio(c.leader, c.botLeader, c.pointed), 0.4, 2.5));
    p.weakest = round2(clamp(ratio(c.weakest, c.botWeakest, c.pointed), 0.4, 2.5));
  }
  if (c.grudgeChances >= 3) p.grudge = round2(clamp(ratio(c.grudge, c.botGrudge, c.grudgeChances), 0.4, 2.5));

  // What it likes to cast.
  if (c.casts >= 8) {
    const roles: Partial<Record<Role, number>> = {};
    const kinds = new Set([...Object.keys(c.roleCasts), ...Object.keys(c.botRoleCasts)]) as Set<Role>;
    // Someone who simply casts more than the bot likes no kind of card more than another: compare each kind with the whole.
    const botCasts = Object.values(c.botRoleCasts).reduce((sum, x) => sum + (x ?? 0), 0);
    const overall = ratio(c.casts, botCasts, c.casts, 6);
    for (const role of kinds) {
      const r = round2(clamp(ratio(c.roleCasts[role] ?? 0, c.botRoleCasts[role] ?? 0, c.casts, 6) / overall, 0.6, 1.6));
      if (Math.abs(r - 1) >= 0.1) roles[role] = r;
    }
    if (Object.keys(roles).length) p.roles = roles;
  }

  // Responses and protection.
  if (c.chances >= 4) p.responds = round2(clamp(ratio(c.responded, c.botResponded, c.chances), 0.3, 2));
  if (c.keyCasts + n.heldKey >= 4 && c.protectionTurns >= 2) p.waitsForProtection = c.backed + c.heldForProtection > c.nakedWithProtection;

  return p;
}

/** A persona in plain words, for showing what a deck has been given. */
export function describePersona(p: Persona): string[] {
  const out: string[] = [];
  const more = (x: number) => `${Math.round(Math.abs(x - 1) * 100)}% ${x >= 1 ? 'more' : 'less'}`;
  if (p.keepMin !== undefined && p.keepMax !== undefined) out.push(`Keeps opening hands of ${p.keepMin} to ${p.keepMax} lands.`);
  if (p.attacks !== undefined && p.attacks < 0.95) out.push(`Holds its creatures back: attacks in about ${Math.round(p.attacks * 100)}% of the spots the plain bot would.`);
  else if (p.aggression !== undefined && p.aggression >= 1.15) out.push('Attacks hard, into blockers too.');
  if (p.blocks !== undefined && p.blocks < 0.95) out.push(`Takes damage rather than block: blocks in about ${Math.round(p.blocks * 100)}% of the spots the plain bot would.`);
  const aims: [string, number | undefined][] = [['the player who is furthest ahead', p.leader], ['whoever attacked it', p.grudge], ['the player on the lowest life', p.weakest]];
  for (const [who, x] of aims) if (x !== undefined && Math.abs(x - 1) >= 0.15) out.push(`Goes after ${who} ${more(x)} than the plain bot.`);
  const names: Record<Role, string> = { wincon: 'win conditions', wipe: 'board wipes', removal: 'removal', counter: 'counterspells', protection: 'protection', ramp: 'ramp', draw: 'card draw', tutor: 'tutors', recursion: 'recursion', threat: 'threats', creature: 'creatures', other: 'other spells' };
  const liked = Object.entries(p.roles ?? {}).filter(([, x]) => x > 1).map(([r]) => names[r as Role]);
  const less = Object.entries(p.roles ?? {}).filter(([, x]) => x < 1).map(([r]) => names[r as Role]);
  if (liked.length) out.push(`Casts ${liked.join(', ')} sooner.`);
  if (less.length) out.push(`Puts off ${less.join(', ')}.`);
  if (p.responds !== undefined && Math.abs(p.responds - 1) >= 0.15) out.push(`Answers opposing spells ${more(p.responds)} readily.`);
  if (p.waitsForProtection) out.push('Waits to cast its commander and best cards until it can protect them.');
  return out;
}
