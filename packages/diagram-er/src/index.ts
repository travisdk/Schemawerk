// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Offentligt API: det apps og andre pakker bruger. Tests importerer fra filerne direkte.
export {
  CARDINALITIES,
  ENTITY_NODE,
  ER_TYPE_ID,
  IDENTIFYING,
  NON_IDENTIFYING,
  type Cardinality,
} from './constants';
export { emptyAttribute, type Attribute, type EntitySpec } from './entity';
export {
  documentToModel,
  modelToDocument,
  type ErModel,
  type ModelEntity,
  type ModelRelation,
} from './model';
export { attributeJson, attributesOf } from './entity';
export { indexJson } from './indexes';
export { measureEntity } from './layout';
export { formatIndex, indexesOf, splitIndexes, type EntityIndex } from './indexes';
export { CARDINALITIES as CARDINALITY_LIST } from './constants';
export { createErType } from './type';
export { fromMermaidEr, toMermaidEr } from './mermaid';
export { fromPlantUmlEr, toPlantUmlEr } from './plantuml';
export { fromSql } from './sql/import';
export { toSql } from './sql/export';
export { detectDialect, SQL_DIALECTS, type SqlDialect } from './sql/dialect';
export { DATA_TYPES, lookupDataType, type DataType } from './data-types';
export { erExamples } from './examples';
