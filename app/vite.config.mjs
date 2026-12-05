// The React part is one ES module that scripts/build.mjs puts into the application bundle, so local, test and
// deployed builds serve it the same way as the other files.
export default {
  publicDir: false,
  logLevel: 'warn',
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    target: 'es2022',
    write: false,
    lib: { entry: 'web/main.tsx', formats: ['es'], fileName: 'team-hub-react' },
    minify: true,
  },
};
