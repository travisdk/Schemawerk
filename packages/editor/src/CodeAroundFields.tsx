// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import type { CodeFilter } from '@schemawerk/core';
import { t } from './messages';

const namesOf = (text: string) =>
  text
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

/** «Kun typer tæt på …»: startklasser og antal relationsled. */
export function CodeAroundFields({
  filter,
  types,
  onChange,
}: {
  readonly filter: CodeFilter;
  readonly types: readonly string[];
  onChange(filter: CodeFilter): void;
}) {
  const [text, setText] = useState(filter.around?.types.join(', ') ?? '');
  const [depth, setDepth] = useState(filter.around?.depth ?? 1);
  const update = (nextText: string, nextDepth: number) => {
    setText(nextText);
    setDepth(nextDepth);
    const { around: _old, ...rest } = filter;
    const names = namesOf(nextText);
    onChange(names.length > 0 ? { ...rest, around: { types: names, depth: nextDepth } } : rest);
  };
  return (
    <fieldset className="dmx-code-fieldset">
      <legend>{t('code.around')}</legend>
      <label>
        {t('code.aroundTypes')}
        <input
          type="text"
          list="dmx-code-types"
          value={text}
          onChange={(e) => update(e.target.value, depth)}
        />
      </label>
      <label>
        {t('code.aroundDepth')}
        <input
          type="number"
          min={0}
          max={10}
          value={depth}
          onChange={(e) => update(text, Math.max(0, Number(e.target.value) || 0))}
        />
      </label>
      <datalist id="dmx-code-types">
        {[...new Set(types)].sort().map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </fieldset>
  );
}
