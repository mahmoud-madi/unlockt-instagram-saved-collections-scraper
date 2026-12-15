/**
 * Unlockt Viral Intelligence Engine (v4.0)
 *
 * Models Instagram's 2026 Interest Graph, Mosseri Ranking Hierarchy
 * (Watch Time, Sends-Per-Reach DM Shares, Rewatch Loop, Save Utility,
 * Niche Clarity, Originality), 4-Level Micro-Niche Discovery,
 * Paradox Cross-Audience Routing (e.g. Fireworks -> Calm Decompression Seekers),
 * Pre-Publish Scorer + Hook A/B Tester, and Vault-Grounded Blueprint Architect.
 */

const fs = require('fs');
const path = require('path');

const aiSearchEngine = require('./aiSearchEngine');
const localVisualColorEngine = require('./localVisualColorEngine');
const localNeuralSearch = require('./localNeuralSearch');
const embeddingEngine = require('./embeddingEngine');
const vaultPro = require('./vaultProService');

const BLUEPRINTS_FILE = path.join(__dirname, 'data', 'viral-blueprints.json');

// ----------------------------------------------------------------------------
// 1. 10 Psychographic IG Viewer Archetypes + Paradox Cross-Audience Bridges
// ----------------------------------------------------------------------------
const VIEWER_ARCHETYPES = [
    {
        id: 'hypnotic_calm',
        name: 'Hypnotic Calm & Sensory Decompression',
        icon: '🎆',
        primarySignal: 'Watch Time & Accidental Loop Replays',
        triggers: ['Visual Decompression', 'Contrast awe against darkness', 'Flow-state rhythm', 'Stress relief'],
        sampleConcept: 'Fireworks exploding slowly in calm dark night sky aesthetic',
        sampleMood: 'Dark Moody / High-Contrast',
        paradoxBridge: 'High-intensity dark-background bursts (fireworks, neon VFX, ocean waves, rain, ember trails, or ultra-smooth macro pours) are routed by IG to stressed, late-night calm-seekers because bright focal motion on calm dark backdrops induces hypnotic fascination and high completion.',
        whyIgRoutesHere: 'Late-night scrollers pause >4s on dark-sky contrast + rhythmic audio decay, creating elite watch-time multiples and loop replays.',
        keywords: ['firework', 'fireworks', 'night sky', 'neon', 'rain', 'sunset', 'landscape', 'ocean', 'nature', 'calm', 'satisfying', 'asmr', 'relax', 'ambient', 'slow motion', 'slowmo', 'spark', 'aurora', 'galaxy', 'العاب نارية', 'هادئ', 'مطر', 'طبيعة', 'غروب', 'بحر', 'закат', 'природа', 'спокойствие']
    },
    {
        id: 'social_currency_dm',
        name: 'Social-Currency DM Sharers ("This Is So Us")',
        icon: '📩',
        primarySignal: 'Sends Per Reach (Private DM Shares)',
        triggers: ['Shared inside joke', 'Group-chat identity', 'Relatable chaos', 'Bilingual cultural humor'],
        sampleConcept: 'Relatable friend group reaction meme that everyone forwards in private DMs',
        sampleMood: 'Balanced Neutral Studio',
        paradoxBridge: 'Even niche/absurd comedy or cultural quirks spread far outside their language bubble when body language or reaction timing is universal—viewers send it as a shortcut to say "this is us".',
        whyIgRoutesHere: 'IG’s #1 non-follower multiplier is DM Sends-Per-Reach; inside-joke hooks convert passive viewers into messengers.',
        keywords: ['funny', 'meme', 'memes', 'comedy', 'relatable', 'joke', 'prank', 'friends', 'couple', 'laugh', 'laughing', 'bro', 'pov', 'animal', 'cat', 'dog', 'reaction', 'ضحك', 'ميمز', 'كوميدي', 'مضحك', 'смешно', 'юмор', 'мем']
    },
    {
        id: 'identity_status',
        name: 'Identity & Status Aspirers (Quiet Luxury)',
        icon: '💎',
        primarySignal: 'Saves & Profile Visits',
        triggers: ['Aspirational lifestyle', 'Crafted minimalism', 'Status signaling', 'Vision-board desire'],
        sampleConcept: 'Old money supercar & architectural villa sunset edit with quiet luxury minimalism',
        sampleMood: 'Dark Moody / High-Contrast',
        paradoxBridge: 'Everyday scrollers (not yet luxury buyers) drive huge Trial Reel shares on supercars, penthouses, and old-money tailoring because sharing it signals personal taste to peers.',
        whyIgRoutesHere: 'High-income & aspirational interest clusters dwell on crisp architecture, matte/dark color grading, and subtle confidence cues.',
        keywords: ['luxury', 'supercar', 'hypercar', 'car', 'cars', 'porsche', 'ferrari', 'lamborghini', 'bmw', 'mercedes', 'watch', 'rolex', 'house', 'architecture', 'villa', 'interior', 'old money', 'wealth', 'billionaire', 'عربيات', 'سيارات', 'فخامة', 'люкс', 'машина']
    },
    {
        id: 'utility_operators',
        name: 'Instant-Utility Savers & Operators',
        icon: '🧠',
        primarySignal: 'Save-to-View & Pause-to-Read Watch Time',
        triggers: ['Tactical shortcut', 'Prompt/Tool cheat sheet', 'Exact framework', 'Time/money leverage'],
        sampleConcept: '5 AI prompts & SaaS workflows replacing 10 hours of manual marketing work',
        sampleMood: 'Clean Bright Minimal',
        paradoxBridge: 'Fast 6-second Reels packed with dense frameworks or AI prompts often out-rank 45-second talking heads because viewers pause & rewatch multiple times to read/copy text.',
        whyIgRoutesHere: 'Pause-to-read + bookmarking triggers dual Watch Time + Save signals, launching Reels into business & creator feeds.',
        keywords: ['ai', 'prompt', 'prompts', 'propmts', 'chatgpt', 'midjourney', 'kling', 'veo', 'runway', 'marketing', 'ads', 'seo', 'business', 'growth', 'strategy', 'hook', 'hooks', 'tutorial', 'howto', 'tool', 'tools', 'website', 'app', 'ذكاء', 'برومبت', 'تسويق', 'اعلانات', 'нейросеть', 'промпт']
    },
    {
        id: 'visual_desire',
        name: 'Aesthetic & Visual Taste Browsers',
        icon: '✨',
        primarySignal: 'Visual Dwell Time & Follow Conversion',
        triggers: ['Color harmony', 'Silhouette & styling', 'Beauty lighting', 'Editorial composition'],
        sampleConcept: 'Red bikini sunset beach editorial transition with rich warm color grading',
        sampleMood: 'Vivid Warm Red & Gold',
        paradoxBridge: 'Strong foreground color pop (red, cobalt blue, warm gold) against clean negative space captures split-second thumb-stops across fashion, beauty, and creative directors alike.',
        whyIgRoutesHere: 'Meta’s vision embeddings match wardrobe/palette similarity directly to high-affinity aesthetic browsers.',
        keywords: ['model', 'models', 'fashion', 'bikini', 'swimwear', 'dress', 'outfit', 'lookbook', 'beauty', 'makeup', 'skincare', 'jewelry', 'photoshoot', 'editorial', 'summer', 'style', 'فاشون', 'موضة', 'موديلز', 'تجميل', 'мода', 'красота', 'стиль', 'купальник']
    },
    {
        id: 'contrarian_debaters',
        name: 'Pattern-Interrupt & Contrarian Debaters',
        icon: '🔥',
        primarySignal: 'Comment-Thread Dwell Watch Time',
        triggers: ['Cognitive dissonance', 'Bold counter-claim', 'Myth busting', 'Before/After tension'],
        sampleConcept: 'Stop wasting money on physical photo studios — why 90% of brands fail before vs after AI',
        sampleMood: 'Dark Moody / High-Contrast',
        paradoxBridge: 'Polarizing or counter-intuitive advice pulls people into reading/typing comments while the muted Reel loops 3–4× behind the drawer—multiplying raw watch time.',
        whyIgRoutesHere: 'Open-loop controversy in the first 1.5s halts autopilot swipes and keeps the video looping during comment debate.',
        keywords: ['mistake', 'mistakes', 'stop', 'never', 'truth', 'secret', 'scam', 'vs', 'before', 'after', 'unpopular', 'warning', 'wrong', 'why', 'غلط', 'حقيقة', 'ليه', 'اوعى', 'قبل', 'ошибка', 'правда']
    },
    {
        id: 'nostalgia_emotion',
        name: 'Nostalgia & Emotional Story Seekers',
        icon: '🎞️',
        primarySignal: 'Full Completion & Meaningful DM Sends',
        triggers: ['Empathy', '35mm memory warmth', 'Human connection', 'Musical swell'],
        sampleConcept: '35mm vintage film memories walking through Cairo sunset streets with heartfelt story',
        sampleMood: 'Vivid Warm Red & Gold',
        paradoxBridge: 'Slow-burn emotional hooks outperform hyper-edited videos when music + authentic human micro-expressions anchor the final payoff.',
        whyIgRoutesHere: 'Sentimental Reels convert heavily in "Send to someone who..." private chains and high-completion story watchers.',
        keywords: ['story', 'life', 'humanity', 'heart', 'wedding', 'family', 'memories', 'vintage', '35mm', 'retro', 'film', 'egypt', 'cairo', 'travel', 'journey', 'inspo', 'مشاعر', 'حياة', 'مصر', 'قصة', 'воспоминания', 'ретро']
    },
    {
        id: 'micro_craft',
        name: 'Hyper-Specific Micro-Craft Enthusiasts',
        icon: '🎬',
        primarySignal: 'High Trial-Reel Seed Precision',
        triggers: ['Mastery detail', 'Behind-the-scenes setup', 'Obsessive technique', 'Sound design'],
        sampleConcept: 'Behind the scenes lighting setup & Blender VFX node breakdown for commercial shoot',
        sampleMood: 'Cool Cinematic Blue & Cyan',
        paradoxBridge: 'Hyper-niche setups (lens tricks, barista pours, color-grading nodes) earn nearly 100% seed accuracy in Trial Reels because IG knows the exact enthusiast sub-cluster.',
        whyIgRoutesHere: 'Narrow, unambiguous vocabulary and visual objects prevent Interest-Graph dilution in the first 500 views.',
        keywords: ['camera', 'lens', 'lighting', 'bts', 'filming', 'videography', 'cinematography', 'editing', 'color', 'grading', 'premiere', 'capcut', 'blender', 'cgi', 'vfx', 'macro', 'photography', 'coffee', 'espresso', 'تصوير', 'مونتاج', 'كاميرا', 'съемка', 'монтаж']
    },
    {
        id: 'dopamine_velocity',
        name: 'High-Velocity Kinetics & Beat-Sync Scrollers',
        icon: '⚡',
        primarySignal: 'Seamless Loop & Speed-Ramp Replays',
        triggers: ['Sub-second visual surprise', 'Beat drops', 'Athletic mastery', 'Match cuts'],
        sampleConcept: 'Fast speed-ramp transition match-cut edit synchronized to bass drop highlights',
        sampleMood: 'Rich Neon / Purple & Pink',
        paradoxBridge: 'Micro-cuts synchronized to snare/bass hits hijack auditory-motor attention; pairing a cliffhanger end frame back to frame 0 creates involuntary double-watches.',
        whyIgRoutesHere: 'High cuts-per-minute + speed ramps suppress swipe-away before the 3-second cliff triggers.',
        keywords: ['speed ramp', 'transition', 'transitions', 'dance', 'choreography', 'drift', 'sport', 'football', 'messi', 'ronaldo', 'highlight', 'goal', 'beat', 'edit', 'montage', 'ترانزيشن', 'رقص', 'танцы', 'гол']
    },
    {
        id: 'problem_buyers',
        name: 'Problem-Aware Product & Brand Buyers',
        icon: '🛍️',
        primarySignal: 'Watch Time + Profile/DM Action Intent',
        triggers: ['Tangible pain relief', 'Studio realism', 'Instant visual proof', 'Anti-ad authenticity'],
        sampleConcept: 'AI modeling photoshoot studio-level campaign & UGC lookbook with 90% realism for D2C brands',
        sampleMood: 'Clean Bright Minimal',
        paradoxBridge: 'Studio campaigns shot like native stories or creator UGC tests bypass "ad blindness", catching buyers who swipe past polished commercials.',
        whyIgRoutesHere: 'Clear product demonstration inside the first 2 seconds qualifies buyer-intent accounts in the commercial Interest Graph.',
        keywords: ['product', 'products', 'brand', 'brands', 'ugc', 'campaign', 'commercial', 'unboxing', 'review', 'perfume', 'gadget', 'accessories', 'store', 'shop', 'brand lead', 'منتج', 'منتجات', 'براند', 'бренд', 'реклама']
    }
];

