// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createTranslator } from '@schemawerk/core';

/** Teksterne fra kodeeksporten: generatorernes navne og valg, og advarslerne. */

const en = {
  'option.namespace': 'Namespace (for types without one)',
  'option.pascalMembers': 'PascalCase for members',
  'csharp.classes': 'C# (classes)',
  'csharp.efcore': 'C# with EF Core',
  'ts.files': 'Files',
  'ts.perType': 'One file per type',
  'ts.single': 'Everything in one file',
  'ts.enums': 'Enum types as',
  'ts.union': 'Union type of strings',
  'ts.module': 'File name when everything is in one file',
  'view.enumOperations': '{name}: an enum cannot have operations; they are not kept.',
  'view.stereotype':
    '{name}: the stereotype «{stereotype}» cannot be expressed in code and is not kept.',
  'view.edgeType':
    'The connection {type} ({source} → {target}) cannot be expressed in code and is not kept.',
  'view.inheritance':
    '{source} → {target}: inheritance is only kept between classes and interfaces.',
  'view.realization':
    '{source} realizes {target}, which is not an interface; it becomes inheritance.',
  'view.association': 'The connection {source} → {target} can only be kept between classes.',
  'view.sourceLabel':
    '{source} → {target}: the multiplicity at the source end cannot be expressed and is not kept.',
  'ef.noType': '{name}: no data type; it becomes string.',
  'ef.comment': '{name}: the comment is not kept.',
  'ef.default': '{name}: the default value «{value}» cannot be expressed and is not kept.',
  'ef.noForeignKey':
    '{source} → {target}: the relationship has no foreign key and produces no code.',
  'ef.label': '{source} → {target}: the relationship name «{label}» is not kept.',
  'types.unknown': '{name}: the type {type} is not known; it is copied unchanged.',
  'csharp.missing': '{name} does not implement {base}.{member}.',
  'csharp.renamed': '{name} is called {csharp} in C# (naming convention).',
  'csharp.public': '{name}: interface members are always public.',
  'ts.namespace': '{name}: the namespace «{namespace}» is not kept in TypeScript.',
  'ts.kind': '{name}: TypeScript has no {kind}; it becomes a class.',
  'ts.unionLoss': '{name}: union types are not read back as enums by code import.',
  'ts.internal': '{name}: TypeScript has no internal; it becomes public.',
};

const da: typeof en = {
  'option.namespace': 'Navnerum (for typer uden et)',
  'option.pascalMembers': 'PascalCase for medlemmer',
  'csharp.classes': 'C# (klasser)',
  'csharp.efcore': 'C# med EF Core',
  'ts.files': 'Filer',
  'ts.perType': 'Én fil pr. type',
  'ts.single': 'Alt i én fil',
  'ts.enums': 'Enum-typer som',
  'ts.union': 'Union-type af strenge',
  'ts.module': 'Filnavn når alt er i én fil',
  'view.enumOperations': '{name}: enum kan ikke have operationer; de bevares ikke.',
  'view.stereotype':
    '{name}: stereotypen «{stereotype}» kan ikke udtrykkes i kode og bevares ikke.',
  'view.edgeType':
    'Forbindelsen {type} ({source} → {target}) kan ikke udtrykkes i kode og bevares ikke.',
  'view.inheritance': '{source} → {target}: arv kun mellem klasser og interfaces bevares.',
  'view.realization': '{source} realiserer {target}, som ikke er et interface; det bliver til arv.',
  'view.association': 'Forbindelsen {source} → {target} kan kun bevares mellem klasser.',
  'view.sourceLabel':
    '{source} → {target}: sourceLabel (multiplicitet i kildeenden) kan ikke udtrykkes og bevares ikke.',
  'ef.noType': '{name}: ingen datatype; den bliver til string.',
  'ef.comment': '{name}: kommentaren bevares ikke.',
  'ef.default': '{name}: standardværdien «{value}» kan ikke udtrykkes og bevares ikke.',
  'ef.noForeignKey':
    '{source} → {target}: relationen har ingen fremmednøgle og bliver ikke til kode.',
  'ef.label': '{source} → {target}: relationens navn «{label}» bevares ikke.',
  'types.unknown': '{name}: typen {type} kendes ikke; den kopieres uændret.',
  'csharp.missing': '{name} implementerer ikke {base}.{member}.',
  'csharp.renamed': '{name} hedder {csharp} i C# (navnekonvention).',
  'csharp.public': '{name}: interface-medlemmer er altid offentlige.',
  'ts.namespace': '{name}: navnerum «{namespace}» bevares ikke i TypeScript.',
  'ts.kind': '{name}: {kind} findes ikke i TypeScript; det bliver til en klasse.',
  'ts.unionLoss': '{name}: union-typer læses ikke tilbage som enum ved kodeimport.',
  'ts.internal': '{name}: internal findes ikke i TypeScript; det bliver offentligt.',
};

export const g = createTranslator({ en, da });
