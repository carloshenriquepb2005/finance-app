/** Longest description a person can type for an entry. */
export const DESCRIPTION_MAX_LENGTH = 50;

/** Cuts text from the AI or a bank statement to what an entry may hold. */
export const clipDescription = (text: string) =>
  text.replace(/\s+/g, " ").trim().slice(0, DESCRIPTION_MAX_LENGTH);
