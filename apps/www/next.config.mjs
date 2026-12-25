// Keep public links stable. Only the two static variants are cache keys.
const language = { type: 'cookie', key: 'darwindex_language' }

export default {
  experimental: { cpus: 2 },
  devIndicators: false,
  async rewrites() {
    return {
      beforeFiles: ['', '/privacy', '/terms', '/credits'].flatMap((path) => {
        const source = path || '/'
        return [
          { source, has: [{ ...language, value: 'zh' }], destination: '/zh' + path },
          {
            source,
            missing: [{ ...language, value: 'en' }],
            has: [{ type: 'header', key: 'accept-language', value: '[zZ][hH].*' }],
            destination: '/zh' + path,
          },
          { source, destination: '/en' + path },
        ]
      }),
    }
  },
}
