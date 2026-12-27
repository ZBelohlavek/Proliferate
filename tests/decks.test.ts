// The cards of the seven decks added in December 2026 (cardRulesDecks.ts) and their engine pieces:
// lockdown Auras, bestow, giving permanents away, exchanges, land costs, attack limits, draw replacement.

import { describe, expect, it } from 'vitest';
import { DECK_RULES } from '../src/engine/cardRulesDecks';
import type { Decision } from '../src/rules/types';
import { card, creature, spell } from './helpers';
import { attackAll, castOnce, find, Table, type Handler } from './table';

const g = (t: Table) => t.game as unknown as Record<string, any>;
const log = (t: Table, re: RegExp) => t.game.log!.filter((l) => re.test(l));
const auraCard = (name: string, cmc: number) => card({ name, manaCost: `{${cmc}}`, cmc, types: ['Enchantment'], subTypes: ['Aura'], text: 'Enchant creature' });
const permanent = (name: string, cmc: number, type = 'Artifact') => card({ name, manaCost: `{${cmc}}`, cmc, types: [type] });
/** Take the first action of this type about this card, once. */
const once = (type: 'activate' | 'cast' | 'land', name: string, alt = false): Handler => {
  let done = false;
  return (_g, d: Decision) => {
    if (done || d.kind !== 'priority') return undefined;
    const i = d.actions.findIndex((a) => a.type === type && (type === 'activate' ? _g.findPerm((a as any).permId ?? null)?.card.name === name : (a as any).card?.name === name) && (!alt || (a as any).from === 'alt'));
    if (i === -1) return undefined;
    done = true;
    return { action: i };
  };
};

