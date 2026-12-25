// Rules for the cards of the seven decks added to the folder in December 2026 (My Name is, Erietta Final,
// isshin, Momma Said Fight, Flub, MOno Red, Be Kind) that the reader read only partly or not at all.
// The engine pieces are in typesDecks.ts and resolveDeck in src/rules/game.ts. Spread into CARD_RULES
// after cardRulesExact.ts. Auras still only enchant creatures, whatever their "enchant" line says.

import type { CardRule } from './cardRules';
import type { Effect, ManaCost, SimCard } from './types';

const cost = (generic: number, pips: string[][] = [], life = 0): ManaCost => ({ generic, pips: pips as ManaCost['pips'], x: 0, life });
const act = (c: ManaCost, tap: boolean, more: Partial<NonNullable<Effect['activation']>> = {}): NonNullable<Effect['activation']> => ({ cost: c, tap, sacrifice: false, ...more });
const NO_ATTACK_OR_BLOCK = ["can't attack", "can't block"];
/** A lockdown Aura: the enchanted creature can't attack or block, and (with `abilities`) can't use its activated abilities. */
const lockdown = (abilities?: 'all' | 'nonMana', more: Record<string, unknown> = {}): Effect =>
  ({ kind: 'equip', p: 0, t: 0, keywords: NO_ATTACK_OR_BLOCK, aura: true, hostile: true, ...(abilities ? { noAbilities: abilities } : {}), ...more, when: 'static' }) as Effect;
const aura = (p: number, t: number, keywords: string[] = [], more: Record<string, unknown> = {}): Effect => ({ kind: 'equip', p, t, keywords, aura: true, ...more, when: 'static' }) as Effect;
/** Bestow: cast for `mana` it is an Aura with these effects; unattached it is the creature again. */
const bestow = (mana: ManaCost, effects: Effect[]): CardRule['set'] => ({ altCost: { mana, bestow: true, effects } });

/** An emblem with these abilities (rule 114). */
const emblem = (name: string, effects: Effect[]): SimCard => ({
  name, cost: cost(0), cmc: 0, typeLine: 'Emblem',
  isLand: false, isCreature: false, isArtifact: false, isEnchantment: false, isPlaneswalker: false,
  isInstant: false, isSorcery: false, isLegendary: false, isBasic: false,
  power: 0, toughness: 0, keywords: [], effects, value: 0, modeled: true, notes: [],
});

