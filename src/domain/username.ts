/** A Turkish keyboard writes "İPEK" and a phone "Ipek": all of them are the same name. */
export const cleanName = (username: string): string =>
  username.trim().toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/\s+/g, ' ');

/** Short on purpose, for a phone; the server makes up for it by allowing few wrong tries. */
export const MIN_PASSWORD = 4;
