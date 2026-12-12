// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { CodeEfSource } from './CodeEfSource';
import { CodeFolderList } from './CodeFolderList';
import type { useCodeFiles } from './useCodeFiles';

/** Mapperne der skal læses, og kilden til EF Core-modellen. */
export function CodeUpdateOptions({ code }: { readonly code: ReturnType<typeof useCodeFiles> }) {
  const { analysis, choice, setChoice, groupCounts } = code;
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
