// "How you play": each player's profile, built from the decisions recorded on
// the Play tab (rules/tracker.ts, rules/profile.ts), and the decks whose bots
// have been given that player's playstyle (rules/persona.ts).

import { useMemo, useRef, useState } from 'react';
import type { SimDeck } from '../engine/types';
import { describePersona } from '../rules/persona';
import { buildProfile } from '../rules/profile';
import type { GameRecord } from '../rules/tracker';
import { DEFAULT_PLAYER } from '../storage';
import type { People } from './people';

interface Props {
  people: People;
  decks: SimDeck[];
  /** Whose profile is shown. */
  playerId: string;
  onPlayer: (id: string) => void;
  /** The game just played, shown on its own first. */
  current?: GameRecord;
}

type Scope = 'current' | 'tests' | 'all' | `deck:${string}`;

export function ProfileView({ people, decks, playerId, onPlayer, current }: Props) {
  const [scope, setScope] = useState<Scope>(current ? 'current' : 'all');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const player = people.players.find((p) => p.id === playerId) ?? people.players[0] ?? DEFAULT_PLAYER;
  const games = useMemo(() => people.gamesOf(player.id), [people, player.id]);
  const mine = current && (current.player ?? DEFAULT_PLAYER.id) === player.id ? current : undefined;
  const deckNames = useMemo(() => [...new Set(games.map((g) => g.deck))].sort(), [games]);
  const chosen = useMemo(() => {
    if (scope === 'current') return mine ? [mine] : games;
    if (scope === 'tests') return games.filter((g) => g.testRounds !== null);
    if (scope === 'all') return games;
    return games.filter((g) => g.deck === scope.slice(5));
  }, [scope, games, mine]);
  const profile = useMemo(() => buildProfile(chosen), [chosen]);
  const persona = useMemo(() => describePersona(people.personaOf(player.id)), [people, player.id]);
  const given = decks.filter((d) => people.pilots[d.id] === player.id);

  const exportPlayer = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(people.exportPlayer(player.id))], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `proliferate-player-${player.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'profile'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importPlayer = async (file: File | undefined) => {
    if (!file) return;
    const result = people.importPlayer(await file.text());
    if (typeof result === 'string') setMessage(result);
    else {
      setMessage(`Added ${result.name}'s games.`);
      setScope('all');
      onPlayer(result.id);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="player-profile">
      <div className="panel-head">
        <h2>How {player.id === DEFAULT_PLAYER.id && player.name === DEFAULT_PLAYER.name ? 'you play' : `${player.name} plays`}</h2>
        <div className="control-row">
          <select value={player.id} onChange={(e) => { onPlayer(e.target.value); setScope('all'); setMessage(''); }} aria-label="Player">
            {people.players.map((p) => <option key={p.id} value={p.id}>{p.name} ({people.gamesOf(p.id).length})</option>)}
          </select>
          <select value={scope === 'current' && !mine ? 'all' : scope} onChange={(e) => setScope(e.target.value as Scope)} aria-label="Which games">
            {mine && <option value="current">This game</option>}
            <option value="all">All recorded games ({games.length})</option>
            <option value="tests">Test games only ({games.filter((g) => g.testRounds !== null).length})</option>
            {deckNames.map((n) => <option key={n} value={`deck:${n}`}>With {n}</option>)}
          </select>
          <button onClick={exportPlayer} disabled={!games.length} title="Save this player's recorded games as a file, to bring to another computer">Export</button>
          <button onClick={() => fileRef.current?.click()} title="Add a player from a file exported on another computer">Import</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importPlayer(e.target.files?.[0])} />
          <button onClick={() => confirm(`Clear every game recorded for ${player.name}?`) && people.clearGames(player.id)} disabled={!games.length}>Clear</button>
          {player.id !== DEFAULT_PLAYER.id && (
            <button className="danger" onClick={() => { if (confirm(`Remove ${player.name}, their recorded games, and their playstyle from every deck?`)) { people.removePlayer(player.id); onPlayer(DEFAULT_PLAYER.id); } }}>Remove player</button>
          )}
        </div>
      </div>
      {message && <p className="muted small">{message}</p>}
      {!profile.decisions ? (
        <p className="muted">Nothing recorded for {player.name} yet. Choose them under &ldquo;Who is playing&rdquo;, play a test game, and their decisions show up here.</p>
      ) : (
        <>
          <p className="muted small">
            From {profile.decisions} decisions in {profile.games} game{profile.games === 1 ? '' : 's'}
            {profile.testGames ? ` (${profile.testGames} test game${profile.testGames === 1 ? '' : 's'})` : ''}. A few games give a rough sketch; the picture sharpens as more are recorded.
          </p>
          {profile.headline.length > 0 && (
            <ul className="profile-headline">
              {profile.headline.map((line) => <li key={line}>{line}</li>)}
            </ul>
          )}
          <div className="profile-sections">
            {profile.sections.filter((s) => s.stats.length > 0).map((s) => (
              <section key={s.title} className="profile-section">
                <h3>{s.title}</h3>
                {s.summary.map((line) => <p key={line}>{line}</p>)}
                <table className="decision-table">
                  <tbody>
                    {s.stats.map((st) => (
                      <tr key={st.label}>
                        <th scope="row">{st.label}</th>
                        <td>
                          {st.value}
                          {st.note && <span className="muted small"> · {st.note}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
        </>
      )}

      <section className="profile-section pilot-section">
        <h3>Decks that play like {player.name}</h3>
        <p className="muted small">
          The bot playing a ticked deck uses {player.name}&apos;s playstyle, on the Play tab and in simulations. It is worked out from all of their recorded
          games and keeps up as more are played. Results simulated before and after a change of playstyle are counted together, so reset a deck&apos;s results
          if you want them apart.
        </p>
        {persona.length ? (
          <ul className="persona-lines">
            {persona.map((line) => <li key={line}>{line}</li>)}
          </ul>
        ) : (
          <p className="muted small">There isn&apos;t enough recorded yet to tell {player.name} from the plain bot: a deck given this playstyle now plays as usual until more games are in.</p>
        )}
        <div className="pilot-decks">
          {decks.map((d) => {
            const other = people.pilots[d.id] && people.pilots[d.id] !== player.id ? people.players.find((p) => p.id === people.pilots[d.id]) : undefined;
            return (
              <label key={d.id} className="pilot-deck">
                <input type="checkbox" checked={people.pilots[d.id] === player.id} onChange={(e) => people.setPilot(d.id, e.target.checked ? player.id : null)} />
                <span>{d.name}{other && <span className="muted small"> · now plays like {other.name}</span>}</span>
              </label>
            );
          })}
        </div>
        {given.length > 0 && <p className="muted small">{given.length} deck{given.length === 1 ? '' : 's'} given this playstyle.</p>}
      </section>
    </div>
  );
}
