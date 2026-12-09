// caps: none
// Bolts (model): getStrictSchema(schema) -> a copy of a JSON schema with additionalProperties: false on every object
// level. Anthropic's structured outputs (output_config.format) refuse an object that leaves it open. `required` is not
// touched, so an optional key stays optional. The caller's schema is never changed.

const SCHEMA_LIST_KEYS = ['anyOf', 'allOf', 'oneOf'];
const SCHEMA_MAP_KEYS = ['properties', '$defs', 'definitions'];

// a copy of an object whose values are schemas, each made strict
function getStrictMap(map: any): any {
  const children: any = {};
  for (const name of Object.keys(map)) children[name] = getStrictNode(map[name]);
  return children;
}

// the schema-valued parts of a node, each made strict
function getStrictChildren(node: any): any {
  const children: any = {};
  if (node.items) children.items = getStrictNode(node.items);
  for (const key of SCHEMA_LIST_KEYS) if (Array.isArray(node[key])) children[key] = node[key].map(getStrictNode);
  for (const key of SCHEMA_MAP_KEYS)
    if (node[key] && typeof node[key] === 'object') children[key] = getStrictMap(node[key]);
  return children;
}

function getStrictNode(node: any): any {
  if (Array.isArray(node)) return node.map(getStrictNode);
  if (!node || typeof node !== 'object') return node;
  const copy: any = Object.assign({}, node, getStrictChildren(node));
  if (copy.type === 'object' || copy.properties) copy.additionalProperties = false;
  return copy;
}

/** A copy of the schema with additionalProperties: false on every object level (undefined stays undefined). */
function getStrictSchema(schema: any): any {
  return schema === undefined || schema === null ? schema : getStrictNode(schema);
}

if (typeof module !== 'undefined') module.exports = { getStrictSchema };
