const KEYS = new Set(['W', 'A', 'D', '1', '2', '←', '→', '↑', 'Space']);

// Shows the key names inside a hint as key caps; everything else stays plain text.
export function showKeys(node, text)
{
    let parts;
    let plain;
    let word;
    let cap;

    parts = [];
    plain = '';
    for (word of text.split(/(\s+)/))
    {
        if (!KEYS.has(word))
        {
            plain += word;
            continue;
        }
        if (plain)
            parts.push(plain);
        plain = '';
        cap = document.createElement('kbd');
        cap.textContent = word;
        parts.push(cap);
    }
    if (plain)
        parts.push(plain);
    node.replaceChildren(...parts);
}
