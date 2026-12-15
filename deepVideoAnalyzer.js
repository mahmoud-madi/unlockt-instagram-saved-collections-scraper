/**
 * Deep Video Analyzer - measured (not guessed) video facts using FFmpeg/FFprobe.
 * Produces: probe info, scene cuts, pacing stats, audio loudness/silence stats,
 * and a size-capped proxy MP4 that can be sent directly to Gemini (video + audio).
 * Windows 11 / i7-10510U friendly: veryfast preset, low resolution proxy, 90s cap.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const TEMP_DIR = path.join(__dirname, 'data', 'temp_deep');
const MAX_SECONDS = 90;
const MAX_PROXY_BYTES = 17 * 1024 * 1024; // keep inline request under Gemini's ~20MB limit

function run(cmd, args, { timeoutMs = 120000 } = {}) {
    return new Promise((resolve) => {
        let out = '', err = '';
        let done = false;
        let proc;
        try { proc = spawn(cmd, args, { windowsHide: true }); } catch (e) { return resolve({ code: -1, out, err: e.message }); }
        const timer = setTimeout(() => { if (!done) { try { proc.kill('SIGKILL'); } catch (_) {} } }, timeoutMs);
        proc.stdout.on('data', d => { out += d.toString(); });
        proc.stderr.on('data', d => { err += d.toString(); });
        proc.on('close', code => { done = true; clearTimeout(timer); resolve({ code, out, err }); });
        proc.on('error', e => { done = true; clearTimeout(timer); resolve({ code: -1, out, err: e.message }); });
    });
}

async function probe(videoPath) {
    const r = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=codec_type,width,height,r_frame_rate', '-of', 'json', videoPath], { timeoutMs: 20000 });
    try {
        const j = JSON.parse(r.out);
        const v = (j.streams || []).find(s => s.codec_type === 'video') || {};
        const a = (j.streams || []).find(s => s.codec_type === 'audio');
        let fps = 0;
        if (v.r_frame_rate && v.r_frame_rate.includes('/')) {
            const [n, d] = v.r_frame_rate.split('/').map(Number);
            fps = d ? n / d : 0;
        }
        return {
            durationSec: Number(j.format?.duration || 0),
            width: v.width || 0,
            height: v.height || 0,
            fps: Math.round(fps * 10) / 10,
            hasAudio: !!a,
            bitrateKbps: Math.round(Number(j.format?.bit_rate || 0) / 1000)
        };
    } catch (_) {
        return { durationSec: 0, width: 0, height: 0, fps: 0, hasAudio: true, bitrateKbps: 0 };
    }
}

async function detectScenes(videoPath, threshold = 0.3) {
    const r = await run('ffmpeg', ['-hide_banner', '-t', String(MAX_SECONDS), '-i', videoPath, '-an',
        '-vf', `scale=320:-2,select='gt(scene,${threshold})',showinfo`, '-f', 'null', '-'], { timeoutMs: 120000 });
    const cuts = [];
    const re = /pts_time:([0-9.]+)/g;
    let m;
    while ((m = re.exec(r.err)) !== null) {
        const t = parseFloat(m[1]);
        if (!isNaN(t) && t > 0.15) cuts.push(Math.round(t * 100) / 100);
    }
    return cuts;
}

async function audioStats(videoPath) {
    const r = await run('ffmpeg', ['-hide_banner', '-t', String(MAX_SECONDS), '-i', videoPath, '-vn',
        '-af', 'volumedetect,silencedetect=noise=-35dB:d=0.4', '-f', 'null', '-'], { timeoutMs: 90000 });
    const mean = /mean_volume:\s*(-?[0-9.]+) dB/.exec(r.err);
    const max = /max_volume:\s*(-?[0-9.]+) dB/.exec(r.err);
    const silences = [];
    const reS = /silence_start:\s*(-?[0-9.]+)/g, reE = /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/g;
    let m, starts = [];
    while ((m = reS.exec(r.err)) !== null) starts.push(Math.max(0, parseFloat(m[1])));
    let i = 0;
    while ((m = reE.exec(r.err)) !== null) {
        silences.push({ start: starts[i] ?? 0, end: parseFloat(m[1]), duration: parseFloat(m[2]) });
        i++;
    }
    return {
        meanVolumeDb: mean ? parseFloat(mean[1]) : null,
        maxVolumeDb: max ? parseFloat(max[1]) : null,
        silences,
        silentSeconds: Math.round(silences.reduce((s, x) => s + x.duration, 0) * 10) / 10,
        firstSoundAtSec: silences.length && silences[0].start < 0.1 ? Math.round(silences[0].end * 100) / 100 : 0
    };
}

async function buildProxy(videoPath, id) {
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
    const safe = String(id).replace(/[^a-zA-Z0-9_-]/g, '_');
    for (const [h, crf] of [[720, 32], [480, 34], [360, 36]]) {
        const out = path.join(TEMP_DIR, `${safe}_${h}.mp4`);
        const r = await run('ffmpeg', ['-hide_banner', '-y', '-t', String(MAX_SECONDS), '-i', videoPath,
            '-vf', `scale=-2:'min(${h},ih)',fps=12`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf),
            '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-movflags', '+faststart', out], { timeoutMs: 240000 });
        if (r.code === 0 && fs.existsSync(out)) {
            const size = fs.statSync(out).size;
            if (size <= MAX_PROXY_BYTES) return { path: out, size, height: h };
            try { fs.unlinkSync(out); } catch (_) {}
        }
    }
    return null;
}

function classifyPacing(avgShotLen, cutsPerMin) {
    if (!avgShotLen) return 'single_take_or_static';
    if (avgShotLen < 1.2) return 'hyper_fast (<1.2s per shot)';
    if (avgShotLen < 2.5) return 'fast (1.2-2.5s per shot)';
    if (avgShotLen < 5) return 'moderate (2.5-5s per shot)';
    return 'slow_cinematic (>5s per shot)';
}

/**
 * Run all measurements in parallel-ish (sequential on weak CPUs to avoid thrash).
 */
