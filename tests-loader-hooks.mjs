import { pathToFileURL } from 'node:url';
const STUB = pathToFileURL(new URL('./tests-blobs-stub.mjs', import.meta.url).pathname).href;
export async function resolve(specifier, context, next) {
  if (specifier === '@netlify/blobs') return { url: STUB, shortCircuit: true };
  return next(specifier, context);
}
