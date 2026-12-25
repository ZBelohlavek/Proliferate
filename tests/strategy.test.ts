// Bot strategy: taking a sure kill, splitting an attack to finish two players, staying home only as far as it helps,
// double blocks, not trading into indestructible attackers, and using the turn's mana.

import { describe, expect, it } from 'vitest';
import { Bot } from '../src/rules/bot';
import type { AttackDeclaration, BlockDeclaration } from '../src/rules/types';
import { card, creature } from './helpers';
import { Table } from './table';

const bear = (i: number) => creature(`Bear ${i}`, '{1}{G}', 2, 2, 2);
const ogre = (i: number) => creature(`Ogre ${i}`, '{3}{R}', 4, 4, 4);

/** Seat 0 is a bot; returns what it declares as attackers this turn. */
const botAttack = (t: Table): AttackDeclaration[] => {
  const bot = new Bot(0, 1);
  let out: AttackDeclaration[] = [];
  t.handlers[0] = (g, d) => {
    const answer = bot.decide(g, d);
    if (d.kind === 'attackers') out = answer as AttackDeclaration[];
    return answer;
  };
  t.finishTurn();
  return out;
};

/** Seat 1 is a bot; seat 0 attacks it with `attackers`. Returns the blocks. */
const botBlock = (t: Table, attackers: number[]): BlockDeclaration[] => {
  const bot = new Bot(1, 1);
  let out: BlockDeclaration[] = [];
  t.handlers[0] = (_g, d) => (d.kind === 'attackers' ? attackers.map((attacker) => ({ attacker, defender: 1 })) : undefined);
  t.handlers[1] = (g, d) => {
    const answer = bot.decide(g, d);
    if (d.kind === 'blockers') out = answer as BlockDeclaration[];
    return answer;
  };
  t.finishTurn();
  return out;
};

describe('attacks that finish a player', () => {
  it('a bot sends enough at a player it can kill for certain, even past a blocker that would eat an attacker', () => {
    const t = new Table(3);
    for (let i = 0; i < 4; i++) t.game.put(0, ogre(i));
    // Seat 1 is low and has one big blocker; seat 2 is the bigger board with no blockers.
    t.game.players[1].life = 9;
    t.game.put(1, creature('Wall of Teeth', '{4}{G}', 5, 6, 6));
    for (let i = 0; i < 3; i++) t.game.put(2, creature(`Idol ${i}`, '{4}', 4, 0, 4, { keywords: ['Defender'], text: 'Defender' })).tapped = true;
    const out = botAttack(t);
    expect(out.filter((a) => a.defender === 1).length).toBeGreaterThanOrEqual(4);
    expect(t.game.players[1].alive).toBe(false);
  });

  it('a bot splits its attack to finish two players at once', () => {
    const t = new Table(3);
    for (let i = 0; i < 4; i++) t.game.put(0, ogre(i));
    t.game.players[1].life = 4;
    t.game.players[2].life = 8;
    botAttack(t);
    expect(t.game.players[1].alive).toBe(false);
    expect(t.game.players[2].alive).toBe(false);
  });

  it('a commander nothing can block finishes a player at 21 commander damage', () => {
    const t = new Table(3);
    const general = t.game.put(0, creature('Sky General', '{3}{W}', 4, 4, 4, { keywords: ['Flying'], text: 'Flying' }));
    general.isCommander = true;
    t.game.players[1].commanderDamage.set(`0:${general.card.name}`, 17);
    t.game.put(1, creature('Wall of Teeth', '{4}{G}', 5, 6, 6));
    // Seat 2 is far ahead on board, and would otherwise be the one to attack.
    for (let i = 0; i < 4; i++) t.game.put(2, creature(`Idol ${i}`, '{4}', 4, 0, 4, { keywords: ['Defender'], text: 'Defender' })).tapped = true;
    const out = botAttack(t);
    expect(out).toEqual([{ attacker: general.id, defender: 1 }]);
    expect(t.game.players[1].alive).toBe(false);
  });
});

