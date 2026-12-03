// Records what the person at the table decides, and what the table looked
// like when they decided it.
//
// A Session hands every decision the person answers to `Tracker.record`. Each
// one becomes a small plain record (card names and numbers, nothing that points
// back into the game) so a game's records can be saved and read later.
// `profile.ts` turns the records of one or many games into a readable profile:
// what hands they keep, who they go after, what they cast, and what they put
// first when the table is dangerous.
//
// Next to each answer the tracker also notes what Proliferate's own bot would
// have done in the same spot, as a yardstick to describe the person against.

import type { Effect, SimCard } from '../engine/types';
import { Bot, boardThreat, standing, threat } from './bot';
import type { Game } from './game';
import type { Action, Answer, AttackDeclaration, BlockDeclaration, Decision, Perm, PlayerState, PriorityAnswer, StackItem, Target } from './types';
import { assembledCombo, WINCON_NAMES } from './wincons';

/** What a card is for, read from its classified effects. A card can have several. */
export type Role = 'wincon' | 'wipe' | 'removal' | 'counter' | 'protection' | 'ramp' | 'draw' | 'tutor' | 'recursion' | 'threat' | 'creature' | 'other';
/** What a play is trying to do. */
export type Intent = 'answer' | 'protect' | 'advance' | 'develop' | 'other';