// ----------------------------------------------------------------------------
// 2. 4-Level Hierarchical Macro -> Niche -> Micro -> Sub-Micro Taxonomy
// ----------------------------------------------------------------------------
const MACRO_NICHE_TAXONOMY = [
    {
        id: 'fashion_modeling',
        name: 'Fashion, Modeling & Visual Lookbooks',
        icon: '👗',
        keywords: ['fashion', 'model', 'models', 'bikini', 'swimwear', 'dress', 'outfit', 'lookbook', 'jewelry', 'summer', 'beauty', 'skincare', 'latina', 'hot', 'style', 'photoshoot', 'فاشون', 'موضة', 'موديلز'],
        subNiches: [
            { id: 'swimwear_resort', name: 'Swimwear, Resort & Summer Aesthetics', keywords: ['bikini', 'swimwear', 'beach', 'summer', 'resort', 'pool', 'مايوه', 'بيكيني'] },
            { id: 'editorial_modeling', name: 'Studio & AI Modeling Campaigns', keywords: ['model', 'models', 'photoshoot', 'editorial', 'campaign', 'studio', 'ai model', 'pose'] },
            { id: 'streetwear_outfits', name: 'Outfits, Jewelry & Daily Styling', keywords: ['outfit', 'dress', 'jewelry', 'accessories', 'wardrobe', 'styling', 'hijab'] },
            { id: 'beauty_skincare', name: 'Beauty, Glow & Skincare Routines', keywords: ['beauty', 'skincare', 'makeup', 'glow', 'serum', 'hair', 'بشرة', 'تجميل'] }
        ]
    },
    {
        id: 'visual_production',
        name: 'Filming, Editing & Visual Craft',
        icon: '🎬',
        keywords: ['editing', 'filming', 'videography', 'photography', 'camera', 'lens', 'lighting', 'bts', 'cinematic', 'transition', 'capcut', 'premiere', 'cgi', 'vfx', 'color', 'video-ideas', 'تصوير', 'مونتاج'],
        subNiches: [
            { id: 'speed_transitions', name: 'Speed Ramps & Seamless Transitions', keywords: ['speed ramp', 'transition', 'transitions', 'whip pan', 'match cut', 'capcut', 'montage'] },
            { id: 'studio_lighting_bts', name: 'Lighting Setups, Camera Angles & BTS', keywords: ['lighting', 'bts', 'camera', 'lens', 'studio', 'rig', 'setup', 'videography', 'photography'] },
            { id: 'vfx_motion_3d', name: '3D CGI, VFX & Motion Typography', keywords: ['3d', 'cgi', 'vfx', 'blender', 'motion', 'kinetic', 'typography', 'after effects'] }
        ]
    },
    {
        id: 'ai_tech_prompts',
        name: 'Generative AI, Prompts & Tech Tools',
        icon: '🤖',
        keywords: ['ai', 'prompt', 'prompts', 'propmts', 'chatgpt', 'gemini', 'midjourney', 'kling', 'veo', 'runway', 'tech', 'gadgets', 'apps', 'websites', 'software', 'automation', 'ذكاء', 'برومبت'],
        subNiches: [
            { id: 'ai_video_cinema', name: 'AI Video & Realistic Modeling Prompts', keywords: ['ai video', 'propmts', 'prompts', 'prompt', 'kling', 'veo', 'runway', 'midjourney', 'seedream', 'flux'] },
            { id: 'ai_workflows_apps', name: 'AI Productivity, SaaS & Websites', keywords: ['websites', 'apps', 'software', 'chatgpt', 'automation', 'tool', 'agent', 'saas'] },
            { id: 'consumer_gadgets', name: 'Smart Tech & Viral Gadgets', keywords: ['gadget', 'gadgets', 'iphone', 'phone', 'tech', 'hardware', 'setup'] }
        ]
    },
    {
        id: 'marketing_business',
        name: 'Marketing, Ads & Agency Growth',
        icon: '📈',
        keywords: ['marketing', 'ads', 'ads-marketing', 'social-media', 'business', 'growth', 'hook', 'hooks', 'viral', 'content-creators', 'ugc', 'branding', 'sales', 'seo', 'mba', 'تسويق', 'اعلانات', 'بيزنس'],
        subNiches: [
            { id: 'ugc_ad_creatives', name: 'UGC Ads, Paid Creatives & Hooks', keywords: ['ugc', 'ads', 'ad', 'campaign', 'roas', 'hook', 'hooks', 'script', 'اعلانات', 'هوك'] },
            { id: 'creator_growth', name: 'Creator Economy & Social Strategy', keywords: ['social-media', 'content-creators', 'algorithm', 'followers', 'reach', 'reels', 'growth'] },
            { id: 'brand_agency_biz', name: 'Brand Positioning & Agency Scaling', keywords: ['brand', 'business', 'agency', 'clients', 'sales', 'entrepreneur', 'mba', 'pricing'] }
        ]
    },
    {
        id: 'ecommerce_products',
        name: 'Brand Products & Commercial Shoots',
        icon: '🛍️',
        keywords: ['products', 'product', 'brands', 'commercial', 'perfume', 'watch', 'unboxing', 'packshot', 'macro', 'packaging', 'skincare', 'منتج', 'منتجات', 'براند'],
        subNiches: [
            { id: 'product_commercials', name: 'Studio Product & Macro Commercials', keywords: ['commercial', 'packshot', 'macro', 'products', 'product', 'unboxing', 'tabletop'] },
            { id: 'local_brands', name: 'D2C Brands & E-Commerce Stores', keywords: ['brands', 'brand', 'store', 'shop', 'drop', 'packaging', 'merch'] }
        ]
    },
    {
        id: 'automotive_luxury',
        name: 'Supercars, Luxury & Architecture',
        icon: '🏎️',
        keywords: ['cars', 'car', 'supercar', 'hypercar', 'luxury', 'house', 'houses', 'real-estate', 'architecture', 'porsche', 'ferrari', 'lamborghini', 'bmw', 'mercedes', 'drift', 'سيارات', 'فخامة'],
        subNiches: [
            { id: 'supercars_cinema', name: 'Supercars Night Edits & Rolling Shots', keywords: ['cars', 'car', 'supercar', 'porsche', 'ferrari', 'lamborghini', 'bmw', 'drift', 'exhaust'] },
            { id: 'luxury_architecture', name: 'Dream Homes, Villas & Interior Luxury', keywords: ['house', 'houses', 'villa', 'architecture', 'interior', 'luxury', 'penthouse', 'design'] }
        ]
    },
    {
        id: 'humor_viral_culture',
        name: 'Comedy, Memes & Viral Culture',
        icon: '😂',
        keywords: ['funny', 'meme', 'memes', 'comedy', 'animals', 'cat', 'dog', 'prank', 'russian', 'egypt', 'dance', 'music', 'instagram-love', 'ضحك', 'ميمز'],
        subNiches: [
            { id: 'memes_relatable', name: 'Relatable Skits, Memes & Couples', keywords: ['funny', 'meme', 'comedy', 'relatable', 'instagram-love', 'prank', 'pov'] },
            { id: 'animals_wholesome', name: 'Animals, Pets & Chaotic Wholesome', keywords: ['animals', 'cat', 'dog', 'kitten', 'puppy', 'shark', 'bear', 'pet'] },
            { id: 'regional_culture', name: 'Regional Viral Culture (RU / EG / Music)', keywords: ['russian', 'egypt', 'dance', 'music', 'festival', 'cairo', 'moscow'] }
        ]
    },
    {
        id: 'landscape_sensory',
        name: 'Nature, Fireworks, Travel & Sensory Calm',
        icon: '🎆',
        keywords: ['landscape', 'travel', 'nature', 'firework', 'fireworks', 'sunset', 'ocean', 'rain', 'food', 'coffee', 'humanity', 'motivation', 'طبيعة', 'سفر'],
        subNiches: [
            { id: 'sensory_spectacles', name: 'Fireworks, Night Skies & Sensory Awe', keywords: ['firework', 'fireworks', 'night', 'aurora', 'sky', 'lightning', 'water', 'calm'] },
            { id: 'travel_food_culture', name: 'Scenic Travel, Food & Humanity Stories', keywords: ['landscape', 'travel', 'food', 'coffee', 'humanity', 'sunset', 'view'] }
        ]
    },
    {
        id: 'fitness_sport',
        name: 'Fitness, Sports & Athlete Highlights',
        icon: '⚽',
        keywords: ['gym', 'workout', 'fitness', 'sport', 'sports', 'football', 'messi', 'ronaldo', 'health', 'medicine', 'study', 'motivation', 'رياضة', 'جيم', 'спорт', 'фитнес', 'футбол'],
        subNiches: [
            { id: 'football_icons', name: 'Football Icons, Goals & Hype Edits', keywords: ['messi', 'ronaldo', 'football', 'goal', 'sport', 'sports', 'match', 'champion'] },
            { id: 'gym_health', name: 'Gym Performance, Health & Mindset', keywords: ['gym', 'workout', 'fitness', 'health', 'medicine', 'motivation', 'discipline'] }
        ]
    },
    {
        id: 'visual_lifestyle_misc',
        name: 'Visual Aesthetics & Lifestyle Curations',
        icon: '✨',
        keywords: ['aesthetic', 'vibe', 'vibes', 'lifestyle', 'mood', 'moodboard', 'daily', 'minimal', 'art', 'design', 'explore', 'جمال', 'ستايل', 'эстетика', 'стиль'],
        subNiches: [
            { id: 'dark_cinematic_vibes', name: 'Dark Moody & Cinematic Visuals', keywords: ['dark', 'night', 'moody', 'noir', 'shadow', 'cinematic', 'neon'] },
            { id: 'bright_minimal_aesthetic', name: 'Bright Minimal & Clean Visuals', keywords: ['minimal', 'clean', 'white', 'bright', 'soft', 'pastel'] },
            { id: 'mixed_visual_curations', name: 'Mixed Visual & Cultural Curations', keywords: ['aesthetic', 'vibe', 'lifestyle', 'art', 'design'] }
        ]
    }
];

function ensureDir(filePath) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadBlueprints() {
    try {
        if (fs.existsSync(BLUEPRINTS_FILE)) {
            const raw = JSON.parse(fs.readFileSync(BLUEPRINTS_FILE, 'utf8'));
            return Array.isArray(raw) ? raw : [];
        }
    } catch (_) {}
    return [];
}

