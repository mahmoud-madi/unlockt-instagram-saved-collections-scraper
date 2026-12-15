/**
 * Deep Forensics v3 renderer: Timeline, Voice & Audio, Scorecard & Strategy panes.
 * Exposes window.buildDeepForensicPanes(analysis, escapeFn) -> { tabs, panes }
 */
(function () {
    const scoreColor = s => (s >= 75 ? '#34d399' : s >= 50 ? '#fbbf24' : '#f87171');
    const box = (title, body, color = '#c084fc') => `
        <div class="forensic-box">
            <span class="forensic-box-title" style="color:${color};">${title}</span>
            <div class="forensic-box-text">${body}</div>
        </div>`;
    const chip = (label, val) => `<span style="background:rgba(15,23,42,0.8);border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:5px 10px;font-size:12px;color:#cbd5e1;"><span style="color:#94a3b8;">${label}:</span> <b style="color:#fff;">${val}</b></span>`;

    window.buildDeepForensicPanes = function (a, esc) {
        const m = a.measured || null;
        const hasTimeline = Array.isArray(a.scene_timeline) && a.scene_timeline.length > 0;
        const hasVoice = !!(a.transcript || a.audio_analysis || a.on_screen_text_timeline);
        const hasScore = !!(a.scorecard || a.psychology || a.improvement_playbook);
        if (!hasTimeline && !hasVoice && !hasScore && !m) {
            return { tabs: '', panes: '' };
        }
        const wrap = 'direction: rtl; text-align: right; display: flex; flex-direction: column; gap: 14px;';

        /* ---------- TIMELINE ---------- */
        let timeline = '';
        if (m) {
            const dur = m.analyzedSeconds || 1;
            const markers = (m.cutTimestamps || []).map(t =>
                `<span title="Cut @ ${t}s" style="position:absolute;left:${Math.min(99.5, (t / dur) * 100)}%;top:0;bottom:0;width:2px;background:#f472b6;"></span>`).join('');
            const first3 = Math.min(100, (3 / dur) * 100);
            timeline += `
                <div style="display:flex;flex-wrap:wrap;gap:8px;direction:ltr;">
                    ${chip('Shots', m.shotCount)}${chip('Cuts', (m.cutTimestamps || []).length)}
                    ${chip('Avg shot', m.avgShotLengthSec + 's')}${chip('Cuts in first 3s', m.cutsInFirst3s)}
                    ${chip('Cuts/min', m.cutsPerMinute)}${chip('Pacing', esc(m.pacingClass))}${chip('Trend', esc(m.pacingTrend))}
                    ${chip('Resolution', `${m.probe.width}x${m.probe.height}@${m.probe.fps}`)}${chip('Length', dur + 's')}
                </div>
                <div class="forensic-box" style="direction:ltr;">
                    <span class="forensic-box-title" style="color:#f472b6;">✂️ Measured cut map (FFmpeg scene detection)</span>
                    <div style="position:relative;height:30px;background:rgba(30,41,59,0.9);border-radius:6px;margin-top:8px;overflow:hidden;">
                        <div title="Hook window 0-3s" style="position:absolute;left:0;top:0;bottom:0;width:${first3}%;background:rgba(56,189,248,0.18);"></div>
                        ${markers}
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#94a3b8;margin-top:4px;"><span>0s (blue = hook window)</span><span>${dur}s</span></div>
                </div>`;
        }
        if (a.pacing_analysis) {
            timeline += `<div class="forensic-grid-2">
                ${box('🎯 حكم الإيقاع', esc(a.pacing_analysis.verdict || ''), '#38bdf8')}
                ${box('🧲 كيف يخدم الإيقاع الاحتفاظ بالمشاهد', esc(a.pacing_analysis.how_pacing_serves_retention || ''), '#4ade80')}
            </div>${a.pacing_analysis.weak_spots ? box('⚠️ نقاط ضعف الإيقاع', esc(a.pacing_analysis.weak_spots), '#fbbf24') : ''}`;
        }
        if (hasTimeline) {
            timeline += `<div class="forensic-box"><span class="forensic-box-title" style="color:#c084fc;">🎞️ تشريح مشهد بمشهد (Scene-by-Scene)</span>
                <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px;">
                ${a.scene_timeline.map((s, i) => `
                    <div style="background:rgba(15,23,42,0.7);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 12px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;direction:ltr;">
                            <b style="color:#fff;font-size:12.5px;">#${i + 1} · ${esc(String(s.start_s))}s → ${esc(String(s.end_s))}s</b>
                            <span style="font-size:10.5px;padding:2px 8px;border-radius:10px;background:rgba(168,85,247,0.2);color:#d8b4fe;font-weight:700;">${esc(s.retention_role || '')}</span>
                        </div>
                        <div style="font-size:13px;color:#e2e8f0;margin-top:6px;line-height:1.5;">${esc(s.shot_description || '')}</div>
                        ${s.camera_and_editing ? `<div style="font-size:12px;color:#94a3b8;margin-top:4px;">🎥 ${esc(s.camera_and_editing)}</div>` : ''}
                        ${s.on_screen_text ? `<div style="font-size:12px;color:#38bdf8;margin-top:4px;">🔤 ${esc(s.on_screen_text)}</div>` : ''}
                        ${s.audio ? `<div style="font-size:12px;color:#34d399;margin-top:4px;">🔊 ${esc(s.audio)}</div>` : ''}
                    </div>`).join('')}
                </div></div>`;
        }

        /* ---------- VOICE & AUDIO ---------- */
        let voice = '';
        const tr = a.transcript;
        if (tr) {
            voice += box(`🎙️ تفريغ الكلام (${esc(tr.language || '')})`,
                `<div style="white-space:pre-wrap;line-height:1.7;">${esc(tr.full_text || 'غير متاح')}</div>
                 ${Array.isArray(tr.segments) && tr.segments.length ? `<div style="margin-top:10px;border-top:1px solid rgba(255,255,255,0.08);padding-top:8px;direction:ltr;text-align:left;font-size:12.5px;">
                    ${tr.segments.map(s => `<div style="margin:3px 0;"><span style="color:#38bdf8;font-weight:700;">${esc(s.t || '')}</span> ${esc(s.text || '')}</div>`).join('')}</div>` : ''}
                 ${tr.full_text ? `<button type="button" class="ailab-btn outline" style="margin-top:10px;padding:4px 10px;font-size:11px;" data-t="${esc(tr.full_text)}" onclick="navigator.clipboard.writeText(this.dataset.t);this.textContent='✓ Copied'">📋 Copy transcript</button>` : ''}`, '#38bdf8');
        }
        if (a.audio_analysis) {
            const au = a.audio_analysis;
            voice += `<div class="forensic-grid-2">
                ${box('🗣️ الصوت البشري', esc(au.voice || 'غير متاح') + (au.speech_rate ? `<br><small style="color:#94a3b8;">Speech rate: ${esc(au.speech_rate)}</small>` : ''), '#f472b6')}
                ${box('🎵 الموسيقى', esc(au.music || 'غير متاح'), '#a78bfa')}
                ${box('💥 المؤثرات', esc(au.sound_effects || 'غير متاح'), '#fbbf24')}
                ${box('🎧 صوت أول 3 ثواني', esc(au.audio_hook_in_first_3s || 'غير متاح'), '#34d399')}
            </div>${au.audio_visual_sync ? box('🔗 تزامن الصوت مع الصورة', esc(au.audio_visual_sync), '#38bdf8') : ''}`;
        }
        if (m && m.audio) {
            voice += `<div style="display:flex;flex-wrap:wrap;gap:8px;direction:ltr;">
                ${chip('Mean loudness', (m.audio.meanVolumeDb ?? 'n/a') + ' dB')}${chip('Peak', (m.audio.maxVolumeDb ?? 'n/a') + ' dB')}
                ${chip('Silence', `${m.audio.silentSeconds}s (${m.silenceRatioPct}%)`)}${chip('Audio starts at', m.audio.firstSoundAtSec + 's')}</div>`;
        }
        if (Array.isArray(a.on_screen_text_timeline) && a.on_screen_text_timeline.length) {
            voice += box('🔤 النصوص على الشاشة (بالتوقيت)', a.on_screen_text_timeline.map(o =>
                `<div style="margin:5px 0;"><b style="color:#38bdf8;direction:ltr;display:inline-block;">${esc(o.t || '')}</b> — ${esc(o.text || '')} <small style="color:#94a3b8;">(${esc(o.purpose || '')})</small></div>`).join(''), '#c084fc');
        }

        /* ---------- SCORECARD & STRATEGY ---------- */
        let score = '';
        const labels = { hook_strength: 'قوة الهوك', pacing: 'الإيقاع', clarity: 'الوضوح', emotional_pull: 'الجذب العاطفي', shareability: 'قابلية المشاركة', saveability: 'قابلية الحفظ', loopability: 'قابلية اللوب', originality: 'الأصالة', production_quality: 'جودة الإنتاج' };
        if (a.scorecard) {
            score += box('📊 لوحة التقييم (كل درجة بدليلها)', Object.keys(labels).filter(k => a.scorecard[k]).map(k => {
                const v = Number(a.scorecard[k].score) || 0;
                return `<div style="margin:9px 0;">
                    <div style="display:flex;justify-content:space-between;font-size:12.5px;"><b style="color:#fff;">${labels[k]}</b><b style="color:${scoreColor(v)};">${v}/100</b></div>
                    <div style="height:7px;background:rgba(30,41,59,0.9);border-radius:4px;overflow:hidden;margin-top:3px;"><div style="width:${Math.min(100, v)}%;height:100%;background:${scoreColor(v)};"></div></div>
                    <div style="font-size:11.5px;color:#94a3b8;margin-top:3px;">${esc(a.scorecard[k].evidence || '')}</div></div>`;
            }).join(''), '#fbbf24');
        }
        if (Array.isArray(a.retention_curve_prediction) && a.retention_curve_prediction.length > 1) {
            const pts = a.retention_curve_prediction.map(p => `${(Number(p.at_pct) || 0) * 3},${100 - Math.max(0, Math.min(100, Number(p.estimated_retention_pct) || 0))}`).join(' ');
            score += box('📈 منحنى الاحتفاظ المتوقع (تقدير AI)', `
                <svg viewBox="0 0 300 100" style="width:100%;height:120px;background:rgba(15,23,42,0.7);border-radius:8px;direction:ltr;" preserveAspectRatio="none">
                    <polyline points="${pts}" fill="none" stroke="#38bdf8" stroke-width="2.5"/></svg>
                <div style="margin-top:8px;font-size:12px;color:#94a3b8;">${a.retention_curve_prediction.map(p => `<div><b style="color:#fff;direction:ltr;display:inline-block;">${p.at_pct}% → ${p.estimated_retention_pct}%</b> — ${esc(p.reason || '')}</div>`).join('')}</div>`, '#38bdf8');
        }
        if (a.psychology) {
            const p = a.psychology;
            score += `<div class="forensic-grid-2">
                ${box('👥 الجمهور المستهدف', esc(p.target_audience || ''), '#4ade80')}
                ${box('❤️ المشاعر المحرَّكة', (p.emotions_triggered || []).map(esc).join(' • '), '#f472b6')}
                ${box('🧠 الانحيازات المعرفية', (p.cognitive_biases_used || []).map(esc).join(' • '), '#a78bfa')}
                ${box('👑 محفّز الهوية/المكانة', esc(p.identity_or_status_trigger || ''), '#fbbf24')}
            </div>${p.comment_bait_or_cta ? box('💬 دعوة التعليق / CTA', esc(p.comment_bait_or_cta), '#38bdf8') : ''}`;
        }
        const igRoute = a.instagram_audience_routing || null;
        const locRoute = a.localAlgorithmRouting || null;
        if (igRoute || locRoute) {
            const np = locRoute?.nichePath || {};
            const macro = igRoute?.macro_niche || np.macro || '';
            const micro = igRoute?.micro_niche || np.micro || '';
            const subMicro = igRoute?.sub_micro_niche || np.subMicro || '';
            const seed = igRoute?.primary_seed_cohort || locRoute?.primaryArchetype?.name || '';
            const paradox = igRoute?.paradox_cross_audience || (locRoute?.paradoxAudience ? `${locRoute.paradoxAudience.cohortName}: ${locRoute.paradoxAudience.whyParadoxWorks}` : '');
            const sigs = locRoute?.mosseriSignals || null;
            score += box('🎯 IG Algorithm & Seed Audience Routing', `
                <div style="direction:ltr;text-align:left;display:flex;flex-direction:column;gap:8px;font-size:12.5px;">
                    ${macro ? `<div><b style="color:#94a3b8;">Niche Tree:</b> <span style="color:#e9d5ff;">${esc(macro)}${micro ? ' → ' + esc(micro) : ''}${subMicro ? ' → ' + esc(subMicro) : ''}</span></div>` : ''}
                    ${seed ? `<div><b style="color:#38bdf8;">Phase 1 Seed Cohort:</b> <span style="color:#fff;">${esc(seed)}</span></div>` : ''}
                    ${paradox ? `<div style="background:rgba(168,85,247,0.12);border:1px solid rgba(168,85,247,0.3);border-radius:8px;padding:8px 10px;"><b style="color:#f472b6;">🌙 Paradox Cross-Audience:</b> <span style="color:#e2e8f0;">${esc(paradox)}</span></div>` : ''}
                    ${sigs ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px;margin-top:4px;">${Object.values(sigs).map(s => `<div style="background:rgba(15,23,42,0.75);padding:6px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.06);"><div style="display:flex;justify-content:space-between;font-size:11px;"><span>${esc(s.label)}</span><b style="color:${scoreColor(s.score)};">${s.score}</b></div></div>`).join('')}</div>` : ''}
                </div>
            `, '#f472b6');
        }
        if (a.what_made_it_work_vs_average_reel) score += box('🏆 ما الذي ميّزه عن الريل المتوسط', esc(a.what_made_it_work_vs_average_reel), '#34d399');
        if (Array.isArray(a.weaknesses_and_risks) && a.weaknesses_and_risks.length) {
            score += box('⚠️ نقاط الضعف والمخاطر', `<ul style="margin:0;padding-right:18px;">${a.weaknesses_and_risks.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`, '#f87171');
        }
        if (a.improvement_playbook) {
            const ip = a.improvement_playbook;
            score += box('🛠️ كيف تتفوق عليه', `<ol style="margin:0;padding-right:20px;">${(ip.how_to_beat_it || []).map(x => `<li style="margin:4px 0;">${esc(x)}</li>`).join('')}</ol>`, '#4ade80');
            if (Array.isArray(ip.alternative_hooks_egyptian_arabic) && ip.alternative_hooks_egyptian_arabic.length) {
                score += box('🎣 5 هوكات بديلة جاهزة', ip.alternative_hooks_egyptian_arabic.map(h => `
                    <div style="display:flex;gap:8px;align-items:center;margin:6px 0;background:rgba(15,23,42,0.7);padding:8px 10px;border-radius:8px;">
                        <span style="flex:1;">${esc(h)}</span>
                        <button type="button" class="ailab-btn outline" style="padding:3px 8px;font-size:11px;" data-t="${esc(h)}" onclick="navigator.clipboard.writeText(this.dataset.t);this.textContent='✓'">📋</button>
                    </div>`).join(''), '#c084fc');
            }
        }
        if (a.metrics) {
            const mt = a.metrics;
            score += `<div style="display:flex;flex-wrap:wrap;gap:8px;direction:ltr;">
                ${chip('Like/View', mt.likeToViewPct + '%')}${chip('Comment/View', mt.commentToViewPct + '%')}
                ${chip('Comments per 1k likes', mt.commentsPer1kLikes)}${chip('Engagement', mt.engagementRatePct + '%')}</div>`;
        }

        const pane = (id, html) => html ? `<div id="forensicTab_${id}" class="forensic-tab-pane hidden" style="${wrap}">${html}</div>` : '';
        const tab = (id, label) => `<button class="forensic-tab" onclick="switchForensicTab('${id}', this)">${label}</button>`;
        return {
            tabs: (timeline ? tab('timeline', '🎞️ الخط الزمني') : '') + (voice ? tab('voice', '🎙️ الصوت والنص') : '') + (score ? tab('score', '📈 التقييم والاستراتيجية') : ''),
            panes: pane('timeline', timeline) + pane('voice', voice) + pane('score', score)
        };
    };
})();

