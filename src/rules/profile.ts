// Turns recorded decisions (tracker.ts) into a profile of how someone plays:
// the hands they keep, what they cast, who they go after, and what they put
// first when the table is dangerous. Works on one game or on many together.

import type { Intent, Role } from './roles';
import type { GameRecord, Rec, Situation } from './tracker';

export interface Stat {
  label: string;
  value: string;
  note?: string;
}

export interface Section {
  title: string;
  /** Plain sentences about the person's tendencies. Empty when there is too little to go on. */
  summary: string[];
  stats: Stat[];
}

export interface Profile {
  games: number;
  testGames: number;
  decisions: number;
  /** The clearest tendencies across every section. */
  headline: string[];
  sections: Section[];
  /** The numbers behind the sentences, for anything that wants to use them. */
  numbers: ProfileNumbers;
}

export interface ProfileNumbers {
  handsSeen: number;
  handsKept: number;
  /** Average lands in the hands kept. */
  keptLands: number;
  /** Share of harmful targets that were the most dangerous choice on offer. */
  topThreatRate: number | null;
  /** Share of harmful targets and attacks pointed at the table's leader. */
  leaderRate: number | null;
  /** Share pointed at the opponent who had attacked them most. */
  grudgeRate: number | null;
  /** Share pointed at the opponent with the lowest life. */
  weakestRate: number | null;
  /** Share of attack steps in which they attacked, when they could. */
  attackRate: number | null;
  /** Of turns offering both an answer and a way to advance their own board: share where the answer came first. */
  answerFirst: { safe: number | null; danger: number | null };
  /** Share of key cards cast with protection still castable afterwards. */
  backupRate: number | null;
  /** Turns a key card could be cast and wasn't. */
  heldKey: number;
  /** Share of chances to respond to an opposing spell that they took. */
  responseRate: number | null;
  /** Share of all decisions matching the bot's. */
  botAgreement: number | null;
  roles: Partial<Record<Role, number>>;
  /** Raw tallies, the person's next to the bot's at the same decisions (see persona.ts). */
  counts: ProfileCounts;
}

export interface ProfileCounts {
  kept: number; keptMin: number; keptMax: number;
  /** They sent back a hand of 2 lands or fewer, or of 5 or more, that the bot would have kept. */
  pickyLight: boolean; pickyHeavy: boolean;
  attackAble: number; attackWent: number; botWent: number;
  /** Share of their attacks that sent every creature. */
  allInShare: number;
  blockAble: number; blocked: number; botBlocked: number;
  pointed: number; leader: number; botLeader: number; weakest: number; botWeakest: number;
  grudgeChances: number; grudge: number; botGrudge: number;
  casts: number; roleCasts: Partial<Record<Role, number>>; botRoleCasts: Partial<Record<Role, number>>;
  chances: number; responded: number; botResponded: number;
  keyCasts: number; backed: number;
  /** Turns a key card was castable with protection in hand. */
  protectionTurns: number;
  /** Of those: the key card was held. */
  heldForProtection: number;
  /** Key cards cast with protection in hand that could no longer be cast afterwards. */
  nakedWithProtection: number;
}

type ActionRec = Extract<Rec, { k: 'action' }>;

const ROLE_NAMES: Record<Role, string> = {
  wincon: 'win conditions', wipe: 'board wipes', removal: 'removal', counter: 'counterspells', protection: 'protection', ramp: 'ramp',
  draw: 'card draw', tutor: 'tutors', recursion: 'recursion', threat: 'threats', creature: 'creatures', other: 'other spells',
};
const INTENT_NAMES: Record<Intent, string> = { answer: 'answering the table', protect: 'protecting your board', advance: 'building your own board', develop: 'ramp and cards', other: 'other plays' };

const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0);
const frac = (n: number, of: number) => `${n} of ${of}${of ? ` (${pct(n, of)}%)` : ''}`;
const rate = (n: number, of: number): number | null => (of ? n / of : null);
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const one = (x: number) => (Math.round(x * 10) / 10).toString();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function top<T extends string>(counts: Map<T, number>, n: number): [T, number][] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

