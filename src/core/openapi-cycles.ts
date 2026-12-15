/**
 * Inlines the local `$ref`s of an OpenAPI document for the reference page,
 * except where schemas are recursive (a filter tree whose children are
 * filters, a step that contains steps). Full dereferencing turns such a
 * schema into a cyclic object that cannot be embedded as JSON, so each
 * recursive schema is expanded once per operation (or per component) and
 * every further occurrence there becomes a marker naming it, which the viewer
 * shows as a reference. Schemas that are not part of a cycle are inlined in
 * full wherever they are used, as before.
 */

export const RECURSIVE_KEY = 'x-clearify-recursive';

/** Keywords a sibling of `$ref` may override (annotations, OpenAPI 3.1). */
const ANNOTATIONS = new Set([
  'title',
  'summary',
  'description',
  'deprecated',
  'readOnly',
  'writeOnly',
  'nullable',
  'default',
  'example',
  'examples',
  'externalDocs',
]);

function decodeSegment(raw: string): string {
  let key = raw;
  try {
    key = decodeURIComponent(raw);
  } catch {
    // a malformed escape such as "100%" stays as written
  }
  return key.replace(/~1/g, '/').replace(/~0/g, '~');
}

const escapeSegment = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');

/** Path segments of a local ref ("#/components/schemas/A~1B" gives [..., "A/B"]). */
function segments(ref: string): string[] {
  return ref
    .slice(2)
    .split('/')
    .filter((s) => s !== '')
    .map(decodeSegment);
}

/** One spelling per target, so "#/a/Foo%20Bar" and "#/a/Foo Bar" match. */
function canonical(ref: string): string {
  return ref === '#' ? '#' : '#/' + segments(ref).map(escapeSegment).join('/');
}

function pointer(doc: unknown, ref: string): unknown {
  let node: unknown = doc;
  for (const key of ref === '#' ? [] : segments(ref)) {
    if (!node || typeof node !== 'object' || !(key in (node as Record<string, unknown>))) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

const isLocalRef = (v: unknown): v is string => typeof v === 'string' && (v === '#' || v.startsWith('#/'));

/** Every local ref inside `value`, canonical. */
function refsIn(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => refsIn(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === '$ref' && isLocalRef(v)) out.add(canonical(v));
      else refsIn(v, out);
    }
  }
  return out;
}

/** The refs that lie on a cycle of the reference graph (Tarjan's components). */
function recursiveRefs(doc: unknown): Set<string> {
  const edges = new Map<string, string[]>();
  const todo = [...refsIn(doc)];
  while (todo.length) {
    const ref = todo.pop()!;
    if (edges.has(ref)) continue;
    const next = [...refsIn(pointer(doc, ref))];
    edges.set(ref, next);
    todo.push(...next.filter((r) => !edges.has(r)));
  }
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const recursive = new Set<string>();
  let counter = 0;
  const visit = (v: string) => {
    index.set(v, counter);
    low.set(v, counter++);
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const group: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        group.push(w);
      } while (w !== v);
      if (group.length > 1 || (edges.get(v) ?? []).includes(v)) group.forEach((r) => recursive.add(r));
    }
  };
  for (const v of edges.keys()) if (!index.has(v)) visit(v);
  return recursive;
}

/** Each operation and each named component is shown on its own. */
const SCOPE = /^#\/(?:paths\/[^/]+\/[^/]+|components\/[^/]+\/[^/]+)$/;

function markerName(ref: string): string {
  const last = ref === '#' ? undefined : segments(ref).pop();
  return last || 'schema';
}

export function inlineRefsKeepingCycles<T>(doc: T): T {
  const recursive = recursiveRefs(doc);
  // The recursive refs already expanded in the current operation or component.
  let expanded = new Set<string>();
  const copy = (value: unknown, at: string, viaRef = false): unknown => {
    if (Array.isArray(value)) return value.map((v, i) => copy(v, `${at}/${i}`));
    if (!value || typeof value !== 'object') return value;
    const scoped = !viaRef && SCOPE.test(at);
    const outer = expanded;
    if (scoped) {
      expanded = new Set();
      // A component walked in place counts as expanded inside itself.
      if (recursive.has(at)) expanded.add(at);
    }
    try {
      const obj = value as Record<string, unknown>;
      const { $ref: rawRef, ...siblings } = obj;
      const walkSiblings = () => {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(siblings)) out[k] = copy(v, `${at}/${escapeSegment(k)}`);
        return out;
      };
      if (isLocalRef(rawRef)) {
        const ref = canonical(rawRef);
        const target = pointer(doc, ref);
        if (target !== undefined) {
          if (recursive.has(ref) && expanded.has(ref)) {
            const name = markerName(ref);
            const t = target as Record<string, unknown>;
            return {
              [RECURSIVE_KEY]: name,
              $ref: rawRef,
              title: name,
              ...(t && typeof t.type === 'string' ? { type: t.type } : {}),
              ...walkSiblings(),
            };
          }
          if (recursive.has(ref)) expanded.add(ref);
          const inlined = copy(target, ref, true);
          if (!inlined || typeof inlined !== 'object' || Array.isArray(inlined)) return inlined;
          // Annotations beside a $ref override the target's; other sibling
          // keywords only fill what the target leaves out.
          const merged: Record<string, unknown> = { ...(inlined as Record<string, unknown>) };
          for (const [k, v] of Object.entries(walkSiblings())) {
            if (ANNOTATIONS.has(k) || k.startsWith('x-') || !(k in merged)) merged[k] = v;
          }
          return merged;
        }
      }
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) out[k] = copy(v, `${at}/${escapeSegment(k)}`);
      return out;
    } finally {
      expanded = outer;
    }
  };
  return copy(doc, '#') as T;
}
