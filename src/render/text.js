import { translate } from '../i18n.js';

export function applyStaticText(root, lang)
{
    let element;
    let params;

    for (element of root.querySelectorAll('[data-i18n]'))
        element.textContent = translate(lang, element.dataset.i18n);
    for (element of root.querySelectorAll('[data-i18n-label]'))
    {
        params = { n: element.dataset.i18nN };
        element.setAttribute('aria-label', translate(lang, element.dataset.i18nLabel, params));
    }
}
