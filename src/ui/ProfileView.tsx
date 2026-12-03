// "How you play": the profile built from the decisions recorded on the Play
// tab (rules/tracker.ts, rules/profile.ts).

import { useMemo, useState } from 'react';
import { buildProfile } from '../rules/profile';
import type { GameRecord } from '../rules/tracker';

interface Props {
  /** Every saved game, newest last. */
  games: GameRecord[];
  /** The game just played, shown on its own first. */
  current?: GameRecord;
  onClear?: () => void;
}

type Scope = 'current' | 'tests' | 'all' | `deck:${string}`;

export function ProfileView({ games, current, onClear }: Props) {
  const [scope, setScope] = useState<Scope>(current ? 'current' : 'all');
  const deckNames = useMemo(() => [...new Set(games.map((g) => g.deck))].sort(), [games]);
  const chosen = useMemo(() => {
    if (scope === 'current') return current ? [current] : [];
    if (scope === 'tests') return games.filter((g) => g.testRounds !== null);
    if (scope === 'all') return games;
    return games.filter((g) => g.deck === scope.slice(5));
  }, [scope, games, current]);
  const profile = useMemo(() => buildProfile(chosen), [chosen]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ profile, games: chosen }, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'proliferate-decisions.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="player-profile">
      <div className="panel-head">
        <h2>How you play</h2>
        <div className="control-row">
          <select value={scope} onChange={(e) => setScope(e.target.value as Scope)} aria-label="Which games">
            {current && <option value="current">This game</option>}
            <option value="all">All recorded games ({games.length})</option>
            <option value="tests">Test games only ({games.filter((g) => g.testRounds !== null).length})</option>
            {deckNames.map((n) => <option key={n} value={`deck:${n}`}>With {n}</option>)}
          </select>
          <button onClick={download} disabled={!chosen.length} title="Every recorded decision and the table it was made at, as a file">Download decisions</button>
          {onClear && <button onClick={onClear} disabled={!games.length}>Clear</button>}
        </div>
      </div>
      {!profile.decisions ? (
        <p className="muted">Nothing recorded yet. Play a test game and your decisions show up here.</p>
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
    </div>
  );
}
