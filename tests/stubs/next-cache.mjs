export function revalidatePath(path) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("revalidatePath");
    if (path != null) {
      calls.push(`revalidatePath:${path}`);
    }
  }
}

export function revalidateTag(tag, profile) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("revalidateTag");
    if (tag != null) {
      calls.push(
        profile != null ? `revalidateTag:${tag}:${profile}` : `revalidateTag:${tag}`,
      );
    }
  }
}

export function updateTag(tag) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("updateTag");
    if (tag != null) {
      calls.push(`updateTag:${tag}`);
    }
  }
}

export function cacheTag(...tags) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("cacheTag");
    for (const tag of tags) {
      if (tag != null) {
        calls.push(`cacheTag:${tag}`);
      }
    }
  }
}

export function cacheLife(profile) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push("cacheLife");
    if (profile != null) {
      calls.push(`cacheLife:${profile}`);
    }
  }
}
