import { translate } from '../i18n.js';

function createBump(node, motion, step = 1)
{
    let active;

    function cancel()
    {
        active?.cancel();
        active = null;
    }

    motion.onReduce(cancel);
    return (function bump(value)
    {
        let previous;

        previous = Number(node.textContent);
        if (motion.reduced || value < previous)
        {
            cancel();
            return;
        }
        if (Math.floor(value / step) <= Math.floor(previous / step))
            return;
        active?.cancel();
        active = node.animate([
            { transform: 'scale(1)' },
            { transform: 'scale(1.24)', offset: 0.32 },
            { transform: 'scale(1)' },
        ], { duration: motion.bump, easing: 'ease-out' });
    });
}

export function createCounters(root, motion)
{
    let floor;
    let coins;
    let coin_count;
    let bump_floor;
    let bump_coins;

    floor = root.querySelector('#floor');
    coins = root.querySelector('#coins');
    coin_count = root.querySelector('#coin-count');
    bump_floor = createBump(floor, motion, 10);
    bump_coins = createBump(coin_count, motion);

    return (function update(game, lang)
    {
        if (floor.textContent !== String(game.floor))
        {
            bump_floor(game.floor);
            floor.textContent = String(game.floor);
        }
        if (coin_count.textContent !== String(game.coins))
        {
            bump_coins(game.coins);
            coin_count.textContent = String(game.coins);
            coins.dataset.i18nN = coin_count.textContent;
            coins.setAttribute('aria-label', translate(lang, 'aria.coins', { n: game.coins }));
        }
    });
}
