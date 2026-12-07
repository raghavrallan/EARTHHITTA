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