async function measure(videoPath, id) {
    const info = await probe(videoPath);
    const dur = Math.min(info.durationSec || 0, MAX_SECONDS);
    const cuts = await detectScenes(videoPath);
    const audio = info.hasAudio ? await audioStats(videoPath) : { meanVolumeDb: null, maxVolumeDb: null, silences: [], silentSeconds: 0, firstSoundAtSec: 0 };

    const shotCount = cuts.length + 1;
    const avgShotLen = dur ? Math.round((dur / shotCount) * 100) / 100 : 0;
    const cutsFirst3 = cuts.filter(t => t <= 3).length;
    const cutsPerMin = dur ? Math.round((cuts.length / dur) * 60 * 10) / 10 : 0;
    const shotLengths = [];
    let prev = 0;
    [...cuts, dur].forEach(t => { if (t > prev) shotLengths.push(Math.round((t - prev) * 100) / 100); prev = t; });

    // Pacing trend: compare average shot length in first vs last third
    const third = dur / 3;
    const early = cuts.filter(t => t <= third).length, late = cuts.filter(t => t > 2 * third).length;
    const trend = !cuts.length ? 'no_cuts' : (late > early * 1.3 ? 'accelerating' : (early > late * 1.3 ? 'decelerating' : 'steady'));

    return {
        probe: info,
        analyzedSeconds: Math.round(dur * 10) / 10,
        cutTimestamps: cuts,
        shotCount,
        avgShotLengthSec: avgShotLen,
        longestShotSec: shotLengths.length ? Math.max(...shotLengths) : dur,
        shortestShotSec: shotLengths.length ? Math.min(...shotLengths) : dur,
        cutsInFirst3s: cutsFirst3,
        cutsPerMinute: cutsPerMin,
        pacingClass: classifyPacing(avgShotLen, cutsPerMin),
        pacingTrend: trend,
        audio,
        silenceRatioPct: dur ? Math.round((audio.silentSeconds / dur) * 1000) / 10 : 0
    };
}

function cleanupTemp(files = []) {
    files.forEach(f => { try { if (f && fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {} });
}

module.exports = { measure, buildProxy, cleanupTemp, MAX_SECONDS };