describe('staying home', () => {
  it('a bot keeps back only the blockers it needs to survive the attack back', () => {
    const t = new Table();
    t.game.players[0].life = 5;
    for (let i = 0; i < 3; i++) t.game.put(0, bear(i));
    // Two tapped 3/3s untap for their own turn: 6 damage unless one of them is blocked.
    for (let i = 0; i < 2; i++) t.game.put(1, creature(`Brute ${i}`, '{2}{R}', 3, 3, 3)).tapped = true;
    const out = botAttack(t);
    expect(out.length).toBe(2);
  });

  it("a bot doesn't hold creatures back from an attack they couldn't stop anyway", () => {
    const t = new Table();
    t.game.players[0].life = 5;
    for (let i = 0; i < 3; i++) t.game.put(0, bear(i));
    for (let i = 0; i < 2; i++) t.game.put(1, creature(`Drake ${i}`, '{3}{U}', 4, 3, 3, { keywords: ['Flying'], text: 'Flying' })).tapped = true;
    const out = botAttack(t);
    expect(out.length).toBe(3);
  });
});

describe('blocks', () => {
  it('two blockers take down an attacker that neither could kill alone, losing less than it is worth', () => {
    const t = new Table();
    const giant = t.game.put(0, creature('Giant', '{5}{R}', 6, 5, 5));
    const a = t.game.put(1, creature('Guard A', '{2}{W}', 3, 3, 3));
    const b = t.game.put(1, creature('Guard B', '{2}{W}', 3, 3, 3));
    const out = botBlock(t, [giant.id]);
    expect(out.map((x) => x.blocker).sort()).toEqual([a.id, b.id].sort());
    expect(t.game.findPerm(giant.id)).toBeNull();
  });

  it("a bot doesn't trade a blocker into an indestructible attacker", () => {
    const t = new Table();
    const god = t.game.put(0, creature('Stone God', '{4}{W}', 5, 3, 3, { keywords: ['Indestructible'], text: 'Indestructible' }));
    t.game.put(1, creature('Squire', '{1}{W}', 2, 3, 2));
    const out = botBlock(t, [god.id]);
    expect(out).toEqual([]);
  });

  it('a spare token steps in front of a hit that takes a big bite out of a low life total', () => {
    const t = new Table();
    t.game.players[1].life = 14;
    const giant = t.game.put(0, creature('Giant', '{5}{R}', 6, 5, 5));
    const token = t.game.put(1, creature('Soldier', '', 0, 1, 1));
    token.token = true;
    const out = botBlock(t, [giant.id]);
    expect(out).toEqual([{ blocker: token.id, attacker: giant.id }]);
  });
});

describe('spending the turn', () => {
  const forest = () => card({ name: 'Forest', types: ['Land'], superTypes: ['Basic'], subTypes: ['Forest'], colorIdentity: ['G'] });

  it('a mana rock is cast even while mana is being held for a counterspell', () => {
    const t = new Table();
    for (let i = 0; i < 2; i++) t.game.put(0, card({ name: 'Island', types: ['Land'], superTypes: ['Basic'], subTypes: ['Island'], colorIdentity: ['U'] }));
    t.game.round = 4;
    const rock = card({ name: 'Mind Stone', manaCost: '{2}', cmc: 2, types: ['Artifact'], text: '{T}: Add {C}.' });
    t.game.players[0].hand.push(rock, card({ name: 'Counterspell', manaCost: '{U}{U}', cmc: 2, types: ['Instant'], colorIdentity: ['U'], text: 'Counter target spell.' }));
    const bot = new Bot(0, 1);
    t.handlers[0] = (g, d) => bot.decide(g, d);
    t.finishTurn();
    expect(t.game.players[0].battlefield.some((q) => q.card === rock)).toBe(true);
  });

  it('two spells that use all the mana are cast rather than one that strands some of it', () => {
    const t = new Table();
    for (let i = 0; i < 6; i++) t.game.put(0, forest());
    const five = creature('Five Drop', '{4}{G}', 5, 5, 5);
    const threes = [creature('Three Drop A', '{2}{G}', 3, 3, 3), creature('Three Drop B', '{2}{G}', 3, 3, 3)];
    t.game.players[0].hand.push(five, ...threes);
    t.game.players[0].commandZone = [];
    const bot = new Bot(0, 1);
    t.handlers[0] = (g, d) => bot.decide(g, d);
    t.finishTurn();
    const mine = t.game.players[0].battlefield.map((q) => q.card);
    expect(threes.every((c) => mine.includes(c))).toBe(true);
    expect(mine.includes(five)).toBe(false);
  });
});
