function headerMap() {
  return globalThis.__featureTest?.requestHeaders ?? {
    host: "localhost:3000",
    "x-forwarded-proto": "http",
  };
}

export async function headers() {
  const map = headerMap();
  return {
    get(name) {
      const key = String(name).toLowerCase();
      for (const [entryKey, value] of Object.entries(map)) {
        if (entryKey.toLowerCase() === key) {
          return value ?? null;
        }
      }
      return null;
    },
  };
}

export async function cookies() {
  return {
    get() {
      return undefined;
    },
    getAll() {
      return [];
    },
    set() {},
    delete() {},
  };
}
