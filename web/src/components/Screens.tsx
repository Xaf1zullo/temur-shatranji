import React from 'react';
import { createInitialGameState } from '@temur/engine';
import type { Piece, PieceType } from '@temur/engine';
import { uz } from '../i18n';
import { BoardView } from './BoardView';
import { PieceIcon } from './PieceIcon';

export interface UserProfile {
  id: string;
  username: string | null;
  firstName: string;
  lastName: string | null;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface GameHistoryItem {
  id: string;
  whiteId: string | null;
  blackId: string | null;
  timeControl: string;
  status: string;
  winnerColor: string | null;
  createdAt: number;
}

const PIECE_ORDER: PieceType[] = ['K', 'R', 'N', 'Z', 'T', 'C', 'E', 'D', 'V', 'G', 'P', 'PR', 'AK'];

interface RuleSection {
  title: string;
  items: string[];
  ordered?: boolean;
}

const RULE_SOURCES = [
  ['Wikipedia: Great chess', 'https://en.wikipedia.org/wiki/Great_chess'],
  ['Wikibooks: Tamerlane Chess', 'https://en.wikibooks.org/wiki/Chess_Variants/Tamerlane_Chess'],
  ['ChessBase: Tamerlane chess revived', 'https://en.chessbase.com/post/tamerlane-chess-revived'],
] as const;

const startState = createInitialGameState();
const noop = () => {};

const RuleBlock: React.FC<{ section: RuleSection }> = ({ section }) => {
  const List = section.ordered ? 'ol' : 'ul';
  return (
    <section className="rule-block">
      <h3 className="sub-title">{section.title}</h3>
      <List className="rules-list">
        {section.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </List>
    </section>
  );
};

export const RulesScreen: React.FC<{
  onInspectPiece: (p: Piece) => void;
  onOpenLesson: () => void;
}> = ({ onInspectPiece, onOpenLesson }) => {
  const sections: RuleSection[] = uz.rules.sections;
  // The goal and the board come first, then the pieces, then everything that builds on them
  const [goal, board, ...rest] = sections;

  return (
    <div className="screen-pad">
      <h2 className="section-title">{uz.rules.title}</h2>
      <p className="lead">{uz.rules.intro}</p>
      <div>
        <button type="button" className="btn btn-primary" onClick={onOpenLesson}>
          {uz.lesson.again}
        </button>
      </div>

      <RuleBlock section={goal!} />
      <RuleBlock section={board!} />

      <figure className="rules-board">
        <BoardView
          state={startState}
          legalMoves={[]}
          flipped={false}
          showCoords
          interactive={false}
          playerColor={null}
          lastMove={null}
          onMove={noop}
          onInspectPiece={onInspectPiece}
        />
        <figcaption>{uz.rules.setupCaption}</figcaption>
      </figure>

      <section className="rule-block">
        <h3 className="sub-title">{uz.rules.piecesSection}</h3>
        <p className="lead">{uz.rules.piecesHint}</p>
        <div className="pieces-catalog">
          {PIECE_ORDER.map((type) => (
            <button
              key={type}
              type="button"
              className="piece-catalog-item"
              onClick={() => onInspectPiece({ id: `guide_${type}`, color: 'w', type })}
            >
              <PieceIcon type={type} color="w" size={64} />
              <div className="piece-catalog-text">
                <strong>{uz.pieces[type].name}</strong>
                <span>{uz.pieces[type].desc}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {rest.map((section) => (
        <RuleBlock key={section.title} section={section} />
      ))}

      <section className="rule-block">
        <h3 className="sub-title">{uz.rules.sourcesTitle}</h3>
        <p className="lead">{uz.rules.sourcesText}</p>
        <ul className="rules-list">
          {RULE_SOURCES.map(([label, href]) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export const LeaderboardScreen: React.FC<{ entries: UserProfile[]; loading: boolean }> = ({
  entries,
  loading,
}) => (
  <div className="screen-pad">
    <h2 className="section-title">{uz.leaderboard.title}</h2>
    {loading ? (
      <p className="lead">{uz.app.loading}</p>
    ) : entries.length === 0 ? (
      <p className="lead">{uz.leaderboard.empty}</p>
    ) : (
      <div className="panel rows">
        {entries.map((u, idx) => (
          <div key={u.id} className="leader-row">
            <span className="leader-rank">{idx + 1}</span>
            <span className="leader-name">
              {u.firstName}
              {u.username && <span className="muted">@{u.username}</span>}
            </span>
            <span className="leader-elo">{u.elo}</span>
          </div>
        ))}
      </div>
    )}
  </div>
);

export const ProfileScreen: React.FC<{
  user: UserProfile | null;
  games: GameHistoryItem[];
}> = ({ user, games }) => (
  <div className="screen-pad">
    <h2 className="section-title">{uz.profile.title}</h2>
    {user ? (
      <>
        <div className="profile-hero">
          <div className="avatar-circle">{user.firstName[0]?.toUpperCase() ?? 'T'}</div>
          <div>
            <h3>{user.firstName}</h3>
            {user.username && <span className="muted">@{user.username}</span>}
          </div>
          <div className="profile-elo">
            <strong>{user.elo}</strong>
            <span className="muted">{uz.profile.elo}</span>
          </div>
        </div>

        <div className="panel stats-grid">
          <div className="stat-box">
            <strong>{user.wins}</strong>
            <span>{uz.profile.wins}</span>
          </div>
          <div className="stat-box">
            <strong>{user.draws}</strong>
            <span>{uz.profile.draws}</span>
          </div>
          <div className="stat-box">
            <strong>{user.losses}</strong>
            <span>{uz.profile.losses}</span>
          </div>
        </div>

        <h3 className="sub-title">{uz.profile.recentGames}</h3>
        {games.length === 0 ? (
          <p className="lead">{uz.profile.noGames}</p>
        ) : (
          <div className="panel rows">
            {games.map((g) => (
              <div key={g.id} className="history-row">
                <span>{g.timeControl}</span>
                <span>{uz.game.status[g.status as keyof typeof uz.game.status] ?? uz.profile.unfinished}</span>
                <span>{g.winnerColor === 'w' ? uz.game.white : g.winnerColor === 'b' ? uz.game.black : '½–½'}</span>
              </div>
            ))}
          </div>
        )}
      </>
    ) : (
      <p className="lead">{uz.app.loading}</p>
    )}
  </div>
);

export interface AppSettings {
  sound: boolean;
  haptics: boolean;
  showCoords: boolean;
  /** Lines under the board that explain the selected piece and unusual moves */
  tips: boolean;
}

export const SettingsScreen: React.FC<{
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
}> = ({ settings, onChange }) => (
  <div className="screen-pad">
    <h2 className="section-title">{uz.settings.title}</h2>
    <div className="panel rows">
      <label className="setting-row">
        <span>{uz.settings.sound}</span>
        <input
          type="checkbox"
          checked={settings.sound}
          onChange={(e) => onChange({ ...settings, sound: e.target.checked })}
        />
      </label>
      <label className="setting-row">
        <span>{uz.settings.haptics}</span>
        <input
          type="checkbox"
          checked={settings.haptics}
          onChange={(e) => onChange({ ...settings, haptics: e.target.checked })}
        />
      </label>
      <label className="setting-row">
        <span>{uz.settings.showCoords}</span>
        <input
          type="checkbox"
          checked={settings.showCoords}
          onChange={(e) => onChange({ ...settings, showCoords: e.target.checked })}
        />
      </label>
      <label className="setting-row">
        <span>{uz.settings.tips}</span>
        <input
          type="checkbox"
          checked={settings.tips}
          onChange={(e) => onChange({ ...settings, tips: e.target.checked })}
        />
      </label>
      <div className="setting-row">
        <span>{uz.settings.language}</span>
        <span className="muted">{uz.settings.uzbekLatin}</span>
      </div>
    </div>
  </div>
);
