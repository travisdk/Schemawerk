// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramOverview } from '@schemawerk/core';
import { relationOverview } from '@schemawerk/diagram-common';
import { renderErSvg } from './svg';

/** Oversigten: entiteter som kasser og relationerne med deres linjeføring. */
export const erOverview: DiagramOverview = { edge: relationOverview };

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const erDrawings = { renderSvg: renderErSvg, overview: erOverview };
