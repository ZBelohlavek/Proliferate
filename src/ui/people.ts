// The people who play on the Play tab: their names, the decisions recorded
// for each of them, and which decks' bots have been given whose playstyle.

import { useCallback, useMemo, useState } from 'react';
import type { SimDeck } from '../engine/types';
import { personaFrom, type Persona } from '../rules/persona';
import { buildProfile } from '../rules/profile';
import type { GameRecord } from '../rules/tracker';
import { DEFAULT_PLAYER, loadDecisionGames, loadPilots, loadPlayers, MAX_DECISION_GAMES, saveDecisionGames, savePilots, savePlayers, type Player } from '../storage';

/** A player's games in a file, to carry to another computer. */
export interface PlayerFile {
  kind: 'proliferate-player';
  version: 1;
  player: Player;
  games: GameRecord[];
}

export interface People {
  players: Player[];
  /** Every recorded game of every player, oldest first. */
  games: GameRecord[];
  /** Deck id to the id of the player whose playstyle its bot uses. */
  pilots: Record<string, string>;
  gamesOf(playerId: string): GameRecord[];
  /** The playstyle learned from a player's games. */
  personaOf(playerId: string): Persona;
  addPlayer(name: string): Player;
  removePlayer(playerId: string): void;
  saveGame(game: GameRecord): void;
  clearGames(playerId: string): void;
  exportPlayer(playerId: string): PlayerFile;
  /** Add a player from a file, or add the file's games to the player it came from. Returns the player, or a message saying why not. */
  importPlayer(text: string): Player | string;
  setPilot(deckId: string, playerId: string | null): void;
}

const ownerOf = (g: GameRecord) => g.player ?? DEFAULT_PLAYER.id;

/** Keep each player's newest games. */
function trim(games: GameRecord[]): GameRecord[] {
  const seen = new Map<string, number>();
  const out: GameRecord[] = [];
  for (let i = games.length - 1; i >= 0; i--) {
    const n = (seen.get(ownerOf(games[i])) ?? 0) + 1;
    seen.set(ownerOf(games[i]), n);
    if (n <= MAX_DECISION_GAMES) out.unshift(games[i]);
  }
  return out;
}

export function usePeople(): People {
  const [players, setPlayersState] = useState<Player[]>(loadPlayers);
  const [games, setGamesState] = useState<GameRecord[]>(loadDecisionGames);
  const [pilots, setPilotsState] = useState<Record<string, string>>(loadPilots);

  const setPlayers = useCallback((next: Player[]) => {
    savePlayers(next);
    setPlayersState(next);
  }, []);
  const setGames = useCallback((update: (games: GameRecord[]) => GameRecord[]) => {
    setGamesState((old) => {
      const next = trim(update(old));
      saveDecisionGames(next);
      return next;
    });
  }, []);
  const setPilots = useCallback((update: (pilots: Record<string, string>) => Record<string, string>) => {
    setPilotsState((old) => {
      const next = update(old);
      savePilots(next);
      return next;
    });
  }, []);

  const personas = useMemo(() => {
    const byPlayer = new Map<string, Persona>();
    for (const id of new Set(Object.values(pilots))) byPlayer.set(id, personaFrom(buildProfile(games.filter((g) => ownerOf(g) === id)).numbers));
    return byPlayer;
  }, [games, pilots]);

  return useMemo<People>(() => ({
    players,
    games,
    pilots,
    gamesOf: (playerId) => games.filter((g) => ownerOf(g) === playerId),
    personaOf: (playerId) => personas.get(playerId) ?? personaFrom(buildProfile(games.filter((g) => ownerOf(g) === playerId)).numbers),
    addPlayer(name) {
      const player = { id: `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, name: name.trim().slice(0, 40) || 'Player' };
      setPlayers([...players, player]);
      return player;
    },
    removePlayer(playerId) {
      if (playerId === DEFAULT_PLAYER.id) return;
      setPlayers(players.filter((p) => p.id !== playerId));
      setGames((old) => old.filter((g) => ownerOf(g) !== playerId));
      setPilots((old) => Object.fromEntries(Object.entries(old).filter(([, id]) => id !== playerId)));
    },
    saveGame(game) {
      setGames((old) => [...old.filter((g) => g.id !== game.id), game]);
    },
    clearGames(playerId) {
      setGames((old) => old.filter((g) => ownerOf(g) !== playerId));
    },
    exportPlayer(playerId) {
      const player = players.find((p) => p.id === playerId) ?? DEFAULT_PLAYER;
      return { kind: 'proliferate-player', version: 1, player, games: games.filter((g) => ownerOf(g) === playerId) };
    },
    importPlayer(text) {
      let file: PlayerFile;
      try {
        file = JSON.parse(text) as PlayerFile;
      } catch {
        return 'That file is not a player profile saved from Proliferate.';
      }
      if (file?.kind !== 'proliferate-player' || typeof file.player?.name !== 'string' || !Array.isArray(file.games)) return 'That file is not a player profile saved from Proliferate.';
      const good = file.games.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.records));
      // "Me" on another computer is a different person from "Me" here: bring them in under their own entry.
      const sameId = typeof file.player.id === 'string' && file.player.id !== DEFAULT_PLAYER.id ? players.find((p) => p.id === file.player.id) : undefined;
      const name = file.player.name.trim().slice(0, 40) || 'Player';
      const player = sameId ?? { id: file.player.id && file.player.id !== DEFAULT_PLAYER.id ? file.player.id : `p-${Date.now().toString(36)}-in`, name };
      if (!sameId) setPlayers([...players, player]);
      setGames((old) => {
        const ids = new Set(good.map((g) => g.id));
        return [...old.filter((g) => !ids.has(g.id)), ...good.map((g) => ({ ...g, player: player.id }))].sort((a, b) => a.at - b.at);
      });
      return player;
    },
    setPilot(deckId, playerId) {
      setPilots((old) => {
        const next = { ...old };
        if (playerId) next[deckId] = playerId;
        else delete next[deckId];
        return next;
      });
    },
  }), [players, games, pilots, personas, setPlayers, setGames, setPilots]);
}

/** The decks as the bots should play them: each one given to a player carries that player's playstyle. */
export function withPilots(decks: SimDeck[], people: People): SimDeck[] {
  return decks.map((d) => {
    const player = people.players.find((p) => p.id === people.pilots[d.id]);
    return player ? { ...d, pilot: { playerId: player.id, name: player.name, persona: people.personaOf(player.id) } } : d;
  });
}
