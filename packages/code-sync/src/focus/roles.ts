// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeRole } from '@schemawerk/core';
import type { CodeType } from '../model';
import type { TypeIndex } from '../resolve';
import { parseTypeExpr } from '../type-text';

/**
 * Genkendelsen af infrastruktur og applikationslogik, samlet ét sted. Arv og interfaces vejer
 * tungere end navne; en ny regel er en linje i en af tabellerne. Se docs/code-import.md.
 */

export interface RoleContext {
  readonly index: TypeIndex;
  readonly testProject: boolean;
  /** Ligger typen i et domæneprojekt eller en domænemappe? Så bruges de usikre navneregler ikke. */
  readonly domain: boolean;
  /** Projektet er et infrastrukturprojekt i en løsning med flere projekter. */
  readonly infrastructureProject: boolean;
  /** Filen er markeret som genereret i sit hoved. */
  readonly generated: boolean;
}

/** Basetyper og interfaces (navn uden typeargumenter) → gruppen. Arves gennem egne typer. */
const BASE_RULES: readonly (readonly [CodeRole, RegExp])[] = [
  ['dbcontext', /^\w*DbContext$/],
  ['migration', /^(Migration|ModelSnapshot)$/],
  ['validator', /^(AbstractValidator|IValidator)$/],
  [
    'handler',
    /^(IRequestHandler|INotificationHandler|IStreamRequestHandler|IPipelineBehavior|ICommandHandler|IQueryHandler|IConsumer|IHandleMessages)$/,
  ],
  ['message', /^(IRequest|IStreamRequest|IBaseRequest|ICommand|IQuery)$/],
  [
    'controller',
    /^(Controller|ControllerBase|ApiController|IEndpoint|ICarterModule|CarterModule|Endpoint|EndpointWithoutRequest|Hub)$/,
  ],
  ['mapping', /^(Profile|IRegister|IMapFrom)$/],
  [
    'infrastructure',
    /^(IEntityTypeConfiguration|BackgroundService|IHostedService|IDesignTimeDbContextFactory)$/,
  ],
  // Sidst: en DbContext der implementerer IUnitOfWork, er stadig en DbContext.
  ['repository', /^(I\w*Repository|IUnitOfWork)$/],
];

/** Et interface der selv er et repository (basetyper og implementeringer fanges af reglerne ovenfor). */
const REPOSITORY_INTERFACE = /^(I\w*Repository|IUnitOfWork)$/;

/** Navneregler der er sikre overalt, også i domænet. */
const NAME_RULES: readonly (readonly [CodeRole, RegExp])[] = [
  ['entry', /^(Program|Startup|DependencyInjection|AssemblyReference)$/],
  ['extension', /Extensions?$/],
  ['dbcontext', /DbContext$/],
  ['validator', /Validator$/],
  ['controller', /Controller$/],
  ['mapping', /Mapp(ing|er)(Profile|Config|Configuration)?$/],
];

/** Navne der også kan være domænebegreber; bruges kun uden for domænet. */
const WEAK_NAME_RULES: readonly (readonly [CodeRole, RegExp])[] = [
  ['handler', /(Handler|Behaviou?r)$/],
  ['message', /(Command|Query)$/],
  ['dto', /(Dto|DTO|ViewModel|Vm|Request|Response)$/],
  ['controller', /Endpoints?$/],
];

