// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramOverview } from '@schemawerk/core';
import { relationOverview } from '@schemawerk/diagram-common';
import { renderDfdSvg } from './svg';

/** Oversigten: elementer som kasser og strømmene med deres linjeføring. */
export const dfdOverview: DiagramOverview = { edge: relationOverview };

export const dfdDrawings = { renderSvg: renderDfdSvg, overview: dfdOverview };
