export function luminance(color)
{
    let weights;
    let result;
    let value;
    let i;

    weights = [0.2126, 0.7152, 0.0722];
    result = 0;
    for (i = 0; i < 3; i++)
    {
        value = parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
        if (value <= 0.04045)
            value /= 12.92;
        else
            value = ((value + 0.055) / 1.055) ** 2.4;
        result += weights[i] * value;
    }
    return (result);
}

export function contrast(a, b)
{
    return ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
}

export function slabContrast(slab, sky)
{
    let background;

    background = luminance(sky);
    return (Math.max(contrast(background, luminance(slab.ink)), contrast(background, luminance(slab.light))));
}
