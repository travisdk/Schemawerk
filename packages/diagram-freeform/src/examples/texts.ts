// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { NetworkTexts, ProcessTexts } from './build';

export const NETWORK: Record<'en' | 'da', NetworkTexts> = {
  en: {
    title: 'Simple network',
    internet: 'Internet',
    router: 'Router',
    server: 'Server',
    database: 'Database',
    laptop: 'Laptop',
    desktop: 'Desktop',
    office: 'Office network',
  },
  da: {
    title: 'Simpelt netværk',
    internet: 'Internet',
    router: 'Router',
    server: 'Server',
    database: 'Database',
    laptop: 'Bærbar',
    desktop: 'Stationær',
    office: 'Kontorets netværk',
  },
};

export const PROCESS: Record<'en' | 'da', ProcessTexts> = {
  en: {
    title: 'Process overview',
    subtitle: 'From request to archive',
    receive: 'Receive request',
    check: 'Complete?',
    approve: 'Approve',
    register: 'Register',
    archive: 'Archive',
    notify: 'Ask for more',
    note: 'Requests older than 30 days are archived without a reply.',
    yes: 'Yes',
    no: 'No',
    legend: 'Colours show the owner of each step.',
  },
  da: {
    title: 'Procesoversigt',
    subtitle: 'Fra henvendelse til arkiv',
    receive: 'Modtag henvendelse',
    check: 'Fuldstændig?',
    approve: 'Godkend',
    register: 'Registrér',
    archive: 'Arkivér',
    notify: 'Bed om mere',
    note: 'Henvendelser over 30 dage gamle arkiveres uden svar.',
    yes: 'Ja',
    no: 'Nej',
    legend: 'Farverne viser, hvem der ejer hvert trin.',
  },
};
