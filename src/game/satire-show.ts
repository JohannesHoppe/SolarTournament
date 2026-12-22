import type { AdProvider } from './sponsors';
import { brandGlow, logoSvg } from '../view/logos';
import { AD_SECONDS, ADS, unbroken } from './satire-ads';
import { t } from '../i18n/i18n';
import { Hologram } from '../view/hologram';
import { productModel, productSwing } from '../view/products';

/**
 * Shows the invented sponsors (see game/satire-ads) one after the other, in a fresh order every
 * session, each presenting its product as a hologram (see view/hologram); where WebGL cannot be
 * had, its small picture instead.
 */
export class SatireAds implements AdProvider {
  private readonly order = ADS.map((_, i) => i).sort(() => Math.random() - 0.5);
  private next = 0;

  render(slot: HTMLElement): Promise<void> {
    const ad = ADS[this.order[this.next++ % this.order.length]];
    const card = document.createElement('div');
    card.className = 'satire-ad';
    const color = brandGlow(ad.logo);
    card.style.setProperty('--brand', color);
    card.innerHTML = `
      <span class="ad-label">${t('Advertisement')}</span>
      <div class="satire-show"><svg class="satire-art" viewBox="0 0 100 100" aria-hidden="true">${ad.art}</svg></div>
      <strong class="satire-brand">${logoSvg(ad.logo)}<span></span></strong>
      <p class="satire-slogan"></p>
      <p class="satire-fine"></p>
      <div class="satire-progress"><span style="animation-duration: ${AD_SECONDS}s"></span></div>`;
    // the logo is a picture; the name beside it is for those who hear the page
    card.querySelector('.satire-brand span')!.textContent = t(ad.brand);
    card.querySelector('.satire-slogan')!.textContent = unbroken(t(ad.slogan));
    card.querySelector('.satire-fine')!.textContent = unbroken(t(ad.fine));
    slot.replaceChildren(card);
    const hologram = Hologram.shared();
    if (hologram) {
      try {
        hologram.show(card.querySelector('.satire-show')!, productModel(ad.product), color, productSwing(ad.product));
      } catch (error) {
        console.warn('Hologram failed', error);
      }
    }
    return new Promise((resolve) => setTimeout(resolve, AD_SECONDS * 1000));
  }

  stop() {
    Hologram.shared()?.stop();
  }
}
