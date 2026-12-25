// Effects for the cards of the seven decks added in December 2026 (cardRulesDecks.ts, classifyDecks.ts):
// lockdown Auras, Deserts and land sacrifice, giving permanents away and swapping them, attack and
// cast limits, casting from the graveyard, draw replacements and the Equipment deck's attack triggers.
// Kept apart from types.ts like typesExact.ts; EffectBody includes DeckEffect. Resolved by resolveDeck
// in src/rules/game.ts.

import type { Cond } from './types';

export type DeckEffect =
  /** Static on an Aura: at the upkeep of the enchanted creature's controller, they lose n life (Stab Wound) or exile it unless they pay n life (Morgul-Knife Wound). */
  | { kind: 'hostUpkeep'; what: 'loseLife' | 'exileUnlessLife'; n: number }
  /** Activated on an Aura: exile the enchanted creature (Cooped Up, Redemption Arc). */
  | { kind: 'exileAttached' }
  /** All damage that would be dealt to you is dealt to a creature instead: the enchanted one (Pariah, static) or, for this turn, one of yours picked as it resolves, your permanents' damage too (Gideon's Sacrifice). */
  | { kind: 'pariah'; thisTurn?: boolean }
  /** Put a land card from your hand onto the battlefield (Burgeoning, Archaeomancer's Map, Uro). */
  | { kind: 'landFromHand' }
  /** Create n Powerstone tokens: {T}: Add {C}, which can't be spent on nonartifact spells (rule 111.10i). */
  | { kind: 'powerstone'; n: number; tapped?: boolean }
  /** Static: you can't play lands (Aggressive Mining). */
  | { kind: 'noLands' }
  /** Static: your lands, and the land cards you own elsewhere, are Deserts too (Dune Chanter). */
  | { kind: 'allDeserts' }
  /** Static: Desert cards put into your graveyard come back onto the battlefield at the beginning of your next end step (Desert Warfare). */
  | { kind: 'desertReturn' }
  /** Static: land cards put into your graveyard from your library go onto the battlefield tapped (Hedge Shredder). */
  | { kind: 'millLands' }
  /** Destroy all artifacts and enchantments; for each player who lost one, a basic land or Desert from your library onto the battlefield tapped (Shai-Hulud). */
  | { kind: 'wipeRamp' }
  /** Target land you control becomes a creature with haste whose power and toughness are the number of lands you control. It's still a land (Druid Class). */
  | { kind: 'landCreature' }
  /** At your end step: cards still exiled with this go to their owners' graveyards, and it deals that much damage to each opponent (Valakut Exploration). */
  | { kind: 'valakutEnd' }
  /**
   * Another player gains control of a permanent you control, for good (rule 108.4 keeps you its owner).
   * what: the source itself, or one you choose. to: an opponent you choose (default), the player to your right,
   * or the player who just dealt you combat damage. charge: counters put on it as it changes hands (Jinxed Choker, Yes Man).
   */
  | { kind: 'donate'; what: 'self' | 'permanent' | 'creature' | 'artifactCreatureLand'; to?: 'right' | 'attacker'; charge?: number }
  /** Exchange control of a permanent you control (`mine`: the source, or one you choose) and one an opponent controls (`theirs`). sameType: they must share a card type. */
  | { kind: 'exchange'; mine: 'self' | 'nonland' | 'land' | 'permanent'; theirs: 'nonland' | 'land' | 'permanent'; sameType?: boolean }
  /** Exchange control of the source and the spell that set this off: its caster gets the source, you get the spell (Perplexing Chimera). */
  | { kind: 'swapForSpell' }
  /** Exile all nontoken permanents; starting with you, players take turns putting one onto the battlefield tapped under their control (Thieves' Auction). */
  | { kind: 'auction' }
  /** Static: whenever an opponent gains control of a permanent from you, you create a Treasure (Zidane). */
  | { kind: 'givenTreasure' }
  /** Static: when you lose control of this, draw n cards (Khârn the Betrayer). */
  | { kind: 'lostControlDraw'; n: number }
  /** Static: damage that would be dealt to this is prevented, and an opponent of its controller's choice gains control of it (Khârn the Betrayer). */
  | { kind: 'betrayer' }
  /** Static: when you have `min` or more life, you lose the game (Transcendence). */
  | { kind: 'loseAtLife'; min: number }
  /** Static: whenever you lose life, you gain `times` life for each 1 lost (Transcendence). */
  | { kind: 'lifeLossGain'; times: number }
  /** Static: an opponent who would begin an extra turn skips it instead (Trouble in Pairs). */
  | { kind: 'skipExtraTurns' }
  /** Discard your hand. */
  | { kind: 'discardHand' }
  /**
   * Cards in your graveyard can be cast from there, then exiled (flashback, rule 702.34; escape, rule 702.138; retrace, rule 702.81):
   * what: instants and sorceries, or every nonland card. Static on a permanent or emblem; from a spell it lasts the turn.
   * escape: also exile this many other cards from your graveyard. retrace: also discard a land card, and the spell isn't exiled.
   */
  | { kind: 'graveyardCast'; what: 'instantSorcery' | 'nonland'; escape?: number; retrace?: boolean }
  /** The next instant or sorcery spell you cast this turn can't be countered (Overmaster). */
  | { kind: 'nextUncounterable' }
  /** Static: a card you would draw is replaced: exile the top two, playable this turn (Eruth), or dig for a land or nonland card of your choice (Abundance). */
  | { kind: 'drawReplace'; what: 'exileTwo' | 'abundance' }
  /** On discarding: exile that card from your graveyard. You may play it this turn (Containment Construct), or it stays exiled with the source (`keep`, Currency Converter). */
  | { kind: 'exileDiscarded'; keep?: boolean }
  /** Put a card exiled with this into its owner's graveyard: a Treasure for a land card, a 2/2 Rogue for a nonland card (Currency Converter). */
  | { kind: 'converterCash' }
  /** Each player exiles their top card; you may play yours, and the others with lesser mana value than it, free this turn (Triple Triad). */
  | { kind: 'tripleTriad' }
  /** Attach an Equipment you control to an attacking creature (Raubahn). */
  | { kind: 'attachEquipment' }
  /** Static: whenever this deals damage, its controller loses that much life; at half their starting life or less it untaps and transforms (Cecil, Dark Knight). */
  | { kind: 'darkness' }
  /** Look at the top six: a Human creature card onto the battlefield tapped and attacking, indestructible this turn; the rest on the bottom (Winota). */
  | { kind: 'winota' }
  /** The permanent this trigger is about phases out (King of the Oathbreakers). */
  | { kind: 'phaseSubject' }
  /** Static: whenever this or another creature of `subtype` you control phases in, a tapped 1/1 flying Spirit (King of the Oathbreakers). */
  | { kind: 'phaseInToken'; subtype: string }
  /** Destroy all tapped creatures or all untapped creatures (Split Up). */
  | { kind: 'splitUp' }
  /** Look at the top six: every Equipment card onto the battlefield, the rest on the bottom; one of them is attached to a creature of `subtype` you control (Gilgamesh). */
  | { kind: 'equipmentDig'; n: number; subtype: string }
  /** Static: this gets +p/+t, as long as `cond` holds when given, times `amountFrom` when given (Frilled Cave-Wurm, Barret Wallace). */
  | { kind: 'boostIf'; p: number; t: number; cond?: Cond }
  /** Look at the top X cards, X the source's power: a permanent card with mana value X or less onto the battlefield, the rest on the bottom (Emergent Woodwurm). */
  | { kind: 'digOne' }
  /** Search your library for a Desert card and put it onto the battlefield tapped (Colossal Rattlewurm). */
  | { kind: 'fetchDesert' }
  /** Exile a creature an opponent controls until the source leaves the battlefield (Journey to Nowhere). */
  | { kind: 'exileUntilLeaves' }
  /** This turn, damage that sources you don't control would deal to you is prevented; that much is dealt to the creature that dealt it, or to a noncreature source's controller (Comeuppance). */
  | { kind: 'comeuppance' }
  /** Each opponent of its controller creates a creature token (Akroan Horse). */
  | { kind: 'oppTokens'; power: number; toughness: number; subtypes: string[] }
  /** Static: you win the game at your upkeep with `min` or more life (Felidar Sovereign). */
  | { kind: 'winAtLife'; min: number };
