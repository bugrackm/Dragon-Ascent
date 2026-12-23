import { translate } from '../i18n.js';

export function counter(node, lang, key, value, duration, start = 0)
{
    function format(amount)
    {
        if (key === 'boss.time')
            return (translate(lang, key, { s: amount.toFixed(1) }));
        return (translate(lang, key, { n: Math.floor(amount) }));
    }

    return ({ node, start, value, duration: value > start ? duration : 0, format, final: format(value) });
}

export function countUp(rows, elapsed)
{
    let row;
    let progress;
    let text;

    for (row of rows)
    {
        text = row.final;
        if (elapsed < row.duration && row.duration)
        {
            progress = Math.max(0, elapsed / row.duration);
            text = row.format(row.start + (row.value - row.start) * (1 - (1 - progress) ** 3));
        }
        if (row.node.textContent !== text)
            row.node.textContent = text;
        elapsed -= row.duration;
    }
    return (elapsed >= 0);
}