function saveBlueprints(list) {
    ensureDir(BLUEPRINTS_FILE);
    const tmp = `${BLUEPRINTS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
    fs.renameSync(tmp, BLUEPRINTS_FILE);
}

function deleteBlueprint(id) {
    const clean = String(id || '').trim();
    const list = loadBlueprints();
    const next = list.filter(b => String(b.id) !== clean);
    if (next.length !== list.length) saveBlueprints(next);
    return { deleted: next.length !== list.length, count: next.length };
}

function clamp(v, lo = 0, hi = 100) {
    return Math.max(lo, Math.min(hi, Math.round(v)));
}

function medianOf(nums) {
    if (!nums || nums.length === 0) return 0;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

class ViralIntelligenceEngine {
    constructor() {
        this._vaultIntelCache = { key: '', at: 0, value: null };
    }

    _classifyVisualMood(colorRec) {
        if (!colorRec || !colorRec.full) return 'Unprofiled';
        const f = colorRec.full;
        const dark = Number(colorRec.dark || 0);
        const bright = Number(colorRec.bright || 0);
        const sat = Number(colorRec.sat || 0);

        if (dark >= 48 && bright < 22) return 'Dark Moody / High-Contrast';
        if ((f.red || 0) + (f.orange || 0) + (f.gold || 0) >= 22 && sat >= 0.34) return 'Vivid Warm Red & Gold';
        if ((f.purple || 0) + (f.pink || 0) >= 18) return 'Rich Neon / Purple & Pink';
        if ((f.blue || 0) + (f.cyan || 0) >= 22) return 'Cool Cinematic Blue & Cyan';
        if (bright >= 42 && sat < 0.28) return 'Clean Bright Minimal';
        if ((f.green || 0) + (f.brown || 0) >= 26) return 'Natural Earth / Green & Brown';
        if (colorRec.luma < 0.36) return 'Dark Moody / High-Contrast';
        return 'Balanced Neutral Studio';
    }

    _inferNichePathForItem(item, prof, colorRec) {
        const hay = `${prof?.colsNorm || ''} ${prof?.tagsJoined || ''} ${prof?.captionNorm || ''} ${prof?.visionNorm || ''} ${prof?.forensicNorm || ''}`;
        let bestMacro = null;
        let bestMacroHits = 0;

        for (let m = 0; m < MACRO_NICHE_TAXONOMY.length; m++) {
            const mac = MACRO_NICHE_TAXONOMY[m];
            let hits = 0;
            for (let k = 0; k < mac.keywords.length; k++) {
                const kw = mac.keywords[k];
                if (prof?.colsWordSet?.has(kw)) hits += 3;
                else if (prof?.tagsSet?.has(kw) || prof?.captionWordSet?.has(kw) || prof?.visionWordSet?.has(kw)) hits += 2;
                else if (kw.includes(' ') && hay.includes(kw)) hits += 2;
            }
            if (hits > bestMacroHits) {
                bestMacroHits = hits;
                bestMacro = mac;
            }
        }

        // Visual-first fallback: never misclassify unlabeled visual aesthetics into Comedy/Memes
        if (!bestMacro || bestMacroHits === 0) {
            bestMacro = MACRO_NICHE_TAXONOMY[MACRO_NICHE_TAXONOMY.length - 1];
        }

        // Level 2: Niche inside Macro
        let bestSub = bestMacro.subNiches[0];
        let bestSubHits = 0;
        for (let s = 0; s < bestMacro.subNiches.length; s++) {
            const sub = bestMacro.subNiches[s];
            let hits = 0;
            for (let k = 0; k < sub.keywords.length; k++) {
                const kw = sub.keywords[k];
                if (prof?.colsWordSet?.has(kw)) hits += 3;
                else if (prof?.wordSet?.has(kw) || (kw.includes(' ') && hay.includes(kw))) hits += 2;
            }
            if (hits > bestSubHits) {
                bestSubHits = hits;
                bestSub = sub;
            }
        }
        if (bestMacro.id === 'visual_lifestyle_misc' && bestSubHits === 0) {
            if (colorRec && (colorRec.dark || 0) >= 45) {
                bestSub = bestMacro.subNiches[0]; // Dark Moody & Cinematic Visuals
            } else if (colorRec && (colorRec.bright || 0) >= 40) {
                bestSub = bestMacro.subNiches[1]; // Bright Minimal & Clean Visuals
            } else {
                bestSub = bestMacro.subNiches[2]; // Mixed Visual & Cultural Curations
            }
        }

        // Level 3: Micro-Niche (Visual Mood + Style / Dominant Color)
        const mood = this._classifyVisualMood(colorRec);
        const topStyle = prof?.matchedStyles?.[0] || '';
        const styleNameMap = {
            speed_ramp: 'Speed-Ramp Edits',
            fast_cuts: 'Fast-Cut Hooks',
            dark_moody: 'Dark Moody Grading',
            bright_clean: 'Clean Studio Aesthetics',
            kinetic_typography: 'Kinetic Text Storytelling',
            split_screen: 'Before/After Comparisons',
            vintage_film: '35mm Film Look',
            ugc_talking_head: 'UGC POV Talking-Head',
            '3d_vfx_motion': 'CGI / AI VFX Motion',
            product_commercial: 'Macro Product Visuals',
            luxury_editorial: 'Luxury Editorial Cut'
        };
        const styleLabel = styleNameMap[topStyle] || (mood !== 'Unprofiled' ? mood : (bestSub.name.split('&')[0].trim()));

        // Find dominant chromatic foreground color if notable
        let domColor = '';
        if (colorRec?.fg) {
            let bestVal = 12;
            for (const c of ['red', 'pink', 'orange', 'gold', 'blue', 'cyan', 'purple', 'green']) {
                if ((colorRec.fg[c] || 0) > bestVal) {
                    bestVal = colorRec.fg[c];
                    domColor = c;
                }
            }
        }
        const microLabel = domColor
            ? `${styleLabel} · ${domColor.charAt(0).toUpperCase() + domColor.slice(1)}-Accent`
            : `${styleLabel}`;

        // Level 4: Sub-Micro-Niche (Language + Pacing/Duration Bucket)
        const primaryLang = (prof?.detectedLanguages && prof.detectedLanguages[0]) || 'english';
        const langTag = primaryLang.charAt(0).toUpperCase() + primaryLang.slice(1);
        const dur = Number(item?.videoDuration || item?.duration || 0);
        const durTag = dur > 0 ? (dur <= 12 ? '<12s Loop' : (dur <= 30 ? '13-30s Reel' : '30s+ Story')) : (item?.type === 'carousel' ? 'Carousel' : 'Visual Cut');
        const subMicroLabel = `${bestSub.name.split(',')[0].split('&')[0].trim()} · ${langTag} · ${durTag}`;
        const fullPath = `${bestMacro.name} → ${bestSub.name} → ${microLabel} → ${subMicroLabel}`;

        return {
            macroId: bestMacro.id,
            macro: bestMacro.name,
            macroIcon: bestMacro.icon,
            nicheId: bestSub.id,
            niche: bestSub.name,
            micro: microLabel,
            subMicro: subMicroLabel,
            fullPath,
            visualMood: mood,
            dominantColor: domColor
        };
    }

    _inferArchetypeForTextAndRec(hay, prof, colorRec, itemDuration = 0, itemType = '') {
        let bestArch = null;
        let bestScore = 0;

        for (let i = 0; i < VIEWER_ARCHETYPES.length; i++) {
            const arch = VIEWER_ARCHETYPES[i];
            let score = 0;
            for (let k = 0; k < arch.keywords.length; k++) {
                const kw = arch.keywords[k];
                if (kw.includes(' ')) {
                    if (hay.includes(kw)) score += 3;
                } else if (prof?.wordSet?.has(kw) || hay.includes(` ${kw} `) || hay.startsWith(`${kw} `) || hay.endsWith(` ${kw}`) || hay === kw) {
                    score += 2.2;
                }
            }
            if (arch.id === 'hypnotic_calm' && colorRec && (colorRec.dark || 0) >= 45 && (colorRec.sat || 0) >= 0.28) {
                score += 1.8;
            }
            if (arch.id === 'visual_desire' && colorRec?.fg && ((colorRec.fg.red || 0) >= 14 || (colorRec.fg.pink || 0) >= 14)) {
                score += 1.2;
            }
            if (arch.id === 'dopamine_velocity' && itemDuration > 0 && itemDuration <= 11) {
                score += 1.0;
            }
            if (score > bestScore) {
                bestScore = score;
                bestArch = arch;
            }
        }

        // Visual / structural tiebreak when text has zero keyword hits
        if (!bestArch || bestScore === 0) {
            if (colorRec && (colorRec.dark || 0) >= 45) {
                bestArch = VIEWER_ARCHETYPES.find(a => a.id === 'hypnotic_calm');
            } else if (colorRec?.fg && ((colorRec.fg.red || 0) >= 14 || (colorRec.fg.pink || 0) >= 14 || (colorRec.sat || 0) >= 0.38)) {
                bestArch = VIEWER_ARCHETYPES.find(a => a.id === 'visual_desire');
            } else if (itemDuration > 0 && itemDuration <= 11) {
                bestArch = VIEWER_ARCHETYPES.find(a => a.id === 'dopamine_velocity');
            } else if (itemType === 'carousel') {
                bestArch = VIEWER_ARCHETYPES.find(a => a.id === 'utility_operators');
            } else if (colorRec && (colorRec.bright || 0) >= 40 && (colorRec.sat || 0) < 0.28) {
                bestArch = VIEWER_ARCHETYPES.find(a => a.id === 'identity_status');
            } else {
                bestArch = VIEWER_ARCHETYPES.find(a => a.id === 'visual_desire') || VIEWER_ARCHETYPES[1];
            }
            bestScore = 0.3;
        }
        return { archetype: bestArch, confidence: Math.min(98, Math.round(52 + bestScore * 7)) };
    }

    // ------------------------------------------------------------------------
    // 3. Vault-Wide 4-Level Micro-Niche, Psychology & Color DNA Matrix (Non-Mutating)
    // ------------------------------------------------------------------------
    buildVaultViralIntelligence(items = [], collections = [], analysesMap = {}, opts = {}) {
        const list = Array.isArray(items) ? items : [];
        const analysesCount = Object.keys(analysesMap || {}).length;
        const colorCount = localVisualColorEngine.colorIndex.size;
        const neuralCount = localNeuralSearch.ids.length;
        const firstId = list[0]?.id || '';
        const lastId = list[list.length - 1]?.id || '';
        const scopeKey = `${list.length}|${firstId}|${lastId}|${analysesCount}|${colorCount}|${neuralCount}`;

        if (!opts.noCache && this._vaultIntelCache.key === scopeKey && (Date.now() - this._vaultIntelCache.at) < 45000 && this._vaultIntelCache.value) {
            return this._vaultIntelCache.value;
        }

        if (list.length === 0) {
            return {
                nicheHierarchy: [],
                topOpportunities: [],
                audiencePsychology: [],
                algorithmSignals: {
                    watchTimeHold: 0,
                    dmSendsPropensity: 0,
                    rewatchLoop: 0,
                    saveUtility: 0,
                    nicheClarity: 0,
                    visualOriginality: 0,
                    overallReadiness: 0,
                    recommendations: []
                },
                visualColorDna: [],
                engineCoverage: {
                    totalItems: 0,
                    colorIndexed: colorCount,
                    neuralIndexed: neuralCount,
                    visionIndexed: aiSearchEngine.visionIndex.size,
                    deepAnalyzed: analysesCount
                }
            };
        }

        const macroBuckets = new Map();
        const archBuckets = new Map();
        const visualMoodBuckets = new Map();

        let sumWatch = 0, sumSends = 0, sumRewatch = 0, sumSave = 0, sumClarity = 0, sumOrig = 0;

        for (let i = 0; i < list.length; i++) {
            const it = list[i];
            if (!it || !it.id) continue;
            const sid = String(it.id);
            const prof = aiSearchEngine.getItemSearchProfile(it, analysesMap, embeddingEngine);
            const colorRec = localVisualColorEngine.getColorRecord(sid);
            const np = this._inferNichePathForItem(it, prof, colorRec);
            const hay = ` ${prof?.colsNorm || ''} ${prof?.tagsJoined || ''} ${prof?.captionNorm || ''} ${prof?.visionNorm || ''} `;
            const archRes = this._inferArchetypeForTextAndRec(hay, prof, colorRec, Number(it.videoDuration || it.duration || 0), it.type || '');

            const views = Number(it.views || 0);
            const likes = Number(it.likes || it.likeCount || 0);
            const comments = Number(it.comments || it.commentCount || 0);
            const er = views > 0 ? ((likes + comments) / views) * 100 : 0;

            // 4-Level Hierarchy Accumulation
            let mb = macroBuckets.get(np.macroId);
            if (!mb) {
                mb = {
                    id: np.macroId,
                    name: np.macro,
                    icon: np.macroIcon,
                    count: 0,
                    totalViews: 0,
                    viewsList: [],
                    erSum: 0,
                    erCount: 0,
                    styleCounts: new Map(),
                    moodCounts: new Map(),
                    colorCounts: new Map(),
                    niches: new Map(),
                    sampleIds: []
                };
                macroBuckets.set(np.macroId, mb);
            }
            mb.count++;
            mb.totalViews += views;
            if (views > 0) mb.viewsList.push(views);
            if (er > 0 && er < 80) { mb.erSum += er; mb.erCount++; }
            if (mb.sampleIds.length < 4) mb.sampleIds.push(sid);
            if (np.visualMood !== 'Unprofiled') mb.moodCounts.set(np.visualMood, (mb.moodCounts.get(np.visualMood) || 0) + 1);
            if (np.dominantColor) mb.colorCounts.set(np.dominantColor, (mb.colorCounts.get(np.dominantColor) || 0) + 1);
            if (prof?.matchedStyles?.[0]) mb.styleCounts.set(prof.matchedStyles[0], (mb.styleCounts.get(prof.matchedStyles[0]) || 0) + 1);

            let nb = mb.niches.get(np.nicheId);
            if (!nb) {
                nb = {
                    id: np.nicheId,
                    name: np.niche,
                    count: 0,
                    totalViews: 0,
                    viewsList: [],
                    erSum: 0,
                    erCount: 0,
                    micros: new Map(),
                    sampleIds: []
                };
                mb.niches.set(np.nicheId, nb);
            }
            nb.count++;
            nb.totalViews += views;
            if (views > 0) nb.viewsList.push(views);
            if (er > 0 && er < 80) { nb.erSum += er; nb.erCount++; }
            if (nb.sampleIds.length < 3) nb.sampleIds.push(sid);

            let mic = nb.micros.get(np.micro);
            if (!mic) {
                mic = { name: np.micro, count: 0, totalViews: 0, subMicros: new Map(), sampleIds: [] };
                nb.micros.set(np.micro, mic);
            }
            mic.count++;
            mic.totalViews += views;
            if (mic.sampleIds.length < 2) mic.sampleIds.push(sid);
            mic.subMicros.set(np.subMicro, (mic.subMicros.get(np.subMicro) || 0) + 1);

            // Audience Psychology Accumulation
            const arch = archRes.archetype;
            let ab = archBuckets.get(arch.id);
            if (!ab) {
                ab = {
                    ...arch,
                    count: 0,
                    totalViews: 0,
                    erSum: 0,
                    erCount: 0,
                    sampleIds: []
                };
                archBuckets.set(arch.id, ab);
            }
            ab.count++;
            ab.totalViews += views;
            if (er > 0 && er < 80) { ab.erSum += er; ab.erCount++; }
            if (ab.sampleIds.length < 4) ab.sampleIds.push(sid);

            // Visual Color DNA Accumulation
            if (np.visualMood !== 'Unprofiled') {
                let vb = visualMoodBuckets.get(np.visualMood);
                if (!vb) {
                    vb = { mood: np.visualMood, count: 0, totalViews: 0, viewsList: [], erSum: 0, erCount: 0, sampleIds: [] };
                    visualMoodBuckets.set(np.visualMood, vb);
                }
                vb.count++;
                vb.totalViews += views;
                if (views > 0) vb.viewsList.push(views);
                if (er > 0 && er < 80) { vb.erSum += er; vb.erCount++; }
                if (vb.sampleIds.length < 3) vb.sampleIds.push(sid);
            }

            // Estimate Mosseri 2026 lever baselines per item
            const dur = Number(it.videoDuration || it.duration || 0);
            const hasHookCaption = Boolean(it.caption && it.caption.length > 12);
            const colClarity = Array.isArray(it.collectionNames) && it.collectionNames.length > 0 ? 18 : 0;
            sumWatch += dur > 0 && dur <= 22 ? 80 : (it.type === 'reel' ? 68 : 54);
            sumSends += (arch.id === 'social_currency_dm' || er >= 4.5 || views >= 100000) ? 82 : 58;
            sumRewatch += (dur > 0 && dur <= 14) || prof?.matchedStyles?.includes('speed_ramp') ? 81 : 57;
            sumSave += (arch.id === 'utility_operators' || arch.id === 'identity_status' || (prof?.ocrWords?.length || 0) > 2) ? 82 : 56;
            sumClarity += Math.min(96, 54 + colClarity + (hasHookCaption ? 16 : 0) + ((prof?.tagsWords?.length || 0) >= 2 ? 8 : 0));
            sumOrig += prof?.hasVis || prof?.an ? 80 : 62;
        }

        const totalCount = Math.max(1, list.length);
        const topKeys = (map, k = 3) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([name]) => name);

        const nicheHierarchy = [...macroBuckets.values()]
            .map(mb => {
                const medianViews = medianOf(mb.viewsList);
                const avgEr = mb.erCount > 0 ? Number((mb.erSum / mb.erCount).toFixed(2)) : 0;
                const niches = [...mb.niches.values()]
                    .map(nb => {
                        const nMed = medianOf(nb.viewsList);
                        const nEr = nb.erCount > 0 ? Number((nb.erSum / nb.erCount).toFixed(2)) : 0;
                        // Blue Ocean Opportunity: high engagement + strong views + focused sample size
                        const opp = clamp((Math.log10(nMed + 10) * 11) + (nEr * 4.5) - Math.min(20, nb.count / 120), 32, 99);
                        const microNiches = [...micSort(nb.micros)].slice(0, 6);
                        return {
                            id: nb.id,
                            name: nb.name,
                            count: nb.count,
                            medianViews: nMed,
                            avgEngagementPct: nEr,
                            opportunityScore: opp,
                            microNiches,
                            sampleIds: nb.sampleIds
                        };
                    })
                    .sort((a, b) => b.count - a.count);

                return {
                    id: mb.id,
                    name: mb.name,
                    icon: mb.icon,
                    count: mb.count,
                    sharePct: Math.round((mb.count / totalCount) * 1000) / 10,
                    totalViews: mb.totalViews,
                    medianViews,
                    avgEngagementPct: avgEr,
                    opportunityScore: niches.length ? Math.max(...niches.map(n => n.opportunityScore)) : 65,
                    dominantVisualMood: topKeys(mb.moodCounts, 1)[0] || 'Mixed Mood',
                    topColors: topKeys(mb.colorCounts, 3),
                    topStyles: topKeys(mb.styleCounts, 3),
                    niches,
                    sampleIds: mb.sampleIds
                };
            })
            .sort((a, b) => b.count - a.count);

        function micSort(microMap) {
            return [...microMap.values()]
                .map(mic => ({
                    name: mic.name,
                    count: mic.count,
                    avgViews: Math.round(mic.totalViews / Math.max(1, mic.count)),
                    subMicroNiches: [...mic.subMicros.entries()]
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 4)
                        .map(([subName, subCount]) => ({ name: subName, count: subCount })),
                    sampleIds: mic.sampleIds
                }))
                .sort((a, b) => b.count - a.count);
        }

        const audiencePsychology = [...archBuckets.values()]
            .map(ab => ({
                id: ab.id,
                name: ab.name,
                icon: ab.icon,
                count: ab.count,
                sharePct: Math.round((ab.count / totalCount) * 1000) / 10,
                avgViews: Math.round(ab.totalViews / Math.max(1, ab.count)),
                avgEngagementPct: ab.erCount > 0 ? Number((ab.erSum / ab.erCount).toFixed(2)) : 0,
                primarySignal: ab.primarySignal,
                triggers: ab.triggers,
                sampleConcept: ab.sampleConcept || ab.name,
                sampleMood: ab.sampleMood || '',
                paradoxBridge: ab.paradoxBridge,
                whyIgRoutesHere: ab.whyIgRoutesHere,
                sampleIds: ab.sampleIds
            }))
            .sort((a, b) => b.count - a.count);

        const topOpportunities = [];
        for (const mac of nicheHierarchy) {
            for (const sub of (mac.niches || [])) {
                const topMicro = sub.microNiches?.[0];
                topOpportunities.push({
                    macroId: mac.id,
                    macroName: mac.name,
                    macroIcon: mac.icon,
                    nicheId: sub.id,
                    nicheName: sub.name,
                    topMicro: topMicro?.name || '',
                    count: sub.count,
                    medianViews: sub.medianViews,
                    avgEngagementPct: sub.avgEngagementPct,
                    opportunityScore: sub.opportunityScore,
                    sampleIds: sub.sampleIds || []
                });
            }
        }
        topOpportunities.sort((a, b) => (b.opportunityScore - a.opportunityScore) || (b.medianViews - a.medianViews));

        const moodHexMap = {
            'Dark Moody / High-Contrast': '#1e293b',
            'Vivid Warm Red & Gold': '#ef4444',
            'Rich Neon / Purple & Pink': '#a855f7',
            'Cool Cinematic Blue & Cyan': '#06b6d4',
            'Clean Bright Minimal': '#f8fafc',
            'Natural Earth / Green & Brown': '#22c55e',
            'Balanced Neutral Studio': '#94a3b8'
        };
        const visualColorDna = [...visualMoodBuckets.values()]
            .map(vb => ({
                mood: vb.mood,
                hex: moodHexMap[vb.mood] || '#94a3b8',
                count: vb.count,
                sharePct: Math.round((vb.count / Math.max(1, colorCount || totalCount)) * 1000) / 10,
                medianViews: medianOf(vb.viewsList),
                avgViews: Math.round(vb.totalViews / Math.max(1, vb.count)),
                avgEngagementPct: vb.erCount > 0 ? Number((vb.erSum / vb.erCount).toFixed(2)) : 0,
                sampleIds: vb.sampleIds
            }))
            .sort((a, b) => b.count - a.count);

        const algorithmSignals = {
            watchTimeHold: clamp(sumWatch / totalCount),
            dmSendsPropensity: clamp(sumSends / totalCount),
            rewatchLoop: clamp(sumRewatch / totalCount),
            saveUtility: clamp(sumSave / totalCount),
            nicheClarity: clamp(sumClarity / totalCount),
            visualOriginality: clamp(sumOrig / totalCount)
        };
        algorithmSignals.overallReadiness = clamp(
            algorithmSignals.watchTimeHold * 0.24 +
            algorithmSignals.dmSendsPropensity * 0.24 +
            algorithmSignals.rewatchLoop * 0.16 +
            algorithmSignals.saveUtility * 0.14 +
            algorithmSignals.nicheClarity * 0.12 +
            algorithmSignals.visualOriginality * 0.10
        );

        const topNiche = nicheHierarchy[0];
        const topMood = visualColorDna[0];
        const topArch = audiencePsychology[0];
        algorithmSignals.recommendations = [
            topNiche ? `Strongest Interest-Graph Anchor: "${topNiche.name}" (${topNiche.count.toLocaleString()} saves, median ${topNiche.medianViews.toLocaleString()} views).` : null,
            topArch ? `Dominant Seed Cohort: ${topArch.icon} ${topArch.name} — engineer your next hook around "${topArch.primarySignal}".` : null,
            topMood ? `Top Visual Color DNA: ${topMood.mood} leads ${topMood.count.toLocaleString()} HSV-indexed frames (${topMood.medianViews.toLocaleString()} median views).` : null,
            `Paradox Growth Hack: Combine serene/hypnotic dark visuals with rapid 1.2s narrative beats to tap non-follower Trial Reels outside saturated feeds.`
        ].filter(Boolean);

        const out = {
            nicheHierarchy,
            topOpportunities: topOpportunities.slice(0, 6),
            audiencePsychology,
            algorithmSignals,
            visualColorDna,
            engineCoverage: {
                totalItems: list.length,
                colorIndexed: colorCount,
                neuralIndexed: neuralCount,
                visionIndexed: aiSearchEngine.visionIndex.size,
                deepAnalyzed: analysesCount
            }
        };

        this._vaultIntelCache = { key: scopeKey, at: Date.now(), value: out };
        return out;
    }

    // ------------------------------------------------------------------------
    // 4. Algorithm & Paradox Cross-Audience Router (Works on Vault Items OR Ideas)
    // ------------------------------------------------------------------------
    async predictAlgorithmRouting(input = {}, allItems = [], analysesMap = {}) {
        const item = input.item || null;
        const ideaText = String(input.ideaText || input.conceptText || input.text || input.query || '').trim();
        const hookText = String(input.hookText || '').trim();
        const captionText = String(input.caption || item?.caption || '').trim();
        const visualMoodOverride = String(input.visualMood || '').trim();
        const durationSec = Number(input.durationSec || item?.videoDuration || item?.duration || 0);
        const nicheOverride = String(input.niche || '').trim();

        const combinedRaw = [ideaText, hookText, captionText, nicheOverride, visualMoodOverride, (item?.collectionNames || []).join(' ')].filter(Boolean).join(' ');
        const normText = aiSearchEngine._norm(combinedRaw);
        const prof = item
            ? aiSearchEngine.getItemSearchProfile(item, analysesMap, embeddingEngine)
            : {
                captionNorm: normText,
                colsNorm: aiSearchEngine._norm(nicheOverride),
                visionNorm: aiSearchEngine._norm(visualMoodOverride),
                forensicNorm: '',
                tagsJoined: '',
                captionWordSet: new Set(aiSearchEngine._tokenizeWords(normText)),
                colsWordSet: new Set(aiSearchEngine._tokenizeWords(nicheOverride)),
                tagsSet: new Set(),
                visionWordSet: new Set(aiSearchEngine._tokenizeWords(visualMoodOverride)),
                wordSet: new Set(aiSearchEngine._tokenizeWords(normText)),
                matchedStyles: [],
                detectedLanguages: aiSearchEngine.detectLanguages(combinedRaw)
            };

        const colorRec = item ? localVisualColorEngine.getColorRecord(String(item.id)) : null;
        const an = item ? (analysesMap[String(item.id)] || analysesMap[String(item.id || '').split('_')[0]] || analysesMap[item.instagramId] || null) : null;
        const visRec = item ? aiSearchEngine.getVisionRecord(item) : null;

        const nichePath = this._inferNichePathForItem(item || { caption: combinedRaw, videoDuration: durationSec }, prof, colorRec);
        if (visualMoodOverride && nichePath.visualMood === 'Unprofiled') {
            nichePath.visualMood = visualMoodOverride;
            nichePath.fullPath = `${nichePath.macro} → ${nichePath.niche} → ${nichePath.micro} → ${nichePath.subMicro}`;
        }

        const hay = ` ${normText} ${prof?.colsNorm || ''} ${prof?.visionNorm || ''} `;
        const archMatch = this._inferArchetypeForTextAndRec(hay, prof, colorRec, durationSec, item?.type || '');
        const primaryArchetype = archMatch.archetype;

        // 10-Pattern Paradox Cross-Audience Engine
        const isFireworkOrSensory = /\b(firework|fireworks|spark|sparkler|rain|aurora|neon|glow|ocean|night sky|flame|campfire|satisfying|hypnotic|slow motion|slowmo)\b|العاب نارية|مطر|هادئ/i.test(combinedRaw) ||
            (colorRec && (colorRec.dark || 0) >= 48 && (colorRec.full?.orange || 0) + (colorRec.full?.red || 0) + (colorRec.full?.gold || 0) >= 12);
        const isFashionOrModeling = /\b(luxury|editorial|fashion|voxo|model|models|bikini|swimwear|outfit|dress|lookbook|skincare|beauty|photoshoot|campaign)\b/i.test(combinedRaw);
        const isTechOrTool = /\b(ai|prompt|prompts|propmts|saas|tool|tools|voxo|editing|capcut|after effects|tutorial|marketing|ads|ugc|checklist|framework|steps|howto|website|software)\b/i.test(combinedRaw);
        const isSupercarOrAuto = /\b(supercar|hypercar|porsche|ferrari|lamborghini|bmw|mercedes|exhaust|drift|car|cars)\b/i.test(combinedRaw);
        const isDenseUtility = /\b(prompt|prompts|framework|checklist|steps|tutorial|howto|saas|website|tools|templates)\b/i.test(combinedRaw);
        const isLuxuryLifestyle = /\b(luxury|villa|penthouse|watch|rolex|old money|bikini|swimwear|editorial|outfit|skincare|house|architecture)\b/i.test(combinedRaw);
        const isCraftBts = /\b(camera|lens|lighting|bts|filming|vfx|cgi|editing|blender|color grading|premiere)\b/i.test(combinedRaw);
        const isSportMindset = /\b(football|messi|ronaldo|gym|workout|athlete|discipline|goal|match)\b/i.test(combinedRaw);
        const isSensoryFood = /\b(coffee|espresso|food|recipe|pour|macro|latte|matcha)\b/i.test(combinedRaw);
        const isHumorOrPet = /\b(funny|meme|comedy|cat|dog|pet|prank|relatable|laugh)\b/i.test(combinedRaw);
        const isNostalgiaStory = /\b(35mm|vintage|retro|travel|egypt|cairo|wedding|story|memories)\b/i.test(combinedRaw);

        let paradoxAudience;
        if (isFireworkOrSensory) {
            paradoxAudience = {
                cohortName: 'Calm, Late-Night & Sensory Decompression Viewers',
                icon: '🌙',
                triggerReason: 'Luminous motion against calm dark contrast (low-frequency sensory relief)',
                whyParadoxWorks: 'Even though fireworks/neon/explosions look loud or energetic on the surface, Instagram’s vision + dwell classifier sees luminous focal motion surrounded by calm dark contrast. IG routes it to stressed or late-night viewers seeking hypnotic visual relief—driving 115%+ watch time & involuntary replays.',
                bestOptimization: 'Keep 0–1s dark/clean without cluttered text, use warm low-end sub-bass or natural crackle, and trim right on peak visual symmetry so the video seamlessly loops.'
            };
        } else if (isTechOrTool && isFashionOrModeling) {
            paradoxAudience = {
                cohortName: 'D2C Brand Founders & Agency Creative Directors',
                icon: '🏢',
                triggerReason: 'AI + Fashion/Campaign signal bridging consumer aesthetics & commercial ROI',
                whyParadoxWorks: 'AI-fashion & studio-level visuals attract BOTH aesthetic consumers AND business owners privately calculating cost-per-shoot. Founders bookmark and DM these Reels to partners ("we need this for our next drop").',
                bestOptimization: 'Include one subtle cue in the caption/hook showing how it replaces traditional studio costs—converting aesthetic admiration into agency DM leads.'
            };
        } else if (isSupercarOrAuto) {
            paradoxAudience = {
                cohortName: 'Audio-Tactile ASMR & Ambition Vision-Board Builders',
                icon: '🏎️',
                triggerReason: 'Exhaust acoustics + dark metallic specular contrast',
                whyParadoxWorks: 'Beyond car enthusiasts, IG routes crisp engine/downshift Reels with night reflections to sensory ASMR listeners and young builders curating vision-board motivation saves.',
                bestOptimization: 'Open with 0.8s raw exhaust/engine transient before music drops and end right before a downshift to invite effortless replays.'
            };
        } else if (isDenseUtility && (durationSec === 0 || durationSec <= 20)) {
            paradoxAudience = {
                cohortName: 'Pause-to-Read Rewatch Loop Operators',
                icon: '🔖',
                triggerReason: 'High text-density under 20s triggers silent pauses & multi-pass rewatches',
                whyParadoxWorks: 'Viewers hold the screen with their thumb to read dense frameworks/prompts while the short Reel loops 2–3× underneath—doubling effective completion for productivity seekers.',
                bestOptimization: 'Put the 3-step cheat sheet clearly centered above the caption zone for 2 seconds while speaking a sharp one-sentence contrarian hook.'
            };
        } else if (isLuxuryLifestyle) {
            paradoxAudience = {
                cohortName: 'Aspirational Vision-Board & Color-Palette Savers',
                icon: '📌',
                triggerReason: 'Curated lifestyle silhouette & palette bookmark appeal',
                whyParadoxWorks: '90% of non-follower reach on luxury/fashion Reels does not come from actual millionaires—it comes from aspirational builders saving color palettes, poses, and framing into private Saved Collections like yours.',
                bestOptimization: 'Hold hero wide shots cleanly with rich color contrast so the Reel gets bookmarked and shared as aesthetic reference.'
            };
        } else if (isCraftBts) {
            paradoxAudience = {
                cohortName: 'Curious Non-Creators Hooked on "How It’s Made" Reveals',
                icon: '🛠️',
                triggerReason: 'Process transformation curiosity from setup to final frame',
                whyParadoxWorks: 'Even viewers who never touch Premiere or Blender stay through the final reveal when you flash the glossy final shot in 0–1s and immediately rewind to the chaotic BTS rig.',
                bestOptimization: 'Show the final 0.8s result first as a visual promise, then cut to the raw lighting setup so viewers wait for the payoff.'
            };
        } else if (isSportMindset) {
            paradoxAudience = {
                cohortName: 'Late-Night Mindset Grinders & Group-Chat Debate Sharers',
                icon: '🔥',
                triggerReason: 'Competitive identity + GOAT comparison debate triggers',
                whyParadoxWorks: 'Highlight clips spread past core sports fans when framed around discipline or an unspoken clutch detail—pulling late-night self-improvement viewers into comments & DM arguments.',
                bestOptimization: 'Freeze frame at 1.2s on a subtle micro-decision with a bold 5-word question to ignite comment-drawer watch time.'
            };
        } else if (isSensoryFood) {
            paradoxAudience = {
                cohortName: 'Sensory Stress-Relief Browsers & Weekend-Plan DM Senders',
                icon: '☕',
                triggerReason: 'Macro liquid texture + social meetup tagging impulse',
                whyParadoxWorks: 'Pour textures and steam attract soothing tactile viewers while location/recipe payoff causes friends to forward it privately with "we are going here Saturday".',
                bestOptimization: 'Amplify natural pour/crunch foley in the first second and hold the hero platter clean at frame 0.'
            };
        } else if (isHumorOrPet) {
            paradoxAudience = {
                cohortName: 'Cross-Language Non-Verbal Group-Chat Messengers',
                icon: '📩',
                triggerReason: 'Universal facial/pet reaction timing requiring zero translation',
                whyParadoxWorks: primaryArchetype.paradoxBridge,
                bestOptimization: 'Cut any slow buildup—start mid-reaction inside 0.6s so anyone in any language immediately forwards it to a friend.'
            };
        } else if (isNostalgiaStory) {
            paradoxAudience = {
                cohortName: 'Nostalgia & "Send to Someone You Miss" DM Chains',
                icon: '🎞️',
                triggerReason: 'Warm film grain + bittersweet memory resonance',
                whyParadoxWorks: 'Warm vintage textures and relatable place memories convert lurkers into high-completion story watchers who send the Reel to family or close friends.',
                bestOptimization: 'Match ambient city/wind audio to a gentle musical swell right at the final caption reveal.'
            };
        } else {
            const altIdx = (VIEWER_ARCHETYPES.findIndex(a => a.id === primaryArchetype.id) + 3) % VIEWER_ARCHETYPES.length;
            const altArch = VIEWER_ARCHETYPES[altIdx];
            paradoxAudience = {
                cohortName: `${altArch.name}`,
                icon: altArch.icon,
                triggerReason: `Adjacent Interest-Graph bridge via ${altArch.primarySignal}`,
                whyParadoxWorks: primaryArchetype.paradoxBridge,
                bestOptimization: `Layer a secondary "${altArch.primarySignal}" cue in seconds 2–5 so IG’s Interest Graph expands past your narrow seed cluster.`
            };
        }

        // Score Mosseri 6 Levers deterministically
        const wordCount = aiSearchEngine._tokenizeWords(hookText || captionText || ideaText).length;
        const hasQuestionOrGap = /\?|why|secret|how|never|stop|don't|actually|nobody|truth|mistake|instead|most people|ليه|ازاي|سر|حقيقة|متعملش|تخيل/i.test(hookText || ideaText || captionText);
        const hasDarkOrVividColor = Boolean(colorRec && ((colorRec.dark || 0) >= 40 || (colorRec.sat || 0) >= 0.35)) || /dark|moody|red|neon|gold|firework|contrast|slow mo/i.test(combinedRaw);
        const hasShareCue = /send|tag|friend|someone|us|bro|wife|partner|founder|owner|share|تبعت|صاحبك|مين|براند/i.test(combinedRaw);
        const hasSaveCue = /step|steps|prompt|framework|checklist|guide|list|template|save|خطوات|برومبت|طريقة|احفظ/i.test(combinedRaw);

        const watchTimeHold = clamp(56 + (hasQuestionOrGap ? 14 : 0) + (hasDarkOrVividColor ? 12 : 0) + (durationSec > 0 && durationSec <= 20 ? 10 : 4) + (an?.scorecard?.hook_strength?.score ? an.scorecard.hook_strength.score * 0.12 : 0));
        const dmSendsPropensity = clamp(52 + (hasShareCue ? 18 : 0) + (primaryArchetype.id === 'social_currency_dm' ? 16 : 6) + (isFireworkOrSensory || isFashionOrModeling || isSupercarOrAuto ? 10 : 0));
        const rewatchLoop = clamp(50 + (durationSec > 0 && durationSec <= 12 ? 18 : 6) + (hasDarkOrVividColor ? 12 : 0) + (isFireworkOrSensory ? 12 : 0) + (an?.measured?.cutsInFirst3s >= 2 ? 10 : 0));
        const saveUtility = clamp(48 + (hasSaveCue ? 22 : 0) + (primaryArchetype.id === 'utility_operators' || primaryArchetype.id === 'identity_status' ? 16 : 5) + (visRec ? 8 : 0));
        const nicheClarity = clamp(58 + (nichePath.niche ? 16 : 0) + (wordCount >= 4 ? 12 : 4) + ((item?.collectionNames?.length || 0) > 0 ? 10 : 0));
        const visualOriginality = clamp(54 + (hasDarkOrVividColor ? 14 : 0) + (visRec || colorRec ? 12 : 0) + (/ai |3d|cgi|vfx|studio|campaign|bts|shoot/i.test(combinedRaw) ? 12 : 0));

        const algorithmScore = clamp(
            watchTimeHold * 0.25 +
            dmSendsPropensity * 0.25 +
            rewatchLoop * 0.17 +
            saveUtility * 0.13 +
            nicheClarity * 0.12 +
            visualOriginality * 0.08
        );

        const mosseriSignals = {
            watchTimeHold: { score: watchTimeHold, label: '3s Hold & Watch Time', weightPct: 25, reason: hasQuestionOrGap ? 'Curiosity/tension anchor slows initial scroll velocity' : 'Add an open-loop question or visual contrast in 0–1.5s' },
            dmSendsPropensity: { score: dmSendsPropensity, label: 'Sends Per Reach (DMs)', weightPct: 25, reason: dmSendsPropensity >= 72 ? 'Strong social-currency or awe trigger encourages DM forwarding' : 'Frame the payoff around "send to someone who needs this"' },
            rewatchLoop: { score: rewatchLoop, label: 'Completion & Rewatch Loop', weightPct: 17, reason: rewatchLoop >= 72 ? 'Compact pacing + sensory payoff invites double-watches' : 'Tighten outro into frame 0 so audio/visuals loop seamlessly' },
            saveUtility: { score: saveUtility, label: 'Bookmark / Save Utility', weightPct: 13, reason: saveUtility >= 72 ? 'Actionable blueprint or high-value aesthetic reference triggers saves' : 'Add 1 concrete takeaway or visual prompt detail worth saving' },
            nicheClarity: { score: nicheClarity, label: 'Interest-Graph Clarity', weightPct: 12, reason: `Clear ${nichePath.macro.split('&')[0].trim()} keywords anchor Phase 1 Trial Reels` },
            visualOriginality: { score: visualOriginality, label: 'Visual Contrast & Originality', weightPct: 8, reason: hasDarkOrVividColor ? 'Strong color/luminance separation resists aggregator suppression' : 'Boost focal contrast or shoot a distinctive opening angle' }
        };

        // 3-Phase Distribution Funnel
        const funnel = {
            phase1TrialSeed: `Pushed to ~200–600 seed viewers in "${nichePath.niche}" & "${primaryArchetype.name}". Key gate: >=65% 3-second hold + early DM sends.`,
            phase2Spillover: `Cross-pollinates to "${paradoxAudience.cohortName}" via Meta’s multimodal CLIP/audio graph when completion beats niche baseline.`,
            phase3ExploreBreakout: algorithmScore >= 75
                ? `High breakout potential (${algorithmScore}/100): Rewatch + DM Sends push non-follower Explore distribution.`
                : `Moderate breakout (${algorithmScore}/100): Lift DM Sends or Loop bridge to clear Phase 2 expansion.`
        };

        // Vault Concept Twins + True Offline CLIP Image-to-Image / Text-to-Image Visual Twins
        let vaultTwins = [];
        try {
            if (item && allItems.length > 0) {
                vaultTwins = embeddingEngine.findSimilar(item.id, allItems, 4).map(r => ({
                    id: r.id,
                    username: r.username,
                    views: r.views || 0,
                    similarityPct: r.relevanceScore || Math.round((r.similarity || 0.5) * 100),
                    caption: (r.caption || '').slice(0, 100),
                    thumbnailUrl: `/api/thumbnails/${r.id}`
                }));
            } else if (combinedRaw && allItems.length > 0) {
                const sOut = await aiSearchEngine.executeSuperSearch({
                    query: ideaText || hookText || nicheOverride || captionText,
                    items: allItems,
                    analysesMap,
                    embeddingEngine,
                    thumbDir: path.join(__dirname, 'thumbnails'),
                    limit: 4
                });
                vaultTwins = (sOut.results || []).slice(0, 4).map(r => ({
                    id: r.id,
                    username: r.username,
                    views: r.views || 0,
                    similarityPct: r.accuracyPct || 75,
                    caption: (r.caption || '').slice(0, 100),
                    thumbnailUrl: `/api/thumbnails/${r.id}`
                }));
            }
        } catch (_) {}

        let clipVisualTwins = [];
        try {
            if (localNeuralSearch.hasIndexedVectors()) {
                const byId = new Map(allItems.map(x => [String(x.id), x]));
                if (item) {
                    const imgTwins = localNeuralSearch.findVisualTwinsByItemId(item.id, null, 6);
                    for (const cv of imgTwins) {
                        const it = byId.get(cv.id);
                        if (it) {
                            clipVisualTwins.push({
                                id: it.id,
                                username: it.username,
                                views: it.views || 0,
                                clipPct: cv.calibratedPct,
                                rawCos: cv.rawCos,
                                caption: String(it.caption || '').slice(0, 80),
                                thumbnailUrl: `/api/thumbnails/${it.id}`
                            });
                        }
                    }
                } else if (ideaText || hookText || captionText) {
                    const qTxt = (ideaText || hookText || captionText).slice(0, 140);
                    const cMap = await localNeuralSearch.searchByText(qTxt, null, 6);
                    for (const [cid, cv] of cMap.entries()) {
                        const it = byId.get(cid);
                        if (it) {
                            clipVisualTwins.push({
                                id: it.id,
                                username: it.username,
                                views: it.views || 0,
                                clipPct: cv.calibratedPct,
                                rawCos: cv.rawCos,
                                caption: String(it.caption || '').slice(0, 80),
                                thumbnailUrl: `/api/thumbnails/${it.id}`
                            });
                        }
                    }
                }
            }
        } catch (_) {}

        const classifierTags = [...new Set([
            nichePath.macro.split('&')[0].trim(),
            nichePath.niche.split('&')[0].trim(),
            nichePath.visualMood && nichePath.visualMood !== 'Unprofiled' ? nichePath.visualMood : null,
            nichePath.dominantColor ? `${nichePath.dominantColor.charAt(0).toUpperCase() + nichePath.dominantColor.slice(1)} Palette` : null,
            primaryArchetype.name.split('(')[0].trim(),
            ...(prof?.matchedStyles || []).slice(0, 2).map(s => s.replace(/_/g, ' '))
        ].filter(Boolean))].slice(0, 7);

        const seoKeywords = [...new Set([
            ...nichePath.niche.toLowerCase().split(/[\s,&/]+/).filter(w => w.length >= 3),
            ...aiSearchEngine._tokenizeWords(aiSearchEngine._norm(ideaText || hookText || captionText)).slice(0, 6)
        ])].slice(0, 8);

        return {
            nichePath,
            primaryArchetype: {
                id: primaryArchetype.id,
                name: primaryArchetype.name,
                icon: primaryArchetype.icon,
                confidence: archMatch.confidence,
                primarySignal: primaryArchetype.primarySignal,
                whyIgRoutesHere: primaryArchetype.whyIgRoutesHere,
                triggers: primaryArchetype.triggers
            },
            paradoxAudience,
            classifierTags,
            algorithmScore,
            mosseriSignals,
            funnel,
            seoKeywords,
            visualMood: nichePath.visualMood,
            dominantColor: nichePath.dominantColor,
            vaultTwins,
            clipVisualTwins
        };
    }

    async decodeAudienceWithAI(params = {}, allItems = [], analysesMap = {}) {
        let targetItem = params.item || null;
        if (!targetItem && params.itemId) {
            const sid = String(params.itemId);
            const clean = sid.split('_')[0];
            targetItem = allItems.find(it => String(it.id) === sid || String(it.id || '').split('_')[0] === clean) || null;
        }

        const routing = await this.predictAlgorithmRouting({ ...params, item: targetItem }, allItems, analysesMap);
        let aiDeep = null;

        if (params.deepAI) {
            const { callGemini } = require('./aiLabService');
            const lang = params.language === 'en'
                ? 'Crisp, sharp English'
                : (params.language === 'gulf_ar' ? 'Executive Gulf Arabic with English algorithm terms' : 'Sharp Egyptian Arabic (عامية مصرية ذكية) with English IG algorithm terms');

            const prompt = `ROLE: Elite Instagram 2026 Interest-Graph Scientist & Viewer Psychologist.
Analyze this Reel concept/saved item and explain EXACTLY how Instagram's classifier categorizes it, who IG serves it to (BOTH primary seed viewers AND any unexpected paradox audience like serene viewers watching fireworks), and how to upgrade it to beat 99% of the niche.

LANGUAGE FOR OUTPUT VALUES: ${lang}
INPUT CONCEPT / CAPTION: "${params.ideaText || params.hookText || targetItem?.caption || params.caption || 'General viral concept'}"
DETECTED 4-LEVEL NICHE: ${routing.nichePath.macro} -> ${routing.nichePath.niche} -> ${routing.nichePath.micro} -> ${routing.nichePath.subMicro}
DETECTED SEED COHORT: ${routing.primaryArchetype.name} (${routing.primaryArchetype.confidence}%)
DETECTED PARADOX CROSS-AUDIENCE: ${routing.paradoxAudience.cohortName} — ${routing.paradoxAudience.whyParadoxWorks}
MOSSERI SCORES: Watch=${routing.mosseriSignals.watchTimeHold.score}, DM_Sends=${routing.mosseriSignals.dmSendsPropensity.score}, Rewatch=${routing.mosseriSignals.rewatchLoop.score}, Saves=${routing.mosseriSignals.saveUtility.score}

VAULT TWINS CONTEXT:
${JSON.stringify(routing.vaultTwins.slice(0, 4))}

Output STRICT valid JSON matching this schema:
{
  "ig_classifier_tags": ["exact 5-7 interest-graph buckets Meta attaches to this content"],
  "primary_audience_psychology": "2-3 sentences on why the primary cohort stops and engages",
  "paradox_cross_audience_insight": "specific psychological explanation of the hidden secondary/paradox audience IG pushes this to and why",
  "three_unbeatable_hooks": [
    {"style": "Visual Shock / Contrast", "hook_0_2s": "", "why_beats_99pct": ""},
    {"style": "Paradox Curiosity Gap", "hook_0_2s": "", "why_beats_99pct": ""},
    {"style": "Identity DM-Send Trigger", "hook_0_2s": "", "why_beats_99pct": ""}
  ],
  "dm_send_trigger_line": "exact line or on-screen moment engineered to double Sends Per Reach",
  "seamless_loop_bridge": "exact ending phrase/cut that feeds frame 0 for 120%+ completion",
  "ig_seo_caption": "natural keyword-rich Instagram caption optimized for IG search & categorization"
}`;

            const res = await callGemini([{ text: prompt }], 'application/json', { deep: false });
            try {
                aiDeep = JSON.parse(res.text);
            } catch (_) {
                aiDeep = JSON.parse(res.text.replace(/```json/g, '').replace(/```/g, '').trim());
            }
            aiDeep.modelUsed = res.modelUsed;
        }

        return {
            success: true,
            itemId: targetItem?.id || null,
            routing,
            aiDeep
        };
    }

    // ------------------------------------------------------------------------
    // 5. Pre-Publish Mosseri 2026 Scorer & Hook A/B Head-to-Head Comparator
    // ------------------------------------------------------------------------
    _scoreSingleHook(hookText) {
        const txt = String(hookText || '').trim();
        if (!txt) {
            return { total: 0, words: 0, curiosityGap: 0, specificity: 0, brevity: 0, dmPull: 0, notes: ['No hook text provided'] };
        }
        const words = txt.split(/\s+/).filter(Boolean);
        const wc = words.length;
        const hasNumber = /\d/.test(txt);
        const hasGap = /\?|why|secret|how|never|stop|don't|actually|nobody|truth|mistake|instead|most people|stop scrolling|here's why|what nobody|the real reason|you're doing|ليه|ازاي|سر|حقيقة|محدش|غلط|بدل|تخيل|المفاجأة|لو عندك|غلطتك|قبل ما|ليه محدش|ازاي قدرت|مش هتصدق/i.test(txt);
        const hasContrast = /\b(vs|without|even though|paradox|calm|exploded|before|after|0%|99%|instead of|quit|replaced|zero budget|10x)\b|بدون استوديو|بدل ما|مش محتاج|عكس|الفرق بين|بدون|رغم|قبل|بعد/i.test(txt);
        const hasDmOrIdentity = /\b(you|your|send|friend|brand|founder|founders|creators|designers|marketers|anyone|every|tag someone)\b|صاحبك|براندك|براند|عميل|صاحب مشروع|تيم|مؤسس|انت|كل/i.test(txt);
        const hasWeakOpener = /^(hey guys|hi guys|hi everyone|hello everyone|today i want|in this video|in today's video|so basically|welcome back|ازيكم|اهلا بكم|في الفيديو ده|النهارده جاي|النهارده هكلمكم)/i.test(txt);

        const curiosityGap = clamp(45 + (hasGap ? 28 : 0) + (hasContrast ? 20 : 0) - (hasWeakOpener ? 30 : 0));
        const specificity = clamp(42 + (hasNumber ? 26 : 0) + (wc >= 5 && wc <= 14 ? 18 : 6));
        const brevity = clamp(wc <= 12 ? 92 : (wc <= 18 ? 74 : Math.max(25, 95 - (wc - 12) * 3)));
        const dmPull = clamp(48 + (hasDmOrIdentity ? 26 : 0) + (hasContrast ? 16 : 0) - (hasWeakOpener ? 22 : 0));
        const total = clamp(curiosityGap * 0.34 + specificity * 0.24 + brevity * 0.20 + dmPull * 0.22);

        const notes = [];
        if (hasWeakOpener) notes.push('Weak slow intro ("Hey guys / Today I...") kills 3s hold rate.');
        if (!hasGap && !hasContrast) notes.push('Missing open curiosity loop or contrast hook.');
        if (wc > 16) notes.push(`Too wordy (${wc} words) — trim under 12 words for <2.5s delivery.`);
        if (hasGap) notes.push('Strong open curiosity gap.');
        if (hasNumber) notes.push('Concrete numbers anchor credibility.');

        return { total, words: wc, curiosityGap, specificity, brevity, dmPull, notes };
    }

    async scoreDraftAndCompareAB(params = {}, allItems = [], analysesMap = {}) {
        const hookA = String(params.hookA || '').trim();
        const hookB = String(params.hookB || '').trim();
        const script = String(params.script || '').trim();
        const caption = String(params.caption || '').trim();
        const durationSec = Number(params.durationSec || 18);
        const visualMood = String(params.visualMood || '').trim();
        const niche = String(params.niche || '').trim();

        const scoreA = this._scoreSingleHook(hookA);
        const scoreB = hookB ? this._scoreSingleHook(hookB) : null;
        const winningHookText = scoreB && scoreB.total > scoreA.total ? hookB : hookA;
        const winner = scoreB ? (scoreB.total > scoreA.total ? 'B' : (scoreA.total > scoreB.total ? 'A' : 'TIE')) : 'A';
        const margin = scoreB ? Math.abs(scoreA.total - scoreB.total) : 0;

        const routing = await this.predictAlgorithmRouting({
            ideaText: [winningHookText, script, niche].filter(Boolean).join(' '),
            hookText: winningHookText,
            caption,
            visualMood,
            durationSec,
            niche
        }, allItems, analysesMap);

        // 5-Point Predicted Retention Curve
        const bestHookScore = Math.max(scoreA.total, scoreB ? scoreB.total : 0, 50);
        const hold3s = clamp(42 + bestHookScore * 0.45);
        const midHold = clamp(hold3s - (durationSec > 30 ? 22 : (durationSec > 18 ? 14 : 8)));
        const lateHold = clamp(midHold - (routing.mosseriSignals.rewatchLoop.score >= 70 ? 6 : 13));
        const endHold = clamp(lateHold + (routing.mosseriSignals.rewatchLoop.score >= 75 ? 4 : -4), 15, 98);

        const retentionCurve = [
            { atPct: 0, retentionPct: 100, label: '0s Frame 0' },
            { atPct: 25, retentionPct: hold3s, label: '3s Hook Gate' },
            { atPct: 50, retentionPct: midHold, label: 'Mid Escalation' },
            { atPct: 75, retentionPct: lateHold, label: 'Pre-Payoff' },
            { atPct: 100, retentionPct: endHold, label: 'End / Rewatch Loop' }
        ];

        const weakSpotAlerts = [];
        for (const [k, sig] of Object.entries(routing.mosseriSignals)) {
            if (sig.score < 68) {
                weakSpotAlerts.push({ signal: k, label: sig.label, score: sig.score, fix: sig.reason });
            }
        }
        scoreA.notes.forEach(n => {
            if (n.includes('Weak') || n.includes('Missing') || n.includes('Too wordy')) {
                weakSpotAlerts.push({ signal: 'hookA', label: 'Hook A Hold Risk', score: scoreA.total, fix: n });
            }
        });

        let aiDoctorUpgrade = null;
        if (params.aiDoctor) {
            const { callGemini } = require('./aiLabService');
            const lang = params.language === 'en' ? 'English' : (params.language === 'gulf_ar' ? 'Gulf Arabic' : 'Egyptian Arabic');
            const prompt = `ROLE: Instagram Reels Retention Doctor.
Rewrite and upgrade this Reel draft to push all Mosseri 2026 signals above 85/100 in ${lang}:
Hook A: "${hookA}"
${hookB ? `Hook B: "${hookB}"` : ''}
Script: "${script.slice(0, 1200)}"
Caption: "${caption.slice(0, 600)}"
Weakest signals: ${JSON.stringify(weakSpotAlerts)}
Paradox Audience Opportunity: ${routing.paradoxAudience.cohortName}

Return STRICT JSON:
{
  "upgraded_hook": "strongest <11 word 0-2s hook",
  "upgraded_dm_trigger": "exact beat to maximize DM Sends-Per-Reach",
  "upgraded_loop_ending": "ending sentence feeding cleanly back to frame 0",
  "upgraded_caption": "IG SEO caption"
}`;
            const res = await callGemini([{ text: prompt }], 'application/json');
            try {
                aiDoctorUpgrade = JSON.parse(res.text);
            } catch (_) {
                aiDoctorUpgrade = JSON.parse(res.text.replace(/```json/g, '').replace(/```/g, '').trim());
            }
            aiDoctorUpgrade.modelUsed = res.modelUsed;
        }

        const idealDurationRange = routing.primaryArchetype.id === 'hypnotic_calm' || routing.primaryArchetype.id === 'dopamine_velocity'
            ? '9–15s (High Loop)'
            : (routing.primaryArchetype.id === 'utility_operators' ? '12–22s (Pause + Save)' : '15–24s (Story + DM Payoff)');

        return {
            success: true,
            winner,
            margin,
            hookA: scoreA,
            hookB: scoreB,
            algorithmScore: routing.algorithmScore,
            mosseriSignals: routing.mosseriSignals,
            nichePath: routing.nichePath,
            primaryArchetype: routing.primaryArchetype,
            paradoxAudience: routing.paradoxAudience,
            classifierTags: routing.classifierTags || [],
            idealDurationRange,
            vaultBenchmarkTwins: routing.vaultTwins || [],
            clipVisualTwins: routing.clipVisualTwins || [],
            retentionCurve,
            weakSpotAlerts,
            aiDoctorUpgrade
        };
    }

    // ------------------------------------------------------------------------
    // 6. Unbeatable Micro-Niche Blueprint Architect (Grounded in Real Vault Winners)
    // ------------------------------------------------------------------------
    _buildLocalVaultBlueprint({ macroNiche, microNiche, subMicroNiche, customTopic, goal, language, enableParadox, routing, refs }) {
        const macroLabel = macroNiche || routing.nichePath.macro;
        const nicheLabel = microNiche || routing.nichePath.niche;
        const microLabel = subMicroNiche || routing.nichePath.micro;
        const angle = customTopic || microLabel || nicheLabel;

        const paletteHex = [];
        const addColorHex = (hx) => { if (hx && !paletteHex.includes(hx) && paletteHex.length < 4) paletteHex.push(hx); };
        for (const r of refs) {
            const crec = localVisualColorEngine.getColorRecord(String(r.id));
            if (crec?.dark >= 48) addColorHex('#0f172a');
            if (crec?.fg?.red >= 12) addColorHex('#ef4444');
            if (crec?.fg?.pink >= 12) addColorHex('#ec4899');
            if (crec?.fg?.gold >= 12 || crec?.fg?.orange >= 12) addColorHex('#f59e0b');
            if (crec?.fg?.blue >= 12 || crec?.fg?.cyan >= 12) addColorHex('#38bdf8');
            if (crec?.fg?.purple >= 12) addColorHex('#a855f7');
        }
        ['#0f172a', '#ec4899', '#38bdf8'].forEach(addColorHex);

        const topCreator = refs[0]?.username ? `@${refs[0].username}` : 'top vault outlier';
        const topViews = Number(refs[0]?.views || 0).toLocaleString();
        const paradoxText = enableParadox
            ? `${routing.paradoxAudience.cohortName} — ${routing.paradoxAudience.whyParadoxWorks}`
            : 'Focused within primary seed cluster for tight Interest-Graph precision.';

        const byLang = {
            eg_ar: {
                title: `${angle}: خلطة السيطرة على ${nicheLabel}`,
                hooks: [
                    { type: 'Visual Shock / Contrast', hook_0_2s: `ليه 90% من شغل ${nicheLabel} بيتجاهل التفاصيل دي رغم إن عليها ${topViews || 'ملايين'} مشاهدة؟`, first_frame_action: `Close-up frame 0 mirroring ${topCreator} visual contrast with bold white caption centered.` },
                    { type: 'Paradox Curiosity Gap', hook_0_2s: `إزاي فكرة ${angle} بتوصل لجمهور تاني خالص غير اللي بتستهدفه؟`, first_frame_action: 'Slow dark atmospheric reveal + crisp 0.4s whoosh SFX.' },
                    { type: 'Identity DM-Send Trigger', hook_0_2s: `لو بتشتغل في ${nicheLabel}.. ابعت الفيديو ده لصاحبك أو تيمك دلوقتي قبل التصوير الجاي`, first_frame_action: 'Split before/after proof frame showing clear transformation.' }
                ],
                script: {
                    '0_2s_hook': `كسر سكرول فوري بأقوى لقطة بصرية لـ ${angle} مع نص واضح من 7 كلمات في نص الشاشة.`,
                    '2_6s_escalation': `اعرض مقارنة سريعة بين الطريقة التقليدية المكلفة والنتيجة الذكية (${nicheLabel}) في 3 لقطات متتالية.`,
                    '6_14s_payoff': `فك الشفرة: قدّم الدليل العملي أو النتيجة النهائية بجودة عالية تخلي المشاهد يوقف الفيديو أو يحفظه.`,
                    '14_20s_loop_bridge': `اقفل بجملة مقصوصة ترجع لأول ثانية بسلاسة: "...وعشان كده السر الحقيقي في أول ثانية هي اللي بتفرق".`
                },
                dmTrigger: `اطلب إرسال الفيديو لصديق مهتم بـ "${nicheLabel}" أو شريك في البراند.`,
                saveTrigger: `ملخص الـ 3 خطوات + ألوان الإضاءة الخاصة بـ ${routing.nichePath.visualMood || 'الكادر'} في آخر 3 ثواني.`,
                caption: `السر ورا انتشار محتوى ${angle} في ${nicheLabel} — مبني على تحليل ${refs.length} ريلز ناجحين من خزينة الأفكار. احفظه لمرجعك الجاي!`,
                abA: 'Test Visual Contrast Hook + Dark Moody Opening (0-2s)',
                abB: 'Test Paradox Curiosity Question + Direct DM Callout'
            },
            gulf_ar: {
                title: `${angle}: استراتيجية التصدر في ${nicheLabel}`,
                hooks: [
                    { type: 'Visual Shock / Contrast', hook_0_2s: `ليش 90% من محتوى ${nicheLabel} ما ينتشر مع إنه يتشابه مع مقاطع جابت ${topViews || 'ملايين'} مشاهدة؟`, first_frame_action: `Hero high-contrast opening frame inspired by ${topCreator}.` },
                    { type: 'Paradox Curiosity Gap', hook_0_2s: `السر الخفي ليش خوارزمية إنستقرام تدفع ${angle} لجمهور غير متوقع تماماً`, first_frame_action: 'Dramatic slow-motion texture shot on clean dark background.' },
                    { type: 'Identity DM-Send Trigger', hook_0_2s: `أرسل المقطع هذا لشخص يشتغل على ${nicheLabel} — راح يختصر عليه شهور تجربة`, first_frame_action: 'Side-by-side result showcase within first 1.5s.' }
                ],
                script: {
                    '0_2s_hook': `افتتاحية بصرية حادة تعرض نتيجة ${angle} مباشرة خلال أول 1.5 ثانية.`,
                    '2_6s_escalation': `قارن بين الأسلوب العادي وبين الإخراج الدقيق المقتبس من أنجح مقاطع ${nicheLabel}.`,
                    '6_14s_payoff': `اعرض الخطوة العملية الأوضح اللي ترفع نسبة الحفظ والإرسال في الخاص.`,
                    '14_20s_loop_bridge': `اختم بعبارة تتصل بسلاسة مع الثانية 0 لرفع نسبة الإكمال فوق 110%.`
                },
                dmTrigger: 'توجيه واضح لإرسال المقطع في الخاص لصناع القرار أو الأصدقاء.',
                saveTrigger: 'قائمة مرجعية مرئية على الشاشة في الثواني 6-12 تدفع المشاهد للحفظ.',
                caption: `تحليل عملي لفكرة ${angle} ضمن مسار ${macroLabel} بناءً على ${refs.length} مراجع حقيقية.`,
                abA: 'Trial A: Visual Shock Frame 0 + Fast Cut',
                abB: 'Trial B: Paradox Question Overlay + Slow Reveal'
            },
            en: {
                title: `${angle}: Unbeatable ${nicheLabel} Blueprint`,
                hooks: [
                    { type: 'Visual Shock / Contrast', hook_0_2s: `Why do ${topViews || '100K+'} view ${nicheLabel} Reels ignore the rule most creators still follow?`, first_frame_action: `Mirror ${topCreator}'s highest-contrast hero composition right on frame 0.` },
                    { type: 'Paradox Curiosity Gap', hook_0_2s: `The counter-intuitive reason Instagram pushes ${angle} to ${routing.paradoxAudience.cohortName}`, first_frame_action: `Open with ${routing.nichePath.visualMood || 'high-contrast'} focal motion + sub-bass hit.` },
                    { type: 'Identity DM-Send Trigger', hook_0_2s: `Send this to the friend or founder you’re building your next ${nicheLabel} drop with`, first_frame_action: 'Clean split-screen comparison showing raw vs. finished studio payoff.' }
                ],
                script: {
                    '0_2s_hook': `Immediate pattern interrupt showcasing ${angle} with a <=9-word high-contrast center caption.`,
                    '2_6s_escalation': `Cut rapidly through 3 reference beats drawn from top performers in ${nicheLabel}, building tension before the reveal.`,
                    '6_14s_payoff': `Deliver the crisp visual/tactical proof that rewards pausing, bookmarking, and DM forwarding.`,
                    '14_20s_loop_bridge': `Cut mid-thought back into frame 0: "...and that single 0.8s detail is why—"`
                },
                dmTrigger: `Micro-CTA targeting group chats & partners inside "${routing.primaryArchetype.name}".`,
                saveTrigger: `Dense 2-second visual recipe / prompt card overlay worth bookmarking.`,
                caption: `Engineered around "${macroLabel} -> ${nicheLabel}" using ${refs.length} grounded vault references and Meta's 2026 Interest Graph signals.`,
                abA: 'Trial Reel A: High-contrast visual shock opener (0-2s)',
                abB: 'Trial Reel B: Paradox audience curiosity question overlay'
            }
        };

        const copy = byLang[language] || byLang.en;

        return {
            title: copy.title,
            niche_path: {
                macro: macroLabel,
                niche: nicheLabel,
                micro: microLabel,
                sub_micro: subMicroNiche || routing.nichePath.subMicro
            },
            seed_audience_strategy: {
                primary_cohort: `${routing.primaryArchetype.name} (${routing.primaryArchetype.confidence}% fit · ${routing.primaryArchetype.primarySignal})`,
                paradox_cross_audience: paradoxText,
                why_ig_pushes_this: routing.funnel.phase2Spillover
            },
            hooks_pack: copy.hooks,
            retention_script: copy.script,
            visual_direction: {
                color_palette_hex: paletteHex,
                lighting_mood: routing.nichePath.visualMood || 'High-Contrast Editorial Studio',
                pacing_cuts_per_min: goal === 'max_watch_loop' ? '18–24 cuts/min (Hypnotic 2.5s rhythmic holds)' : '28–36 cuts/min (1.6s avg shot cadence)',
                ai_video_prompts: [
                    `Ultra-realistic vertical 9:16 editorial visual of ${angle}, ${routing.nichePath.visualMood || 'cinematic lighting'}, crisp subject separation, shallow depth of field, shot on ARRI Alexa Mini, 85mm anamorphic`,
                    `Dynamic B-roll transition sequence highlighting ${nicheLabel}, rich texture, color palette ${paletteHex.join(' ')}, seamless loop end frame matching frame zero, 4k photorealistic`
                ]
            },
            algorithm_triggers: {
                dm_send_trigger: copy.dmTrigger,
                save_trigger: copy.saveTrigger,
                ig_seo_caption: copy.caption,
                hashtags: routing.seoKeywords.slice(0, 4).map(k => `#${k.replace(/[^a-z0-9\u0600-\u06FF]+/gi, '')}`).filter(h => h.length > 2)
            },
            trial_reel_ab_test: {
                variant_a: copy.abA,
                variant_b: copy.abB,
                metric_to_watch: 'Sends-Per-Reach + >=68% 3-Second Hold Rate in Trial Reels'
            }
        };
    }

    async generateUnbeatableBlueprint(params = {}, allItems = [], collections = [], analysesMap = {}) {
        const macroNiche = String(params.macroNiche || '').trim();
        const microNiche = String(params.microNiche || '').trim();
        const subMicroNiche = String(params.subMicroNiche || '').trim();
        const customTopic = String(params.customTopic || '').trim();
        const goal = String(params.goal || 'max_dm_shares').trim();
        const language = String(params.language || 'eg_ar').trim();
        const mode = String(params.mode || 'gemini').trim().toLowerCase();
        const enableParadox = params.enableParadox !== false;
        const collectionId = String(params.collectionId || 'all').trim();

        const queryTerms = [customTopic, subMicroNiche, microNiche, macroNiche].filter(Boolean).join(' ');
        if (!queryTerms) throw new Error('Select a niche or enter a target topic');

        const sOut = await aiSearchEngine.executeSuperSearch({
            query: queryTerms,
            searchType: 'semantic',
            collectionId: collectionId !== 'all' ? collectionId : null,
            limit: 24,
            items: allItems,
            collections,
            analysesMap,
            embeddingEngine,
            thumbDir: path.join(__dirname, 'thumbnails')
        });

        let refs = (sOut.results || []).slice(0, 6);
        if (refs.length < 3) {
            const outliers = vaultPro.computeViralOutliers(allItems, { limit: 6 });
            refs = [...refs, ...outliers].slice(0, 6);
        }

        const routing = await this.predictAlgorithmRouting({
            ideaText: queryTerms,
            niche: `${macroNiche} ${microNiche} ${subMicroNiche}`
        }, allItems, analysesMap);

        let parsed = null;
        let engineMode = 'gemini';
        let modelUsed = '';
        let fallbackWarning = '';

        if (mode === 'local') {
            parsed = this._buildLocalVaultBlueprint({ macroNiche, microNiche, subMicroNiche, customTopic, goal, language, enableParadox, routing, refs });
            engineMode = 'local_vault';
            modelUsed = 'Unlockt Local Vault Engine';
        } else {
            const langGuide = {
                eg_ar: 'Write scripts, hooks, and captions in sharp, modern Egyptian Arabic (عامية مصرية ذكية للسوشيال ميديا) while keeping ai_video_prompts in crisp English.',
                en: 'Write everything in punchy, modern conversational English ready for camera/VO.',
                gulf_ar: 'Write scripts, hooks, and captions in sleek Gulf (Khaleeji) Arabic while keeping ai_video_prompts in English.'
            }[language] || 'Sharp Egyptian Arabic with English production prompts.';

            const goalGuide = {
                max_dm_shares: 'Optimize #1 for Sends-Per-Reach (DM Shares) so non-followers forward to friends/partners.',
                max_watch_loop: 'Optimize #1 for 115%+ Watch-Time Completion & invisible frame-to-frame Rewatch Loop.',
                max_saves_leads: 'Optimize #1 for Bookmarks/Saves + Studio/VOXO Agency Client DM Inquiries.',
                paradox_breakout: 'Optimize #1 for Paradox Cross-Audience Breakout (unexpected contrast pairing that pulls non-followers from adjacent serene/high-dwell cohorts).'
            }[goal] || 'Maximize IG 2026 Watch Time + DM Shares.';

            const refPayload = refs.map((r, idx) => ({
                rank: idx + 1,
                username: `@${r.username || 'creator'}`,
                views: r.views || 0,
                likes: r.likes || 0,
                accuracyPct: r.accuracyPct || 80,
                caption: String(r.caption || '').slice(0, 220),
                visualColor: r.visualColorMatch ? `${r.visualColorMatch.fgPct}% ${r.visualColorMatch.colorId}` : (r.visionMeta?.colors?.join(', ') || ''),
                matchedStyles: r.matchedStyles || []
            }));

            const { callGemini } = require('./aiLabService');
            const prompt = `ROLE: Chief Viral Content Architect & Instagram 2026 Algorithm Strategist (VOXO Labs (@voxolabs.ai)).
Build an UNBEATABLE, ready-to-produce Instagram Reel Blueprint grounded in real winning saves from the user's vault.

NICHE PATH: ${macroNiche || routing.nichePath.macro} -> ${microNiche || routing.nichePath.niche} -> ${subMicroNiche || routing.nichePath.micro}
CUSTOM ANGLE / OFFER: ${customTopic || 'Micro-niche dominance concept'}
PRIMARY SEED COHORT: ${routing.primaryArchetype.name} (${routing.primaryArchetype.primarySignal})
${enableParadox ? `PARADOX CROSS-AUDIENCE BRIDGE: ${routing.paradoxAudience.cohortName} — ${routing.paradoxAudience.whyParadoxWorks}` : ''}
OBJECTIVE: ${goalGuide}
LANGUAGE RULE: ${langGuide}

REAL VAULT REFERENCES MATCHED BY HYPERSEARCH + VISUAL COLOR + CLIP:
${JSON.stringify(refPayload, null, 2)}

Output STRICTLY valid JSON:
{
  "title": "punchy memorable concept title",
  "niche_path": {
    "macro": "${macroNiche || routing.nichePath.macro}",
    "niche": "${microNiche || routing.nichePath.niche}",
    "micro": "${subMicroNiche || routing.nichePath.micro}",
    "sub_micro": "hyper-specific sub-micro positioning"
  },
  "seed_audience_strategy": {
    "primary_cohort": "",
    "paradox_cross_audience": "",
    "why_ig_pushes_this": ""
  },
  "hooks_pack": [
    {"type": "Visual Shock / Contrast", "hook_0_2s": "", "first_frame_action": ""},
    {"type": "Paradox Curiosity Gap", "hook_0_2s": "", "first_frame_action": ""},
    {"type": "Identity DM-Send Trigger", "hook_0_2s": "", "first_frame_action": ""}
  ],
  "retention_script": {
    "0_2s_hook": "",
    "2_6s_escalation": "",
    "6_14s_payoff": "",
    "14_20s_loop_bridge": ""
  },
  "visual_direction": {
    "color_palette_hex": ["#0f172a", "#ec4899", "#38bdf8"],
    "lighting_mood": "",
    "pacing_cuts_per_min": "e.g. 28 cuts/min (1.8s avg shot)",
    "ai_video_prompts": ["English Midjourney/Kling/Veo prompt shot 1", "English prompt shot 2"]
  },
  "algorithm_triggers": {
    "dm_send_trigger": "",
    "save_trigger": "",
    "ig_seo_caption": "",
    "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4"]
  },
  "trial_reel_ab_test": {
    "variant_a": "",
    "variant_b": "",
    "metric_to_watch": ""
  }
}`;

            try {
                const res = await callGemini([{ text: prompt }], 'application/json', { deep: true });
                try {
                    parsed = JSON.parse(res.text);
                } catch (_) {
                    parsed = JSON.parse(res.text.replace(/```json/g, '').replace(/```/g, '').trim());
                }
                modelUsed = res.modelUsed;
                engineMode = 'gemini';
            } catch (err) {
                parsed = this._buildLocalVaultBlueprint({ macroNiche, microNiche, subMicroNiche, customTopic, goal, language, enableParadox, routing, refs });
                engineMode = 'local_fallback';
                modelUsed = 'Local Vault Fallback';
                fallbackWarning = err.message || 'Gemini unavailable';
            }
        }

        const record = {
            id: `bp_${Date.now()}`,
            createdAt: new Date().toISOString(),
            engineMode,
            modelUsed,
            ...(fallbackWarning ? { fallbackWarning } : {}),
            language,
            goal,
            enableParadox,
            algorithmScore: routing.algorithmScore,
            inspiredBy: refs.map(r => ({
                id: r.id,
                username: r.username,
                views: r.views || 0,
                thumbnailUrl: `/api/thumbnails/${r.id}`
            })),
            ...parsed
        };

        if (params.persist !== false) {
            const existing = loadBlueprints();
            existing.unshift(record);
            saveBlueprints(existing.slice(0, 60));
        }

        return { success: true, blueprint: record };
    }
}

const instance = new ViralIntelligenceEngine();
module.exports = instance;
module.exports.ViralIntelligenceEngine = ViralIntelligenceEngine;
module.exports.VIEWER_ARCHETYPES = VIEWER_ARCHETYPES;
module.exports.MACRO_NICHE_TAXONOMY = MACRO_NICHE_TAXONOMY;
module.exports.loadBlueprints = loadBlueprints;
module.exports.saveBlueprints = saveBlueprints;
module.exports.deleteBlueprint = deleteBlueprint;
