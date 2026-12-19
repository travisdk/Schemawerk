// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import type { CodeImportService, DiagramDocument } from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import { useCodeFiles } from './useCodeFiles';
import { useCodeOutline } from './useCodeOutline';
import type { PlatformServices } from './platform';

/**
 * Valgene i opdateringsdialogen: diagrammets egne forudfyldt (klassediagrammets udvælgelse, eller
 * ER-diagrammets kilde), og nulstilling til dem fra den første import.
 */
export function useUpdateChoices(
  service: CodeImportService,
  platform: PlatformServices,
  doc: DiagramDocument,
  target: 'class' | 'er',
) {
  const efSource = service.efSourceOf(doc);
  const saved = target === 'class' ? service.classChoicesOf(doc) : null;
  const preset = (choices: NonNullable<typeof saved>['current']): Partial<CodeChoice> => ({
    ...choices,
    languages: new Set(choices.languages),
  });
  const code = useCodeFiles(service, platform, {
    target,
    ...(efSource ? { efSource } : {}),
    ...(saved ? preset(saved.current) : {}),
    // Et klassediagram uden mærker er lavet, da domænemodellen var standard, og beholder den.
    ...(!saved && target === 'class' ? { filter: { focus: 'domain' as const } } : {}),
  });
  const { outline, error } = useCodeOutline(service, code.chosen, code.choice);
  const [resetKey, setResetKey] = useState(0);
  const reset = () => {
    const imported = saved?.imported ?? {
      languages: [...code.choice.languages],
      includePrivate: false,
      foldInherited: false,
      hideBases: false,
      idReferences: 'association' as const,
      hideForeignKeys: true,
      filter: { focus: 'domain' as const },
    };
    code.setChoice({ ...code.choice, ...preset(imported) });
    setResetKey((n) => n + 1);
  };
  return { code, outline, outlineError: error, resetKey, reset };
}
