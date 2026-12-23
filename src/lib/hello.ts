/** "Good morning, Test", or without the name when she hasn't given one. */
export function hello(name = '', hour = new Date().getHours()): string {
  const words = hour < 4 ? 'Hello' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${words}, ${name}` : words;
}

export const LONGEST_NAME = 24;
export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, LONGEST_NAME).trim();

/** What to call someone from the full name on their Google account: the first word that isn't an initial. */
export function firstName(full: string): string {
  const words = full.trim().split(/\s+/);
  return cleanName(words.find((w) => w.replace(/\./g, '').length > 1) ?? words[0] ?? '');
}
