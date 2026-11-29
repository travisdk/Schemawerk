// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Translation } from '@schemawerk/core';
import type { en } from './en';

/** Danske tekster for core. */
export const da: Translation<typeof en> = {
  'command.insertNode': 'Indsæt node',
  'command.removeNode': 'Slet node',
  'command.insertEdge': 'Indsæt kant',
  'command.removeEdge': 'Slet kant',
  'command.setEdgeType': 'Skift relation',
  'command.updateEdge': 'Opdatér kant',
  'command.setNodeText': 'Redigér tekst',
  'command.updateNode': 'Opdatér node',
  'command.setStyle': 'Skift stil',
  'command.setMetadata': 'Opdatér dokument',
  'error.nodeNotFound': 'Node findes ikke: {id}',
  'error.edgeNotFound': 'Kant findes ikke: {id}',
  'error.nodeIdExists': 'Node-id findes allerede: {id}',
  'error.edgeIdExists': 'Kant-id findes allerede: {id}',
  'error.unknownNode': 'Ukendt node: {id}',
  'error.unknownDiagramType': 'Ukendt diagramtype "{type}"',
  'validation.duplicateNodeId': 'Dublet node-id "{id}"',
  'validation.duplicateId': 'Dublet id "{id}"',
  'validation.unknownSource': 'Ukendt kilde-node "{id}"',
  'validation.unknownTarget': 'Ukendt mål-node "{id}"',
  'validation.styleForUnknown': 'Stil for ukendt element "{id}"',
  'validation.mustBeString': 'Skal være en tekststreng',
  'validation.mustBeJsonObject': 'Skal være et JSON-objekt',
  'validation.mustBeObject': 'Skal være et objekt',
  'validation.mustBeList': 'Skal være en liste',
  'file.invalidJson': 'Ugyldig JSON: {message}',
  'file.mustBeObject': 'Filen skal indeholde et JSON-objekt',
  'file.notSchemawerk': 'Ikke en Schemawerk-fil',
  'file.missingVersion': 'Mangler gyldig schemaVersion',
  'file.tooNew':
    'Filen er lavet med en nyere version af Schemawerk (schema {version}); denne version understøtter op til {supported}',
  'file.noMigration': 'Ingen migrering fra version {version}',
};
