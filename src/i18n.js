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
        'zeryn.name': 'Zeryn',
        'zeryn.welcome.first': 'Hoş geldin. Ben Zeryn, yaşayan en önemli ejderha. Kor\'dan önce sana tırmanmayı öğreteyim.',
        'zeryn.welcome.again.1': 'Hoş geldin. Yine mi sen? İyi. Kor bekliyor.',
        'zeryn.welcome.again.2': 'Hoş geldin. Bugün daha yükseğe çıkıyoruz. Ben öyle dedim.',
        'zeryn.welcome.again.3': 'Hoş geldin. Pullarımı parlattım, sen de parmaklarını ısıt.',
        'zeryn.zone.clouds': 'Bulutgezenlerin katı. Adaları merdivene zincirlemişler. Akıllıca.',
        'zeryn.zone.sunset': 'Akşam Keşişleri burada susarmış. Ben susmam.',
        'zeryn.zone.storm': 'Şimşek Demircileri. Kelepçeler, yaylar... hepsi onların işi.',
        'zeryn.zone.night': 'Yıldızsayanlar gökyüzünü haritalamış. Beni de saysınlar.',
        'zeryn.zone.aurora': 'Işıkdokuyanların kristali uzun dayanmaz. Acele et.',
        'zeryn.zone.space': 'Gökmimarlar merdiveni göğün dışına taşımış. Nefesimi tutuyorum.',
        'zeryn.zone.nebula': 'Ata Yuvası... boş. Ama basamaklar devam ediyor.',
        'zeryn.lap': 'Demek bitmiyor. İyi. Ben de bitmem.',
        'zeryn.hurry': 'Kor ensemde. Bunu sevmiyorum.',
        'zeryn.item.boost': 'Rüzgâr Runu! Sıkı tutun.',
        'zeryn.item.magnet': 'Mıknatıs Taşı. Pullar, bana gelin.',
        'zeryn.item.wings': 'Kanat Amblemi. Havada bir çırpış daha.',
        'zeryn.item.fire': 'Ateş Küresi. Yakmaya hazırım.',
        'zeryn.item.dash': 'Rüzgâr Oku. Yana fırlamaya hazırım.',
        'zeryn.death.1': 'Bir daha. Bu sefer düzgün.',
        'zeryn.death.2': 'Kor\'a yem olmak bana yakışmaz.',
        'zeryn.death.3': 'Kalk. Efsaneler bir kere düşmekle bitmez.',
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
        'zeryn.name': 'Zeryn',
        'zeryn.welcome.first': 'Welcome. I\'m Zeryn, the most important dragon alive. Before the Ember wakes, let me teach you to climb.',
        'zeryn.welcome.again.1': 'Welcome back. You again? Good. The Ember is waiting.',
        'zeryn.welcome.again.2': 'Welcome. Today we climb higher. I said so.',
        'zeryn.welcome.again.3': 'Welcome. I polished my scales. Warm up your fingers.',
        'zeryn.zone.clouds': 'The Cloudfarers\' floors. They chained islands to the Stair. Clever.',
        'zeryn.zone.sunset': 'The Dusk Monks kept silent here. I won\'t.',
        'zeryn.zone.storm': 'The Stormsmiths. Clamps, springs... all their work.',
        'zeryn.zone.night': 'The Starcounters mapped the sky. They should count me too.',
        'zeryn.zone.aurora': 'The Lightweavers\' crystal won\'t last. Hurry.',
        'zeryn.zone.space': 'The Skywrights built past the sky. I\'m holding my breath.',
        'zeryn.zone.nebula': 'The Elder Roost... empty. But the steps go on.',
        'zeryn.lap': 'So it doesn\'t end. Good. Neither do I.',
        'zeryn.hurry': 'The Ember\'s on my tail. I hate that.',
        'zeryn.item.boost': 'A Wind Rune! Hold on tight.',
        'zeryn.item.magnet': 'A Lodestone. Scales, come to me.',
        'zeryn.item.wings': 'Wing Emblem. One more flap in the air.',
        'zeryn.item.fire': 'Fire Orb. Ready to burn.',
        'zeryn.item.dash': 'Wind Arrow. Ready to dash.',
        'zeryn.death.1': 'Again. Properly this time.',
        'zeryn.death.2': 'Ember food? Not a good look for me.',
        'zeryn.death.3': 'Get up. Legends don\'t end with one fall.',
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
