// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFile } from '@schemawerk/core';
import context1 from './v1/ShopContext.cs?raw';
import model1 from './v1/Model.cs?raw';
import snapshot1 from './v1/Migrations/ShopContextModelSnapshot.cs?raw';
import project1 from './v1/Webshop.csproj?raw';
import context2 from './v2/ShopContext.cs?raw';
import model2 from './v2/Model.cs?raw';
import snapshot2 from './v2/Migrations/ShopContextModelSnapshot.cs?raw';
import project2 from './v2/Webshop.csproj?raw';

/** Eksempelkoden: en lille webshop med EF Core i to versioner. */

const project = (
  model: string,
  context: string,
  snapshot: string,
  csproj: string,
): SourceFile[] => [
  { path: 'Webshop/Model.cs', text: model },
  { path: 'Webshop/ShopContext.cs', text: context },
  { path: 'Webshop/Migrations/ShopContextModelSnapshot.cs', text: snapshot },
  { path: 'Webshop/Webshop.csproj', text: csproj },
];

export const SHOP_V1: readonly SourceFile[] = project(model1, context1, snapshot1, project1);
export const SHOP_V2: readonly SourceFile[] = project(model2, context2, snapshot2, project2);
