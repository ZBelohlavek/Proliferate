// The decision tracker (rules/tracker.ts) and the profile built from it (rules/profile.ts).

import { describe, expect, it } from 'vitest';
import type { SimCard, SimDeck } from '../src/engine/types';
import { Bot, type BotOptions } from '../src/rules/bot';
import { describePersona, personaFrom } from '../src/rules/persona';
import { Game } from '../src/rules/game';
import { buildProfile } from '../src/rules/profile';
import { Session } from '../src/rules/session';
import { cardRoles, intentOf, type GameRecord, type Rec } from '../src/rules/tracker';
import type { Answer, Decision } from '../src/rules/types';
import { creature, spell, stompyDeck, toolboxDeck } from './helpers';

/** Play a session with `decide` answering for the person in seat 0. */
function play(seed: number, opts: { testRounds?: number } = {}, decide?: (s: Session, d: Decision) => Answer, fullControl = false): Session {
  const s = new Session([toolboxDeck('me'), stompyDeck('a'), stompyDeck('b'), toolboxDeck('c')], seed, 0, { ...opts, fullControl });
  const bot = new Bot(0, seed + 1);
  s.run();
  for (let i = 0; s.pending && i < 5000; i++) {
    const d = s.pending;
    s.answer(decide ? decide(s, d) : s.game.readOnly(() => bot.decide(s.game, d)));
    s.run();
  }
  return s;
}

const of = <K extends Rec['k']>(g: GameRecord, k: K) => g.records.filter((r): r is Extract<Rec, { k: K }> => r.k === k);

describe('card roles', () => {
  it('reads what a card is for from its effects', () => {
    expect(cardRoles(spell('Murder', '{1}{B}{B}', 3, 'Instant', 'Destroy target creature.'))[0]).toBe('removal');
    expect(cardRoles(spell('Wrath of God', '{2}{W}{W}', 4, 'Sorcery', 'Destroy all creatures.'))[0]).toBe('wipe');
    expect(cardRoles(spell('Counterspell', '{U}{U}', 2, 'Instant', 'Counter target spell.'))[0]).toBe('counter');
    expect(cardRoles(spell('Sol Ring', '{1}', 1, 'Artifact', '{T}: Add {C}{C}.'))[0]).toBe('ramp');
    expect(cardRoles(creature('Craw Wurm', '{4}{G}{G}', 6, 6, 4))[0]).toBe('threat');
    expect(cardRoles(creature('Grizzly Bears', '{1}{G}', 2, 2, 2))[0]).toBe('creature');
    expect(intentOf(['removal', 'creature'])).toBe('answer');
    expect(intentOf(['ramp'])).toBe('develop');
  });
});

describe('decision tracker', () => {
  it('stops a test game at its round limit and records every kind of decision', () => {
    const s = play(11, { testRounds: 8 });
    expect(s.result).not.toBeNull();
    expect(s.game.round).toBeLessThanOrEqual(8);
    const g = s.record();
    expect(g.testRounds).toBe(8);
    expect(['stopped', 'won', 'lost']).toContain(g.outcome);
    expect(of(g, 'mulligan').length).toBeGreaterThan(0);
    expect(of(g, 'mulligan').at(-1)!.keep).toBe(true);
    expect(of(g, 'action').some((r) => r.type === 'cast')).toBe(true);
    expect(of(g, 'action').some((r) => r.type === 'land')).toBe(true);
    expect(of(g, 'turnEnd').length).toBeGreaterThan(3);
    // Records are plain data: they survive being saved and read back.
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
  });

  it('describes the opening hand and whether the bot would keep it', () => {
    let first = true;
    const s = play(5, { testRounds: 2 }, (sess, d) => {
      if (d.kind === 'confirm' && d.reason === 'mulligan' && first) {
        first = false;
        return true;
      }
      return sess.game.readOnly(() => new Bot(0, 1).decide(sess.game, d));
    });
    const hands = of(s.record(), 'mulligan');
    expect(hands[0].keep).toBe(false);
    expect(hands[0].hand).toHaveLength(7);
    expect(hands[0].lands + hands[0].hand.filter((n) => !/Forest|Island|Mountain/.test(n)).length).toBeGreaterThanOrEqual(7);
    expect(hands.at(-1)!.keep).toBe(true);
    expect(hands.at(-1)!.taken).toBe(1);
  });

  it('notes who a target and an attack were pointed at', () => {
    const g = play(23, { testRounds: 10 }).record();
    const targets = of(g, 'target').filter((t) => t.target);
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) {
      if (t.target!.kind === 'perm' && !t.target!.own) expect(t.target!.rank).toBeGreaterThanOrEqual(1);
    }
    const attacks = of(g, 'attack');
    expect(attacks.length).toBeGreaterThan(0);
    const swing = attacks.find((a) => a.sent.length);
    expect(swing).toBeDefined();
    expect(swing!.sit.opps.map((o) => o.seat)).toContain(swing!.sent[0].seat);
    expect(swing!.sit.opps.filter((o) => o.leader)).toHaveLength(1);
  });

  it('does not change the game it watches', () => {
    // The same game played without a tracker: bots in every seat, the same one in the person's.
    const decks = [toolboxDeck('me'), stompyDeck('a'), stompyDeck('b'), toolboxDeck('c')];
    const game = new Game(decks, 31, { maxRounds: 6, log: true });
    const bots = decks.map((_, seat) => new Bot(seat, seat === 0 ? 32 : 31));
    const flow = game.run();
    for (let next = flow.next(); !next.done; ) {
      const d = next.value;
      next = flow.next(game.readOnly(() => bots[d.seat].decide(game, d)));
    }
    const watched = play(31, { testRounds: 6 }, undefined, true);
    expect(watched.game.log).toEqual(game.log);
    expect(watched.tracker.records.length).toBeGreaterThan(10);
  });
});

