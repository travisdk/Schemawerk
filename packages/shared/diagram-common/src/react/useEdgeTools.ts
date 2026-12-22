// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { RelationGeometry } from '../relations';
import { pickToolbarSpot, toolbarCandidates, type ToolbarAnchor } from '../toolbar-anchor';
import { toolbarObstacles } from './toolbar-obstacles';

/** Sætter elementets kant i ankerpunktet, så det strækker sig væk fra linjen. */
const beside = ({ point, away }: ToolbarAnchor): CSSProperties => ({
  transform: `translate(${(away.x - 1) * 50}%, ${(away.y - 1) * 50}%) translate(${point.x}px, ${point.y}px)`,
});

/**
 * Pladsen til relationens lille værktøjslinje: den nærmeste, der ikke dækker elementer, prikker, kanter
 * eller tekster (også en nabolinjes). Måles, når linjen vises, før den tegnes.
 */
export function useToolbarSpot(
  g: RelationGeometry,
  active: boolean,
): { ref: RefObject<HTMLDivElement | null>; style: CSSProperties } {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const candidates = toolbarCandidates(g.linePath, g.midPoint, g.labelPoint);
  const key = JSON.stringify([g.linePath, g.midPoint, g.labelPoint]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const size = { width: el.offsetWidth, height: el.offsetHeight };
    setIndex(pickToolbarSpot(candidates, size, toolbarObstacles(el)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kandidaterne følger af `key`
  }, [active, key]);
  return {
    ref,
    style: beside(
      candidates[index] ?? candidates[0] ?? { point: g.midPoint, away: { x: 0, y: -1 } },
    ),
  };
}

const HIDE_DELAY = 300;

/** Om musen er over relationen eller dens værktøjslinje; skjules lidt efter, så musen kan nå over til linjen. */
export function useEdgeHover() {
  const [hovered, setHovered] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );
  const enter = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = null;
    setHovered(true);
  };
  const leave = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHovered(false), HIDE_DELAY);
  };
  return { hovered, setHovered, hover: { onMouseEnter: enter, onMouseLeave: leave } };
}
