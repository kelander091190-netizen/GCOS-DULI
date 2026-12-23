const api =
  process.env.API_UPSTREAM ??
  "http://127.0.0.1:" + (process.env.API_PORT || 3102);
export default {
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 4 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: api + "/api/:path*" }];
  },
};
