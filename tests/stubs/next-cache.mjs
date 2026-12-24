export function revalidatePath(path) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(path != null ? `revalidatePath:${path}` : "revalidatePath");
  }
}

export function revalidateTag() {}
