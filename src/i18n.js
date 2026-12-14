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
        'stage.0': 'Yavru',
        'stage.1': 'Genç',
        'stage.2': 'Ergen',
        'stage.3': 'Efsane',
        'upgrade.magnetTime': 'Mıknatıs süresi',
        'upgrade.magnetRadius': 'Mıknatıs çekimi',
        'status.move': 'Sol / sağ tarafa basılı tut',
        'status.start': 'Başlamak için dokun',
        'status.continue': 'Devam etmek için dokun',
        'status.dead_wait': 'Kat {n}',
        'status.dead_retry': 'Kat {n} — tekrar için dokun',
        'status.best': 'Bu oturumdaki en iyi kat: {n}',
        'death.cause.ember': 'Kor yetişti',
        'death.cause.flyer': 'Bir Kül wyvern\'i seni aşağı itti',
        'death.cause.bobber': 'Bir Kül sporu seni aşağı itti',
        'death.cause.crumble': 'Basamak altında çöktü',
        'death.cause.vanish': 'Kristal basamak eridi',
        'death.cause.fall': 'Uzun bir düşüş',
        'debug.my_fault': 'Benim hatam',
        'debug.game_fault': 'Oyunun hatası',
        'zone.valley': 'Vadi',
        'zone.clouds': 'Bulutlar',
        'zone.sunset': 'Gün Batımı',
        'zone.storm': 'Fırtına',
        'zone.night': 'Gece',
        'zone.aurora': 'Aurora',
        'zone.space': 'Uzayın Kıyısı',
        'zone.nebula': 'Nebula',
        'tut.run': 'Ben kendim zıplarım. Sen beni sağa sola koştur.',
        'tut.speed': 'Hızlandıkça daha yükseğe zıplarım. Hadi, gaza bas!',
        'tut.wings_open': 'Kanatlarım açıldı! İşte şimdi uçuyoruz.',
        'tut.wall': 'Duvara çarpınca sekerim, hızım kaybolmaz. Kullan bunu.',
        'tut.boost': 'Mavi parıltıyı gördün mü? Rüzgâr Runu. Değince beni yukarı fırlatır.',
        'tut.magnet': 'Mıknatıs Taşı: Ata pullarını bana çeker. Pullar benim, unutma.',
        'tut.claws': 'Emanetleri pençelerime alırım. İki pençem var, ikisini de doldur.',
        'tut.use_wings': 'Kanat Amblemi: havadayken bir kez daha kanat çırparım. Şimdi kullan!',
        'tut.fire': 'Bir Kül wyvern\'i! Ateş Küresi\'yle etrafımı yakarım. Kül et onu!',
        'tut.dash': 'Rüzgâr Oku: yana doğru fırlarım. Dene!',
        'tut.later': 'Pekâlâ, sonra denersin. Devam.',
        'tut.ember': 'Aşağıdaki Kor uyanıyor. Yakalarsa biter. Tırman!',
        'tut.done': 'Fena değil. Şimdi gerçek tırmanış. Hazır olunca dokun.',
        'tut.skip': 'Atla',
        'hint.move.touch': 'Ekranın sol / sağ yarısına basılı tut',
        'hint.move.keys': '← → ya da A / D',
        'hint.use.touch': 'Kullanmak için yukarı fiske at',
        'hint.use.keys': 'Kullanmak için Space ya da ↑',
        'hint.select.touch': 'Seçmek için yuvaya dokun',
        'hint.select.keys': 'Seçmek için 1 / 2',
        'hint.dash.touch': 'Rüzgâr Oku seçiliyken yana hızlı kaydır',
        'hint.dash.keys': 'Rüzgâr Oku seçiliyken Space ya da ↑',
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
        'zeryn.death.flyer': 'O wyvern\'i unutmayacağım.',
        'zeryn.death.bobber': 'Sporlar... Pullarıma yapıştılar. İğrenç.',
        'zeryn.death.crumble': 'Basamak çürükmüş. Benim suçum değil.',
        'zeryn.death.vanish': 'Kristal eridi. Bir dahakine daha hızlı ol.',
        'zeryn.death.fall': 'Aşağı bakma demiştim. Demedim mi? Diyorum.',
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
        'stage.0': 'Hatchling',
        'stage.1': 'Young',
        'stage.2': 'Adolescent',
        'stage.3': 'Legend',
        'upgrade.magnetTime': 'Lodestone time',
        'upgrade.magnetRadius': 'Lodestone pull',
        'status.move': 'Hold left / right side to move',
        'status.start': 'Tap to start',
        'status.continue': 'Tap to continue',
        'status.dead_wait': 'Floor {n}',
        'status.dead_retry': 'Floor {n} — tap to retry',
        'status.best': 'Best floor {n} this session',
        'death.cause.ember': 'The Ember caught you',
        'death.cause.flyer': 'An ash wyvern knocked you down',
        'death.cause.bobber': 'An ash spore knocked you down',
        'death.cause.crumble': 'A step crumbled under you',
        'death.cause.vanish': 'A crystal step faded away',
        'death.cause.fall': 'A long fall',
        'debug.my_fault': 'My fault',
        'debug.game_fault': 'Game\'s fault',
        'zone.valley': 'Valley',
        'zone.clouds': 'Clouds',
        'zone.sunset': 'Sunset',
        'zone.storm': 'Storm',
        'zone.night': 'Night',
        'zone.aurora': 'Aurora',
        'zone.space': 'Edge of Space',
        'zone.nebula': 'Nebula',
        'tut.run': 'I jump on my own. You make me run.',
        'tut.speed': 'The faster I run, the higher I jump. Speed up!',
        'tut.wings_open': 'Wings open! Now we fly.',
        'tut.wall': 'I bounce off walls without losing speed. Use it.',
        'tut.boost': 'See that blue glow? A Wind Rune. Touch it and I shoot upward.',
        'tut.magnet': 'A Lodestone pulls the Elder Scales to me. The scales are mine.',
        'tut.claws': 'I carry relics in my claws. Two claws. Fill both.',
        'tut.use_wings': 'Wing Emblem: one more flap in mid-air. Use it now!',
        'tut.fire': 'An ash wyvern! With the Fire Orb I burn all around me. Burn it!',
        'tut.dash': 'Wind Arrow: I dash sideways. Try it!',
        'tut.later': 'Fine, you\'ll try it later. Moving on.',
        'tut.ember': 'The Ember below is waking. If it catches us, it\'s over. Climb!',
        'tut.done': 'Not bad. Now the real climb. Tap when ready.',
        'tut.skip': 'Skip',
        'hint.move.touch': 'Hold the left / right half of the screen',
        'hint.move.keys': '← → or A / D',
        'hint.use.touch': 'Flick up to use',
        'hint.use.keys': 'Space or ↑ to use',
        'hint.select.touch': 'Tap a slot to choose',
        'hint.select.keys': '1 / 2 to choose',
        'hint.dash.touch': 'With the Wind Arrow selected, swipe sideways fast',
        'hint.dash.keys': 'With the Wind Arrow selected, Space or ↑',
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
        'zeryn.death.flyer': 'I\'ll remember that wyvern.',
        'zeryn.death.bobber': 'Spores... stuck to my scales. Disgusting.',
        'zeryn.death.crumble': 'The step was rotten. Not my fault.',
        'zeryn.death.vanish': 'The crystal melted. Be quicker next time.',
        'zeryn.death.fall': 'I told you not to look down. Didn\'t I? I\'m saying it now.',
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
