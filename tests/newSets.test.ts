// Mechanics from the 2026 sets (classifyNewSets.ts): prepared, power-up, empower Jace, sneak, teamwork, blight,
// behold, beam me up, storied, recruit, increment, assimilate and connive, in the card reader and the rules engine.
// Cards use their real oracle text, with green mana costs where the test table needs them.

import { describe, expect, it } from 'vitest';
import type { Game } from '../src/rules/game';
import type { Decision } from '../src/rules/types';
import { card, creature, spell } from './helpers';
import { castOnce, find, Table } from './table';

const log = (t: Table, re: RegExp) => t.game.log!.filter((l) => re.test(l));
const kinds = (c: { effects: { kind: string }[] }) => c.effects.map((e) => e.kind);
const bears = () => creature('Grizzly Bears', '{1}{G}', 2, 2, 2);

/** Activate the first ability of `name` whenever it is offered. */
const activate = (name: string) => (g: Game, d: Decision) => {
  if (d.kind !== 'priority') return undefined;
  const i = d.actions.findIndex((a) => a.type === 'activate' && g.players[d.seat].battlefield.some((q) => q.id === a.permId && q.card.name === name));
  return i === -1 ? undefined : { action: i };
};

describe('reading the 2026 keywords', () => {
  it('sneak on a creature is read as ninjutsu', () => {
    const c = creature('Elektra, Daughter of the Hand', '{2}{B}{B}', 4, 3, 3, {
      text: 'Sneak {1}{B}{B} (You may cast this spell for {1}{B}{B} if you also return an unblocked attacker you control to hand during the declare blockers step. She enters tapped and attacking.)\nWhen Elektra enters, destroy target creature an opponent controls with power 3 or less.',
    });
    expect(c.ninjutsu?.cost.generic).toBe(1);
    expect(c.unread ?? []).toEqual([]);
  });

  it('power-up is an ability that can be activated once, cheaper the turn the creature enters', () => {
    const c = creature('Viv Vision, Teen Synthezoid', '{3}', 3, 2, 2, {
      text: 'Flying\nPower-up — {7}: Put two +1/+1 counters on Viv Vision. (Activate each power-up ability only once. Reduce the cost by her mana cost if she entered this turn.)',
    });
    const e = c.effects.find((f) => f.when === 'activated')!;
    expect(e.kind).toBe('counters');
    expect(e.activation).toMatchObject({ once: true, powerUp: true });
    expect(e.activation!.cost.generic).toBe(7);
    expect(c.unread ?? []).toEqual([]);
  });

  it("a creature that enters prepared can use its spell once, for the spell's cost", () => {
    const c = card({
      name: 'Whiplash Wordsmith // Vicious Verse', manaCost: '{3}{B/R}', cmc: 4, types: ['Creature'], subTypes: ['Vampire', 'Sorcerer'], power: '3', toughness: '3', layout: 'prepare',
      text: "This creature enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)",
      back: { name: 'Vicious Verse', types: ['Sorcery'], subTypes: [], text: 'Vicious Verse deals 1 damage to target opponent.', manaCost: '{B/R}' },
    });
    const e = c.effects.find((f) => f.when === 'activated')!;
    expect(e.activation).toMatchObject({ once: true, sorcery: true });
    expect(e.activation!.cost.pips).toHaveLength(1);
    expect(c.unread ?? []).toEqual([]);
  });

  it('a creature that becomes prepared again and again is offered its spell once each turn', () => {
    const c = card({
      name: 'Abigale, Poet Laureate // Heroic Stanza', manaCost: '{1}{G}', cmc: 2, types: ['Creature'], power: '2', toughness: '2', layout: 'prepare',
      text: 'Whenever you cast a creature spell, Abigale becomes prepared.',
      back: { name: 'Heroic Stanza', types: ['Instant'], subTypes: [], text: 'Put a +1/+1 counter on target creature.', manaCost: '{G}' },
    });
    const e = c.effects.find((f) => f.when === 'activated')!;
    expect(e.oncePerTurn).toBe(true);
    expect(e.activation?.once).toBeUndefined();
    expect(e.activation?.sorcery).toBeUndefined();
  });

  it('teamwork is an optional cost with a stronger version', () => {
    const c = spell('Go Nuts!', '{G}', 1, 'Sorcery', 'Teamwork 3 (As an additional cost to cast this spell, you may tap any number of creatures you control with total power 3 or more.)\nChoose one. If this spell was cast using teamwork, choose both instead.\n• Put a +1/+1 counter on target creature.\n• Target creature you control fights target creature an opponent controls.');
    expect(c.kicker).toMatchObject({ as: 'teamwork', teamwork: 3 });
    expect(c.effects).toHaveLength(1);
    expect(c.kicker!.effects.map((e) => e.kind).sort()).toEqual(['counters', 'removal']);
    expect(c.unread ?? []).toEqual([]);
  });

  it('beam me up is flashback that also returns a creature to hand', () => {
    const c = spell('Adversary by Algorithm', '{2}{G}', 3, 'Sorcery', "Create a 3/3 colorless Illusion artifact creature token.\nBeam me up {3}{G} (You may cast this card from your graveyard for {3}{G} if you also return a creature you control to its owner's hand. Then exile this spell.)");
    expect(c.flashback?.generic).toBe(3);
    expect(c.casting?.flashbackBounce).toBe(true);
    expect(c.unread ?? []).toEqual([]);
  });

  it('reads empower Jace, blight, recruit, connive, increment and assimilate', () => {
    const way = spell('Way of the Paradox', '{2}{G}', 3, 'Enchantment', 'When Way of the Paradox enters, empower Jace 5. (Put five loyalty counters on a Jace token you control. If you don\'t control one, first create a blue Jace planeswalker token with "[−1]: Surveil 1" and "[−3]: Draw a card.")', { superTypes: ['Legendary'] });
    expect(way.effects[0]).toMatchObject({ kind: 'empower', n: 5 });
    const urchin = creature('Shadow Urchin', '{2}{B/R}', 3, 3, 4, { text: 'Whenever this creature attacks, blight 1. (Put a -1/-1 counter on a creature you control.)' });
    expect(urchin.effects[0]).toMatchObject({ kind: 'blightCreature', n: 1, who: 'you', when: 'attack' });
    const morcant = creature('High Perfect Morcant', '{2}{B}{G}', 4, 4, 4, { text: 'Whenever High Perfect Morcant or another Elf you control enters, each opponent blights 1. (They each put a -1/-1 counter on a creature they control.)' });
    expect(morcant.effects.find((e) => e.kind === 'blightCreature')).toMatchObject({ who: 'opponents' });
    const instructor = creature('Patient Instructor', '{2}{W/U}', 3, 2, 2, { text: 'Vigilance\nWhen this creature enters, recruit. (Draw a card, then discard a card. If you discarded a nonland card, create a 1/1 white Human Soldier creature token.)' });
    expect(kinds(instructor)).toContain('recruit');
    const conniver = creature('Raffine\'s Informant', '{1}{W}', 2, 2, 1, { text: 'When this creature enters, it connives. (Draw a card, then discard a card. If you discarded a nonland card, put a +1/+1 counter on this creature.)' });
    expect(conniver.effects[0]).toMatchObject({ kind: 'connive', self: true });
    const colony = creature('Cuboid Colony', '{G}{U}', 2, 1, 1, { text: "Flash\nFlying, trample\nIncrement (Whenever you cast a spell, if the amount of mana you spent is greater than this creature's power or toughness, put a +1/+1 counter on this creature.)" });
    expect(colony.effects.find((e) => e.when === 'cast')?.kind).toBe('counters');
    const queen = creature('Borg Queen, Perfection Manifest', '{4}{B}{B}', 6, 1, 4, { text: "Artifact creatures you control get +2/+0.\nWhen Borg Queen enters, assimilate target creature card from an opponent's graveyard. (Put it onto the battlefield under your control with a +1/+1 counter. It's a Borg artifact creature and loses all other creature types.)" });
    expect(queen.unread ?? []).toEqual([]);
  });

  it('reads -1/-1 counters a creature enters with, and blight as an activation cost', () => {
    const willow = creature('Reaping Willow', '{1}{W/B}{W/B}{W/B}', 4, 3, 6, { text: 'Lifelink\nThis creature enters with two -1/-1 counters on it.' });
    expect(willow.entersShrunk).toBe(2);
    expect(willow.unread ?? []).toEqual([]);
    const slinger = creature('Sting-Slinger', '{2}{R}', 3, 3, 3, { text: '{1}{R}, {T}, Blight 1: This creature deals 2 damage to each opponent. (To blight 1, put a -1/-1 counter on a creature you control.)' });
    expect(slinger.effects[0].activation?.shrinkSelf).toBe(1);
  });
});