export const DECK_RULES: Record<string, CardRule> = {
  // --- Lands, Deserts and the graveyard (My Name is, Momma Said Fight) --------------------
  "Muad'Dib, Prophet Foretold": {
    add: [{ kind: 'playTop', what: 'any', ifCond: { k: 'delirium' }, when: 'static' }],
    notes: ['Delirium: play the top card of your library'],
    why: 'The delirium line: with four or more card types in your graveyard, the top card of your library can be played.',
  },
  'Lotus Cobra': {
    effects: [{ kind: 'treasure', n: 1, ritual: true, when: 'landfall' }],
    notes: ['Landfall: add one mana of any color'],
    why: 'Mana from a trigger: kept as one-shot mana until the end of the step.',
  },
  'Shai-Hulud': {
    effects: [{ kind: 'wipeRamp', when: 'resolve' }],
    notes: ['When it enters: destroy all artifacts and enchantments; for each player who lost one, a basic land or Desert from your library onto the battlefield tapped'],
    why: 'The lands are counted by the players who lost a permanent, not by the permanents destroyed.',
  },
  'Desert Warfare': {
    effects: [
      { kind: 'desertReturn', when: 'static' },
      { kind: 'tokens', n: 1, power: 1, toughness: 1, keywords: ['haste'], subtypes: ['sand', 'warrior'], amountFrom: 'deserts', ifCond: { k: 'youControl', what: 'desert', min: 5 }, when: 'upkeep', at: 'combat' },
    ],
    notes: ['Deserts you sacrifice, discard or mill come back at your next end step', 'Beginning of combat with five or more Deserts: that many 1/1 Sand Warriors with haste'],
    why: 'The reader made two tokens whatever the count, and missed the Deserts coming back.',
  },
  'Hedge Shredder': {
    add: [{ kind: 'millLands', when: 'static' }],
    notes: ['Land cards you mill go onto the battlefield tapped'],
    why: 'The second ability: lands put into your graveyard from your library enter tapped.',
  },
  'Dune Chanter': {
    effects: [
      { kind: 'landRule', rule: 'everyType', when: 'static' },
      { kind: 'allDeserts', when: 'static' },
      { kind: 'mill', n: 2, who: 'you', when: 'activated', activation: act(cost(0), true) },
      { kind: 'gainLife', n: 1, amountFrom: 'milledLands', rider: true, when: 'activated', activation: act(cost(0), true) },
    ],
    notes: ['Your lands tap for any color and are Deserts, as are the land cards you own elsewhere', '{T}: mill two, gain 1 life for each land milled'],
    why: 'The life gained is counted from the lands milled, and the lands being Deserts feeds Desert Warfare and Colossal Rattlewurm.',
  },
  'Shifting Woodland': {
    text: '~ enters tapped unless you control a Forest.\n{T}: Add {G}.',
    notes: ['Its delirium ability (become a copy of a permanent card in your graveyard until end of turn) is not used'],
    why: 'Played as a land that taps for {G}; the bots never use its copy ability.',
  },
  'Ancient Greenwarden': {
    add: [{ kind: 'triggerDoubler', landfall: true, when: 'static' }],
    notes: ['Abilities that trigger on a land entering trigger an additional time'],
    why: 'The landfall doubling line.',
  },
  'Azusa, Lost but Seeking': {
    text: 'You may play an additional land on each of your turns.\nYou may play an additional land on each of your turns.',
    why: '"Two additional lands" written as two single ones.',
  },
  'Colossal Rattlewurm': {
    add: [{ kind: 'selfKeyword', keyword: 'flash', cond: 'desert', when: 'static' }],
    set: { graveyard: { how: 'return', cost: cost(1, [['G']]), label: 'exile', effects: [{ kind: 'fetchDesert', when: 'resolve' }] } },
    notes: ['Flash while you control a Desert', '{1}{G}, exile it from your graveyard: a Desert from your library onto the battlefield tapped'],
    why: 'Both lines were unread.',
  },
  'Worldspine Wurm': {
    add: [{ kind: 'shuffleInstead', when: 'static' }],
    notes: ['Shuffled into its owner\'s library whenever it would go to a graveyard'],
    why: 'The last line, played like Blightsteel Colossus\'s.',
  },
  'Zuran Orb': {
    effects: [{ kind: 'gainLife', n: 2, when: 'activated', activation: act(cost(0), false, { sacLand: true }) }],
    notes: ['Sacrifice a land: gain 2 life'],
    why: 'A land as the cost of an ability. The bots use it only to survive or to feed Desert Warfare.',
  },
  'Exploration Broodship': {
    add: [{ kind: 'graveyardPlay', what: 'permanents', once: true, sacLand: true, when: 'static' }],
    notes: ['Once each of your turns: cast a permanent spell from your graveyard by also sacrificing a land'],
    why: 'The last line. It works at any charge count, like on the card.',
  },
  'Valakut Exploration': {
    add: [{ kind: 'valakutEnd', when: 'upkeep', at: 'end' }],
    notes: ['Your end step: cards still exiled with it go to the graveyard, and it deals that much damage to each opponent'],
    why: 'The end step half.',
  },
  'Sandwurm Convergence': {
    add: [{ kind: 'combatRule', rule: 'cantAttackYou', who: 'opponents', filter: { flying: true }, when: 'static' }],
    notes: ["Creatures with flying can't attack you"],
    why: 'The first line.',
  },
  'Underworld Breach': {
    add: [{ kind: 'graveyardCast', what: 'nonland', escape: 3, when: 'static' }],
    notes: ['Nonland cards in your graveyard have escape: their mana cost plus exiling three other cards from your graveyard'],
    why: 'The escape grant.',
  },
  Burgeoning: {
    effects: [{ kind: 'landFromHand', when: 'opponentLandfall' }],
    notes: ['Whenever an opponent plays a land: put a land from your hand onto the battlefield'],
    why: 'Unread before.',
  },
  'Frilled Cave-Wurm': {
    effects: [{ kind: 'boostIf', p: 2, t: 0, cond: { k: 'descend', min: 4 }, when: 'static' }],
    notes: ['+2/+0 with four or more permanent cards in your graveyard'],
    why: 'Descend 4 was unread.',
  },
  'Sarinth Greatwurm': {
    effects: [{ kind: 'powerstone', n: 1, tapped: true, when: 'landfall' }, { kind: 'powerstone', n: 1, tapped: true, when: 'opponentLandfall' }],
    notes: ['Whenever a land enters: a tapped Powerstone token'],
    why: 'For opponents it counts the lands they play. Powerstone mana is spent like any colorless mana.',
  },
  'Ravager Wurm': {
    text: '~ enters with a +1/+1 counter on it.\nWhen ~ enters, ~ fights target creature you don\'t control.',
    why: 'Riot always takes the +1/+1 counter, which makes the fight better. The land-destroying mode is never chosen.',
  },
  'Emergent Woodwurm': {
    effects: [{ kind: 'counters', n: 3, all: false, when: 'resolve' }, { kind: 'digOne', when: 'attack', scope: 'self' }],
    notes: ['Backup 3: three +1/+1 counters on a creature as it enters', 'When it attacks: look at the top X cards (X its power) and put a permanent with mana value X or less onto the battlefield'],
    why: 'A creature backed up by it does not gain the attack ability for the turn.',
  },
  'Polluted Bonds': {
    effects: [{ kind: 'damagePlayer', n: 2, lifeLoss: true, thatPlayer: true, when: 'opponentLandfall' }, { kind: 'gainLife', n: 2, when: 'opponentLandfall' }],
    notes: ['Whenever an opponent plays a land: they lose 2 life and you gain 2'],
    why: 'Counts the lands opponents play, not ones put onto the battlefield by effects.',
  },

  // --- Lockdown and other Auras (Erietta Final) ----------------------------------------------
  Petrify: {
    effects: [lockdown('all')],
    notes: ["Enchanted creature can't attack or block, and its activated abilities can't be activated"],
    why: 'Unread before. Goes on creatures only.',
  },
  'Suppression Bonds': {
    effects: [lockdown('all')],
    notes: ["Enchanted creature can't attack or block, and its activated abilities can't be activated"],
    why: 'Unread before. Goes on creatures only.',
  },
  'Detention Vortex': {
    effects: [lockdown('all')],
    notes: ["Enchanted creature can't attack or block, and its activated abilities can't be activated", 'Opponents never pay {3} to destroy it'],
    why: 'Unread before. Goes on creatures only, and the opponents\' {3} ability is not used.',
  },
  "Faith's Fetters": {
    effects: [{ kind: 'gainLife', n: 4, when: 'resolve' }, lockdown('nonMana')],
    notes: ['Gain 4 life', "Enchanted creature can't attack or block, and only its mana abilities can be activated"],
    why: 'The lockdown line. Goes on creatures only.',
  },
  'Cooped Up': {
    effects: [lockdown(), { kind: 'exileAttached', when: 'activated', activation: act(cost(2, [['W']]), false) }],
    notes: ["Enchanted creature can't attack or block", '{2}{W}: exile enchanted creature'],
    why: 'Unread before.',
  },
  'Fog on the Barrow-Downs': {
    effects: [lockdown()],
    notes: ["Enchanted creature can't attack or block"],
    why: 'It does not become a Spirit.',
  },
  'Dog Umbra': {
    effects: [lockdown(undefined, { whileOpposed: true, umbra: true })],
    notes: ["On another player's creature: it can't attack or block", 'On your own: umbra armor'],
    why: 'Unread before. The bots put it on an opponent\'s creature.',
  },
  'Stab Wound': {
    effects: [aura(-2, -2, [], { hostile: true }), { kind: 'hostUpkeep', what: 'loseLife', n: 2, when: 'static' }],
    notes: ['Enchanted creature gets -2/-2', "Its controller loses 2 life at their upkeep"],
    why: 'Unread before.',
  },
  'Morgul-Knife Wound': {
    effects: [aura(-3, 0, [], { hostile: true }), { kind: 'hostUpkeep', what: 'exileUnlessLife', n: 2, when: 'static' }],
    notes: ['Enchanted creature gets -3/-0', 'At its controller\'s upkeep they pay 2 life or exile it'],
    why: 'Unread before. The engine pays for a creature worth keeping while life is not short.',
  },
  Pariah: {
    effects: [aura(0, 0), { kind: 'pariah', when: 'static' }],
    notes: ['All damage that would be dealt to you is dealt to enchanted creature instead'],
    why: 'Unread before.',
  },
  'Fungal Fortitude': {
    text: 'Flash\nEnchant creature\nEnchanted creature gets +2/+0.\nWhen enchanted creature dies, return that card to the battlefield under your control.',
    why: 'It comes back under your control rather than its owner\'s (the same when it is on your own creature), and untapped.',
  },
  'Journey to Nowhere': {
    effects: [{ kind: 'exileUntilLeaves', when: 'resolve' }],
    notes: ['When it enters: exile an opponent\'s creature until it leaves the battlefield'],
    why: 'The creature comes back when the enchantment leaves. The engine picks the opposing creature worth most.',
  },
  'Eriette of the Charmed Apple': {
    effects: [
      { kind: 'combatRule', rule: 'cantAttackYou', who: 'all', filter: { enchantedByYou: true }, when: 'static' },
      { kind: 'drain', n: 1, gain: 1, amountFrom: 'auras', when: 'upkeep', at: 'end' },
    ],
    notes: ["Creatures enchanted by your Auras can't attack you", 'Your end step: each opponent loses X life and you gain X, X the Auras you control'],
    why: 'The attack line, and X counted from your Auras.',
  },
  'Obstinate Gargoyle': {
    add: [{ kind: 'selfKeyword', keyword: 'flying', cond: 'modified', when: 'static' }],
    notes: ['Flying while it is modified'],
    why: 'The first line.',
  },
  'King of the Oathbreakers': {
    effects: [
      { kind: 'phaseSubject', when: 'targeted', spellOnly: true, scope: 'any', ofType: 'spirit', selfToo: true },
      { kind: 'phaseInToken', subtype: 'spirit', when: 'static' },
    ],
    notes: ['When it or another Spirit of yours becomes the target of a spell, it phases out', 'When it or another Spirit of yours phases in: a tapped 1/1 Spirit with flying'],
    why: 'Both lines were unread.',
  },
  'Nyxborn Unicorn': {
    effects: [{ kind: 'counters', n: 1, all: false, when: 'attack', scope: 'self' }],
    set: bestow(cost(3, [['W']]), [aura(2, 2), { kind: 'counters', n: 1, all: false, when: 'attack', scope: 'self' }]),
    notes: ['Mentor', 'Bestow {3}{W}: as an Aura, +2/+2 and mentor'],
    why: 'Bestow. Mentor\'s counter goes on any creature of yours, not only an attacker with lesser power.',
  },
  'Glyph Elemental': {
    effects: [{ kind: 'counters', n: 1, all: false, when: 'landfall' }],
    set: bestow(cost(1, [['W']]), [aura(1, 1, [], { amountFrom: 'srcCounters' }), { kind: 'counters', n: 1, all: false, self: true, when: 'landfall' } as Effect]),
    notes: ['Landfall: a +1/+1 counter on it', 'Bestow {1}{W}: as an Aura, +1/+1 for each +1/+1 counter on it'],
    why: 'Bestow, and the Aura counts the counters on itself.',
  },
  'Indebted Spirit': {
    effects: [{ kind: 'tokens', n: 1, power: 1, toughness: 1, keywords: ['flying'], subtypes: ['spirit'], when: 'creatureDies', scope: 'self' }],
    set: bestow(cost(2, [['W']]), [aura(1, 1), { kind: 'tokens', n: 1, power: 1, toughness: 1, keywords: ['flying'], subtypes: ['spirit'], when: 'creatureDies', scope: 'attached' }]),
    notes: ['Afterlife 1', 'Bestow {2}{W}: as an Aura, +1/+1 and afterlife 1'],
    why: 'Bestow and afterlife.',
  },
  'Pearl-Ear, Imperial Advisor': {
    effects: [
      { kind: 'costReduction', amount: 1, filter: 'enchantment', amountFrom: 'auras', when: 'static' },
      { kind: 'draw', n: 1, when: 'cast', castFilter: 'aura' },
    ],
    notes: ['Enchantment spells you cast cost {1} less for each Aura you control', 'Whenever you cast an Aura spell: draw a card'],
    why: 'Affinity for Auras, and the draw only for Aura spells (the reader drew for every spell). It draws whatever the Aura targets.',
  },
  'Discreet Retreat': {
    effects: [
      { kind: 'draw', n: 1, when: 'cast', castFilter: 'outlaw', oncePerTurn: true },
      { kind: 'loseLife', n: 1, when: 'cast', castFilter: 'outlaw', oncePerTurn: true },
    ],
    notes: ['Your first outlaw spell each turn: draw a card and lose 1 life'],
    why: 'The reader drew for every spell. Auras only go on creatures, so the land\'s extra mana is left out.',
  },
  'Debt to the Deathless': {
    effects: [{ kind: 'drain', n: -1, gain: -1, xTimes: 2, when: 'resolve' }],
    notes: ['Each opponent loses two times X life; you gain that much'],
    why: 'Unread before.',
  },

  // --- Equipment and attack triggers (isshin), spells and discards (Flub, Momma Said Fight) ----
  'Twisted Embrace': {
    text: 'Enchant creature\nWhen ~ enters, destroy target creature an opponent controls.\nEnchanted creature gets +1/+1.',
    why: 'Read as an Aura for a creature of yours; planeswalkers are not targeted.',
  },
  'Killian, Ink Duelist': {
    add: [{ kind: 'costReduction', amount: 2, filter: 'targetsCreature', when: 'static' }],
    notes: ['Spells you cast that target a creature cost {2} less'],
    why: 'Counted for Auras and for instants and sorceries whose effect is aimed at a creature.',
  },
  "Archaeomancer's Map": {
    effects: [{ kind: 'ramp', lands: 0, toHand: 2, tapped: false, when: 'resolve' }, { kind: 'landFromHand', ifCond: { k: 'oppMoreLands' }, when: 'opponentLandfall' }],
    notes: ['When it enters: two basic lands from your library to your hand', 'Whenever an opponent with more lands than you plays a land: put a land from your hand onto the battlefield'],
    why: 'Unread before. The two lands are any basics (Plains on the card), and "more lands" looks at whichever opponent has the most.',
  },
  'Lurrus of the Dream-Den': {
    add: [{ kind: 'graveyardPlay', what: 'permanents', once: true, maxCmc: 2, when: 'static' }],
    notes: ['Once each of your turns: cast a permanent spell with mana value 2 or less from your graveyard'],
    why: 'The last line.',
  },
  'Item Shopkeep': {
    effects: [{ kind: 'pump', p: 0, t: 0, protect: false, grant: ['menace'], equipped: true, when: 'attack', scope: 'oneOrMore' }],
    notes: ['Whenever you attack: an attacking equipped creature gains menace'],
    why: 'The engine picks the equipped attacker with the most power.',
  },
  'Zidane, Tantalus Thief': {
    effects: [{ kind: 'steal', from: 'battlefield', until: 'eot', untap: true, haste: true, when: 'resolve' }, { kind: 'givenTreasure', when: 'static' }],
    notes: ['When it enters: take an opponent\'s creature until end of turn, untapped and with haste', 'Whenever an opponent gains control of a permanent from you: a Treasure'],
    why: 'The stolen creature does not gain lifelink.',
  },
  'Raubahn, Bull of Ala Mhigo': {
    add: [{ kind: 'attachEquipment', when: 'attack', scope: 'self' }],
    notes: ['When it attacks: attach an Equipment you control to an attacking creature'],
    why: 'The engine moves the best loose Equipment onto the strongest attacker.',
  },
  'Rufus Shinra': {
    effects: [{ kind: 'tokens', n: 1, power: 2, toughness: 2, keywords: [], subtypes: ['dog'], legendary: true, when: 'attack', scope: 'self' }],
    notes: ['When it attacks: create Darkstar, a legendary 2/2 Dog, if you have none'],
    why: 'Unread before.',
  },
  'Champions from Beyond': {
    effects: [
      { kind: 'tokens', n: -1, power: 1, toughness: 1, keywords: [], subtypes: ['hero'], when: 'resolve' },
      { kind: 'scry', n: 2, surveil: false, minAttackers: 4, when: 'attack', scope: 'oneOrMore' },
      { kind: 'draw', n: 1, minAttackers: 4, when: 'attack', scope: 'oneOrMore' },
      { kind: 'overrun', p: 4, t: 4, trample: false, minAttackers: 8, when: 'attack', scope: 'oneOrMore' },
    ],
    notes: ['X 1/1 Hero tokens', 'Attack with four or more creatures: scry 2, then draw', 'Attack with eight or more: your creatures get +4/+4'],
    why: 'The reader ignored how many creatures attack. With eight attackers every creature of yours gets the bonus, not only the attackers.',
  },
  'Triple Triad': {
    effects: [{ kind: 'tripleTriad', when: 'upkeep' }],
    notes: ['Your upkeep: each player exiles their top card; you may play yours, and the others with lesser mana value, free this turn'],
    why: 'Unread before.',
  },
  'Gilgamesh, Master-at-Arms': {
    effects: [{ kind: 'equipmentDig', n: 6, subtype: 'samurai', when: 'resolve' }, { kind: 'equipmentDig', n: 6, subtype: 'samurai', when: 'attack', scope: 'self' }],
    notes: ['When it enters or attacks: the Equipment among your top six cards onto the battlefield, one attached to a Samurai'],
    why: 'Unread before. Every Equipment found is taken.',
  },
  'Cecil, Dark Knight': {
    add: [{ kind: 'darkness', when: 'static' }],
    notes: ['Darkness: you lose life equal to the damage it deals; at 20 life or less it untaps and transforms'],
    why: 'The darkness line.',
  },
  'Barret Wallace': {
    add: [{ kind: 'damagePlayer', n: 1, amountFrom: 'equippedCreatures', when: 'attack', scope: 'self' }],
    notes: ['When it attacks: damage to an opponent equal to your equipped creatures'],
    why: 'The damage goes to an opponent the bot picks, not always the defending player.',
  },
  'Seifer Almasy': {
    effects: [
      { kind: 'pump', p: 0, t: 0, protect: false, grant: ['double strike'], subject: true, alone: true, when: 'attack', scope: 'any' },
      { kind: 'freeFromGraveyard', maxCmc: 3, when: 'combatDamage', scope: 'self' },
    ],
    notes: ['A creature of yours attacking alone gains double strike', 'Combat damage to a player: cast an instant or sorcery with mana value 3 or less from your graveyard free'],
    why: 'The reader gave Seifer double strike on every attack; it is the lone attacker that gets it.',
  },
  "Vincent's Limit Break": {
    effects: [{ kind: 'protect', returns: 0, when: 'resolve' }],
    notes: ['A creature of yours returns to the battlefield tapped if it dies this turn', 'No tier is paid for: the creature keeps its own power and toughness'],
    why: 'Played for its "returns to the battlefield tapped if it dies this turn"; the tiers\' base sizes are left out.',
  },
  'Captain Lannery Storm': {
    add: [{ kind: 'pump', p: 1, t: 0, protect: false, self: true, when: 'sacrificeTreasure' }],
    notes: ['Whenever you sacrifice a Treasure: +1/+0 until end of turn'],
    why: 'The last line.',
  },
  "Dark Knight's Greatsword": {
    effects: [
      { kind: 'tokens', n: 1, power: 1, toughness: 1, keywords: [], subtypes: ['hero'], attachSource: true, when: 'resolve' },
      { kind: 'equip', p: 3, t: 0, keywords: [], aura: false, cost: cost(0, [], 3), once: true, when: 'static' },
    ],
    notes: ['Job select', 'Equipped creature gets +3/+0', 'Equip: pay 3 life, once each turn'],
    why: 'The equip cost is life. The bots pay it while they have more than 8 life.',
  },
  'Kain, Traitorous Dragoon': {
    effects: [
      { kind: 'selfKeyword', keyword: 'flying', cond: 'yourTurn', when: 'static' },
      { kind: 'donate', what: 'self', to: 'attacker', when: 'combatDamage', scope: 'self' },
      { kind: 'draw', n: -1, when: 'combatDamage', scope: 'self' },
      { kind: 'treasure', n: -1, when: 'combatDamage', scope: 'self' },
      { kind: 'loseLife', n: 1, amountFrom: 'x', when: 'combatDamage', scope: 'self' },
    ],
    notes: ['Flying during your turn', 'Combat damage to a player: they gain control of it; you draw that many cards, make that many Treasures and lose that much life'],
    why: 'The reader kept Kain and fixed the count at two. The Treasures don\'t enter tapped.',
  },
  'The Masamune': {
    effects: [
      { kind: 'equip', p: 0, t: 0, keywords: [], aura: false, cost: cost(2), whileAttacking: ['first strike'], when: 'static' },
      { kind: 'triggerDoubler', hostDies: true, when: 'static' },
    ],
    notes: ['Equipped creature has first strike while attacking', 'Its abilities that a creature dying sets off trigger an additional time', 'Equip {2}'],
    why: 'Unread before. "Must be blocked if able" is left to the defending bot, and emblems are not doubled.',
  },
  "Dancer's Chakrams": {
    text: 'Job select\nEquipped creature gets +2/+2 and has lifelink.\nEquip {3}',
    why: 'The equip line carries an ability word. Other commanders don\'t get the +2/+2 and lifelink.',
  },
  'Fervent Charge': {
    effects: [{ kind: 'pump', p: 2, t: 2, protect: false, subject: true, when: 'attack', scope: 'any' }],
    notes: ['Whenever a creature you control attacks: it gets +2/+2 until end of turn'],
    why: 'Unread before.',
  },
  'Winota, Joiner of Forces': {
    effects: [{ kind: 'winota', attackerNot: 'human', when: 'attack', scope: 'any' }],
    notes: ['Whenever a non-Human creature you control attacks: a Human from your top six cards enters tapped and attacking, indestructible this turn'],
    why: 'Unread before.',
  },
  'Commissar Severina Raine': {
    effects: [
      { kind: 'drain', n: 1, gain: 0, amountFrom: 'otherAttackers', when: 'attack', scope: 'self' },
      { kind: 'gainLife', n: 2, when: 'activated', activation: act(cost(2), false, { sacCreature: true }) },
      { kind: 'draw', n: 1, rider: true, when: 'activated', activation: act(cost(2), false, { sacCreature: true }) },
    ],
    notes: ['When it attacks: each opponent loses life equal to the other attacking creatures', '{2}, sacrifice a creature: gain 2 life and draw a card'],
    why: 'The activated ability hides behind an ability word.',
  },
  'Redemption Arc': {
    effects: [aura(0, 0, ['indestructible'], { goaded: true, hostile: true }), { kind: 'exileAttached', when: 'activated', activation: act(cost(1, [['W']]), false) }],
    notes: ['Enchanted creature has indestructible and is goaded', '{1}{W}: exile enchanted creature'],
    why: 'Goad and the exile ability were dropped. The bots put it on an opponent\'s creature.',
  },
  'Martial Impetus': {
    effects: [aura(1, 1, [], { goaded: true, hostile: true }), { kind: 'overrun', p: 1, t: 1, trample: false, when: 'attack', scope: 'self' }],
    notes: ['Enchanted creature gets +1/+1 and is goaded', 'When it attacks: its controller\'s creatures get +1/+1 until end of turn'],
    why: 'Goad was dropped. The attack bonus goes to the attacking player\'s creatures.',
  },
  'J. Jonah Jameson': {
    add: [{ kind: 'treasure', n: 1, attackerKw: 'menace', when: 'attack', scope: 'any' }],
    notes: ['Whenever a creature you control with menace attacks: a Treasure'],
    why: 'The last line.',
  },
  'Trouble in Pairs': {
    text: 'Whenever an opponent casts their second spell each turn, you draw a card.\nWhenever an opponent draws their second card each turn, you draw a card.',
    add: [{ kind: 'skipExtraTurns', when: 'static' }, { kind: 'draw', n: 1, minAttackers: 2, when: 'playerAttacks', scope: 'self' }],
    notes: ['Opponents skip their extra turns', 'Whenever an opponent attacks you with two or more creatures: draw a card'],
    why: 'Unread before: three triggers in one sentence.',
  },
  Comeuppance: {
    effects: [{ kind: 'comeuppance', when: 'resolve' }],
    notes: ['This turn, damage that sources you don\'t control would deal to you is prevented and dealt back to the creature, or to the source\'s controller'],
    why: 'Unread before. Planeswalkers are not covered.',
  },
  'Agrus Kos, Spirit of Justice': {
    effects: [{ kind: 'suspect', exileSuspected: true, when: 'resolve' }, { kind: 'suspect', exileSuspected: true, when: 'attack', scope: 'self' }],
    notes: ['When it enters or attacks: exile target suspected creature, or suspect it'],
    why: 'Unread before.',
  },
  "Gideon's Sacrifice": {
    effects: [{ kind: 'pariah', thisTurn: true, when: 'resolve' }],
    notes: ['This turn, all damage to you and your permanents is dealt to one creature or planeswalker of yours instead'],
    why: 'Unread before.',
  },
  'Split Up': {
    effects: [{ kind: 'splitUp', when: 'resolve' }],
    notes: ['Destroy all tapped creatures, or all untapped creatures'],
    why: 'Unread before. The mode that costs opponents most and you least is chosen.',
  },
  'Tome of Legends': {
    add: [{ kind: 'charge', n: 1, commanderOnly: true, when: 'attack', scope: 'any' }, { kind: 'charge', n: 1, commanderOnly: true, when: 'creatureEnters' }],
    notes: ['Whenever your commander enters or attacks: a page counter'],
    why: 'The middle line.',
  },
  Abundance: {
    effects: [{ kind: 'drawReplace', what: 'abundance', when: 'static' }],
    notes: ['Instead of drawing: name land or nonland and take the first such card from your library; the rest go to the bottom'],
    why: 'Unread before. The engine asks for a land when you are short of them.',
  },
  'Containment Construct': {
    effects: [{ kind: 'exileDiscarded', when: 'discard' }],
    notes: ['Whenever you discard a card: exile it and you may play it this turn'],
    why: 'Unread before.',
  },
  "Uro, Titan of Nature's Wrath": {
    text: 'When ~ enters, sacrifice it unless it escaped.\nWhenever ~ enters or attacks, you gain 3 life and draw a card.\nEscape—{G}{G}{U}{U}, Exile five other cards from your graveyard.',
    add: [{ kind: 'landFromHand', when: 'resolve' }, { kind: 'landFromHand', when: 'attack', scope: 'self' }],
    notes: ['When it enters or attacks: put a land from your hand onto the battlefield'],
    why: 'The card calls itself "Uro", which the reader did not take for its name.',
  },
  'Omnath, Locus of Rage': {
    text: 'Landfall — Whenever a land you control enters, create a 5/5 red and green Elemental creature token.\nWhenever another Elemental you control dies, ~ deals 3 damage to any target.\nWhen ~ dies, it deals 3 damage to any target.',
    why: '"Omnath or another Elemental" split into two sentences the reader knows.',
  },
  'Crop Rotation': {
    text: 'Search your library for a land card, put that card onto the battlefield, then shuffle.',
    set: { extraCost: { sacrifice: 'land' } },
    notes: ['Additional cost: sacrifice a land'],
    why: 'The land sacrifice was unread, so it was pure ramp.',
  },
  'Surly Badgersaur': {
    effects: [
      { kind: 'counters', n: 1, all: false, self: true, castFilter: 'creature', when: 'discard' } as Effect,
      { kind: 'treasure', n: 1, castFilter: 'land', when: 'discard' },
      { kind: 'removal', target: 'creature', mode: 'fight', amount: 0, castFilter: 'noncreatureNonland', when: 'discard' },
    ],
    notes: ['Discard a creature card: a +1/+1 counter on it', 'Discard a land card: a Treasure', 'Discard another card: it fights a creature you don\'t control'],
    why: 'Three discard triggers that look at the discarded card.',
  },
  'Song of Creation': {
    add: [{ kind: 'discardHand', when: 'upkeep', at: 'end' }],
    notes: ['Your end step: discard your hand'],
    why: 'The drawback was unread.',
  },
  'Eruth, Tormented Prophet': {
    effects: [{ kind: 'drawReplace', what: 'exileTwo', when: 'static' }],
    notes: ['Instead of drawing: exile the top two cards of your library; you may play them this turn'],
    why: 'Unread before.',
  },
  'Lier, Disciple of the Drowned': {
    effects: [{ kind: 'uncounterable', filter: 'any', everyone: true, when: 'static' }, { kind: 'graveyardCast', what: 'instantSorcery', when: 'static' }],
    notes: ["Spells can't be countered", 'Instants and sorceries in your graveyard have flashback for their mana cost'],
    why: 'Unread before.',
  },
  'Case of the Locked Hothouse': {
    add: [
      { kind: 'playTop', what: 'land', ifCond: { k: 'yourLands', min: 7 }, when: 'static' },
      { kind: 'playTop', what: 'creature', ifCond: { k: 'yourLands', min: 7 }, when: 'static' },
      { kind: 'playTop', what: 'enchantment', ifCond: { k: 'yourLands', min: 7 }, when: 'static' },
    ],
    notes: ['With seven or more lands: play lands and cast creature and enchantment spells from the top of your library'],
    why: 'Solved the moment you have seven lands, rather than at the next end step, and unsolved again if you fall below.',
  },
  'Springheart Nantuko': {
    effects: [{ kind: 'tokens', n: 1, power: 1, toughness: 1, keywords: [], subtypes: ['insect'], when: 'landfall' }],
    set: bestow(cost(1, [['G']]), [aura(1, 1), { kind: 'tokenCopy', n: 1, of: 'attached', mayPay: 2, when: 'landfall' }]),
    notes: ['Landfall: a 1/1 Insect', 'Bestow {1}{G}: as an Aura, +1/+1 and landfall: pay {1}{G} for a token copy of the enchanted creature'],
    why: 'Bestow. As an Aura it makes no Insect in the turns the {1}{G} isn\'t paid.',
  },
  'The Reality Chip': {
    effects: [
      { kind: 'equip', p: 0, t: 0, keywords: [], aura: false, reconfigure: true, cost: cost(2, [['U']]), when: 'static' },
      { kind: 'playTop', what: 'any', ifCond: { k: 'attached' }, when: 'static' },
    ],
    notes: ['Reconfigure {2}{U}', 'While attached to a creature: play lands and cast spells from the top of your library'],
    why: 'The reader drew a card every turn instead.',
  },
  'Loot, the Key to Everything': {
    effects: [{ kind: 'exilePlay', n: 1, from: 'you', until: 'turn', amountFrom: 'otherCardTypes', when: 'upkeep' }],
    notes: ['Your upkeep: exile the top X cards, X the card types among your other nonland permanents; you may play them this turn'],
    why: 'Unread before.',
  },

  // --- Spells, giving permanents away and locks (MOno Red, Flub, Be Kind) -------------------
  'Currency Converter': {
    effects: [
      { kind: 'exileDiscarded', keep: true, when: 'discard' },
      { kind: 'draw', n: 1, loot: true, when: 'activated', activation: act(cost(2), true) },
      { kind: 'converterCash', when: 'activated', activation: act(cost(0), true) },
    ],
    notes: ['Whenever you discard a card: exile it with this', '{2}, {T}: draw a card, then discard a card', '{T}: a card exiled with it goes to the graveyard: a Treasure for a land, a 2/2 Rogue for anything else'],
    why: 'The reader gave the Treasure and the Rogue for nothing; they are paid for with the exiled cards.',
  },
  'Null Brooch': {
    effects: [{ kind: 'counter', target: 'noncreature', when: 'activated', activation: act(cost(2), true, { discardHand: true }) }],
    notes: ['{2}, {T}, discard your hand: counter target noncreature spell'],
    why: 'Discarding the hand as a cost.',
  },
  'Wrenn and Six': {
    add: [{ kind: 'emblem', card: emblem('Wrenn and Six emblem', [{ kind: 'graveyardCast', what: 'instantSorcery', retrace: true, when: 'static' }]), when: 'loyalty', loyalty: -7 }],
    notes: ['-7: emblem: instants and sorceries in your graveyard have retrace'],
    why: 'The ultimate.',
  },
  'Ensnaring Bridge': {
    effects: [{ kind: 'combatRule', rule: 'cantAttack', who: 'all', filter: { overHand: true }, when: 'static' }],
    notes: ["Creatures with power greater than the cards in your hand can't attack"],
    why: 'Unread before.',
  },
  'Druid Class': {
    text: 'Landfall — Whenever a land you control enters, you gain 1 life.\n{2}{G}: Level 2\nYou may play an additional land on each of your turns.\n{4}{G}: Level 3\nWhen this Class becomes level 3, target land you control becomes a creature with haste.',
    levels: { 3: [{ kind: 'landCreature', when: 'resolve' }] },
    notes: ['Level 3: a land of yours becomes a creature with haste, as big as the number of lands you control'],
    why: 'The level 3 ability.',
  },
  Overmaster: {
    add: [{ kind: 'nextUncounterable', when: 'resolve' }],
    notes: ["Your next instant or sorcery this turn can't be countered"],
    why: 'The first line.',
  },
  "Chandra's Incinerator": {
    effects: [
      { kind: 'selfDiscount', amount: 0, amountFrom: 'noncombatDealt', when: 'static' },
      { kind: 'removal', target: 'creature', mode: 'damage', amount: 1, amountFrom: 'x', orPlaneswalker: true, when: 'noncombatDamage' },
    ],
    notes: ['Costs {1} less for each noncombat damage dealt to your opponents this turn', 'Whenever your sources deal noncombat damage to an opponent: that much damage to a creature or planeswalker'],
    why: 'Unread before. The second damage can go to any opponent\'s creature, not only that player\'s.',
  },
  'Smoldering Egg': {
    effects: [
      { kind: 'charge', n: 1, amountFrom: 'spellMv', castFilter: 'instantSorcery', when: 'cast' },
      { kind: 'transform', chargeAtResolve: { n: 7, reset: true }, castFilter: 'instantSorcery', when: 'cast' },
    ],
    notes: ['Whenever you cast an instant or sorcery: ember counters equal to its mana value; at seven or more it transforms'],
    why: 'Counts the spell\'s mana value rather than the mana really spent.',
  },
  'Past in Flames': {
    effects: [{ kind: 'graveyardCast', what: 'instantSorcery', when: 'resolve' }],
    notes: ['Until end of turn, instants and sorceries in your graveyard have flashback for their mana cost'],
    why: 'Unread before.',
  },
  'Sentinel Tower': {
    effects: [
      { kind: 'removal', target: 'creature', mode: 'damage', amount: 1, amountFrom: 'instantSorceryCast', anyTarget: true, castFilter: 'instantSorcery', turn: 'own', when: 'cast' },
      { kind: 'removal', target: 'creature', mode: 'damage', amount: 1, amountFrom: 'instantSorceryCast', anyTarget: true, castFilter: 'instantSorcery', turn: 'others', when: 'opponentCast' },
    ],
    notes: ['Whenever an instant or sorcery is cast during your turn: damage to any target equal to the instants and sorceries cast this turn'],
    why: 'Unread before. Only your own spells are counted.',
  },
  'Rodeo Pyromancers': {
    effects: [{ kind: 'treasure', n: 2, ritual: true, oncePerTurn: true, when: 'cast', castFilter: 'any' }],
    notes: ['Your first spell each turn: add {R}{R}'],
    why: 'Kept as two mana of any color until the end of the step.',
  },
  'Crimson Wisps': {
    text: 'Target creature gains haste until end of turn.\nDraw a card.',
    why: 'Becoming red changes nothing here.',
  },
  'Display of Power': {
    text: 'Copy target instant or sorcery spell. You may choose new targets for the copy.',
    why: 'Copies one spell rather than any number.',
  },
  'Virtue of Courage': {
    effects: [{ kind: 'exilePlay', n: 1, from: 'you', until: 'turn', amountFrom: 'x', when: 'noncombatDamage' }],
    notes: ['Whenever your sources deal noncombat damage to an opponent: exile that many cards from your library; you may play them this turn'],
    why: 'Unread before. Its Adventure half (2 damage to any target) is not cast.',
  },
  'Desperate Ritual': {
    text: 'Add {R}{R}{R}.',
    notes: ['Splice onto Arcane is not used'],
    why: 'Splice is left out: the deck has two Arcane cards.',
  },
  'Zedruu the Greathearted': {
    effects: [
      { kind: 'gainLife', n: 1, amountFrom: 'ownedAway', when: 'upkeep' },
      { kind: 'draw', n: 1, amountFrom: 'ownedAway', when: 'upkeep' },
      { kind: 'donate', what: 'permanent', when: 'activated', activation: act(cost(0, [['U'], ['R'], ['W']]), false) },
    ],
    notes: ['Your upkeep: gain X life and draw X cards, X the permanents you own that opponents control', '{U}{R}{W}: an opponent gains control of a permanent you control'],
    why: 'X was not counted, and the ability was unread. The engine gives away what hurts its controller first, then the least valuable.',
  },
  'Aggressive Mining': {
    effects: [{ kind: 'noLands', when: 'static' }, { kind: 'draw', n: 2, when: 'activated', activation: act(cost(0), false, { sacLand: true, onceTurn: true }) }],
    notes: ["You can't play lands", 'Sacrifice a land: draw two cards, once each turn'],
    why: 'Unread before.',
  },
  'Form of the Dragon': {
    add: [{ kind: 'lifeBecomes', n: 5, when: 'static' }, { kind: 'combatRule', rule: 'cantAttackYou', who: 'opponents', filter: { flying: false }, when: 'static' }],
    notes: ['At your end step your life total becomes 5', "Creatures without flying can't attack you"],
    why: 'The life total is reset at your own end step only.',
  },
  'Akroan Horse': {
    effects: [{ kind: 'donate', what: 'self', when: 'resolve' }, { kind: 'oppTokens', power: 1, toughness: 1, subtypes: ['soldier'], when: 'upkeep' }],
    notes: ['When it enters: an opponent gains control of it', "At its controller's upkeep: each of their opponents creates a 1/1 Soldier"],
    why: 'Unread before.',
  },
  'Perplexing Chimera': {
    effects: [{ kind: 'swapForSpell', when: 'opponentCast' }],
    notes: ['Whenever an opponent casts a spell: you may exchange control of this and that spell'],
    why: 'Unread before. The engine swaps for spells of mana value 4 or more that are worth more than the Chimera.',
  },
  "Norn's Annex": {
    effects: [{ kind: 'attackTax', amount: 1, when: 'static' }],
    notes: ["Creatures can't attack you unless their controller pays {W/P} for each"],
    why: 'The tax is paid with one mana of any type, not with 2 life.',
  },
  'Hithlain Rope': {
    effects: (() => {
      const land = act(cost(1), true);
      const card = act(cost(2), true);
      return [
        { kind: 'ramp', lands: 1, toHand: 0, tapped: true, when: 'activated', activation: land },
        { kind: 'donate', what: 'self', to: 'right', rider: true, when: 'activated', activation: land },
        { kind: 'draw', n: 1, when: 'activated', activation: card },
        { kind: 'donate', what: 'self', to: 'right', rider: true, when: 'activated', activation: card },
      ] as Effect[];
    })(),
    notes: ['{1}, {T}: a basic land onto the battlefield tapped; {2}, {T}: draw a card', 'Either way the player to your right gains control of it'],
    why: 'The reader kept the Rope with whoever used it. "Can\'t be sacrificed" is not checked.',
  },
  Statecraft: {
    effects: [
      { kind: 'damageMod', op: 'prevent', n: 0, from: 'yourCreatures', to: 'any', combat: true, when: 'static' },
      { kind: 'damageMod', op: 'prevent', n: 0, from: 'any', to: 'yourCreatures', combat: true, when: 'static' },
    ],
    notes: ['Prevent all combat damage dealt to and dealt by creatures you control'],
    why: 'Unread before.',
  },
  "Pyromancer's Swath": {
    effects: [{ kind: 'damageMod', op: 'plus', n: 2, from: 'yourSpells', to: 'any', when: 'static' }, { kind: 'discardHand', when: 'upkeep', at: 'end', whose: 'each' }],
    notes: ['Your instants and sorceries deal 2 more damage', 'Each end step: discard your hand'],
    why: 'Unread before.',
  },
  Moderation: {
    add: [{ kind: 'spellLimit', who: 'you', when: 'static' }],
    notes: ["You can't cast more than one spell each turn"],
    why: 'The limit applies to its controller only.',
  },
  'Curse of Exhaustion': {
    effects: [{ kind: 'spellLimit', who: 'enchanted', when: 'static' }],
    set: { curse: [] },
    notes: ["Enchanted player can't cast more than one spell each turn"],
    why: 'Unread before.',
  },
  'Jinxed Choker': {
    effects: [
      { kind: 'donate', what: 'self', charge: 1, when: 'upkeep', at: 'end' },
      { kind: 'loseLife', n: 1, amountFrom: 'charge', when: 'upkeep' },
      { kind: 'charge', n: 1, when: 'activated', activation: act(cost(3), false) },
    ],
    notes: ['Your end step: an opponent gains control of it, with one more charge counter', 'Your upkeep: you lose life equal to its charge counters', '{3}: a charge counter on it'],
    why: 'The two triggers were unread. {3} only adds counters; nobody removes them.',
  },
  'Contested Game Ball': {
    add: [{ kind: 'donate', what: 'self', to: 'attacker', when: 'combatDamagedYou' }],
    notes: ["Whenever you're dealt combat damage: the attacking player gains control of it, untapped"],
    why: 'The first line.',
  },
  Transcendence: {
    add: [{ kind: 'loseAtLife', min: 20, when: 'static' }, { kind: 'lifeLossGain', times: 2, when: 'static' }],
    notes: ['At 20 or more life you lose the game', 'Whenever you lose life: gain 2 life for each 1 lost'],
    why: 'Both lines were unread.',
  },
  'Jinxed Idol': {
    effects: [{ kind: 'loseLife', n: 2, when: 'upkeep' }, { kind: 'donate', what: 'self', when: 'activated', activation: act(cost(0), false, { sacCreature: true }) }],
    notes: ['Your upkeep: it deals 2 damage to you', 'Sacrifice a creature: an opponent gains control of it'],
    why: 'Unread before.',
  },
  'Jinxed Ring': {
    effects: [
      { kind: 'loseLife', n: 1, nontoken: true, when: 'creatureDies', scope: 'any' },
      { kind: 'loseLife', n: 1, when: 'permDies' },
      { kind: 'donate', what: 'self', when: 'activated', activation: act(cost(0), false, { sacCreature: true }) },
    ],
    notes: ['Whenever a nontoken permanent of yours goes to the graveyard from the battlefield: 1 damage to you', 'Sacrifice a creature: an opponent gains control of it'],
    why: 'Unread before. Counts your creatures, artifacts and enchantments; lands and planeswalkers are missed.',
  },
  'Bazaar Trader': {
    effects: [{ kind: 'donate', what: 'artifactCreatureLand', when: 'activated', activation: act(cost(0), true) }],
    notes: ['{T}: another player gains control of an artifact, creature or land you control'],
    why: 'Unread before. The engine gives away what hurts its controller, never a good permanent.',
  },
  'Role Reversal': {
    effects: [{ kind: 'exchange', mine: 'permanent', theirs: 'permanent', sameType: true, when: 'resolve' }],
    notes: ['Exchange control of a permanent of yours and an opponent\'s that share a type'],
    why: 'Always one of yours for one of theirs.',
  },
  'Avarice Totem': {
    effects: [{ kind: 'exchange', mine: 'self', theirs: 'nonland', when: 'activated', activation: act(cost(5), false) }],
    notes: ['{5}: exchange control of this and target nonland permanent'],
    why: 'Unread before.',
  },
  'Yes Man, Personal Securitron': {
    effects: (() => {
      const give = act(cost(0), true, { yourTurn: true });
      return [
        { kind: 'tokens', n: 1, power: 1, toughness: 1, keywords: [], subtypes: ['soldier'], amountFrom: 'charge', when: 'leaves', scope: 'self' },
        { kind: 'donate', what: 'self', charge: 1, when: 'activated', activation: give },
        { kind: 'draw', n: 2, rider: true, when: 'activated', activation: give },
      ] as Effect[];
    })(),
    notes: ['{T}, during your turn: an opponent gains control of it; you draw two cards and it gets a quest counter', 'When it leaves the battlefield: a 1/1 Soldier for each quest counter on it'],
    why: 'The reader kept Yes Man where it was. The Soldiers go to whoever controls it when it leaves, not its owner.',
  },
  'Khârn the Betrayer': {
    add: [
      { kind: 'betrayer', when: 'static' },
      { kind: 'lostControlDraw', n: 2, when: 'static' },
      { kind: 'combatRule', rule: 'mustAttack', who: 'self', when: 'static' },
    ],
    notes: ['Attacks each combat if able', 'When you lose control of it: draw two cards', 'When damage to it is prevented, an opponent of your choice gains control of it'],
    why: 'The change of sides and the draw were missing. It is not forced to block.',
  },
  'Grid Monitor': {
    effects: [{ kind: 'castLock', who: 'you', rule: 'creatures', when: 'static' }],
    notes: ["You can't cast creature spells"],
    why: 'Unread before.',
  },
  'Steel Golem': {
    effects: [{ kind: 'castLock', who: 'you', rule: 'creatures', when: 'static' }],
    notes: ["You can't cast creature spells"],
    why: 'Unread before.',
  },
  'Daring Thief': {
    effects: [{ kind: 'exchange', mine: 'nonland', theirs: 'permanent', sameType: true, ifCond: { k: 'srcAttacked' }, when: 'upkeep' }],
    notes: ['Inspired: exchange control of a nonland permanent of yours and an opponent\'s permanent that shares a type'],
    why: 'Inspired is checked at your upkeep, the turn after it attacked: that is when it untaps.',
  },
  'Vedalken Plotter': {
    effects: [{ kind: 'exchange', mine: 'land', theirs: 'land', when: 'resolve' }],
    notes: ['When it enters: exchange control of a land of yours and an opponent\'s land'],
    why: 'Unread before.',
  },
  'Felidar Sovereign': {
    add: [{ kind: 'winAtLife', min: 40, when: 'static' }],
    notes: ['Your upkeep with 40 or more life: you win the game'],
    why: 'The win line.',
  },
  'Goldnight Castigator': {
    add: [{ kind: 'damageMod', op: 'times', n: 2, from: 'any', to: 'you', when: 'static' }],
    notes: ['Damage to you and to it is doubled'],
    why: 'Doubles damage to its controller and their permanents, which is a little more than the card says.',
  },
  'Cinder Giant': {
    effects: [{ kind: 'wipe', target: 'creatures', mode: 'damage', amount: 2, oneSided: false, ownOthers: true, when: 'upkeep' }],
    notes: ['Your upkeep: 2 damage to each other creature you control'],
    why: 'Unread before.',
  },
  'Silent Arbiter': {
    effects: [{ kind: 'combatRule', rule: 'maxAttackers', who: 'all', n: 1, global: true, when: 'static' }, { kind: 'combatRule', rule: 'maxBlockers', who: 'all', n: 1, when: 'static' }],
    notes: ['No more than one creature can attack each combat', 'No more than one creature can block each combat'],
    why: 'Unread before.',
  },
  'Wrong Turn': {
    effects: [{ kind: 'donate', what: 'creature', when: 'resolve' }],
    notes: ['An opponent gains control of a creature you control'],
    why: 'Always gives away one of your own creatures: the one that hurts its controller most.',
  },
  'Shifting Borders': {
    effects: [{ kind: 'exchange', mine: 'land', theirs: 'land', when: 'resolve' }],
    notes: ['Exchange control of a land of yours and an opponent\'s land', 'Splice onto Arcane is not used'],
    why: 'Always one of your lands for one of theirs.',
  },
  'Harmless Offering': {
    effects: [{ kind: 'donate', what: 'permanent', when: 'resolve' }],
    notes: ['An opponent gains control of a permanent you control'],
    why: 'Unread before.',
  },
  "Thieves' Auction": {
    effects: [{ kind: 'auction', when: 'resolve' }],
    notes: ['Exile all nontoken permanents; starting with you, players take turns putting one onto the battlefield tapped under their control'],
    why: 'Unread before. Every player takes the card worth most to them; Auras go to their owners\' graveyards.',
  },
};
