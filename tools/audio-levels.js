import { CATALOG, LEVEL_CLASSES } from '../src/audio/catalog.js';
import { ZONES } from '../src/audio/music/arrangement.js';
import { readOptions, renderMusic, renderSound, variantsFor } from './audio-levels-render.js';

function addCell(row, value, outside = false)
{
    let cell;

    cell = row.insertCell();
    cell.textContent = value;
    if (outside)
        cell.className = 'outside';
}

function display(results, reference)
{
    let table, row, target, failures;

    table = document.querySelector('#levels');
    failures = [];
    for (const result of results)
    {
        target = LEVEL_CLASSES[result.class];
        result.targetLufs = reference + target.offset;
        result.offsetFromTargetDb = result.momentaryMaxLufs - result.targetLufs;
        result.pass = Math.abs(result.offsetFromTargetDb) <= target.tolerance && result.truePeakDbtp <= -1;
        if (!result.pass)
            failures.push(result.sound + ' ' + result.variant);
        row = table.insertRow();
        addCell(row, result.sound);
        addCell(row, result.variant);
        addCell(row, result.class);
        addCell(row, result.targetLufs.toFixed(1));
        addCell(row, result.momentaryMaxLufs.toFixed(1));
        addCell(row, result.shortTermMaxLufs.toFixed(1));
        addCell(row, result.samplePeakDbfs.toFixed(1), result.samplePeakDbfs > -1);
        addCell(row, result.truePeakDbtp.toFixed(1), result.truePeakDbtp > -1);
        addCell(row, result.offsetFromTargetDb.toFixed(1), Math.abs(result.offsetFromTargetDb) > target.tolerance);
        if (result.pass)
            addCell(row, 'Pass');
        else
            addCell(row, 'Fail', true);
    }
    window.audioLevelsSummary = { pass: failures.length === 0, failures };
}

async function rewardReference()
{
    let reference, result;

    reference = -Infinity;
    for (const name of Object.keys(CATALOG))
    {
        if (CATALOG[name].class === 'reward')
        {
            for (const variant of Object.keys(CATALOG[name].variants))
            {
                result = await renderSound(name, { variant });
                reference = Math.max(reference, result.momentaryMaxLufs);
            }
        }
    }
    return (reference);
}

async function measureMusic(status, chain)
{
    let table, row, result, results, danger, outside, summary;

    table = document.querySelector('#music-levels');
    document.querySelector('#music-section').hidden = false;
    results = [];
    summary = window.audioLevelsSummary;
    for (const zone of Object.keys(ZONES))
    {
        for (danger = 0; danger <= Number(zone === 'nebula'); danger++)
        {
            status.textContent = 'Rendering 16 bars of ' + zone + '…';
            result = await renderMusic(zone, danger, chain);
            outside = zone === 'nebula' && !danger && Math.abs(result.integratedLufs + 24) > 2;
            result.pass = !outside && result.truePeakDbtp <= -1;
            if (!result.pass)
            {
                summary.pass = false;
                summary.failures.push('Music ' + zone + (danger ? ' danger' : ''));
            }
            results.push(result);
            row = table.insertRow();
            addCell(row, zone);
            addCell(row, danger ? 'On' : 'Off');
            addCell(row, result.integratedLufs.toFixed(1), outside);
            addCell(row, result.truePeakDbtp.toFixed(1), result.truePeakDbtp > -1);
            addCell(row, result.peakVoices);
            addCell(row, result.pass ? 'Pass' : 'Fail', !result.pass);
        }
    }
    window.musicLevels = results;
    console.log(JSON.stringify(results));
}

async function main()
{
    let status, results, result, reference, options;

    status = document.querySelector('#status');
    options = readOptions(window.location.search);
    results = [];
    reference = -Infinity;
    if (options.sound !== null || !options.chain)
        reference = await rewardReference();
    for (const name of Object.keys(CATALOG))
    {
        if (options.sound !== null && options.sound !== name)
            continue;
        for (const variant of variantsFor(name, options))
        {
            status.textContent = 'Rendering ' + name + ' ' + variant + '…';
            result = await renderSound(name, { ...options, variant });
            results.push(result);
            if (options.sound === null && options.chain && result.class === 'reward')
                reference = Math.max(reference, result.momentaryMaxLufs);
        }
    }
    display(results, reference);
    if (options.sound === null)
        await measureMusic(status, options.chain);
    status.textContent = 'Loudest full reward ' + reference.toFixed(1) + ' LUFS (goal about −10). '
        + 'Positive offsets are louder than the class target. Peak ceiling −1 dBTP.';
    if (options.layer !== null)
        status.textContent += ' Showing layer ' + options.layer + ' against the full sound target.';
    if (!options.chain)
        status.textContent += ' Compressor and peak ceiling bypassed.';
    window.audioLevels = results;
    console.log(JSON.stringify(results));
}

main().catch(function (error)
{
    let status;

    status = document.querySelector('#status');
    status.textContent += ' Failed. ' + error.message;
    console.error(error);
});
