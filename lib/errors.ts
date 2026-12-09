export function formulationRemoval(code: string | undefined): "deleted" | "archive" | "failed" {
  if (code === "23503") {
    return "archive";
  }
  if (code) {
    return "failed";
  }
  return "deleted";
}

export function formulationReturn(returnTo: unknown): "/admin/products" | "/admin/operations" {
  return returnTo === "/admin/operations" ? "/admin/operations" : "/admin/products";
}

export function publishedFlag(value: unknown): boolean {
  return value === "true";
}

export function newsletterResult(code: string | undefined): "joined" | "already" | "failed" {
  if (code === "23505") {
    return "already";
  }
  if (code) {
    return "failed";
  }
  return "joined";
}

export function dbMessage(error: { message: string; code?: string }): string {
  if (error.code === "23505") {
    return "That record already exists.";
  }
  if (error.code === "P0001") {
    return error.message;
  }
  if (error.message.includes("left in this batch") || error.message.includes("not available")) {
    return error.message;
  }
  return "The apothecary could not save that change.";
}