function bump<T>(m: Map<T, number>, key: T, by = 1) {
  m.set(key, (m.get(key) ?? 0) + by);
}

/** Who a pick was pointed at, as the person saw the table. */
function aim(sit: Situation, seat: number): { leader: boolean; grudge: boolean; weakest: boolean; contest: boolean } {
  const o = sit.opps.find((v) => v.seat === seat);
  if (!o) return { leader: false, grudge: false, weakest: false, contest: false };
  const most = Math.max(...sit.opps.map((v) => v.attackedMe));
  const least = Math.min(...sit.opps.map((v) => v.life));
  return {
    leader: o.leader,
    grudge: most > 0 && o.attackedMe === most,
    weakest: o.life === least && sit.opps.some((v) => v.life !== least),
    // With one opponent left there is nobody to choose between.
    contest: sit.opps.length > 1,
  };
}

export function buildProfile(games: GameRecord[]): Profile {
  const all: { rec: Rec; game: number }[] = games.flatMap((g, i) => g.records.map((rec) => ({ rec, game: i })));
  const recs = all.map((x) => x.rec);
  const sections: Section[] = [];
  const headline: string[] = [];

  // ----- Opening hands ------------------------------------------------------
  const hands = recs.filter((r): r is Extract<Rec, { k: 'mulligan' }> => r.k === 'mulligan');
  const kept = hands.filter((h) => h.keep);
  const shipped = hands.filter((h) => !h.keep);
  const keptLands = avg(kept.map((h) => h.lands));
  {
    const summary: string[] = [];
    const stats: Stat[] = [];
    if (kept.length) {
      const lo = Math.min(...kept.map((h) => h.lands));
      const hi = Math.max(...kept.map((h) => h.lands));
      summary.push(`You keep hands with ${lo === hi ? plural(lo, 'land') : `${lo} to ${hi} lands`}${lo === hi ? '' : ` (${one(keptLands)} on average)`}, with ${one(avg(kept.map((h) => h.cheap)))} plays costing 3 or less.`);
      const light = kept.filter((h) => h.lands <= 2);
      const heavy = kept.filter((h) => h.lands >= 6);
      if (light.length) summary.push(`You kept ${plural(light.length, 'light hand')} of 2 lands or fewer${light.some((h) => h.ramp > 0) ? ', some leaning on cheap ramp' : ''}.`);
      if (heavy.length) summary.push(`You kept ${plural(heavy.length, 'flooded hand')} of 6 or more lands.`);
      const braver = kept.filter((h) => !h.botKeep).length;
      const pickier = shipped.filter((h) => h.botKeep).length;
      if (braver) summary.push(`${plural(braver, 'hand')} you kept, the bot would have sent back: you keep riskier hands than it does.`);
      if (pickier) summary.push(`${plural(pickier, 'hand')} you sent back, the bot would have kept: you are pickier than it is.`);
      stats.push({ label: 'Hands kept', value: frac(kept.length, hands.length) });
      stats.push({ label: 'Lands in kept hands', value: one(keptLands), note: `from ${lo} to ${hi}` });
      stats.push({ label: 'Cheap ramp in kept hands', value: one(avg(kept.map((h) => h.ramp))) });
      stats.push({ label: 'Average mana value of kept spells', value: one(avg(kept.map((h) => h.avgCmc))) });
      if (shipped.length) stats.push({ label: 'Hands sent back', value: String(shipped.length), note: `with ${shipped.map((h) => h.lands).join(', ')} lands` });
      stats.push({ label: 'Same call as the bot', value: frac(hands.filter((h) => h.keep === h.botKeep).length, hands.length) });
    }
    sections.push({ title: 'Opening hands', summary, stats });
    if (kept.length >= 3) headline.push(summary[0]);
  }

  // ----- What they cast -----------------------------------------------------
  const actions = all.filter((x): x is { rec: ActionRec; game: number } => x.rec.k === 'action');
  const casts = actions.filter((x) => x.rec.type === 'cast');
  const roleCounts = new Map<Role, number>();
  const cardCounts = new Map<string, number>();
  for (const { rec } of casts) {
    bump(roleCounts, rec.roles?.[0] ?? 'other');
    if (rec.card) bump(cardCounts, rec.card);
  }
  {
    const summary: string[] = [];
    const stats: Stat[] = [];
    if (casts.length) {
      const order = top(roleCounts, 3);
      summary.push(`Most of what you cast is ${order.map(([r, n]) => `${ROLE_NAMES[r]} (${pct(n, casts.length)}%)`).join(', then ')}.`);
      const commander = casts.filter((x) => x.rec.fromCommand);
      const firstByGame = new Map<number, number>();
      for (const c of commander) if (!firstByGame.has(c.game)) firstByGame.set(c.game, c.rec.sit.myTurn);
      if (firstByGame.size) {
        const turns = [...firstByGame.values()];
        summary.push(`Your commander first comes down on turn ${one(avg(turns))} on average (${frac(firstByGame.size, games.length)} games).`);
        stats.push({ label: 'First commander cast', value: `turn ${one(avg(turns))}`, note: `earliest turn ${Math.min(...turns)}` });
      }
      const ends = recs.filter((r): r is Extract<Rec, { k: 'turnEnd' }> => r.k === 'turnEnd');
      if (ends.length) {
        const floating = ends.filter((r) => r.mana > 0);
        stats.push({ label: 'Mana left unspent each turn', value: one(avg(ends.map((r) => r.mana))), note: `${frac(floating.length, ends.length)} turns left some` });
        const missed = ends.filter((r) => !r.landPlayed && r.landInHand).length;
        if (missed) stats.push({ label: 'Turns with a land in hand and none played', value: frac(missed, ends.length) });
        if (ends.length >= 4) summary.push(floating.length / ends.length >= 0.5 ? `You usually leave mana open at the end of your turn (${frac(floating.length, ends.length)} turns, ${one(avg(floating.map((r) => r.mana)))} mana).` : `You usually spend all your mana on your own turn (tapped out on ${frac(ends.length - floating.length, ends.length)} turns).`);
      }
      for (const [r, n] of top(roleCounts, 12)) stats.push({ label: ROLE_NAMES[r][0].toUpperCase() + ROLE_NAMES[r].slice(1), value: frac(n, casts.length) });
      const favourites = top(cardCounts, 8);
      stats.push({ label: 'Cast most often', value: favourites.map(([c, n]) => (n > 1 ? `${c} ×${n}` : c)).join(', ') });
    }
    sections.push({ title: 'Spells you like to play', summary, stats });
    if (casts.length >= 8) headline.push(summary[0]);
  }

  // ----- Who they go after --------------------------------------------------
  const targets = recs.filter((r): r is Extract<Rec, { k: 'target' }> => r.k === 'target' && !!r.target);
  const hostile = targets.filter((t) => t.harmful && !t.target!.own);
  const attacks = recs.filter((r): r is Extract<Rec, { k: 'attack' }> => r.k === 'attack');
  const swings = attacks.filter((a) => a.sent.length > 0);
  let pointed = 0;
  let leader = 0;
  let grudge = 0;
  let grudgeChances = 0;
  let weakest = 0;
  const botAim = { leader: 0, grudge: 0, weakest: 0 };
  /** `botSeat`: who the bot would have pointed the same thing at, if anyone. */
  const count = (sit: Situation, seat: number, botSeat: number | undefined) => {
    const a = aim(sit, seat);
    if (!a.contest) return;
    const b = botSeat === undefined ? null : aim(sit, botSeat);
    pointed++;
    if (a.leader) leader++;
    if (a.weakest) weakest++;
    if (b?.leader) botAim.leader++;
    if (b?.weakest) botAim.weakest++;
    if (sit.opps.some((v) => v.attackedMe > 0)) {
      grudgeChances++;
      if (a.grudge) grudge++;
      if (b?.grudge) botAim.grudge++;
    }
  };
  const mainSeat = (sent: { seat: number; power: number }[]) => [...sent].sort((x, y) => y.power - x.power)[0]?.seat;
  for (const t of hostile) count(t.sit, t.target!.seat, t.bot && !t.bot.own ? t.bot.seat : undefined);
  for (const a of swings) count(a.sit, mainSeat(a.sent)!, mainSeat(a.bot));
  const ranked = hostile.filter((t) => t.target!.kind === 'perm' && (t.target!.of ?? 0) > 1);
  const topPicks = ranked.filter((t) => t.target!.rank === 1).length;
  {
    const summary: string[] = [];
    const stats: Stat[] = [];
    if (pointed) {
      const parts: [string, number, number][] = [
        ['the player who is furthest ahead', leader, pointed],
        ['whoever has attacked you most', grudge, grudgeChances],
        ['the player on the lowest life', weakest, pointed],
      ];
      const best = parts.filter((p) => p[2] >= 3).sort((a, b) => b[1] / b[2] - a[1] / a[2])[0];
      if (best && best[1] / best[2] >= 0.5) summary.push(`Your removal and attacks mostly go at ${best[0]} (${frac(best[1], best[2])}).`);
      else if (best) summary.push('You spread your removal and attacks around rather than picking on one kind of opponent.');
      stats.push({ label: 'Aimed at the table leader', value: frac(leader, pointed) });
      if (grudgeChances) stats.push({ label: 'Aimed at whoever attacked you most', value: frac(grudge, grudgeChances) });
      stats.push({ label: 'Aimed at the lowest life total', value: frac(weakest, pointed) });
    }
    if (ranked.length) {
      stats.push({ label: 'Removal on the most dangerous permanent', value: frac(topPicks, ranked.length), note: 'when there was more than one to pick from' });
      if (ranked.length >= 3) summary.push(topPicks / ranked.length >= 0.6 ? `Your removal goes on the biggest threat on offer (${frac(topPicks, ranked.length)}).` : `Your removal often goes on something other than the biggest threat (${frac(ranked.length - topPicks, ranked.length)}).`);
    }
    const friendly = targets.filter((t) => t.target!.own);
    if (friendly.length) stats.push({ label: 'Spells aimed at your own cards', value: String(friendly.length), note: top(new Map(countBy(friendly.map((t) => t.target!.name))), 3).map(([n]) => n).join(', ') });
    if (hostile.length) stats.push({ label: 'Same target as the bot', value: frac(hostile.filter((t) => t.agree).length, hostile.length) });
    sections.push({ title: 'Who you go after', summary, stats });
    if (summary.length && pointed >= 4) headline.push(summary[0]);
  }

  // ----- Combat -------------------------------------------------------------
  const able = attacks.filter((a) => a.able > 0);
  const blocks = recs.filter((r): r is Extract<Rec, { k: 'block' }> => r.k === 'block' && r.able > 0);
  {
    const summary: string[] = [];
    const stats: Stat[] = [];
    if (able.length) {
      const went = able.filter((a) => a.sent.length > 0);
      const sentShare = avg(went.map((a) => (a.ablePower ? a.sent.reduce((s, x) => s + x.power, 0) / a.ablePower : 1)));
      const allIn = went.filter((a) => a.sent.reduce((s, x) => s + x.count, 0) === a.able).length;
      const split = went.filter((a) => a.sent.length > 1).length;
      const botWent = able.filter((a) => a.bot.length > 0).length;
      stats.push({ label: 'Attacked when you could', value: frac(went.length, able.length), note: `the bot would have in ${botWent}` });
      if (went.length) {
        stats.push({ label: 'Share of your power sent', value: `${Math.round(sentShare * 100)}%`, note: `${frac(allIn, went.length)} attacks with everything` });
        stats.push({ label: 'Attacks split between players', value: frac(split, went.length) });
      }
      if (able.length >= 3) {
        const r = went.length / able.length;
        summary.push(r >= 0.7 ? `You attack whenever you can (${frac(went.length, able.length)} chances)${allIn / Math.max(1, went.length) >= 0.6 ? ', usually with everything' : ', keeping some creatures home'}.` : r <= 0.35 ? `You mostly hold your creatures back (attacked on ${frac(went.length, able.length)} chances).` : `You attack about as often as not (${frac(went.length, able.length)} chances).`);
      }
    }
    if (blocks.length) {
      const did = blocks.filter((b) => b.blocks > 0);
      stats.push({ label: 'Blocked when attacked', value: frac(did.length, blocks.length), note: `the bot would have in ${blocks.filter((b) => b.botBlocks > 0).length}` });
      stats.push({ label: 'Chump blocks and trades', value: `${blocks.reduce((s, b) => s + b.chumps, 0)} and ${blocks.reduce((s, b) => s + b.trades, 0)}` });
      stats.push({ label: 'Damage let through per attack', value: one(avg(blocks.map((b) => b.taken))), note: `of ${one(avg(blocks.map((b) => b.incoming)))} coming` });
      if (blocks.length >= 3) summary.push(did.length / blocks.length >= 0.6 ? `You block most attacks (${frac(did.length, blocks.length)}).` : `You often take the damage rather than block (blocked ${frac(did.length, blocks.length)}).`);
    }
    sections.push({ title: 'Attacking and blocking', summary, stats });
    if (summary.length && able.length >= 4) headline.push(summary[0]);
  }

  // ----- What comes first ---------------------------------------------------
  // One entry per turn of theirs: what they could do at its start, and what they did, in order.
  const turns = new Map<string, { first: ActionRec; plays: ActionRec[] }>();
  for (const { rec, game } of actions) {
    if (!rec.sit.mine || rec.stack) continue;
    const key = `${game}:${rec.sit.myTurn}`;
    const t = turns.get(key) ?? { first: rec, plays: [] };
    if (rec.type === 'cast' || rec.type === 'ability') t.plays.push(rec);
    turns.set(key, t);
  }
  const choice = { safe: { answer: 0, advance: 0, neither: 0 }, danger: { answer: 0, advance: 0, neither: 0 } };
  const mix = { safe: new Map<Intent, number>(), danger: new Map<Intent, number>() };
  let dangerTurns = 0;
  let mustAnswerTurns = 0;
  let mustAnswered = 0;
  for (const t of turns.values()) {
    if (t.first.sit.mustAnswer && t.first.options.some((o) => o.roles[0] === 'removal' || o.roles[0] === 'wipe')) {
      mustAnswerTurns++;
      if (t.plays.some((p) => p.intent === 'answer')) mustAnswered++;
    }
    const where = t.first.sit.danger === 'safe' ? 'safe' : 'danger';
    if (where === 'danger') dangerTurns++;
    for (const play of t.plays) if (play.intent) bump(mix[where], play.intent);
    const canAnswer = t.first.options.some((o) => o.roles[0] === 'removal' || o.roles[0] === 'wipe');
    const canAdvance = t.first.options.some((o) => o.roles[0] === 'wincon' || o.roles[0] === 'threat' || o.roles[0] === 'creature');
    if (!canAnswer || !canAdvance) continue;
    const first = t.plays.find((p) => p.intent === 'answer' || p.intent === 'advance');
    choice[where][first ? (first.intent as 'answer' | 'advance') : 'neither']++;
  }
  {
    const summary: string[] = [];
    const stats: Stat[] = [];
    const total = (c: { answer: number; advance: number; neither: number }) => c.answer + c.advance + c.neither;
    const say = (c: { answer: number; advance: number; neither: number }, when: string) => {
      const n = total(c);
      if (n < 2) return;
      if (c.answer > c.advance) summary.push(`${when}, with both removal and a threat of your own to cast, you deal with the table first (${frac(c.answer, n)} turns).`);
      else if (c.advance > c.answer) summary.push(`${when}, with both removal and a threat of your own to cast, you build your own board first (${frac(c.advance, n)} turns).`);
      else summary.push(`${when}, with both removal and a threat of your own to cast, you go either way (${c.answer} answers first, ${c.advance} threats first).`);
    };
    say(choice.danger, 'When the table is dangerous');
    say(choice.safe, 'When things are calm');
    const line = (m: Map<Intent, number>) => {
      const n = [...m.values()].reduce((s, x) => s + x, 0);
      return n ? top(m, 3).map(([i, c]) => `${INTENT_NAMES[i]} ${pct(c, n)}%`).join(', ') : 'nothing recorded yet';
    };
    stats.push({ label: 'Turns spent in a dangerous spot', value: frac(dangerTurns, turns.size), note: 'an opponent could take a third of your life in one attack, you were at 20 or less, one player was well ahead, or a must-answer permanent was out' });
    if (total(choice.danger)) stats.push({ label: 'Removal first, when dangerous', value: frac(choice.danger.answer, total(choice.danger)), note: `own board first ${choice.danger.advance}, neither ${choice.danger.neither}` });
    if (total(choice.safe)) stats.push({ label: 'Removal first, when calm', value: frac(choice.safe.answer, total(choice.safe)), note: `own board first ${choice.safe.advance}, neither ${choice.safe.neither}` });
    if (mustAnswerTurns) stats.push({ label: 'Used removal while a must-answer permanent was out', value: frac(mustAnswered, mustAnswerTurns), note: 'turns you had removal to cast' });
    stats.push({ label: 'Plays when dangerous', value: line(mix.danger) });
    stats.push({ label: 'Plays when calm', value: line(mix.safe) });
    sections.push({ title: 'What you put first', summary, stats });
    if (summary.length) headline.push(summary[0]);
  }

  // ----- Protection and responses ------------------------------------------
  const keyCasts = casts.filter((x) => x.rec.key && x.rec.sit.mine).map((x) => x.rec);
  const backed = keyCasts.filter((r) => r.backup).length;
  let heldKey = 0;
  let heldWithout = 0;
  let protectionTurns = 0;
  for (const t of turns.values()) {
    const castable = t.first.options.filter((o) => o.key);
    if (!castable.length) continue;
    if (t.first.protectionInHand) protectionTurns++;
    if (t.plays.some((p) => p.key)) continue;
    heldKey++;
    if (!t.first.protectionInHand) heldWithout++;
  }
  const chances = actions.map((x) => x.rec).filter((r) => r.stack && r.options.length > 0);
  const responded = chances.filter((r) => r.type === 'cast');
  {
    const summary: string[] = [];
    const stats: Stat[] = [];
    if (keyCasts.length) {
      stats.push({ label: 'Key cards cast with protection ready', value: frac(backed, keyCasts.length), note: 'your commander, win conditions and strongest cards, with a counterspell or protection spell still castable after' });
      if (keyCasts.length >= 3) summary.push(backed / keyCasts.length >= 0.5 ? `You like to have protection ready before committing a key card (${frac(backed, keyCasts.length)}).` : `You commit key cards without waiting for protection (${frac(keyCasts.length - backed, keyCasts.length)} had no backup).`);
    }
    if (heldKey) {
      stats.push({ label: 'Turns you held a key card you could cast', value: String(heldKey), note: `${heldWithout} with no protection in hand` });
      if (heldKey >= 2 && heldKey >= keyCasts.length) summary.push(`You often sit on a key card rather than cast it at the first chance (${plural(heldKey, 'turn')}).`);
    }
    if (chances.length) {
      stats.push({ label: 'Responded to an opposing spell', value: frac(responded.length, chances.length), note: 'when you had something castable' });
      const aimed = chances.filter((r) => r.stack!.atMe);
      if (aimed.length) stats.push({ label: 'Responded when it was aimed at you', value: frac(aimed.filter((r) => r.type === 'cast').length, aimed.length) });
      const what = new Map<Role, number>();
      for (const r of responded) bump(what, r.stack!.roles[0]);
      if (what.size) stats.push({ label: 'What you respond to', value: top(what, 4).map(([r, n]) => `${ROLE_NAMES[r]} ×${n}`).join(', ') });
      if (chances.length >= 4) summary.push(responded.length / chances.length >= 0.5 ? `You respond to opposing spells readily (${frac(responded.length, chances.length)} chances).` : `You save your responses: you let most opposing spells resolve (${frac(chances.length - responded.length, chances.length)}).`);
    }
    sections.push({ title: 'Protection and responses', summary, stats });
    if (summary.length) headline.push(summary[0]);
  }

  // ----- Against the bot ----------------------------------------------------
  const judged = recs.filter((r) => r.k !== 'mulligan' && r.k !== 'turnEnd');
  const decided = judged.length + hands.length;
  const agreeCount = judged.filter((r) => (r as { agree: boolean }).agree).length + hands.filter((h) => h.keep === h.botKeep).length;
  {
    const stats: Stat[] = [];
    const kinds: [string, Rec['k']][] = [['Plays and passes', 'action'], ['Targets', 'target'], ['Attacks', 'attack'], ['Blocks', 'block'], ['Other choices', 'choose']];
    for (const [label, k] of kinds) {
      const of = recs.filter((r) => r.k === k);
      if (of.length) stats.push({ label, value: frac(of.filter((r) => (r as { agree: boolean }).agree).length, of.length) });
    }
    const passed = actions.map((x) => x.rec).filter((r) => r.type === 'pass' && r.bot !== 'pass');
    const wanted = new Map<string, number>();
    for (const r of passed) bump(wanted, r.bot);
    if (wanted.size) stats.push({ label: 'Where the bot would have acted and you passed', value: top(wanted, 5).map(([w, n]) => (n > 1 ? `${w} ×${n}` : w)).join('; ') });
    const summary = recs.length >= 10 ? [`You made the same call as Proliferate's bot ${frac(agreeCount, decided)} times.`] : [];
    sections.push({ title: 'Compared with the bot', summary, stats });
  }

  const botRoleCasts: Partial<Record<Role, number>> = {};
  for (const { rec } of actions) {
    const role = rec.bot.startsWith('cast ') ? rec.options.find((o) => `cast ${o.card}` === rec.bot)?.roles[0] : undefined;
    if (role) botRoleCasts[role] = (botRoleCasts[role] ?? 0) + 1;
  }
  const went = able.filter((a) => a.sent.length > 0);
  const counts: ProfileCounts = {
    kept: kept.length,
    keptMin: kept.length ? Math.min(...kept.map((h) => h.lands)) : 0,
    keptMax: kept.length ? Math.max(...kept.map((h) => h.lands)) : 0,
    pickyLight: shipped.some((h) => h.botKeep && h.lands <= 2),
    pickyHeavy: shipped.some((h) => h.botKeep && h.lands >= 5),
    attackAble: able.length, attackWent: went.length, botWent: able.filter((a) => a.bot.length > 0).length,
    allInShare: went.length ? went.filter((a) => a.sent.reduce((n, x) => n + x.count, 0) === a.able).length / went.length : 0.5,
    blockAble: blocks.length, blocked: blocks.filter((b) => b.blocks > 0).length, botBlocked: blocks.filter((b) => b.botBlocks > 0).length,
    pointed, leader, botLeader: botAim.leader, weakest, botWeakest: botAim.weakest,
    grudgeChances, grudge, botGrudge: botAim.grudge,
    casts: casts.length, roleCasts: Object.fromEntries(roleCounts), botRoleCasts,
    chances: chances.length, responded: responded.length, botResponded: chances.filter((r) => r.bot !== 'pass').length,
    keyCasts: keyCasts.length, backed,
    protectionTurns,
    heldForProtection: heldKey - heldWithout,
    nakedWithProtection: keyCasts.filter((r) => r.protectionInHand && !r.backup).length,
  };
  const roles: Partial<Record<Role, number>> = {};
  for (const [r, n] of roleCounts) roles[r] = n / casts.length;
  const d = choice.danger;
  const s = choice.safe;
  return {
    games: games.length,
    testGames: games.filter((g) => g.testRounds !== null).length,
    decisions: decided,
    headline,
    sections,
    numbers: {
      handsSeen: hands.length,
      handsKept: kept.length,
      keptLands,
      topThreatRate: rate(topPicks, ranked.length),
      leaderRate: rate(leader, pointed),
      grudgeRate: rate(grudge, grudgeChances),
      weakestRate: rate(weakest, pointed),
      attackRate: rate(able.filter((a) => a.sent.length > 0).length, able.length),
      answerFirst: { safe: rate(s.answer, s.answer + s.advance + s.neither), danger: rate(d.answer, d.answer + d.advance + d.neither) },
      backupRate: rate(backed, keyCasts.length),
      heldKey,
      responseRate: rate(responded.length, chances.length),
      botAgreement: rate(agreeCount, decided),
      roles,
      counts,
    },
  };
}

function countBy(names: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const n of names) bump(m, n);
  return [...m.entries()];
}
