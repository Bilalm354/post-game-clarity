/** Page address for visitor counts: drops the query and hash, which can hold match ids. */
export function analyticsUrl(url: string): string {
  return url
    .split(/[?#]/)[0]
    .replace(/\/matches\/[^/]+/, '/matches/[id]');
}
