export function revalidatePath() {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("revalidatePath");
  }
}

export function revalidateTag() {}
