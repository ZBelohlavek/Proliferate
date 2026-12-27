// Mechanics from the 2026 sets for the card reader: Lorwyn Eclipsed (blight, behold), Teenage Mutant
// Ninja Turtles (sneak), Secrets of Strixhaven (prepared, increment), Marvel Super Heroes (power-up,
// teamwork), The Hobbit (storied, recruit), Reality Fracture (empower Jace) and Star Trek (beam me up,
// assimilate, face a dilemma), plus connive wherever it is printed.
//
// classify.ts calls in here at four points:
// - rewriteNewSets(text, ...) once for the whole normalised text, turning keywords into wordings the
//   reader already knows (sneak on a creature is ninjutsu, a prepared creature's spell is an ability
//   it may use once, assimilate is a reanimation or a theft with a +1/+1 counter);
// - newSetsTrigger(line) for triggers that are a keyword (increment, "whenever you face a dilemma");
// - recogniseNewSets(sentence, ...) for the keyword actions that are effects of their own;
// - newSetsLineHandled(line) for keyword lines that need no effect.
//
// Teamwork and beam me up are costs, read in classifyCasting.ts. Approximations say so with "≈".

import type { EffectBody, Trigger } from './types';

type Found = { body: EffectBody; note: string; chance?: number };

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, x: -1 };
const count = (w: string | undefined, fallback = 1) => (w === undefined ? fallback : /^\d+$/.test(w) ? parseInt(w, 10) : WORDS[w] ?? fallback);

/** What the rewrite needs to know about the card besides its text. */
export interface NewSetsCard {
  isCreature: boolean;
  layout?: string;
  /** Prepare cards: the spell half, already normalised, with its mana cost and whether it is a sorcery. */
  spell?: { text: string; cost: string; sorcery: boolean } | null;
}

/** The ability a prepared creature gets: cast a copy of its spell by paying the spell's cost, which unprepares it. */
function preparedAbility(spell: NonNullable<NewSetsCard['spell']>, again: boolean): string | null {
  const body = spell.text.split('\n').map((l) => l.trim()).filter(Boolean);
  // Modal spells and spells with their own keyword lines are left for the reader to report as unread.
  if (!body.length || !spell.cost || body.some((l) => /^•|—$|^(flashback|kicker|paradigm)\b/.test(l))) return null;
  const limit = `activate only ${spell.sorcery ? 'as a sorcery and only ' : ''}once${again ? ' each turn' : ''} while prepared.`;
  return `${spell.cost}: ${body.join(' ')} ${limit}`;
}

