// Test-only loader: resolves `.css` imports to an empty module.
export async function resolve(specifier, context, nextResolve) {
  if (/\.css(\?.*)?$/.test(specifier)) {
    return { url: 'data:text/javascript,export default {}', shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