const TS_FILE_RULES: readonly (readonly [CodeRole, RegExp])[] = [
  ['test', /(\.(test|spec)\.[cm]?tsx?$)|(^|\/)(__tests__|__mocks__|tests?|e2e)\//],
  ['config', /\.config\.[cm]?tsx?$/],
  ['generated', /(\.(generated|gen|g)\.[cm]?tsx?$)|(^|\/)(generated|__generated__)\//],
];

/** Alle basetyper, også dem der arves gennem typer i kildekoden. */
function allBases(type: CodeType, index: TypeIndex): string[] {
  const seen = new Set<CodeType>([type]);
  const names: string[] = [];
  const walk = (current: CodeType) => {
    for (const text of [...current.bases, ...(current.implemented ?? [])]) {
      const name = parseTypeExpr(text).name.split('.').pop() ?? '';
      names.push(name, text.replace(/<.*$/, '').split('.').pop() ?? '');
      const target = index.find(name, current);
      if (target && !seen.has(target)) {
        seen.add(target);
        walk(target);
      }
    }
  };
  walk(type);
  return names;
}

const isExtensionClass = (type: CodeType) => {
  const methods = type.members.filter((m) => m.kind === 'method');
  return methods.length > 0 && methods.every((m) => m.isStatic && m.params[0]?.isThis);
};

/** Basetyper og interfaces der gør en type til en domænehændelse (INotification er MediatR's). */
const EVENT_BASE = /^(IDomainEvent|DomainEvent|INotification)$/;
/** Entiteter efter baseklassen: de er aldrig hændelser, uanset navn og mappe. */
const ENTITY_BASE = /^(Entity|AggregateRoot)$/;
const EVENT_NAME = /\wEvent$/;
const EVENT_FOLDER = /^(Domain)?Events$/i;

/**
 * Domænehændelser: arver eller implementerer IDomainEvent, DomainEvent eller INotification (også
 * gennem egne typer), hedder `…Event`, eller ligger i en mappe eller et navnerum `Events` eller
 * `DomainEvents`. Kaldes kun for typer i domænet uden anden rolle og uden for EF Core-modellen.
 */
export function isDomainEvent(type: CodeType, path: readonly string[], index: TypeIndex): boolean {
  if (type.language !== 'csharp' || type.kind === 'enum') return false;
  const bases = allBases(type, index);
  if (bases.some((b) => EVENT_BASE.test(b))) return true;
  if (bases.some((b) => ENTITY_BASE.test(b))) return false;
  const folders = [...path.slice(1), ...type.file.split('/').slice(0, -1)];
  return EVENT_NAME.test(type.name) || folders.some((f) => EVENT_FOLDER.test(f));
}

/**
 * Domænetjenester: klasser der hedder `…Service`, interfaces der hedder `I…Service`, og klasser og
 * interfaces i en `Services`-mappe. Kaldes kun for typer i domænet uden anden rolle og uden for
 * EF Core-modellen (en entitet må gerne hedde `CleaningService`).
 */
export function isDomainService(type: CodeType, path: readonly string[]): boolean {
  if (type.language !== 'csharp' || (type.kind !== 'class' && type.kind !== 'interface'))
    return false;
  const named = type.kind === 'class' ? /\wService$/ : /^I\w+Service$/;
  return named.test(type.name) || path.slice(1).some((s) => /^(Domain)?Services$/i.test(s));
}

function csharpRole(type: CodeType, context: RoleContext): CodeRole | null {
  if (context.testProject) return 'test';
  const bases = allBases(type, context.index);
  const byBase = BASE_RULES.find(([, pattern]) => bases.some((b) => pattern.test(b)));
  if (byBase) return byBase[0];
  if (type.kind === 'interface' && REPOSITORY_INTERFACE.test(type.name)) return 'repository';
  if (/(^|\/)Migrations\//i.test(type.file)) return 'migration';
  if (/\.(g|generated|designer)\.cs$/i.test(type.file)) return 'generated';
  if (context.generated) return 'generated';
  if (type.kind === 'enum') return null;
  const named = NAME_RULES.find(([, pattern]) => pattern.test(type.name));
  if (named) return named[0];
  // Efter navnene: `DependencyInjection` består også af udvidelsesmetoder, men er opstartskode.
  if (isExtensionClass(type)) return 'extension';
  if (!context.domain) {
    const weak = WEAK_NAME_RULES.find(([, pattern]) => pattern.test(type.name));
    if (weak) return weak[0];
    if (/(^|\/)(DTOs?|ViewModels)\//i.test(type.file)) return 'dto';
    if (context.infrastructureProject) return 'infrastructure';
  }
  return null;
}

export function roleOf(type: CodeType, context: RoleContext): CodeRole | null {
  if (type.language === 'csharp') return csharpRole(type, context);
  const file = TS_FILE_RULES.find(([, pattern]) => pattern.test(type.file));
  if (file) return file[0];
  if (context.testProject) return 'test';
  return context.generated ? 'generated' : null;
}

const INFRASTRUCTURE = new Set([
  'infrastructure',
  'persistence',
  'presentation',
  'webapi',
  'api',
  'web',
  'ui',
]);

export const isInfrastructureProject = (name: string) =>
  name.split(/[./-]/).some((s) => INFRASTRUCTURE.has(s.toLowerCase()));
