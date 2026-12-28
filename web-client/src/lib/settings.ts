// settings.json in the factory's repository, which each run and each event reads. See specs/README.md → Settings.
export type Settings = { maxBobcoins: number; owners: string[] };
export const MAX_BOBCOINS = 50;

/** Accounts as typed: GitHub logins separated by commas or spaces, an @ allowed, each once. */
export const logins = (text: string) => [...new Map(text.split(/[\s,]+/).map((t) => t.replace(/^@/, '')).filter(Boolean).map((t) => [t.toLowerCase(), t])).values()];

/** What is wrong with each field, if anything. */
export function problems({ maxBobcoins, owners }: Settings) {
  const odd = owners.find((o) => !/^[a-z\d](?:-?[a-z\d]){0,38}$/i.test(o));
  return {
    maxBobcoins: Number.isInteger(maxBobcoins) && maxBobcoins >= 1 && maxBobcoins <= MAX_BOBCOINS ? undefined : `A whole number from 1 to ${MAX_BOBCOINS}.`,
    owners: !owners.length ? 'At least one account.' : odd ? `${odd} is not a GitHub account name.` : undefined,
  };
}
/** The file's text, laid out as a person would write it. */
export const settingsText = (s: Settings) => `{\n  "maxBobcoins": ${s.maxBobcoins},\n  "owners": [${s.owners.map((o) => JSON.stringify(o)).join(', ')}]\n}\n`;
