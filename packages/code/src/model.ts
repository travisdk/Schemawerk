// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeLanguage } from '@schemawerk/core';

/**
 * Sprogneutral model af kildekode: det parserne udtrækker, og det diagrambyggerne og
 * generatorerne arbejder på. Typer er tekst (med generics og `?`), så sprogets egne navne bevares.
 */

export type Visibility =
  'public' | 'protected' | 'private' | 'internal' | 'protected internal' | 'private protected';

export type TypeKind = 'class' | 'interface' | 'record' | 'struct' | 'enum' | 'alias';

export interface CodeAttribute {
  readonly name: string;
  /** Argumenter som tekst; strenge uden anførselstegn. Navngivne argumenter som `Navn=værdi`. */
  readonly args: readonly string[];
}

export interface CodeParam {
  readonly name: string;
  readonly type: string;
  readonly optional: boolean;
  readonly defaultValue: string | null;
  /** C#: første parameter i en udvidelsesmetode (`this string value`). */
  readonly isThis?: boolean;
}

export type MemberKind = 'field' | 'property' | 'method' | 'constructor';

export interface CodeMember {
  readonly kind: MemberKind;
  readonly name: string;
  /** Typen for felter og properties; returtypen for metoder (tom for konstruktører). */
  readonly type: string;
  readonly visibility: Visibility;
  readonly isStatic: boolean;
  readonly isAbstract: boolean;
  readonly isReadonly: boolean;
  readonly params: readonly CodeParam[];
  readonly attributes: readonly CodeAttribute[];
  /** Kommentarmærker som `@uml composition` lige før medlemmet. */
  readonly tags: readonly string[];
  /** Startværdien som skrevet (fx `new List<Item>()`). */
  readonly initializer: string | null;
  /** Har en property `set` eller `init`? (EF Core finder kun skrivbare properties af sig selv.) */
  readonly writable: boolean;
}

export interface EnumValue {
  readonly name: string;
  readonly value: string | null;
}

export interface CodeType {
  readonly language: CodeLanguage;
  readonly kind: TypeKind;
  readonly name: string;
  readonly namespace: string;
  /** TypeScript: stien uden endelse. C#: filens sti. */
  readonly module: string;
  readonly file: string;
  readonly visibility: Visibility;
  readonly isAbstract: boolean;
  readonly typeParams: readonly string[];
  /** Typer der arves fra, og interfaces der implementeres, som skrevet (uafklaret for C#). */
  readonly bases: readonly string[];
  /** TypeScript skiller `extends` og `implements`; C# gør ikke (null = afgøres senere). */
  readonly implemented: readonly string[] | null;
  readonly members: readonly CodeMember[];
  readonly enumValues: readonly EnumValue[];
  readonly attributes: readonly CodeAttribute[];
  readonly tags: readonly string[];
  /** Konfiguration i OnModelCreating, hvis typen er en DbContext. */
  readonly fluent: readonly FluentChain[];
  /** `BuildModel` i en `ModelSnapshot` fra EF Core-migrationer: den færdigberegnede model. */
  readonly snapshot: readonly FluentChain[];
  /**
   * `#nullable`-direktivet der gælder ved typen: `enable`, `disable`, eller null (intet eller `restore`:
   * projektets `Nullable` gælder).
   */
  readonly nullableContext: 'enable' | 'disable' | null;
}

/** Et kald i en EF Core-kæde: `HasOne(o => o.Customer)` bliver navn + argumenter. */
export interface FluentCall {
  readonly name: string;
  readonly typeArgs: readonly string[];
  /** Lambda-argumenter bliver til medlemsnavne (`o => o.Id` → `Id`, `new { o.A, o.B }` → `A`, `B`). */
  readonly args: readonly FluentArg[];
}

export type FluentArg =
  | {
      readonly kind: 'members';
      readonly names: readonly string[];
      /** Kæderne i en lambda der konfigurerer en indlejret builder (`a => { a.Property(…); }`). */
      readonly body: readonly FluentChain[];
    }
  | { readonly kind: 'string'; readonly value: string }
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'bool'; readonly value: boolean }
  | { readonly kind: 'other'; readonly text: string };

export interface FluentChain {
  /** Entiteten kæden hører til (fra `Entity<T>`), eller null for modelkonfiguration. */
  readonly entity: string | null;
  readonly calls: readonly FluentCall[];
}

export interface CodeModel {
  readonly types: readonly CodeType[];
  readonly warnings: readonly string[];
  /** Antal filer pr. sprog der blev læst. */
  readonly fileCount: Readonly<Record<CodeLanguage, number>>;
}

export const emptyMember = (kind: MemberKind, name: string): CodeMember => ({
  kind,
  name,
  type: '',
  visibility: 'public',
  isStatic: false,
  isAbstract: false,
  isReadonly: false,
  params: [],
  attributes: [],
  tags: [],
  initializer: null,
  writable: true,
});

export const isPrivate = (v: Visibility) => v === 'private' || v === 'private protected';
