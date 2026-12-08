// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFile } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { normalizePath, readProjectNullable } from './msbuild';

const project = (body: string) =>
  `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net9.0</TargetFramework>${body}</PropertyGroup></Project>`;
const props = (body: string) => `<Project><PropertyGroup>${body}</PropertyGroup></Project>`;
const file = (path: string, text = ''): SourceFile => ({ path, text });

function resolve(files: SourceFile[]) {
  const warnings: string[] = [];
  const nullable = readProjectNullable(files, (w) => warnings.push(w));
  return { of: (path: string) => nullable.of(path), warnings };
}

describe('MSBuild: Nullable', () => {
  it('<Nullable>enable</Nullable> i projektfilen; uden den er det slået fra', () => {
    const r = resolve([
      file('A/A.csproj', project('<Nullable>enable</Nullable>')),
      file('A/X.cs'),
      file('B/B.csproj', project('')),
      file('B/Y.cs'),
      file('C/C.csproj', project('<Nullable>disable</Nullable>')),
      file('C/Z.cs'),
      file('D/D.csproj', project('<Nullable>Annotations</Nullable>')),
      file('D/W.cs'),
      file('E/E.csproj', project('<Nullable>warnings</Nullable>')),
      file('E/V.cs'),
    ]);
    expect([
      r.of('A/X.cs'),
      r.of('B/Y.cs'),
      r.of('C/Z.cs'),
      r.of('D/W.cs'),
      r.of('E/V.cs'),
    ]).toEqual([true, false, false, true, false]);
  });

  it('filer i undermapper hører til den nærmeste projektfil', () => {
    const r = resolve([
      file('Sol/Domain/Domain.csproj', project('<Nullable>enable</Nullable>')),
      file('Sol/Domain/Entities/Deep/X.cs'),
      file('Sol/Web/Web.csproj', project('')),
      file('Sol/Web/Y.cs'),
    ]);
    expect(r.of('Sol/Domain/Entities/Deep/X.cs')).toBe(true);
    expect(r.of('Sol/Web/Y.cs')).toBe(false);
  });

  it('uden en projektfil er svaret null (så gættes der)', () => {
    const r = resolve([
      file('A/X.cs'),
      file('Directory.Build.props', props('<Nullable>enable</Nullable>')),
    ]);
    expect(r.of('A/X.cs')).toBeNull();
  });

  it('Directory.Build.props gælder for projekter uden egen indstilling; projektfilen vinder', () => {
    const r = resolve([
      file('Directory.Build.props', props('<Nullable>enable</Nullable>')),
      file('A/A.csproj', project('')),
      file('A/X.cs'),
      file('B/B.csproj', project('<Nullable>disable</Nullable>')),
      file('B/Y.cs'),
    ]);
    expect(r.of('A/X.cs')).toBe(true);
    expect(r.of('B/Y.cs')).toBe(false);
  });

  it('Directory.Build.targets importeres sidst og vinder over projektfilen', () => {
    const r = resolve([
      file('Directory.Build.targets', props('<Nullable>enable</Nullable>')),
      file('A/A.csproj', project('<Nullable>disable</Nullable>')),
      file('A/X.cs'),
    ]);
    expect(r.of('A/X.cs')).toBe(true);
  });

  it('Directory.Packages.props læses også', () => {
    const r = resolve([
      file('Directory.Packages.props', props('<Nullable>enable</Nullable>')),
      file('A/A.csproj', project('')),
      file('A/X.cs'),
    ]);
    expect(r.of('A/X.cs')).toBe(true);
  });

  it('kun den nærmeste Directory.Build.props bruges, medmindre den selv importerer den ovenfor', () => {
    const files = (inner: string) => [
      file('Directory.Build.props', props('<Nullable>enable</Nullable>')),
      file('src/Directory.Build.props', inner),
      file('src/A/A.csproj', project('')),
      file('src/A/X.cs'),
    ];
    expect(resolve(files('<Project/>')).of('src/A/X.cs')).toBe(false);
    const chained = `<Project><Import Project="$([MSBuild]::GetPathOfFileAbove('Directory.Build.props', '$(MSBuildThisFileDirectory)../'))" /></Project>`;
    expect(resolve(files(chained)).of('src/A/X.cs')).toBe(true);
  });

  it('en import med relativ sti læses i rækkefølge, og kommentarer ignoreres', () => {
    const r = resolve([
      file('shared.props', props('<Nullable>enable</Nullable>')),
      file(
        'A/A.csproj',
        `<Project><!-- <Nullable>disable</Nullable> --><Import Project="..\\shared.props" />${'<PropertyGroup/>'}</Project>`,
      ),
      file('A/X.cs'),
    ]);
    expect(r.of('A/X.cs')).toBe(true);
  });

  it("betingelsen '$(Nullable)' == '' sætter kun en standard", () => {
    const standard = props(`<Nullable Condition="'$(Nullable)' == ''">enable</Nullable>`);
    const r = resolve([
      file('Directory.Build.props', standard),
      file('A/A.csproj', project('')),
      file('A/X.cs'),
      file('B/B.csproj', project('<Nullable>disable</Nullable>')),
      file('B/Y.cs'),
    ]);
    expect(r.of('A/X.cs')).toBe(true);
    expect(r.of('B/Y.cs')).toBe(false);
    expect(r.warnings).toEqual([]);
  });

  it('en betingelse der ikke kan afgøres springes over med en advarsel', () => {
    const r = resolve([
      file(
        'A/A.csproj',
        `<Project><PropertyGroup Condition="'$(Configuration)' == 'Debug'"><Nullable>enable</Nullable></PropertyGroup></Project>`,
      ),
      file('A/X.cs'),
    ]);
    expect(r.of('A/X.cs')).toBe(false);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('A/A.csproj');
  });

  it('filer ovenfor den valgte mappe (../) findes', () => {
    const r = resolve([
      file('../Directory.Build.props', props('<Nullable>enable</Nullable>')),
      file('../App.csproj', project('')),
      file('Domain/X.cs'),
    ]);
    expect(r.of('Domain/X.cs')).toBe(true);
    const none = resolve([
      file('../../Directory.Build.props', props('<Nullable>enable</Nullable>')),
      file('X.cs'),
    ]);
    expect(none.of('X.cs')).toBeNull();
  });

  it('stier normaliseres', () => {
    expect(normalizePath('a\\b/./c/../d')).toBe('a/b/d');
    expect(normalizePath('../x')).toBe('../x');
    expect(normalizePath('a/../../x')).toBe('../x');
  });
});
