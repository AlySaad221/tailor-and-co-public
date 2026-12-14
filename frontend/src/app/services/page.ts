/** Shape of every paginated API response. */
export interface Page<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Builds query params, skipping empty values. */
export function toParams(values: object): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params[key] = String(value);
  }
  return params;
}
