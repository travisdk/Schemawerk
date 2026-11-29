// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@diagrammix/core';
import { isFiniteNumber } from '@diagrammix/uml-common';
import { CHOICE_NODE, FINAL_NODE, INITIAL_NODE, STATE_NODE, TRANSITION } from './constants';

export function validateStateDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const typeOf = new Map(doc.nodes.map((n) => [n.id, n.type]));
  const parentOf = new Map(doc.nodes.map((n) => [n.id, n.data.parent]));
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (![STATE_NODE, INITIAL_NODE, FINAL_NODE, CHOICE_NODE].includes(node.type)) {
      issues.push({ path: `${path}.type`, message: `Ukendt elementtype "${node.type}"` });
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y)) {
      issues.push({ path: `${path}.data`, message: 'Mangler gyldig position (x, y)' });
    }
    const activities = node.data.activities;
    if (
      activities !== undefined &&
      !(Array.isArray(activities) && activities.every((a) => typeof a === 'string'))
    ) {
      issues.push({ path: `${path}.data.activities`, message: 'Skal være en liste af tekster' });
    }
    const parent = node.data.parent;
    if (parent !== undefined) {
      if (typeof parent !== 'string' || typeOf.get(parent) !== STATE_NODE) {
        issues.push({ path: `${path}.data.parent`, message: 'Skal være id på en tilstand' });
      } else {
        // Ingen ringe: følg forældrene op og se om vi kommer tilbage hertil.
        const seen = new Set<string>([node.id]);
        let p: unknown = parent;
        while (typeof p === 'string') {
          if (seen.has(p)) {
            issues.push({
              path: `${path}.data.parent`,
              message: 'Tilstande kan ikke ligge i ring',
            });
            break;
          }
          seen.add(p);
          p = parentOf.get(p);
        }
      }
    }
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (edge.type !== TRANSITION) {
      issues.push({ path: `${path}.type`, message: `Ukendt kanttype "${edge.type}"` });
    }
    if (typeOf.get(edge.target) === INITIAL_NODE) {
      issues.push({ path, message: 'Et startpunkt kan ikke have indgående transitioner' });
    }
    if (typeOf.get(edge.source) === FINAL_NODE) {
      issues.push({ path, message: 'Et slutpunkt kan ikke have udgående transitioner' });
    }
    if (edge.source === edge.target && typeOf.get(edge.source) !== STATE_NODE) {
      issues.push({ path, message: 'Kun tilstande kan have en transition til sig selv' });
    }
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `${path}.data.label`, message: 'Skal være en tekst' });
    }
  });
  return issues;
}