const ROLE_ORDER: Role[] = ['wincon', 'wipe', 'removal', 'counter', 'protection', 'ramp', 'draw', 'tutor', 'recursion', 'threat', 'creature', 'other'];
const ROLE_OF: Record<string, Role> = {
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

/** One opponent as the person saw them. */
export interface OppView {
  seat: number;
  name: string;
  life: number;
  /** Board strength (bot.ts boardThreat), rounded. */
  board: number;
  /** Total power of their creatures. */
  power: number;
  /** Ahead of every other opponent by board, life and cards together. */
  leader: boolean;
  /** Times their creatures have attacked the person so far this game. */
  attackedMe: number;
  /** A game-winning combo is assembled on their side. */
  combo: boolean;
}

/** The table when a decision was made. */
export interface Situation {
  round: number;
  /** How many turns of their own the person has started. */
  myTurn: number;
  /** It is the person's turn. */
  mine: boolean;
  step: string;
  life: number;
  mana: number;
  hand: number;
  lands: number;
  /**
   * 'lethal': an opponent's creatures could kill the person in one attack, or an opponent has a combo assembled.
   * 'pressured': a third of their life is on an opponent's board, their life is 20 or less, one opponent is well ahead of
   * the table, or an opponent has a permanent that has to be dealt with (`mustAnswer`).
   */
  danger: 'safe' | 'pressured' | 'lethal';
  /** The person is ahead of every opponent. */
  ahead: boolean;
  /** The most dangerous opposing permanent, when it is one a table would want gone. */
  mustAnswer?: string;
  opps: OppView[];
}

/** A card the person could have cast, and what for. */
export interface Option {
  card: string;
  roles: Role[];
  cost: number;
  /** Their commander, a win condition, or one of the deck's strongest cards. */
  key: boolean;
}

export interface TargetView {
  kind: 'player' | 'perm' | 'stack';
  name: string;
  /** Seat of the player, or of the permanent's or spell's controller. */
  seat: number;
  /** One of the person's own. */
  own: boolean;
  /** Permanents: place among the opponents' permanents that could have been picked, by threat (1 = the most dangerous). */
  rank?: number;
  /** How many opposing candidates there were. */
  of?: number;
}

export type Rec =
  | { k: 'mulligan'; sit: Situation; hand: string[]; lands: number; ramp: number; cheap: number; avgCmc: number; taken: number; keep: boolean; botKeep: boolean }
  | {
      k: 'action'; sit: Situation;
      /** What they did: 'pass', 'land', 'cast', 'ability' or another action type. */
      type: string;
      card?: string; roles?: Role[]; intent?: Intent; cost?: number; key?: boolean; fromCommand?: boolean; x?: number;
      /** Everything they could have cast at that moment. */
      options: Option[];
      /** An opposing spell or ability they could respond to. */
      stack?: { card: string; seat: number; roles: Role[]; atMe: boolean; spell: boolean };
      /** Protection they could still cast after this play with the mana left. */
      backup: boolean;
      /** Protection in hand at all. */
      protectionInHand: boolean;
      bot: string; agree: boolean;
    }
  | { k: 'target'; sit: Situation; card: string; effect: string; harmful: boolean; target: TargetView | null; bot: TargetView | null; agree: boolean }
  | {
      k: 'attack'; sit: Situation;
      /** Creatures that could attack, and their total power. */
      able: number; ablePower: number;
      /** Power sent at each seat. */
      sent: { seat: number; count: number; power: number; planeswalker?: boolean }[];
      bot: { seat: number; count: number; power: number }[]; agree: boolean;
    }
  | { k: 'block'; sit: Situation; attackers: number; incoming: number; able: number; blocks: number; chumps: number; trades: number; taken: number; botBlocks: number; agree: boolean }
  | { k: 'choose'; sit: Situation; reason: string; picked: string[]; bot: string[]; agree: boolean }
  /** The end of one of their turns: what they left unspent. */
  | { k: 'turnEnd'; myTurn: number; round: number; mana: number; hand: number; landPlayed: boolean; landInHand: boolean }
  | { k: 'confirm'; sit: Situation; reason: string; card?: string; yes: boolean; bot: boolean; agree: boolean };

/** Everything recorded for one game. */
export interface GameRecord {
  id: string;
  at: number;
  deck: string;
  commanders: string[];
  opponents: string[];
  /** A short test game: the number of rounds it was limited to. */
  testRounds: number | null;
  rounds: number;
  /** 'won', 'lost', 'draw', or 'unfinished' for a game that was left or stopped at its turn limit. */
  outcome: 'won' | 'lost' | 'draw' | 'unfinished' | 'stopped';
  records: Rec[];
}

/** Threat (bot.ts) from which an opposing permanent counts as one that has to be dealt with. */
const MUST_ANSWER = 20;
const PROTECTS = new Set<Role>(['protection', 'counter']);
const HELPFUL = new Set(['pump', 'protect', 'counters', 'kwCounter', 'untap', 'gainLife', 'draw', 'equip', 'blink', 'clone', 'copyCreature', 'tokenCopy', 'recursion', 'protectColor', 'deathShield', 'moveCounters', 'doubleCounters', 'attachSelf']);

export class Tracker {
  readonly records: Rec[] = [];
  /** The bot the person is measured against. It sees every decision they do, so it keeps up with the game. */
  private readonly shadow: Bot;
  private myTurns = 0;
  private lastTurn = -1;
  private closed = -1;
  private readonly attackedMe = new Map<number, number>();
  private readonly keyNames: Set<string>;

  constructor(readonly seat: number, seed: number, game: Game) {
    this.shadow = new Bot(seat, seed);
    const deck = game.players[seat].deck;
    const all = deck.cards.map((e) => e.card).filter((c) => !c.isLand);
    // The deck's strongest tenth, by the engine's own estimate of each card.
    const cut = [...all].sort((a, b) => b.value - a.value)[Math.floor(all.length / 10)]?.value ?? Infinity;
    this.keyNames = new Set([...deck.commanders.map((c) => c.name), ...all.filter((c) => c.value >= Math.max(cut, 5) || WINCON_NAMES.has(c.name) || cardRoles(c)[0] === 'wincon').map((c) => c.name)]);
  }

  /**
   * Call for every decision of any seat. Notices when a turn of the person's has ended and notes what they left unspent
   * (their lands stay as they were until their next untap step).
   */
  tick(g: Game) {
    if (g.activeSeat === this.seat || this.lastTurn < 0 || this.closed === this.lastTurn) return;
    this.closed = this.lastTurn;
    const p = g.players[this.seat];
    const landPlayed = this.records.some((r) => r.k === 'action' && r.type === 'land' && r.sit.myTurn === this.myTurns);
    this.records.push({ k: 'turnEnd', myTurn: this.myTurns, round: g.round, mana: g.availableMana(p), hand: p.hand.length, landPlayed, landInHand: p.hand.some((c) => c.isLand) });
  }

  isKey(card: SimCard): boolean {
    return this.keyNames.has(card.name);
  }

  /** Note one decision and its answer. Call before the answer is given to the game. */
  record(g: Game, d: Decision, answer: Answer) {
    if (d.seat !== this.seat) return;
    const p = g.players[this.seat];
    if (g.activeSeat === this.seat && g.turnNumber !== this.lastTurn && g.turnNumber > 0) {
      this.lastTurn = g.turnNumber;
      this.myTurns++;
    }
    let bot: Answer;
    try {
      bot = g.readOnly(() => this.shadow.decide(g, d));
    } catch {
      // The yardstick is a nicety: never let it stop the person's game.
      bot = d.kind === 'priority' ? { action: 0 } : d.kind === 'confirm' ? false : d.kind === 'target' ? null : [];
    }
    const sit = this.situation(g, p);
    switch (d.kind) {
      case 'confirm':
        if (d.reason === 'mulligan') this.records.push(this.mulligan(sit, p, answer === true, bot !== true));
        else this.records.push({ k: 'confirm', sit, reason: d.reason, card: d.card?.name, yes: answer === true, bot: bot === true, agree: (answer === true) === (bot === true) });
        break;
      case 'priority':
        this.records.push(this.action(g, p, sit, d.actions, answer as PriorityAnswer, bot as PriorityAnswer));
        break;
      case 'target': {
        const mine = this.targetView(g, d.candidates, answer as Target | null);
        const theirs = this.targetView(g, d.candidates, bot as Target | null);
        const kind = d.effect?.kind ?? 'attach';
        this.records.push({ k: 'target', sit, card: d.card.name, effect: kind, harmful: harmful(d.effect), target: mine, bot: theirs, agree: !!mine && !!theirs && mine.kind === theirs.kind && mine.name === theirs.name && mine.seat === theirs.seat });
        break;
      }
      case 'attackers': {
        const able = d.candidates.map((id) => g.findPerm(id)).filter((q): q is Perm => !!q);
        const sent = this.attackSummary(g, answer as AttackDeclaration[]);
        const botSent = this.attackSummary(g, bot as AttackDeclaration[]);
        const main = (s: { seat: number; power: number }[]) => [...s].sort((a, b) => b.power - a.power)[0]?.seat ?? -1;
        this.records.push({ k: 'attack', sit, able: able.length, ablePower: able.reduce((s, q) => s + Math.max(0, g.power(q)), 0), sent, bot: botSent, agree: main(sent) === main(botSent) });
        break;
      }
      case 'blockers': {
        const attackers = d.attackers.map((id) => g.findPerm(id)).filter((q): q is Perm => !!q);
        for (const a of attackers) this.attackedMe.set(a.seat, (this.attackedMe.get(a.seat) ?? 0) + 1);
        const blocks = answer as BlockDeclaration[];
        const blocked = new Set(blocks.map((b) => b.attacker));
        let chumps = 0;
        let trades = 0;
        for (const b of blocks) {
          const blocker = g.findPerm(b.blocker);
          const attacker = g.findPerm(b.attacker);
          if (!blocker || !attacker) continue;
          const r = g.fightResult(attacker, blocker);
          if (r.killsBlocker && !r.killsAttacker) chumps++;
          else if (r.killsBlocker && r.killsAttacker) trades++;
        }
        const incoming = attackers.reduce((s, a) => s + Math.max(0, g.power(a)), 0);
        const taken = attackers.filter((a) => !blocked.has(a.id)).reduce((s, a) => s + Math.max(0, g.power(a)), 0);
        const botBlocks = (bot as BlockDeclaration[]).length;
        this.records.push({ k: 'block', sit, attackers: attackers.length, incoming, able: d.candidates.length, blocks: blocks.length, chumps, trades, taken, botBlocks, agree: (blocks.length > 0) === (botBlocks > 0) });
        break;
      }
      case 'choose': {
        const names = (a: Answer) => (Array.isArray(a) ? (a as number[]).map((i) => d.options[i]?.label ?? '?') : []);
        const picked = names(answer);
        const theirs = names(bot);
        this.records.push({ k: 'choose', sit, reason: d.reason, picked, bot: theirs, agree: picked.length === theirs.length && picked.every((n) => theirs.includes(n)) });
        break;
      }
    }
  }

  private situation(g: Game, p: PlayerState): Situation {
    const opps = g.opponents(p);
    const stand = new Map(opps.map((o) => [o.seat, standing(g, o)]));
    const top = Math.max(0, ...stand.values());
    const mine = standing(g, p);
    const views: OppView[] = opps.map((o) => ({
      seat: o.seat,
      name: o.name,
      life: o.life,
      board: Math.round(boardThreat(g, o)),
      power: o.battlefield.reduce((s, q) => s + (q.card.isCreature ? Math.max(0, g.power(q)) : 0), 0),
      leader: opps.length > 1 ? stand.get(o.seat) === top && top > 0 : true,
      attackedMe: this.attackedMe.get(o.seat) ?? 0,
      combo: !!assembledCombo(g, o),
    }));
    const worst = Math.max(0, ...views.map((v) => v.power));
    const second = [...stand.values()].sort((a, b) => b - a)[1] ?? 0;
    let big: Perm | null = null;
    let bigThreat = MUST_ANSWER;
    for (const o of opps) {
      for (const q of o.battlefield) {
        if (q.landInfo) continue;
        const t = threat(g, q);
        if (t >= bigThreat) [big, bigThreat] = [q, t];
      }
    }
    let danger: Situation['danger'] = 'safe';
    if (worst >= p.life || views.some((v) => v.combo)) danger = 'lethal';
    else if (worst * 3 >= p.life || p.life <= 20 || big || (top > 15 && top >= 1.4 * Math.max(mine, second))) danger = 'pressured';
    return {
      ...(big ? { mustAnswer: big.card.name } : {}),
      round: g.round, myTurn: this.myTurns, mine: g.activeSeat === this.seat, step: g.step,
      life: p.life, mana: g.availableMana(p), hand: p.hand.length, lands: g.landCount(p),
      danger, ahead: mine >= top, opps: views,
    };
  }

  private mulligan(sit: Situation, p: PlayerState, again: boolean, botKeep: boolean): Rec {
    const spells = p.hand.filter((c) => !c.isLand);
    return {
      k: 'mulligan', sit,
      hand: p.hand.map((c) => c.name),
      lands: p.hand.filter((c) => c.isLand || c.backLand).length,
      ramp: spells.filter((c) => c.cmc <= 3 && cardRoles(c).includes('ramp')).length,
      cheap: spells.filter((c) => c.cmc <= 3).length,
      avgCmc: spells.length ? Math.round((spells.reduce((s, c) => s + c.cmc, 0) / spells.length) * 10) / 10 : 0,
      taken: p.mulligans,
      keep: !again,
      botKeep,
    };
  }

  private option(g: Game, p: PlayerState, a: Extract<Action, { type: 'cast' }>): Option {
    const fromCommand = a.from === 'command';
    return { card: a.card.name, roles: cardRoles(a.card), cost: a.free ? 0 : g.effectiveCost(p, a.card, fromCommand), key: this.isKey(a.card) };
  }

  private action(g: Game, p: PlayerState, sit: Situation, actions: Action[], answer: PriorityAnswer, bot: PriorityAnswer): Rec {
    const seen = new Set<string>();
    const options: Option[] = [];
    for (const a of actions) {
      if (a.type !== 'cast' || seen.has(a.card.name)) continue;
      seen.add(a.card.name);
      options.push(this.option(g, p, a));
    }
    const did = actions[answer?.action ?? 0] ?? actions[0];
    const top = g.stack[g.stack.length - 1];
    const stack = top && top.controller !== this.seat ? this.stackView(g, top) : undefined;
    const protection = p.hand.filter((c) => cardRoles(c).some((r) => PROTECTS.has(r)));
    const rec: Extract<Rec, { k: 'action' }> = {
      k: 'action', sit, type: did.type === 'activate' ? 'ability' : did.type, options, stack,
      backup: false, protectionInHand: protection.length > 0,
      bot: describe(actions[bot?.action ?? 0] ?? actions[0]),
      agree: sameAction(did, actions[bot?.action ?? 0] ?? actions[0]),
    };
    let spent = 0;
    if (did.type === 'cast') {
      const o = this.option(g, p, did);
      spent = o.cost + (answer.x ?? 0);
      Object.assign(rec, { card: o.card, roles: o.roles, intent: intentOf(o.roles), cost: spent, key: o.key, fromCommand: did.from === 'command', x: answer.x });
    } else if (did.type === 'land') {
      rec.card = did.card.name;
      rec.intent = 'develop';
    } else if (did.type === 'activate') {
      const perm = g.findPerm(did.permId);
      const roles: Role[] = [ROLE_OF[did.effect.kind] ?? 'other'];
      Object.assign(rec, { card: perm?.card.name, roles, intent: intentOf(roles) });
    } else if (did.type !== 'pass' && 'card' in did) {
      rec.card = did.card.name;
    }
    const left = sit.mana - spent;
    rec.backup = protection.some((c) => !(did.type === 'cast' && c === did.card) && g.effectiveCost(p, c) <= left);
    return rec;
  }

  private stackView(g: Game, item: StackItem): NonNullable<Extract<Rec, { k: 'action' }>['stack']> {
    const atMe = [item.attachTo, ...item.targets].some((t) => {
      if (!t) return false;
      if (t.kind === 'player') return t.seat === this.seat;
      if (t.kind === 'perm') return g.findPerm(t.id)?.seat === this.seat;
      return g.stack.find((s) => s.id === t.id)?.controller === this.seat;
    });
    return { card: item.card.name, seat: item.controller, roles: cardRoles(item.card), atMe, spell: item.kind === 'spell' };
  }

  private targetView(g: Game, candidates: Target[], t: Target | null): TargetView | null {
    if (!t) return null;
    if (t.kind === 'player') return { kind: 'player', name: g.players[t.seat].name, seat: t.seat, own: t.seat === this.seat };
    if (t.kind === 'stack') {
      const item = g.stack.find((s) => s.id === t.id);
      return item ? { kind: 'stack', name: item.card.name, seat: item.controller, own: item.controller === this.seat } : null;
    }
    const perm = g.findPerm(t.id);
    if (!perm) return null;
    const view: TargetView = { kind: 'perm', name: perm.card.name, seat: perm.seat, own: perm.seat === this.seat };
    if (!view.own) {
      const theirs = candidates.map((c) => (c.kind === 'perm' ? g.findPerm(c.id) : null)).filter((q): q is Perm => !!q && q.seat !== this.seat);
      const mine = threat(g, perm);
      view.rank = 1 + theirs.filter((q) => threat(g, q) > mine).length;
      view.of = theirs.length;
    }
    return view;
  }

  private attackSummary(g: Game, decl: AttackDeclaration[]): { seat: number; count: number; power: number; planeswalker?: boolean }[] {
    const by = new Map<string, { seat: number; count: number; power: number; planeswalker?: boolean }>();
    for (const a of Array.isArray(decl) ? decl : []) {
      const perm = g.findPerm(a.attacker);
      if (!perm) continue;
      const pw = a.planeswalker !== undefined ? g.findPerm(a.planeswalker) : null;
      const seat = pw ? pw.protector ?? pw.seat : a.defender;
      const key = `${seat}${pw ? 'p' : ''}`;
      const e = by.get(key) ?? { seat, count: 0, power: 0, ...(pw ? { planeswalker: true } : {}) };
      e.count++;
      e.power += Math.max(0, g.power(perm));
      by.set(key, e);
    }
    return [...by.values()];
  }
}

function harmful(e: Effect | null): boolean {
  return !!e && !HELPFUL.has(e.kind);
}

function describe(a: Action): string {
  switch (a.type) {
    case 'pass': return 'pass';
    case 'land': return `play ${a.card.name}`;
    case 'cast': return `cast ${a.card.name}`;
    case 'activate': return `use an ability (${a.effect.kind})`;
    default: return 'card' in a ? `${a.type} ${a.card.name}` : a.type;
  }
}

function sameAction(a: Action, b: Action): boolean {
  if (a.type !== b.type) return false;
  if ((a.type === 'cast' && b.type === 'cast') || (a.type === 'land' && b.type === 'land')) return a.card.name === b.card.name;
  if (a.type === 'activate' && b.type === 'activate') return a.permId === b.permId && a.effect === b.effect;
  return true;
}
