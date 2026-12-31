export function revalidatePath(path) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("revalidatePath");
    if (path != null) {
      calls.push(`revalidatePath:${path}`);
    }
  }
}

export function revalidateTag() {}

export function updateTag() {}

export function cacheTag() {}

export function cacheLife() {}
