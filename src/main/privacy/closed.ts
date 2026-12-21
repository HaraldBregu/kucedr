// A proxy nothing listens on: until the private route is up, every request fails instead of leaving directly.
export const CLOSED_PROXY = 'socks5://127.0.0.1:1';
