// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { t } from './messages';
import { incomingOf, isShape, outgoingOf, roleOf, shapeOf } from './model';

/**
 * Let validering: advarsler, ikke fejl, så et halvfærdigt diagram stadig kan åbnes og redigeres. En start
 * har ingen indgående pile, en slut ingen udgående, og en beslutning bør have mindst to udgående pile.
 */
export function validateFlowchart(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  doc.nodes.forEach((node, index) => {
    if (!isShape(node)) return;
    const path = `nodes[${index}]`;
    const role = roleOf(node);
    if (role === 'start' && incomingOf(doc, node.id).length > 0)
      issues.push({ path, message: t('issue.startIncoming'), severity: 'warning' });
    if (role === 'end' && outgoingOf(doc, node.id).length > 0)
      issues.push({ path, message: t('issue.endOutgoing'), severity: 'warning' });
    if (shapeOf(node) === 'decision' && outgoingOf(doc, node.id).length < 2)
      issues.push({ path, message: t('issue.decisionOutgoing'), severity: 'warning' });
  });
  return issues;
}
