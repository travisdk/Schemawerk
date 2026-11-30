// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';

/** Kilderne til sekvenseksemplerne (PlantUML). Det genererede indhold ligger ved siden af. */

const lines = (...rows: string[]) => rows.join('\n');

const coffee = (x: Record<'customer' | 'barista' | 'order' | 'price' | 'pay' | 'coffee', string>) =>
  lines(
    '@startuml',
    `actor "${x.customer}" as C`,
    `participant "${x.barista}" as B`,
    `C -> B : ${x.order}`,
    `B --> C : ${x.price}`,
    `C -> B : ${x.pay}`,
    `B --> C : ${x.coffee}`,
    '@enduml',
  );

type LoginKey =
  | 'user'
  | 'web'
  | 'auth'
  | 'api'
  | 'db'
  | 'enter'
  | 'login'
  | 'lookup'
  | 'found'
  | 'correct'
  | 'token'
  | 'wrong'
  | 'error'
  | 'remember'
  | 'store'
  | 'each'
  | 'request'
  | 'validate'
  | 'valid'
  | 'data'
  | 'show';

const login = (x: Record<LoginKey, string>) =>
  lines(
    '@startuml',
    `actor "${x.user}" as U`,
    `participant "${x.web}" as W`,
    `participant "${x.auth}" as A`,
    `participant "${x.api}" as P`,
    `database "${x.db}" as D`,
    `U -> W : ${x.enter}`,
    'activate W',
    `W -> A : ${x.login}`,
    'activate A',
    `A -> D : ${x.lookup}`,
    'activate D',
    `D --> A : ${x.found}`,
    'deactivate D',
    `alt ${x.correct}`,
    `  A --> W : ${x.token}`,
    `else ${x.wrong}`,
    `  A --> W : ${x.error}`,
    'end',
    'deactivate A',
    `opt ${x.remember}`,
    `  W -> W : ${x.store}`,
    'end',
    `loop ${x.each}`,
    `  W -> P : ${x.request}`,
    '  activate P',
    `  P -> A : ${x.validate}`,
    '  activate A',
    `  A --> P : ${x.valid}`,
    '  deactivate A',
    `  P --> W : ${x.data}`,
    '  deactivate P',
    'end',
    `W --> U : ${x.show}`,
    'deactivate W',
    '@enduml',
  );

export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'coffee',
    importer: 'plantuml-sequence',
    title: { en: 'Buying a coffee', da: 'Køb en kaffe' },
    description: {
      en: 'Two participants exchanging messages and replies',
      da: 'To deltagere der udveksler beskeder og svar',
    },
    text: {
      en: coffee({
        customer: 'Customer',
        barista: 'Barista',
        order: 'a latte, please',
        price: '35 kr.',
        pay: 'pay by card',
        coffee: 'latte',
      }),
      da: coffee({
        customer: 'Kunde',
        barista: 'Barista',
        order: 'en latte, tak',
        price: '35 kr.',
        pay: 'betal med kort',
        coffee: 'latte',
      }),
    },
  },
  {
    id: 'login',
    importer: 'plantuml-sequence',
    title: { en: 'Login with token', da: 'Login med token' },
    description: {
      en: 'Activations and alt, opt and loop frames',
      da: 'Aktiveringer og alt-, opt- og loop-rammer',
    },
    text: {
      en: login({
        user: 'User',
        web: 'Web app',
        auth: 'Auth server',
        api: 'API',
        db: 'Database',
        enter: 'email and password',
        login: 'log in',
        lookup: 'look up user',
        found: 'user',
        correct: 'correct password',
        token: 'access token',
        wrong: 'wrong password',
        error: 'error',
        remember: 'remember me',
        store: 'store token',
        each: 'each request',
        request: 'request with token',
        validate: 'validate token',
        valid: 'valid',
        data: 'data',
        show: 'show front page',
      }),
      da: login({
        user: 'Bruger',
        web: 'Webapp',
        auth: 'Login-server',
        api: 'API',
        db: 'Database',
        enter: 'email og adgangskode',
        login: 'log ind',
        lookup: 'find bruger',
        found: 'bruger',
        correct: 'rigtig adgangskode',
        token: 'adgangstoken',
        wrong: 'forkert adgangskode',
        error: 'fejl',
        remember: 'husk mig',
        store: 'gem token',
        each: 'hver forespørgsel',
        request: 'forespørgsel med token',
        validate: 'tjek token',
        valid: 'gyldig',
        data: 'data',
        show: 'vis forsiden',
      }),
    },
  },
];
