export function floorAtHeight(height, floor_gap)
{
    return (Math.ceil(height / floor_gap));
}

export function stageAt(height, stage_heights)
{
    let i;

    for (i = 0; i < stage_heights.length; i++)
    {
        if (height < stage_heights[i])
            break;
    }
    return (i - 1);
}
