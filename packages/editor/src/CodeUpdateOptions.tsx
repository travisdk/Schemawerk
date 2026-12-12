// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { CodeEfSource } from './CodeEfSource';
import { CodeFolderList } from './CodeFolderList';
import type { useCodeFiles } from './useCodeFiles';

/**
 * ER: mapperne der skal læses, og kilden til EF Core-modellen. Klassediagrammer har ingen valg her;
 * de bruger dem fra importen.
 */
export function CodeUpdateOptions({
  code,
  target,
}: {
  readonly code: ReturnType<typeof useCodeFiles>;
  readonly target: 'class' | 'er';
}) {
  const { analysis, choice, setChoice, groupCounts } = code;
  if (target !== 'er') return null;
  return (
    <div className="dmx-code-options">
      <CodeFolderList choice={choice} groupCounts={groupCounts} onChange={setChoice} />
      {analysis?.hasModelSnapshot && (
        <CodeEfSource
          value={choice.efSource}
          onChange={(efSource) => setChoice({ ...choice, efSource })}
        />
      )}
    </div>
  );
}