describe('player profile', () => {
  it('builds readable sections from several games', () => {
    const games = [1, 2, 3, 4].map((i) => play(40 + i, { testRounds: 10 }).record());
    const p = buildProfile(games);
    expect(p.games).toBe(4);
    expect(p.testGames).toBe(4);
    expect(p.sections.map((s) => s.title)).toEqual(['Opening hands', 'Spells you like to play', 'Who you go after', 'Attacking and blocking', 'What you put first', 'Protection and responses', 'Compared with the bot']);
    expect(p.numbers.handsKept).toBe(4);
    expect(p.numbers.keptLands).toBeGreaterThanOrEqual(2);
    expect(p.headline.length).toBeGreaterThan(1);
    expect(p.headline[0]).toMatch(/^You keep hands with/);
    expect(p.numbers.botAgreement).toBeGreaterThan(0.5);
    for (const s of p.sections) for (const line of s.summary) expect(line).not.toMatch(/NaN|undefined/);
    for (const s of p.sections) for (const st of s.stats) expect(`${st.value}${st.note ?? ''}`).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('tells a player who never attacks from one who always does', () => {
    const passive = play(61, { testRounds: 10 }, (s, d) => (d.kind === 'attackers' ? [] : s.game.readOnly(() => new Bot(0, 62).decide(s.game, d)))).record();
    const eager = play(61, { testRounds: 10 }, (s, d) => (d.kind === 'attackers' ? d.candidates.map((attacker) => ({ attacker, defender: d.defenders[0] })) : s.game.readOnly(() => new Bot(0, 62).decide(s.game, d)))).record();
    expect(buildProfile([passive]).numbers.attackRate).toBe(0);
    expect(buildProfile([eager]).numbers.attackRate).toBe(1);
    expect(buildProfile([passive]).sections[3].summary.join(' ')).toMatch(/hold your creatures back/);
  });

  it('is empty, not broken, with nothing recorded', () => {
    const p = buildProfile([]);
    expect(p.decisions).toBe(0);
    expect(p.headline).toEqual([]);
  });
});

describe('playstyles learned from a profile', () => {
  const botFor = (s: Session, d: Decision) => s.game.readOnly(() => new Bot(0, 62).decide(s.game, d));
  const passive = () => [61, 63, 65].map((seed) => play(seed, { testRounds: 10 }, (s, d) => (d.kind === 'attackers' ? [] : botFor(s, d))).record());

  it('leaves every dial alone when too little is recorded', () => {
    expect(personaFrom(buildProfile([]).numbers)).toEqual({});
    expect(describePersona({})).toEqual([]);
  });

  it('turns a player who never attacks into a bot that holds back', () => {
    const persona = personaFrom(buildProfile(passive()).numbers);
    expect(persona.attacks).toBeLessThan(0.5);
    expect(describePersona(persona).join(' ')).toMatch(/Holds its creatures back/);
  });

  it('a deck given a pilot is played that way, and the plain bot is unchanged', () => {
    const run = (deck0: SimDeck, seed: number, opts: BotOptions = {}) => {
      const decks = [deck0, stompyDeck('a'), stompyDeck('b'), stompyDeck('c')];
      const game = new Game(decks, seed, { maxRounds: 12, log: true });
      const bots = decks.map((_, seat) => new Bot(seat, seed, seat === 0 ? opts : {}));
      const flow = game.run();
      let attacks = 0;
      for (let next = flow.next(); !next.done; ) {
        const d = next.value;
        const a = game.readOnly(() => bots[d.seat].decide(game, d));
        if (d.kind === 'attackers' && d.seat === 0 && (a as unknown[]).length) attacks++;
        next = flow.next(a);
      }
      return { attacks, log: game.log! };
    };
    const plain = stompyDeck('me');
    const piloted: SimDeck = { ...plain, pilot: { playerId: 'p', name: 'Sam', persona: { attacks: 0.1 } } };
    let plainAttacks = 0;
    let pilotedAttacks = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const base = run(plain, seed);
      plainAttacks += base.attacks;
      pilotedAttacks += run(piloted, seed).attacks;
      // persona: null plays the piloted deck exactly as the plain bot plays it.
      expect(run(piloted, seed, { persona: null }).log).toEqual(base.log);
    }
    expect(plainAttacks).toBeGreaterThan(10);
    expect(pilotedAttacks).toBeLessThan(plainAttacks / 2);
  });

  it('keeps the opening hands its player would', () => {
    const bot = new Bot(0, 1, { persona: { keepMin: 3, keepMax: 4 } });
    const s = new Session([stompyDeck('me'), stompyDeck('a')], 3, 0);
    s.run();
    const lands = (n: number) => [...Array<SimCard>(n).fill(s.game.players[0].deck.cards[0].card), ...Array<SimCard>(7 - n).fill(s.game.players[0].deck.cards[1].card)];
    const asks = (n: number) => {
      s.game.players[0].hand = lands(n);
      return bot.decide(s.game, { kind: 'confirm', seat: 0, reason: 'mulligan', prompt: '' });
    };
    expect(asks(2)).toBe(true); // mulligan
    expect(asks(3)).toBe(false);
    expect(asks(5)).toBe(true);
  });
});
