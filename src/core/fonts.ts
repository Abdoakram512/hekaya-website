/**
 * The two typefaces of the film. Nothing is shown, drawn on a canvas or turned into particles before they
 * are here, so no visitor ever sees a letter in a system font.
 */
const FACES = ['500 40px "Reem Kufi"', '700 40px "Reem Kufi"', '400 20px "IBM Plex Sans Arabic"', '500 20px "IBM Plex Sans Arabic"', '600 20px "IBM Plex Sans Arabic"'];
const SAMPLE = 'حكاية ٠١٢ 012';

const load = (): Promise<unknown> => Promise.all(FACES.map((f) => document.fonts.load(f, SAMPLE)));

const arrive = async () => {
  try {
    await load();
  } catch {
    await new Promise((r) => setTimeout(r, 800)); // one dropped connection: ask again
    await load().catch(() => undefined);
  }
};

/** Resolves once they are here (or after 12 s, so a dead connection does not leave a black page for ever). */
export const fontsReady: Promise<void> = Promise.race([arrive(), new Promise<void>((r) => setTimeout(r, 12_000))]).then(() =>
  document.documentElement.classList.add('fonts-in'),
);
