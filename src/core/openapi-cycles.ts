/**
 * Inlines the local `$ref`s of an OpenAPI document for the reference page,
 * except where a schema reaches itself (a filter tree whose children are
 * filters, a step that contains steps). Full dereferencing turns such a
 * schema into a cyclic object that cannot be embedded as JSON, so the repeat
 * becomes a marker naming the schema it refers to, which the viewer shows as
 * a reference instead of expanding it again.
 */

export const RECURSIVE_KEY = 'x-clearify-recursive';

function pointer(doc: unknown, ref: string): unknown {
  let node: unknown = doc;
  for (const raw of ref.slice(2).split('/')) {
    if (raw === '') continue;
    const key = decodeURIComponent(raw).replace(/~1/g, '/').replace(/~0/g, '~');
    if (!node || typeof node !== 'object' || !(key in (node as Record<string, unknown>))) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

const escape = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');

export function inlineRefsKeepingCycles<T>(doc: T): T {
  // The JSON pointers of the definitions being walked, whether reached in
  // place (components/schemas/Node itself) or through a $ref.
  const open: string[] = [];
  const copy = (value: unknown, at: string): unknown => {
    if (Array.isArray(value)) return value.map((v, i) => copy(v, `${at}/${i}`));
    if (!value || typeof value !== 'object') return value;
    const obj = value as Record<string, unknown>;
    const ref = obj.$ref;
    const { $ref: _ref, ...siblings } = obj;
    const walkSiblings = () => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(siblings)) out[k] = copy(v, `${at}/${escape(k)}`);
      return out;
    };
    if (typeof ref === 'string' && (ref === '#' || ref.startsWith('#/'))) {
      const target = pointer(doc, ref);
      if (target !== undefined) {
        if (open.includes(ref)) {
          const name = ref.split('/').pop() || 'schema';
          const t = target as Record<string, unknown>;
          return {
            [RECURSIVE_KEY]: name,
            $ref: ref,
            title: name,
            ...(t && typeof t.type === 'string' ? { type: t.type } : {}),
            ...walkSiblings(),
          };
        }
        open.push(ref);
        const inlined = copy(target, ref);
        open.pop();
        return inlined && typeof inlined === 'object' && !Array.isArray(inlined)
          ? { ...(inlined as Record<string, unknown>), ...walkSiblings() }
          : inlined;
      }
    }
    open.push(at);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) out[k] = copy(v, `${at}/${escape(k)}`);
    open.pop();
    return out;
  };
  return copy(doc, '#') as T;
}
