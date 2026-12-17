// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo } from 'react';
import type { DiagramExample } from '@schemawerk/core';
import { examplePreview } from './example-preview';
import './welcome-examples.css';
import type { EditorDiagramType } from './types';
import { t } from './messages';

export interface WelcomeExamplesProps {
  readonly types: readonly EditorDiagramType[];
  readonly examples: readonly DiagramExample[];
  onOpen(exampleId: string): void;
}

/** Velkomstskærmens eksempler, grupperet efter diagramtype, med navn, beskrivelse og billede. */
export function WelcomeExamples({ types, examples, onOpen }: WelcomeExamplesProps) {
  const groups = useMemo(
    () =>
      types
        .map((type) => ({
          type,
          items: examples
            .filter((e) => e.diagramType === type.id)
            .map((example) => ({ example, image: examplePreview(type, example) })),
        }))
        .filter((group) => group.items.length > 0),
    [types, examples],
  );
  if (groups.length === 0) return null;
  return (
    <section className="dmx-welcome-examples" aria-label={t('welcome.examples')}>
      <h2 className="dmx-welcome-section">{t('welcome.examples')}</h2>
      {groups.map(({ type, items }) => (
        <div
          key={type.id}
          className="dmx-examples-group"
          role="group"
          aria-label={type.displayName}
        >
          <h3 className="dmx-examples-type">{type.displayName}</h3>
          <div className="dmx-examples-grid">
            {items.map(({ example, image }) => (
              <button
                key={example.id}
                type="button"
                className="dmx-example-card"
                aria-label={example.title()}
                title={example.description()}
                data-example={example.id}
                onClick={() => onOpen(example.id)}
              >
                <span className="dmx-example-preview" aria-hidden="true">
                  {image && <img src={image} alt="" loading="lazy" />}
                </span>
                <span className="dmx-example-title" aria-hidden="true">
                  {example.title()}
                </span>
                <span className="dmx-example-description" aria-hidden="true">
                  {example.description()}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
