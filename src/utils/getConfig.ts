function getConfig<T>(name: string, defaultVal?: T): T {
  const value = localStorage.getItem(name);
  return value ? value === "true" : defaultVal;
}
