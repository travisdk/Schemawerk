// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { IconCategory } from './icon-categories';

/** Ordene i Lucide-navnene der hører til hver kategori (en ren datatabel; se icon-categories.ts). */
/** Ordlisten skrives som tekst pr. kategori (ét ord pr. mellemrum), så tabellen forbliver kort. */
const words = (list: string): readonly string[] => list.split(' ');

export const CATEGORY_WORDS: Readonly<Record<Exclude<IconCategory, 'other'>, readonly string[]>> = {
  arrows: words(
    'arrow arrows chevron chevrons corner move refresh rotate repeat undo redo shuffle split merge',
  ),
  people: words(
    'user users person people baby accessibility contact hand smile frown meh angry laugh heart family',
  ),
  communication: words(
    'mail message messages phone send bell megaphone inbox reply share rss at chat speech',
  ),
  files: words(
    'file files folder folders book books clipboard archive notebook list table database save copy scroll library newspaper',
  ),
  media: words(
    'image images camera video music play pause film mic headphones speaker volume aperture disc podcast clapperboard',
  ),
  devices: words(
    'monitor laptop smartphone tablet server cpu cable keyboard mouse printer tv watch battery plug wifi bluetooth usb hard router webcam gamepad',
  ),
  nature: words(
    'tree trees flower flowers leaf sun moon cloud rain snow mountain water fire flame bug bird fish dog cat rabbit paw sprout wind thermometer globe earth rainbow mushroom',
  ),
  travel: words(
    'car bus train plane ship bike map compass navigation luggage hotel tent anchor rocket route truck fuel ticket bed signpost road sailboat footprints home building',
  ),
  food: words(
    'coffee cup apple pizza cake wine beer utensils croissant sandwich egg carrot cherry grape citrus ice chef popcorn beef salad banana milk candy cookie soup wheat martini',
  ),
  tools: words(
    'wrench hammer settings cog tool tools pen pencil brush scissors ruler paintbrush key lock unlock shield calculator flask microscope eraser paint graduation gauge filter search zoom puzzle sliders cpu',
  ),
  symbols: words(
    'check x plus minus star flag bookmark alert info help ban badge award trophy target crown gem lightbulb circle square triangle hash percent infinity sparkles zap bell-ring siren',
  ),
};
