// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Markørernes tegning som geometri (16×16 enheder), så både skærm (React) og SVG-eksport kan bruge den.
 * Ens og enkel i Schemawerks stil; ingen figurer er kopieret fra andre programmer.
 */

// --- Markørernes udseende: ens, enkelt og i Schemawerks stil (16×16, samme linjetykkelse) ---

export type Glyph =
  | {
      readonly kind: 'circle';
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
      readonly fill?: string;
      readonly stroke?: string;
      readonly strokeWidth?: number;
    }
  | {
      readonly kind: 'path';
      readonly d: string;
      readonly fill?: string;
      readonly stroke?: string;
      readonly strokeWidth?: number;
    }
  | {
      readonly kind: 'text';
      readonly x: number;
      readonly y: number;
      readonly text: string;
      readonly size: number;
      readonly fill: string;
    };

/** Farver til markørerne. "ink" og "paper" tages fra temaet. */
export const MARKER_COLORS = {
  red: '#d9534f',
  orange: '#f0963c',
  yellow: '#e8b82e',
  green: '#3f9e5b',
  blue: '#3f7fd1',
  purple: '#8a5cc2',
} as const;

const STATUS_COLORS: Record<string, string> = {
  yes: '#3f9e5b',
  no: '#d64545',
  question: '#3f7fd1',
  warning: '#e0a526',
  idea: '#e8b82e',
  info: '#3f7fd1',
};

const FACE_COLORS: Record<string, string> = {
  happy: '#f5d36b',
  neutral: '#c9ccd3',
  sad: '#7fa7d9',
  surprised: '#f0a35e',
  angry: '#e4645c',
};

const C = 8;

function starPath(): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 7.5 : 3.2;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    points.push(
      `${(C + radius * Math.cos(angle)).toFixed(2)},${(C + radius * Math.sin(angle)).toFixed(2)}`,
    );
  }
  return `M${points.join(' L')} Z`;
}

function pieSlice(percent: number): string {
  if (percent >= 100) return `M${C} ${C - 6} A6 6 0 1 1 ${C - 0.01} ${C - 6} Z`;
  const angle = (percent / 100) * 2 * Math.PI - Math.PI / 2;
  const x = C + 6 * Math.cos(angle);
  const y = C + 6 * Math.sin(angle);
  const large = percent > 50 ? 1 : 0;
  return `M${C} ${C} L${C} ${C - 6} A6 6 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

const FACE_MOUTH: Record<string, string> = {
  happy: 'M5 9.5 Q8 12.5 11 9.5',
  neutral: 'M5.5 10.5 H10.5',
  sad: 'M5 11.5 Q8 8.5 11 11.5',
  angry: 'M5 11.5 Q8 9 11 11.5',
};

/** Tegnebeskrivelsen for en markør (id som "priority:3"); tom hvis id'et ikke er kendt. */
export function markerGlyphs(id: string, ink: string, paper: string): Glyph[] {
  const [category = '', value = ''] = id.split(':');
  switch (category) {
    case 'priority':
      return [
        { kind: 'circle', cx: C, cy: C, r: 7.5, fill: ink },
        { kind: 'text', x: C, y: C + 0.5, text: value, size: 10, fill: paper },
      ];
    case 'progress': {
      const percent = Number(value);
      const glyphs: Glyph[] = [
        { kind: 'circle', cx: C, cy: C, r: 6.5, fill: paper, stroke: ink, strokeWidth: 1.5 },
      ];
      if (percent > 0) glyphs.push({ kind: 'path', d: pieSlice(percent), fill: ink });
      return glyphs;
    }
    case 'flag':
      return [
        { kind: 'path', d: 'M4 14.5 V2', stroke: ink, strokeWidth: 1.4 },
        {
          kind: 'path',
          d: 'M4 2.5 H13 L10.5 6 L13 9.5 H4 Z',
          fill: MARKER_COLORS[value as keyof typeof MARKER_COLORS],
        },
      ];
    case 'star':
      return [
        { kind: 'path', d: starPath(), fill: MARKER_COLORS[value as keyof typeof MARKER_COLORS] },
      ];
    case 'face':
      return faceGlyphs(value, ink);
    case 'status':
      return statusGlyphs(value, paper);
    default:
      return [];
  }
}

function faceGlyphs(value: string, ink: string): Glyph[] {
  const eyes: Glyph[] = [
    { kind: 'circle', cx: 5.5, cy: 6.5, r: 0.9, fill: ink },
    { kind: 'circle', cx: 10.5, cy: 6.5, r: 0.9, fill: ink },
  ];
  const mouth: Glyph =
    value === 'surprised'
      ? { kind: 'circle', cx: C, cy: 11, r: 1.3, fill: ink }
      : {
          kind: 'path',
          d: FACE_MOUTH[value] ?? FACE_MOUTH.neutral ?? '',
          stroke: ink,
          strokeWidth: 1.2,
        };
  const brows: Glyph[] =
    value === 'angry'
      ? [
          { kind: 'path', d: 'M3.8 4.6 L7 5.6', stroke: ink, strokeWidth: 1.1 },
          { kind: 'path', d: 'M12.2 4.6 L9 5.6', stroke: ink, strokeWidth: 1.1 },
        ]
      : [];
  return [
    {
      kind: 'circle',
      cx: C,
      cy: C,
      r: 7.5,
      fill: FACE_COLORS[value] ?? '#c9ccd3',
      stroke: ink,
      strokeWidth: 1,
    },
    ...eyes,
    ...brows,
    mouth,
  ];
}

function statusGlyphs(value: string, paper: string): Glyph[] {
  const fill = STATUS_COLORS[value] ?? '#7b8090';
  const base: Glyph = { kind: 'circle', cx: C, cy: C, r: 7.5, fill };
  const symbol: Record<string, Glyph> = {
    yes: { kind: 'path', d: 'M4.5 8.5 L7 11 L11.5 5.5', stroke: paper, strokeWidth: 1.7 },
    no: { kind: 'path', d: 'M5 5 L11 11 M11 5 L5 11', stroke: paper, strokeWidth: 1.7 },
    question: { kind: 'text', x: C, y: C + 0.5, text: '?', size: 11, fill: paper },
    warning: { kind: 'text', x: C, y: C + 0.5, text: '!', size: 11, fill: paper },
    idea: { kind: 'path', d: 'M6 11.5 H10 M6.5 13.5 H9.5', stroke: paper, strokeWidth: 1.4 },
    info: { kind: 'text', x: C, y: C + 0.5, text: 'i', size: 11, fill: paper },
  };
  return [base, symbol[value] ?? { kind: 'text', x: C, y: C, text: '', size: 1, fill: paper }];
}