describe('playing the 2026 keywords', () => {
  it('a power-up ability can be activated only once, and costs less the turn the creature entered', () => {
    const t = new Table();
    const viv = creature('Viv Vision, Teen Synthezoid', '{3}', 3, 2, 2, {
      text: 'Power-up — {7}: Put two +1/+1 counters on Viv Vision. (Activate each power-up ability only once. Reduce the cost by her mana cost if she entered this turn.)',
    });
    // Seven lands: {3} to cast her and {4} for the power-up the same turn.
    t.lands(0, 7);
    t.game.players[0].hand = [viv];
    const cast = castOnce('Viv Vision, Teen Synthezoid');
    const act = activate('Viv Vision, Teen Synthezoid');
    t.handlers[0] = (g, d) => cast(g, d) ?? act(g, d);
    t.until((g) => g.step !== 'main1');
    const perm = t.game.players[0].battlefield.find((q) => q.card.name === 'Viv Vision, Teen Synthezoid')!;
    expect(perm.counters).toBe(2);
    // Never again, however much mana there is.
    t.finishTurn();
    t.until((g) => g.activeSeat === 0 && g.step === 'main1');
    expect(t.game.legalActions(t.game.players[0]).some((a) => a.type === 'activate' && a.permId === perm.id)).toBe(false);
    expect(perm.counters).toBe(2);
  });

  it('empower Jace makes a Jace token and adds loyalty to it', () => {
    const t = new Table();
    t.lands(0, 6);
    const way = (name: string, n: number) => spell(name, '{2}{G}', 3, 'Enchantment', `When ${name} enters, empower Jace ${n}.`);
    t.game.players[0].hand = [way('Way of the Paradox', 5), way('Way of the Pyromancer', 2)];
    const first = castOnce('Way of the Paradox');
    const second = castOnce('Way of the Pyromancer');
    t.handlers[0] = (g, d) => first(g, d) ?? second(g, d);
    t.until((g) => g.step !== 'main1');
    const jaces = t.game.players[0].battlefield.filter((q) => q.card.name === 'Jace');
    expect(jaces).toHaveLength(1);
    expect(jaces[0].token).toBe(true);
    expect(jaces[0].card.isPlaneswalker).toBe(true);
    expect(jaces[0].loyalty).toBe(7);
    expect(jaces[0].card.effects.filter((e) => e.when === 'loyalty').map((e) => e.loyalty).sort((a, b) => a! - b!)).toEqual([-3, -1]);
  });

  it('blight puts -1/-1 counters on a creature its controller chooses', () => {
    const t = new Table();
    t.lands(0, 3);
    const wall = t.game.put(0, creature('Wall of Wood', '{G}', 1, 0, 3));
    const theirs = t.game.put(1, bears());
    t.game.players[0].hand = [creature('Chaos Spewer', '{2}{G}', 3, 5, 4, { text: 'When this creature enters, blight 2. (To blight 2, put two -1/-1 counters on a creature you control.)' })];
    const cast = castOnce('Chaos Spewer');
    t.handlers[0] = (g, d) => cast(g, d) ?? (d.kind === 'choose' && /Blight/.test(d.prompt) ? [d.options.findIndex((o) => o.label === 'Wall of Wood')] : undefined);
    t.until((g) => g.step !== 'main1');
    expect(wall.counters).toBe(-2);
    expect(t.game.toughness(wall)).toBe(1);
    expect(theirs.counters).toBe(0);
  });

  it('a creature enters with its -1/-1 counters', () => {
    const t = new Table();
    t.lands(0, 4);
    t.game.players[0].hand = [creature('Reaping Willow', '{2}{G}{G}', 4, 3, 6, { text: 'This creature enters with two -1/-1 counters on it.' })];
    t.handlers[0] = castOnce('Reaping Willow');
    t.until((g) => g.step !== 'main1');
    const willow = t.game.players[0].battlefield.find((q) => q.card.name === 'Reaping Willow')!;
    expect(willow.counters).toBe(-2);
    expect(t.game.power(willow)).toBe(1);
    expect(t.game.toughness(willow)).toBe(4);
  });

  it('teamwork taps creatures with enough power for the stronger version', () => {
    const t = new Table();
    t.lands(0, 4);
    const a = t.game.put(0, bears());
    const target = t.game.put(1, creature('Craw Wurm', '{4}{G}{G}', 6, 6, 4));
    const blast = spell('Repulsor Blast', '{3}{G}', 4, 'Sorcery', "Teamwork 2 (As an additional cost to cast this spell, you may tap any number of creatures you control with total power 2 or more.)\nRepulsor Blast deals 5 damage to target creature. If this spell was cast using teamwork, it also deals 2 damage to that creature's controller.");
    expect(blast.kicker?.as).toBe('teamwork');
    t.game.players[0].hand = [blast];
    let done = false;
    t.handlers[0] = (_g, d) => {
      if (d.kind === 'target') return d.candidates.find((c) => c.kind === 'perm' && c.id === target.id);
      if (done || d.kind !== 'priority') return undefined;
      const i = d.actions.findIndex((x) => x.type === 'cast' && x.card.name === 'Repulsor Blast' && !!x.kick);
      if (i === -1) return undefined;
      done = true;
      return { action: i };
    };
    t.until((g) => g.step !== 'main1');
    expect(done).toBe(true);
    expect(a.tapped).toBe(true);
    expect(log(t, /for teamwork/)).toHaveLength(1);
    expect(t.game.players[1].battlefield.includes(target)).toBe(false);
  });

  it('beam me up casts the card from the graveyard, returns a creature to hand and exiles the spell', () => {
    const t = new Table();
    t.lands(0, 4);
    t.game.put(0, bears());
    const adversary = spell('Adversary by Algorithm', '{2}{G}', 3, 'Sorcery', "Create a 3/3 colorless Illusion artifact creature token.\nBeam me up {3}{G} (You may cast this card from your graveyard for {3}{G} if you also return a creature you control to its owner's hand. Then exile this spell.)");
    const p = t.game.players[0];
    p.graveyard.push(adversary);
    let done = false;
    t.handlers[0] = (_g, d) => {
      if (done || d.kind !== 'priority') return undefined;
      const i = d.actions.findIndex((x) => x.type === 'cast' && x.card === adversary && x.from === 'graveyard');
      if (i === -1) return undefined;
      done = true;
      return { action: i };
    };
    t.until((g) => g.step !== 'main1');
    expect(done).toBe(true);
    expect(p.hand.map((c) => c.name)).toContain('Grizzly Bears');
    expect(p.battlefield.filter((q) => q.token && q.card.isCreature)).toHaveLength(1);
    expect(p.exile.includes(adversary)).toBe(true);
    expect(p.graveyard.includes(adversary)).toBe(false);
  });

  it('beam me up needs a creature to return', () => {
    const t = new Table();
    t.lands(0, 4);
    const adversary = spell('Adversary by Algorithm', '{2}{G}', 3, 'Sorcery', 'Create a 3/3 colorless Illusion artifact creature token.\nBeam me up {3}{G}');
    t.game.players[0].graveyard.push(adversary);
    expect(find(t.game.legalActions(t.game.players[0]), 'cast', 'Adversary by Algorithm')).toBe(-1);
  });

  it('recruit loots, and makes a Human Soldier when a nonland card is discarded', () => {
    const t = new Table();
    t.lands(0, 3);
    const p = t.game.players[0];
    p.hand = [creature('Patient Instructor', '{2}{G}', 3, 2, 2, { text: 'When this creature enters, recruit.' }), bears()];
    const cast = castOnce('Patient Instructor');
    t.handlers[0] = (g, d) => cast(g, d) ?? (d.kind === 'choose' && d.reason === 'discard' ? [d.options.findIndex((o) => o.label === 'Grizzly Bears')] : undefined);
    t.until((g) => g.step !== 'main1');
    expect(p.graveyard.map((c) => c.name)).toContain('Grizzly Bears');
    expect(p.battlefield.filter((q) => q.token && q.card.isCreature)).toHaveLength(1);
  });

  it('a creature that connives gets a +1/+1 counter for a nonland discard', () => {
    const t = new Table();
    t.lands(0, 2);
    const p = t.game.players[0];
    p.hand = [creature("Raffine's Informant", '{1}{G}', 2, 2, 1, { text: 'When this creature enters, it connives.' }), bears()];
    const cast = castOnce("Raffine's Informant");
    t.handlers[0] = (g, d) => cast(g, d) ?? (d.kind === 'choose' && d.reason === 'discard' ? [d.options.findIndex((o) => o.label === 'Grizzly Bears')] : undefined);
    t.until((g) => g.step !== 'main1');
    expect(p.battlefield.find((q) => q.card.name === "Raffine's Informant")!.counters).toBe(1);
  });
});
