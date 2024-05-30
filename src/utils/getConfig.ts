function getConfig<T>(name: string, { shouldParse, defaultVal }: { shouldParse?: boolean; defaultVal?: T } = {}): T {
  const value = localStorage.getItem(name);
  return value ? (shouldParse ? JSON.parse(value) : value) : defaultVal;
}