describe('the December 2026 decks (cardRulesDecks.ts)', () => {
  it('every rule gives a reason', () => {
    expect(Object.keys(DECK_RULES).length).toBeGreaterThan(130);
    for (const [name, rule] of Object.entries(DECK_RULES)) expect(rule.why.length, name).toBeGreaterThan(10);
  });

  it("Petrify: the enchanted creature can't attack or block", () => {
    const t = new Table();
    t.lands(0, 2);
    const bear = t.game.put(1, creature('Their Bear', '{2}', 2, 2, 2));
    bear.sick = false;
    t.game.players[0].hand.push(auraCard('Petrify', 2));
    t.handlers[0] = castOnce('Petrify');
    t.until((gm) => gm.step !== 'main1');
    expect(t.game.players[0].battlefield.find((q) => q.card.name === 'Petrify')?.attachedTo).toBe(bear.id);
    expect(t.game.canAttack(bear, 0)).toBe(false);
    expect(t.game.hasKw(bear, "can't block")).toBe(true);
  });

  it("Stab Wound shrinks the creature and costs its controller 2 life each upkeep", () => {
    const t = new Table();
    t.lands(0, 3);
    const bear = t.game.put(1, creature('Their Ogre', '{3}', 3, 3, 3));
    t.game.players[0].hand.push(auraCard('Stab Wound', 3));
    t.handlers[0] = castOnce('Stab Wound');
    t.finishTurn();
    expect(t.game.toughness(bear)).toBe(1);
    t.until((gm) => gm.activeSeat === 1 && gm.step === 'main1');
    expect(t.game.players[1].life).toBe(38);
  });

  it('bestow: an Aura while its creature lives, a creature again afterwards', () => {
    const t = new Table();
    t.lands(0, 4);
    const [a] = t.game.players;
    const host = t.game.put(0, creature('My Bear', '{2}', 2, 2, 2));
    a.hand.push(card({ name: 'Nyxborn Unicorn', manaCost: '{2}', cmc: 2, types: ['Enchantment', 'Creature'], subTypes: ['Unicorn'], power: '2', toughness: '2', text: 'Bestow {3}{W}' }));
    a.hand[0].altCost!.mana = { generic: 4, pips: [], x: 0, life: 0 };
    t.handlers[0] = once('cast', 'Nyxborn Unicorn', true);
    t.until((gm) => gm.step !== 'main1');
    const unicorn = a.battlefield.find((q) => q.reconfigured?.name === 'Nyxborn Unicorn')!;
    expect(unicorn.attachedTo).toBe(host.id);
    expect(unicorn.card.isCreature).toBe(false);
    expect(t.game.power(host)).toBe(4);
    g(t).removePerm(host, 'graveyard');
    t.finishTurn();
    expect(unicorn.card.isCreature).toBe(true);
    expect(a.battlefield.includes(unicorn)).toBe(true);
  });

  it('Harmless Offering hands a burden to an opponent, and Zidane pays out a Treasure', () => {
    const t = new Table();
    t.lands(0, 3);
    const [a, b] = t.game.players;
    const idol = t.game.put(0, permanent('Jinxed Idol', 2));
    t.game.put(0, creature('Zidane, Tantalus Thief', '{5}', 5, 3, 3));
    a.hand.push(spell('Harmless Offering', '{3}', 3, 'Sorcery', ''));
    t.handlers[0] = castOnce('Harmless Offering');
    t.until((gm) => gm.step !== 'main1');
    expect(b.battlefield.includes(idol)).toBe(true);
    expect(idol.owner).toBe(0);
    expect(a.treasures).toBe(1);
  });

  it('Vedalken Plotter exchanges a land with an opponent', () => {
    const t = new Table();
    t.lands(0, 3);
    const [a, b] = t.game.players;
    const tower = t.game.put(1, card({ name: 'Their Tower', types: ['Land'], text: '{T}: Add {C}{C}.' }));
    a.hand.push(creature('Vedalken Plotter', '{3}', 3, 1, 1));
    t.handlers[0] = castOnce('Vedalken Plotter');
    t.until((gm) => gm.step !== 'main1');
    expect(a.battlefield.includes(tower)).toBe(true);
    expect(b.battlefield.filter((q) => q.card.name === 'Forest')).toHaveLength(1);
  });

  it("Aggressive Mining: no land drops, and a land buys two cards once a turn", () => {
    const t = new Table();
    t.lands(0, 2);
    const [a] = t.game.players;
    t.game.put(0, permanent('Aggressive Mining', 4, 'Enchantment'));
    a.hand.push(card({ name: 'Forest', types: ['Land'], superTypes: ['Basic'], subTypes: ['Forest'] }));
    let landOffered = false;
    const mine = once('activate', 'Aggressive Mining');
    t.handlers[0] = (gm, d) => {
      if (d.kind === 'priority' && find(d.actions, 'land') !== -1) landOffered = true;
      return mine(gm, d);
    };
    const before = a.library.length;
    t.until((gm) => gm.step !== 'main1');
    expect(landOffered).toBe(false);
    expect(a.library.length).toBe(before - 2);
    expect(a.battlefield.filter((q) => q.landInfo)).toHaveLength(1);
  });

  it('Underworld Breach lets a graveyard card escape with three others to exile', () => {
    const t = new Table();
    const [a] = t.game.players;
    t.game.put(0, permanent('Underworld Breach', 2, 'Enchantment'));
    const bolt = spell('Some Bolt', '{1}', 1, 'Instant', 'Draw a card.');
    a.graveyard.push(bolt, creature('Filler A', '{1}', 1, 1, 1));
    expect(t.game.graveyardCastable(a, bolt)).toBe(false);
    a.graveyard.push(creature('Filler B', '{1}', 1, 1, 1), creature('Filler C', '{1}', 1, 1, 1));
    expect(t.game.graveyardCastable(a, bolt)).toBe(true);
  });

  it('Silent Arbiter: only one creature attacks', () => {
    const t = new Table();
    t.game.put(1, creature('Silent Arbiter', '{4}', 4, 1, 5));
    for (const n of ['One', 'Two', 'Three']) t.game.put(0, creature(`Attacker ${n}`, '{2}', 2, 2, 2)).sick = false;
    t.handlers[0] = attackAll(1);
    t.until((gm) => gm.step === 'declareBlockers' || gm.step === 'combatDamage' || gm.step === 'main2');
    expect(t.game.players[0].battlefield.filter((q) => q.attacking !== null || q.attackedTurn === t.game.turnNumber)).toHaveLength(1);
  });

  it('Eruth replaces a draw with two exiled cards to play this turn', () => {
    const t = new Table();
    const [a] = t.game.players;
    t.game.put(0, creature('Eruth, Tormented Prophet', '{3}', 3, 2, 4));
    const hand = a.hand.length;
    const exiled = a.exile.length;
    t.game.draw(a, 1);
    expect(a.hand.length).toBe(hand);
    expect(a.exile.length).toBe(exiled + 2);
    expect((a.mayPlay ?? []).length).toBe(2);
  });

  it('Felidar Sovereign wins at 40 life, and Transcendence loses at 20', () => {
    const t = new Table();
    t.game.put(0, creature('Felidar Sovereign', '{6}', 6, 4, 6));
    t.until((gm) => gm.turnNumber > 2 && gm.activeSeat === 0 && gm.step === 'main1');
    expect(log(t, /wins the game/).length + (t.done ? 1 : 0)).toBeGreaterThan(0);
    const u = new Table();
    u.game.put(1, permanent('Transcendence', 6, 'Enchantment'));
    u.finishTurn();
    expect(u.game.players[1].alive).toBe(false);
  });

  it('Yes Man changes sides for two cards and leaves Soldiers behind', () => {
    const t = new Table();
    const [a, b] = t.game.players;
    const yes = t.game.put(0, creature('Yes Man, Personal Securitron', '{3}', 3, 2, 2));
    yes.sick = false;
    const hand = a.hand.length;
    t.handlers[0] = once('activate', 'Yes Man, Personal Securitron');
    t.until((gm) => gm.step !== 'main1');
    expect(b.battlefield.includes(yes)).toBe(true);
    expect(a.hand.length).toBe(hand + 2);
    expect(yes.charge).toBe(1);
    g(t).removePerm(yes, 'graveyard');
    t.finishTurn();
    expect(b.battlefield.filter((q) => q.token && q.card.isCreature)).toHaveLength(1);
  });
});
