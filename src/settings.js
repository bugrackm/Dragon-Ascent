import { LANGUAGES } from './i18n.js';
import { FLIGHT_CONTROLS } from './stick.js';
import { MENU_THEMES } from './theme.js';

// Settings picked from a fixed list; each key is also the menu action that changes it, except the language.
export const CHOICES = Object.freeze({ theme: MENU_THEMES, flight: FLIGHT_CONTROLS });

export function defaultSettings()
{
    return ({ lang: null, theme: 'auto', flight: 'stick', music: 0.5, sfx: 0.5, muted: false });
}

export function restoreSettings(settings, data)
{
    let key;

    if (LANGUAGES.includes(data?.lang))
        settings.lang = data.lang;
    for (key of Object.keys(CHOICES))
    {
        if (CHOICES[key].includes(data?.[key]))
            settings[key] = data[key];
    }
    for (key of ['music', 'sfx'])
    {
        if (Number.isFinite(data?.[key]))
            settings[key] = Math.min(1, Math.max(0, data[key]));
    }
    settings.muted = data?.muted === true;
}
