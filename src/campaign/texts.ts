import { currentLocale } from '../i18n/i18n';

/** A sum of Solar Coins as the Host's language writes it (1,000 / 1.000 / 1 000). */
export const coinText = (coins: number) => coins.toLocaleString(currentLocale());
