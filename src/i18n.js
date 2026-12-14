export const LANGUAGES = Object.freeze(['tr', 'en']);

export const STRINGS = Object.freeze({
    tr: Object.freeze({
        'app.title': 'Dragon Ascent',
        'hud.floor': 'Kat',
        'hud.speed': 'Hız',
        'hud.hurry': 'ACELE ET!',
        'aria.playfield': 'Kule oyun alanı',
        'aria.coins': 'Ata pulu: {n}',
        'aria.mute': 'Sesi kapat',
        'aria.slots': 'Eşya yuvaları',
        'aria.slot': 'Yuva {n}: {item}',
        'aria.slot_empty': 'boş',
        'item.boost': 'Rüzgâr Runu',
        'item.magnet': 'Mıknatıs Taşı',
        'item.wings': 'Kanat Amblemi',
        'item.fire': 'Ateş Küresi',
        'item.dash': 'Rüzgâr Oku',
        'status.move': 'Sol / sağ tarafa basılı tut',
        'status.start': 'Başlamak için dokun',
        'status.continue': 'Devam etmek için dokun',
        'status.dead_wait': 'Kat {n}',
        'status.dead_retry': 'Kat {n} — tekrar için dokun',
        'status.best': 'Bu oturumdaki en iyi kat: {n}',
        'zone.valley': 'Vadi',
        'zone.clouds': 'Bulutlar',
        'zone.sunset': 'Gün Batımı',
        'zone.storm': 'Fırtına',
        'zone.night': 'Gece',
        'zone.aurora': 'Aurora',
        'zone.space': 'Uzayın Kıyısı',
        'zone.nebula': 'Nebula',
    }),
    en: Object.freeze({
        'app.title': 'Dragon Ascent',
        'hud.floor': 'Floor',
        'hud.speed': 'Speed',
        'hud.hurry': 'HURRY UP!',
        'aria.playfield': 'Tower playfield',
        'aria.coins': 'Elder scales: {n}',
        'aria.mute': 'Mute sound',
        'aria.slots': 'Item slots',
        'aria.slot': 'Slot {n}: {item}',
        'aria.slot_empty': 'empty',
        'item.boost': 'Wind Rune',
        'item.magnet': 'Lodestone',
        'item.wings': 'Wing Emblem',
        'item.fire': 'Fire Orb',
        'item.dash': 'Wind Arrow',
        'status.move': 'Hold left / right side to move',
        'status.start': 'Tap to start',
        'status.continue': 'Tap to continue',
        'status.dead_wait': 'Floor {n}',
        'status.dead_retry': 'Floor {n} — tap to retry',
        'status.best': 'Best floor {n} this session',
        'zone.valley': 'Valley',
        'zone.clouds': 'Clouds',
        'zone.sunset': 'Sunset',
        'zone.storm': 'Storm',
        'zone.night': 'Night',
        'zone.aurora': 'Aurora',
        'zone.space': 'Edge of Space',
        'zone.nebula': 'Nebula',
    }),
});

export function pickLanguage(preferred_list)
{
    let first;

    first = preferred_list?.[0];
    if (typeof first === 'string' && first.toLowerCase().startsWith('tr'))
        return ('tr');
    return ('en');
}

export function resolveLanguage(url_choice, saved_choice, preferred_list)
{
    if (LANGUAGES.includes(url_choice))
        return (url_choice);
    if (LANGUAGES.includes(saved_choice))
        return (saved_choice);
    return (pickLanguage(preferred_list));
}

export function translate(lang, key, params = {})
{
    let strings;
    let text;
    let names;
    let i;

    strings = STRINGS.en;
    if (LANGUAGES.includes(lang))
        strings = STRINGS[lang];
    if (!Object.hasOwn(strings, key))
        return (key);
    text = strings[key];
    names = Object.keys(params);
    i = 0;
    while (i < names.length)
    {
        text = text.replaceAll('{' + names[i] + '}', String(params[names[i]]));
        i++;
    }
    return (text);
}
