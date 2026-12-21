// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EdgeLabelRenderer } from '@xyflow/react';
import type { Point } from '@schemawerk/core';
import { t } from '../messages';

/** Tekstfeltet for en linjes tekst: Enter gemmer, Escape fortryder. */
export function LabelForm(props: {
  text: string;
  at: Point;
  onCommit(text: string): void;
  onCancel(): void;
}) {
  const [value, setValue] = useState(props.text);
  const done = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) props.onCommit(value);
    else props.onCancel();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  };
  return (
    <EdgeLabelRenderer>
      <div
        className="ff-label-form nodrag nopan"
        style={{ transform: `translate(-50%, -50%) translate(${props.at.x}px, ${props.at.y}px)` }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <input
          ref={input}
          aria-label={t('line.label')}
          value={value}
          size={Math.max(10, value.length + 2)}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => finish(true)}
        />
      </div>
    </EdgeLabelRenderer>
  );
}
