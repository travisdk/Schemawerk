// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { SEQ_STYLE, type ParticipantData } from '../layout';
import { DATABASE_RX, DATABASE_RY, sequenceActorPath, sequenceDatabasePath } from '../svg';

/** Hovedet over livslinjen: en kasse, eller en figur over navnet for aktører og databaser. */
export function ParticipantHead({ data, width }: { data: ParticipantData; width: number }) {
  const font = data.kind === 'participant' ? SEQ_STYLE.participantFont : SEQ_STYLE.actorFont;
  const lines = data.lines.map((l, i) => <div key={i}>{l}</div>);
  if (data.kind === 'participant') {
    return (
      <div className="seq-box" style={{ font: cssFont(font), lineHeight: `${SEQ_STYLE.line}px` }}>
        {lines}
      </div>
    );
  }
  const cx = width / 2;
  return (
    <>
      <svg
        className="seq-figure"
        width={width}
        height={SEQ_STYLE.actorFigure + 2}
        aria-hidden="true"
      >
        {data.kind === 'actor' ? (
          <>
            <circle cx={cx} cy={8} r={8} />
            <path d={sequenceActorPath(cx, 0)} />
          </>
        ) : (
          <>
            <path d={sequenceDatabasePath(cx, 0)} />
            <ellipse cx={cx} cy={DATABASE_RY} rx={DATABASE_RX} ry={DATABASE_RY} />
          </>
        )}
      </svg>
      <div
        className="seq-name"
        style={{
          font: cssFont(font),
          lineHeight: `${SEQ_STYLE.line}px`,
          top: SEQ_STYLE.actorFigure + SEQ_STYLE.actorGap,
        }}
      >
        {lines}
      </div>
    </>
  );
}
