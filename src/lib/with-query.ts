/** `path` with `query` as its query string, if it has any parameter. */
export function withQuery<Path extends string>(
  path: Path,
  query: URLSearchParams,
): Path | `${Path}?${string}` {
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
