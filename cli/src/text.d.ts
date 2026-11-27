// Workflow templates and the example config are bundled as text (esbuild `text` loader; the
// vitest config does the same), so the npm package is one file.
declare module '*.yml' {
  const text: string;
  export default text;
}
