import { randomUUID } from 'crypto';
import { dynamodb } from '../utils/dynamodb.js';
import { success, created, noContent, badRequest, notFound, internalError } from '../utils/response.js';

const CATALOGS_TABLE = process.env.CATALOGS_TABLE_NAME;
const ENTRY_TEXT_FIELDS = ['title', 'details', 'description'];

class ValidationError extends Error {}

export const handler = async (event) => {
  const { httpMethod, pathParameters, body } = event;
  const id = pathParameters?.id;

  try {
    switch (httpMethod) {
      case 'GET':
        return id ? await getCatalog(id) : success(await dynamodb.scan(CATALOGS_TABLE));

      case 'POST':
        return await createCatalog(body);

      case 'PUT':
        if (!id) return badRequest('Catalog ID is required');
        return await updateCatalog(id, body);

      case 'DELETE':
        if (!id) return badRequest('Catalog ID is required');
        return await deleteCatalog(id);

      default:
        return badRequest('Unsupported HTTP method');
    }
  } catch (error) {
    if (error instanceof ValidationError) return badRequest(error.message);
    console.error('Error:', error);
    return internalError();
  }
};

function parseBody(bodyString) {
  let data;
  try {
    data = JSON.parse(bodyString);
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }
  if (!data || typeof data !== 'object') {
    throw new ValidationError('Request body must be an object');
  }
  return data;
}

function toText(value, field) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a string`);
  return value.trim();
}

function toImageUrl(value, field) {
  const url = toText(value, field);
  if (url && !/^https:\/\//i.test(url)) throw new ValidationError(`${field} must start with https://`);
  return url;
}

function toEntry(entry, index) {
  const imageUrl = toImageUrl(entry?.imageUrl, `entries[${index}].imageUrl`);
  if (!imageUrl) throw new ValidationError(`entries[${index}].imageUrl is required`);

  const texts = ENTRY_TEXT_FIELDS.map((field) => [field, toText(entry[field], `entries[${index}].${field}`)]);
  return { imageUrl, ...Object.fromEntries(texts) };
}

// Only the fields present in the request are returned, so PUT can be partial.
function toCatalogFields(data) {
  const fields = {};

  if (data.title !== undefined) {
    fields.title = toText(data.title, 'title');
    if (!fields.title) throw new ValidationError('title is required');
  }
  if (data.description !== undefined) fields.description = toText(data.description, 'description');
  if (data.coverUrl !== undefined) fields.coverUrl = toImageUrl(data.coverUrl, 'coverUrl');
  if (data.backCoverUrl !== undefined) fields.backCoverUrl = toImageUrl(data.backCoverUrl, 'backCoverUrl');
  if (data.entries !== undefined) {
    if (!Array.isArray(data.entries)) throw new ValidationError('entries must be an array');
    fields.entries = data.entries.map(toEntry);
  }

  return fields;
}

async function getCatalog(id) {
  const catalog = await dynamodb.get(CATALOGS_TABLE, { id });
  return catalog ? success(catalog) : notFound('Catalog not found');
}

async function createCatalog(bodyString) {
  const fields = toCatalogFields(parseBody(bodyString));
  if (!fields.title) return badRequest('title is required');

  const now = new Date().toISOString();
  const catalog = {
    description: '',
    coverUrl: '',
    backCoverUrl: '',
    entries: [],
    ...fields,
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
  };

  await dynamodb.put(CATALOGS_TABLE, catalog);
  return created(catalog);
}

async function updateCatalog(id, bodyString) {
  const fields = toCatalogFields(parseBody(bodyString));

  const existing = await dynamodb.get(CATALOGS_TABLE, { id });
  if (!existing) return notFound('Catalog not found');

  const updated = await dynamodb.update(CATALOGS_TABLE, { id }, {
    ...fields,
    updatedAt: new Date().toISOString(),
  });
  return success(updated);
}

async function deleteCatalog(id) {
  const existing = await dynamodb.get(CATALOGS_TABLE, { id });
  if (!existing) return notFound('Catalog not found');

  await dynamodb.delete(CATALOGS_TABLE, { id });
  return noContent();
}
