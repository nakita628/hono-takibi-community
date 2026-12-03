// Compiles every source file with StyleX and puts the collected rules where `@stylex;` is in
// app/style.css (server-rendered components and client components alike).
module.exports = {
  plugins: {
    '@stylexjs/postcss-plugin': {
      include: ['app/**/*.{ts,tsx}'],
      useCSSLayers: true,
      babelConfig: {
        babelrc: false,
        parserOpts: { plugins: ['typescript', 'jsx'] },
        plugins: [['@stylexjs/babel-plugin', { dev: process.env.NODE_ENV !== 'production' }]],
      },
    },
  },
}
