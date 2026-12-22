// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import type { GeneratedFile } from '@schemawerk/core';

/** Hjælpere til compile-testene: genereret kode skrives til en midlertidig mappe og bygges. */

export function hasCommand(name: string): boolean {
  try {
    execFileSync(name, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Den højeste EF Core-version i NuGet-cachen, eller null (så springes testen over). */
export function cachedEfCoreVersion(): string | null {
  const dir = join(homedir(), '.nuget', 'packages', 'microsoft.entityframeworkcore');
  if (!existsSync(dir)) return null;
  const versions = readdirSync(dir).filter((v) => /^\d+\.\d+\.\d+$/.test(v));
  versions.sort((a, b) =>
    a
      .split('.')
      .map(Number)
      .reduce((r, n, i) => r || n - Number(b.split('.')[i] ?? 0), 0),
  );
  return versions.at(-1) ?? null;
}

export function writeFiles(root: string, files: readonly GeneratedFile[]): void {
  for (const f of files) {
    const path = join(root, f.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, f.text);
  }
}

export function tempProject(): string {
  return mkdtempSync(join(tmpdir(), 'swerk-compile-'));
}

export function removeProject(root: string): void {
  rmSync(root, { recursive: true, force: true });
}

/** `dotnet build` af en mappe med en csproj; returnerer exitkode og output. */
export function dotnetBuild(root: string): { ok: boolean; output: string } {
  try {
    const output = execFileSync('dotnet', ['build', '-nologo', '-v', 'q', '-clp:ErrorsOnly'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 240_000,
    });
    return { ok: true, output };
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    return { ok: false, output: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

export const CSPROJ = (efVersion: string | null) => `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
  </PropertyGroup>
${efVersion ? `  <ItemGroup>\n    <PackageReference Include="Microsoft.EntityFrameworkCore" Version="${efVersion}" />\n    <PackageReference Include="Microsoft.EntityFrameworkCore.Relational" Version="${efVersion}" />\n  </ItemGroup>\n` : ''}</Project>
`;

/** TypeScript-compileren fra kodepakkens egne afhængigheder. */
export function tscPath(): string {
  const require = createRequire(import.meta.url);
  return require.resolve('typescript/bin/tsc');
}

export function tsCheck(root: string): { ok: boolean; output: string } {
  writeFileSync(
    join(root, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        lib: ['ES2022'],
        noUnusedLocals: false,
        types: [],
      },
      include: ['*.ts'],
    }),
  );
  try {
    const output = execFileSync(process.execPath, [tscPath(), '-p', root], { encoding: 'utf8' });
    return { ok: true, output };
  } catch (error) {
    const e = error as { stdout?: string };
    return { ok: false, output: e.stdout ?? '' };
  }
}

export const listTree = (root: string) => readdirSync(root);