/** The whole text with the new keywords turned into wordings the reader knows. */
export function rewriteNewSets(text: string, card: NewSetsCard): string {
  let t = text;

  // Cards named for two or more characters use plural verbs ("when Raph & Mikey enter", "The Fantastic Four deal"),
  // and legends are "him" or "her" where older cards say "it".
  t = t.replace(/^((?:[a-z' ]+ — )?(?:when|whenever)) ~ (enter|attack|die|block|deal|become)(?= |,)( or (?:enter|attack|die|block)(?=,))?/gm, (_, w: string, v: string, or: string | undefined) => `${w} ~ ${v}s${or ? `${or}s` : ''}`);
  t = t.replace(/^~ (deal|get|have|enter|gain)(?= )/gm, (_, v: string) => `~ ${v === 'have' ? 'has' : `${v}s`}`);
  t = t.replace(/\b(counters?) on (him|her)\b/g, '$1 on it');

  // "Look at the top four cards. You may reveal a creature card from among them and put it into your hand. Put the rest
  // on the bottom": read as taking one of them (≈ the kind of card is usually there in a deck that plays this).
  t = t.replace(/(?:look at|reveal) the top (\w+) cards of your library\. you may (?:reveal an? [^.\n]*? cards? from among them and put (?:it|that card) into your hand|put an? [^.\n]*? cards? from among them into your hand)\. put the rest on the bottom(?: of your library)? in (?:any|a random) order\./g,
    'look at the top $1 cards of your library. put one of them into your hand and the rest on the bottom of your library in any order.');
  // "Tap target creature an opponent controls and put two stun counters on it" (one or two sentences): one stun counter is kept.
  t = t.replace(/tap (?:up to one )?target (?:artifact or creature|creature or vehicle|creature)(?: an opponent controls)?(?: and|\.) put (?:a|two|three) stun counters? on it\./g, 'tap up to one target creature and put a stun counter on it.');
  // Mutagen tokens (Teenage Mutant Ninja Turtles): "{1}, {T}, sacrifice: put a +1/+1 counter on target creature", read as the counter (≈).
  t = t.replace(/create (a|two|three) mutagen tokens?(?=[.,])/g, (_, n: string) => `put ${n} +1/+1 counter${n === 'a' ? '' : 's'} on target creature you control`);

  // --- Prepared (Secrets of Strixhaven, Reality Fracture) ------------------------------------------
  if (card.layout === 'prepare' && card.spell) {
    const lines = t.split('\n');
    const out: string[] = [];
    let added = false;
    for (const line of lines) {
      const l = line.trim();
      const enters = /^~ enters prepared\.?$/.test(l);
      // "At the beginning of your upkeep, if ~ isn't prepared, it becomes prepared.", "whenever ..., ~ becomes prepared." and
      // "{T}, tap two untapped creatures you control: ~ becomes prepared.": it gets ready again from time to time, so the
      // spell is offered once each turn (≈). What else the line does stays.
      const again = !enters && /(^|[ ,:])(~|it|[a-z]+) becomes prepared\.?$/.test(l) && !/target creature becomes prepared/.test(l);
      if (!enters && !again) {
        out.push(line);
        continue;
      }
      const before = again ? l.replace(/\s*(?:then )?[^.]*becomes prepared\.?$/, '') : '';
      if (before) out.push(before);
      const ability = added ? null : preparedAbility(card.spell, again);
      if (ability) {
        out.push(ability);
        added = true;
      } else if (!added && !before) out.push(line);
    }
    t = out.join('\n');
  }

  // --- Sneak (Teenage Mutant Ninja Turtles, Marvel) -------------------------------------------------
  // On a creature it works like ninjutsu: an unblocked attacker goes back to hand and this enters tapped and attacking.
  if (card.isCreature) t = t.replace(/^sneak ((?:\{[^}]+\})+)\s*$/m, 'ninjutsu $1');

  // --- Power-up (Marvel Super Heroes) -----------------------------------------------------------------
  t = t.replace(/^power-up — ([^:\n]+): ([^\n]*)$/gm, (_, cost: string, body: string) => `${cost}: ${body.replace(/\s+$/, '')} activate only once as a power-up.`);

  // --- Blight as a cost (Lorwyn Eclipsed) ---------------------------------------------------------------
  // "{T}, blight 1: ...": the -1/-1 counter goes on the creature itself (≈ any creature you control).
  t = t.replace(/^([^:\n]*?)\bblight (\d+)(?=[,:])/gm, (_, pre: string, n: string) => `${pre}put ${n === '1' ? 'a -1/-1 counter' : 'two -1/-1 counters'} on ~`);
  // "As an additional cost to cast ~, you may blight N.": read as not paid, so the bonus for paying is left out.
  if (/^as an additional cost to cast ~, you may blight/m.test(t)) {
    t = t.replace(/^as an additional cost to cast ~, you may blight [^.\n]*\.\s*\n?/gm, '');
    t = t.replace(/\s*if (?:this spell's|~'s) additional cost was paid, [^.\n]*\./g, '');
  }

  // Heartwood tokens (Secrets of Strixhaven): an artifact that taps for {R} or {G}, read as a Treasure (≈).
  t = t.replace(/\bheartwood token/g, 'treasure token');
  // "A +1/+1 counter and a flying counter": the +1/+1 counters are kept.
  t = t.replace(/put (a|two|three) \+1\/\+1 counters? and an? [a-z ]+ counter on /g, (_, n: string) => `put ${n} +1/+1 counter${n === 'a' ? '' : 's'} on `);

  // --- Behold (Lorwyn Eclipsed, Reality Fracture, Marvel) ---------------------------------------------
  // Choosing or revealing a card of the right kind costs nothing, and the decks these are in have one: read as done.
  t = t.replace(/^as an additional cost to cast ~, (?:you may )?behold [^.\n]*\.\s*\n?/gm, '');
  t = t.replace(/^as ~ enters, you may behold [^.\n]*\. if you don't, ~ enters tapped\.\s*\n?/gm, '');
  t = t.replace(/you may behold [^.\n]*\. (?:if|when) you do, /g, '');
  t = t.replace(/if (?:this spell's|~'s) additional cost was paid, /g, '');

  // --- Storied (The Hobbit) -----------------------------------------------------------------------------
  // "You have an enduring story" once you control three artifacts, legendaries and/or Sagas, for the rest of the game:
  // read as true, since a Commander deck starts with a legendary creature and these decks are built for it.
  if (/^storied\s*$/m.test(t) || /enduring story/.test(t)) {
    t = t.replace(/^[^\n]* unless you have an enduring story\.\s*\n?/gm, '');
    t = t.replace(/as long as you have an enduring story, (if )?/g, (_, cond: string | undefined) => cond ?? '');
    t = t.replace(/(?:then )?if you have an enduring story, /g, '');
  }

  // --- Assimilate (Star Trek) -----------------------------------------------------------------------------
  t = t.replace(/assimilate (up to one )?target creature card from (a|an opponent's|your) graveyard/g, 'return $1target creature card from $2 graveyard to the battlefield under your control with a +1/+1 counter on it');
  t = t.replace(/assimilate target (?:nonartifact |nontoken |non-borg )*creature(?: an opponent controls)?\./g, 'gain control of target creature an opponent controls. put a +1/+1 counter on it.');
  return t;
}

/** Triggers that are a keyword of their own. */
export function newSetsTrigger(l: string): { when: Trigger; body: string; chance?: number } | null {
  let m: RegExpMatchArray | null;
  // Increment: "whenever you cast a spell, if the mana spent is greater than this creature's power or toughness,
  // put a +1/+1 counter on it". Early on most spells qualify, later few do.
  if (/^increment\s*$/.test(l)) return { when: 'cast', body: 'put a +1/+1 counter on ~.', chance: 0.5 };
  // "Whenever you face a dilemma" (you choose modes for a spell or ability): about one spell in four in these decks.
  if ((m = l.match(/^whenever you face a dilemma, (.*)$/))) return { when: 'cast', body: m[1], chance: 0.25 };
  return null;
}

/** `line` is one sentence; `fullLine` the whole ability. */
export function recogniseNewSets(line: string, out: Found[], fullLine: string) {
  let m: RegExpMatchArray | null;
  if ((m = line.match(/\bempower jace (\d+|x)\b/))) {
    const n = count(m[1], 1);
    out.push({ body: { kind: 'empower', n }, note: `Empower Jace ${n === -1 ? 'X' : n}: loyalty counters on your Jace token (made first if you have none; -1: surveil 1, -3: draw a card)` });
  }
  if ((m = line.match(/\b(each opponent |target opponent |that player )?blights? (\d+|x)\b/)) && !/^as an additional cost/.test(fullLine)) {
    const n = count(m[2], 1);
    const who = m[1] ? 'opponents' as const : 'you' as const;
    out.push({ body: { kind: 'blightCreature', n, who }, note: who === 'you' ? `Blight ${n === -1 ? 'X' : n}: -1/-1 counters on a creature you control` : `Each opponent blights ${n === -1 ? 'X' : n}: -1/-1 counters on a creature of theirs` });
  }
  if ((m = line.match(/(^|, |\. |then )(~|it|he|she|they|that creature|target [a-z ]*?you control|(?:another |up to one )?target creature) connives?\b/)) || (m = line.match(/(may )have (it|~|that creature) connive\b/))) {
    const self = /^(~|it|he|she|they)$/.test(m[2]);
    out.push({ body: { kind: 'connive', self }, note: `${self ? 'It connives' : 'A creature of yours connives'}: draw, then discard; a +1/+1 counter if the discard wasn't a land` });
  }
  if (/(^|, |\. |then |may |you )recruit\b/.test(line)) {
    out.push({ body: { kind: 'recruit' }, note: 'Recruit: draw, then discard; a 1/1 Human Soldier token if the discard wasn\'t a land' });
  }
}

/** "~ enters with two -1/-1 counters on it" (Lorwyn Eclipsed): how many, or 0. */
export function entersShrunk(text: string): number {
  const m = text.match(/^~ enters with (a|an|one|two|three|four|five|six|seven|\d+) -1\/-1 counters? on it\.?$/m);
  return m ? count(m[1], 1) : 0;
}

/** Keyword lines that need no effect of their own. */
export function newSetsLineHandled(line: string): boolean {
  // Sneak on an instant or sorcery only makes it cheaper during combat: it is cast the ordinary way (≈).
  // Deck-building text changes nothing once the game has started.
  if (/^(?:rulebreaker — )?a deck with this commander (can have|has) |^~ can be your commander\.?$/.test(line.trim())) return true;
  return /^~ enters with (a|an|one|two|three|four|five|six|seven|\d+) -1\/-1 counters? on it\.?$|^sneak (\{[^}]+\})+$|^storied$|^as an additional cost to cast ~, blight \d+ or pay (\{[^}]+\})+\.?$/.test(line.trim());
}
