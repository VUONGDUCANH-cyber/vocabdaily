/**
 * VocabDaily IELTS Arena — 8 Prestige Esports SVG Rank Emblems (Liên Quân × Valorant)
 * Tiers: bronze, silver, gold, platinum, diamond, master, grandmaster, immortal
 */
(function () {
    'use strict';

    const RANK_META = {
        bronze: {
            name: 'ĐỒNG',
            sub: 'Band 4.5–5.0',
            color: '#D97706',
            glow: 'rgba(217, 119, 6, 0.48)',
            accent: '#F59E0B',
            bgTint: 'rgba(180, 83, 9, 0.16)',
        },
        silver: {
            name: 'BẠC',
            sub: 'Band 5.5',
            color: '#CBD5E1',
            glow: 'rgba(148, 163, 184, 0.5)',
            accent: '#E2E8F0',
            bgTint: 'rgba(148, 163, 184, 0.15)',
        },
        gold: {
            name: 'VÀNG',
            sub: 'Band 6.0',
            color: '#FACC15',
            glow: 'rgba(250, 204, 21, 0.55)',
            accent: '#FEF08A',
            bgTint: 'rgba(234, 179, 8, 0.18)',
        },
        platinum: {
            name: 'BẠCH KIM',
            sub: 'Band 6.5',
            color: '#22D3EE',
            glow: 'rgba(34, 211, 238, 0.58)',
            accent: '#67E8F9',
            bgTint: 'rgba(6, 182, 212, 0.18)',
        },
        diamond: {
            name: 'KIM CƯƠNG',
            sub: 'Band 7.0',
            color: '#60A5FA',
            glow: 'rgba(56, 189, 248, 0.65)',
            accent: '#93C5FD',
            bgTint: 'rgba(59, 130, 246, 0.2)',
        },
        master: {
            name: 'CAO THỦ',
            sub: 'Band 7.5',
            color: '#C084FC',
            glow: 'rgba(192, 132, 252, 0.65)',
            accent: '#E879F9',
            bgTint: 'rgba(168, 85, 247, 0.2)',
        },
        grandmaster: {
            name: 'ĐẠI KIỆN TƯỚNG',
            sub: 'Band 8.0–8.5',
            color: '#FB7185',
            glow: 'rgba(244, 63, 94, 0.7)',
            accent: '#FF2E4C',
            bgTint: 'rgba(220, 38, 38, 0.22)',
        },
        immortal: {
            name: 'IMMORTAL',
            sub: 'Top 100 · Band 8.5–9.0',
            color: '#FF3B5C',
            glow: 'rgba(255, 59, 92, 0.78)',
            accent: '#FACC15',
            bgTint: 'rgba(255, 59, 92, 0.24)',
        },
    };

    const TIERS = Object.keys(RANK_META);
    let uidCounter = 0;

    function render(rankKey, size = 64, extraClass = '') {
        const key = RANK_META[rankKey] ? rankKey : 'bronze';
        const uid = `re_${key}_${++uidCounter}`;
        const s = Number(size) || 64;
        const mythicClass = (key === 'immortal' || key === 'grandmaster') ? ' rank-emblem-mythic' : '';
        const clsTail = extraClass ? ` ${extraClass}` : '';

        if (key === 'bronze') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FDE68A"/><stop offset="38%" stop-color="#D97706"/><stop offset="100%" stop-color="#451A03"/></linearGradient>
                    <linearGradient id="${uid}_b" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#92400E"/><stop offset="100%" stop-color="#270E02"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3B1704"/><stop offset="100%" stop-color="#120601"/></linearGradient>
                </defs>
                <!-- Forged Vanguard Side Blades -->
                <polygon points="10,32 32,24 30,64 12,52 18,40" fill="url(#${uid}_b)" stroke="#F59E0B" stroke-width="1.4"/>
                <polygon points="110,32 88,24 90,64 108,52 102,40" fill="url(#${uid}_b)" stroke="#F59E0B" stroke-width="1.4"/>
                <!-- Beveled Heavy Bronze Shield -->
                <polygon points="60,8 96,23 90,75 60,112 30,75 24,23" fill="url(#${uid}_m)" stroke="#FEF3C7" stroke-width="1.8"/>
                <polygon points="60,14 90,27 85,72 60,104 35,72 30,27" fill="url(#${uid}_b)" stroke="#F59E0B" stroke-width="1"/>
                <polygon points="60,20 84,31 80,69 60,97 40,69 36,31" fill="url(#${uid}_i)" stroke="#B45309" stroke-width="1.4"/>
                <!-- Inner Filigree & Faceted Ember Gem -->
                <path d="M40 37 L60 27 L80 37" fill="none" stroke="#F59E0B" stroke-width="2.2"/>
                <polygon points="60,35 75,57 60,81 45,57" fill="#B45309" stroke="#FDE68A" stroke-width="1.5"/>
                <polygon points="60,35 75,57 60,57" fill="#F59E0B"/>
                <polygon points="60,35 45,57 60,57" fill="#FBBF24"/>
                <polygon points="60,45 67,57 60,69 53,57" fill="#FEF08A"/>
            </svg>`;
        }

        if (key === 'silver') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#334155"/></linearGradient>
                    <linearGradient id="${uid}_w" x1="0" y1="0" x2="1" y2="0.8"><stop offset="0%" stop-color="#E2E8F0"/><stop offset="60%" stop-color="#64748B"/><stop offset="100%" stop-color="#1E293B"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="100%" stop-color="#090D16"/></linearGradient>
                </defs>
                <!-- Layered Titanium Wings -->
                <polygon points="4,22 32,20 34,54 10,44" fill="url(#${uid}_m)" stroke="#F8FAFC" stroke-width="1.3"/>
                <polygon points="10,48 34,54 32,74 14,66" fill="url(#${uid}_w)" stroke="#CBD5E1" stroke-width="1.2"/>
                <polygon points="116,22 88,20 86,54 110,44" fill="url(#${uid}_m)" stroke="#F8FAFC" stroke-width="1.3"/>
                <polygon points="110,48 86,54 88,74 106,66" fill="url(#${uid}_w)" stroke="#CBD5E1" stroke-width="1.2"/>
                <!-- Double-Bevel Chrome Shield -->
                <polygon points="60,7 93,23 88,76 60,113 32,76 27,23" fill="url(#${uid}_m)" stroke="#FFFFFF" stroke-width="1.9"/>
                <polygon points="60,16 84,29 80,71 60,101 40,71 36,29" fill="url(#${uid}_i)" stroke="#94A3B8" stroke-width="1.5"/>
                <!-- Chrome Filigree Chevrons & Faceted Core -->
                <polyline points="42,47 60,33 78,47" fill="none" stroke="#F1F5F9" stroke-width="3.2" stroke-linejoin="miter"/>
                <polyline points="45,59 60,47 75,59" fill="none" stroke="#94A3B8" stroke-width="2.4"/>
                <polygon points="60,57 71,73 60,91 49,73" fill="#94A3B8" stroke="#FFFFFF" stroke-width="1.3"/>
                <polygon points="60,57 71,73 60,73" fill="#E2E8F0"/>
                <polygon points="60,57 49,73 60,73" fill="#FFFFFF"/>
            </svg>`;
        }

        if (key === 'gold') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFBEB"/><stop offset="35%" stop-color="#FACC15"/><stop offset="75%" stop-color="#CA8A04"/><stop offset="100%" stop-color="#713F12"/></linearGradient>
                    <linearGradient id="${uid}_d" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#854D0E"/><stop offset="55%" stop-color="#EAB308"/><stop offset="100%" stop-color="#FEF08A"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2E1605"/><stop offset="100%" stop-color="#0F0702"/></linearGradient>
                </defs>
                <!-- Multi-Feathered Solar Wings with Obsidian Inlays -->
                <polygon points="2,18 35,25 32,48 6,36" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="7,41 33,49 30,68 11,59" fill="url(#${uid}_d)" stroke="#FDE047" stroke-width="1.2"/>
                <polygon points="15,63 32,68 30,83 19,77" fill="#A16207" stroke="#FACC15" stroke-width="1.1"/>
                <polygon points="118,18 85,25 88,48 114,36" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="113,41 87,49 90,68 109,59" fill="url(#${uid}_d)" stroke="#FDE047" stroke-width="1.2"/>
                <polygon points="105,63 88,68 90,83 101,77" fill="#A16207" stroke="#FACC15" stroke-width="1.1"/>
                <!-- Imperial 3-Point Solar Crown -->
                <polygon points="39,21 48,6 60,16 72,6 81,21" fill="url(#${uid}_g)" stroke="#FFFBEB" stroke-width="1.4"/>
                <polygon points="60,3 65,12 60,19 55,12" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1"/>
                <!-- Double-Beveled Imperial Shield -->
                <polygon points="60,14 95,28 89,79 60,115 31,79 25,28" fill="url(#${uid}_g)" stroke="#FFFBEB" stroke-width="2"/>
                <polygon points="60,21 87,32 82,75 60,106 38,75 33,32" fill="url(#${uid}_i)" stroke="#EAB308" stroke-width="1.5"/>
                <!-- Inner Filigree Frame -->
                <polygon points="60,26 81,36 77,72 60,98 43,72 39,36" fill="none" stroke="#FACC15" stroke-opacity="0.5" stroke-width="1"/>
                <!-- Faceted Solar Star & Jewel Core -->
                <polygon points="60,28 67,51 86,58 67,65 60,92 53,65 34,58 53,51" fill="url(#${uid}_g)" stroke="#FFFBEB" stroke-width="1.2"/>
                <polygon points="60,43 69,58 60,73 51,58" fill="#FEF08A" stroke="#CA8A04" stroke-width="1"/>
                <polygon points="60,43 69,58 60,58" fill="#FFFFFF"/>
                <circle cx="60" cy="58" r="3.5" fill="#FFFFFF"/>
            </svg>`;
        }

        if (key === 'platinum') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F0FDFA"/><stop offset="40%" stop-color="#22D3EE"/><stop offset="80%" stop-color="#0E7490"/><stop offset="100%" stop-color="#164E63"/></linearGradient>
                    <linearGradient id="${uid}_s" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0%" stop-color="#E2E8F0"/><stop offset="55%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#1E293B"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#083344"/><stop offset="100%" stop-color="#020617"/></linearGradient>
                </defs>
                <!-- Cyber-Valkyrie Swept Wings with Glowing Aqua Channels -->
                <polygon points="1,14 37,26 32,46 5,32" fill="url(#${uid}_s)" stroke="#ECFEFF" stroke-width="1.3"/>
                <polygon points="8,21 31,30 29,40 12,31" fill="#22D3EE"/>
                <polygon points="5,42 35,50 31,68 9,58" fill="url(#${uid}_p)" stroke="#A5F3FC" stroke-width="1.2"/>
                <polygon points="13,64 33,69 30,84 17,77" fill="#0891B2" stroke="#67E8F9" stroke-width="1.1"/>
                <polygon points="119,14 83,26 88,46 115,32" fill="url(#${uid}_s)" stroke="#ECFEFF" stroke-width="1.3"/>
                <polygon points="112,21 89,30 91,40 108,31" fill="#22D3EE"/>
                <polygon points="115,42 85,50 89,68 111,58" fill="url(#${uid}_p)" stroke="#A5F3FC" stroke-width="1.2"/>
                <polygon points="107,64 87,69 90,84 103,77" fill="#0891B2" stroke="#67E8F9" stroke-width="1.1"/>
                <!-- Crown Spear Crest -->
                <polygon points="43,21 52,9 60,18 68,9 77,21" fill="url(#${uid}_s)" stroke="#ECFEFF" stroke-width="1.3"/>
                <polygon points="60,2 66,14 60,23 54,14" fill="#67E8F9" stroke="#FFFFFF" stroke-width="1.2"/>
                <!-- Beveled Platinum-Cyan Shield -->
                <polygon points="60,13 94,27 89,80 60,116 31,80 26,27" fill="url(#${uid}_p)" stroke="#ECFEFF" stroke-width="2"/>
                <polygon points="60,20 86,32 81,76 60,105 39,76 34,32" fill="url(#${uid}_i)" stroke="#22D3EE" stroke-width="1.5"/>
                <polyline points="41,42 60,30 79,42" fill="none" stroke="#67E8F9" stroke-opacity="0.65" stroke-width="1.4"/>
                <!-- Multi-Faceted Aqua Prism Core -->
                <polygon points="60,26 78,57 60,94 42,57" fill="#0891B2" stroke="#ECFEFF" stroke-width="1.6"/>
                <polygon points="60,26 78,57 60,57" fill="#22D3EE"/>
                <polygon points="60,26 42,57 60,57" fill="#A5F3FC"/>
                <polygon points="60,94 42,57 60,57" fill="#06B6D4"/>
                <polygon points="60,39 69,57 60,77 51,57" fill="#ECFEFF"/>
            </svg>`;
        }

        if (key === 'diamond') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF3C7"/><stop offset="42%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
                    <linearGradient id="${uid}_obs" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="100%" stop-color="#070D19"/></linearGradient>
                    <linearGradient id="${uid}_gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E0F2FE"/><stop offset="45%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient>
                </defs>
                <!-- Royal Gold-Trimmed Armored Wings with Sapphire Energy Inlays -->
                <polygon points="2,10 38,28 33,54 10,40" fill="url(#${uid}_gold)" stroke="#FEF3C7" stroke-width="1.4"/>
                <polygon points="8,17 32,30 30,47 13,36" fill="url(#${uid}_obs)" stroke="#38BDF8" stroke-width="1"/>
                <polygon points="12,23 28,32 27,42 15,34" fill="#38BDF8"/>
                <polygon points="6,45 35,54 31,78 12,66" fill="url(#${uid}_gold)" stroke="#FDE68A" stroke-width="1.3"/>
                <polygon points="12,51 30,58 28,71 16,63" fill="#2563EB" stroke="#93C5FD" stroke-width="1"/>
                <polygon points="118,10 82,28 87,54 110,40" fill="url(#${uid}_gold)" stroke="#FEF3C7" stroke-width="1.4"/>
                <polygon points="112,17 88,30 90,47 107,36" fill="url(#${uid}_obs)" stroke="#38BDF8" stroke-width="1"/>
                <polygon points="108,23 92,32 93,42 105,34" fill="#38BDF8"/>
                <polygon points="114,45 85,54 89,78 108,66" fill="url(#${uid}_gold)" stroke="#FDE68A" stroke-width="1.3"/>
                <polygon points="108,51 90,58 92,71 104,63" fill="#2563EB" stroke="#93C5FD" stroke-width="1"/>
                <!-- Crown Horns & Apex Sapphire -->
                <polygon points="37,22 47,6 60,17 73,6 83,22" fill="url(#${uid}_gold)" stroke="#FEF3C7" stroke-width="1.4"/>
                <polygon points="60,3 66,14 60,24 54,14" fill="#60A5FA" stroke="#EFF6FF" stroke-width="1.2"/>
                <!-- Gold & Obsidian Double-Beveled Shield -->
                <polygon points="60,14 95,28 89,82 60,117 31,82 25,28" fill="url(#${uid}_gold)" stroke="#FEF9C3" stroke-width="2"/>
                <polygon points="60,21 87,33 82,78 60,107 38,78 33,33" fill="url(#${uid}_obs)" stroke="#60A5FA" stroke-width="1.6"/>
                <!-- Inner Gold Filigree Chevrons -->
                <polyline points="39,72 60,97 81,72" fill="none" stroke="#F59E0B" stroke-width="1.6"/>
                <!-- 6-Facet Hexagonal Diamond Centerpiece -->
                <polygon points="60,26 79,43 79,71 60,92 41,71 41,43" fill="url(#${uid}_gem)" stroke="#EFF6FF" stroke-width="1.8"/>
                <polygon points="60,26 79,43 60,40 41,43" fill="#BAE6FD"/>
                <polygon points="41,43 60,40 50,57 41,71" fill="#93C5FD"/>
                <polygon points="79,43 60,40 70,57 79,71" fill="#2563EB"/>
                <polygon points="41,71 50,57 60,74 60,92" fill="#3B82F6"/>
                <polygon points="79,71 70,57 60,74 60,92" fill="#1E40AF"/>
                <polygon points="60,38 71,48 71,66 60,77 49,66 49,48" fill="#7DD3FC" stroke="#FFFFFF" stroke-width="1.3"/>
                <polygon points="60,41 68,49 60,57 52,49" fill="#FFFFFF" opacity="0.88"/>
            </svg>`;
        }

        if (key === 'master') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FAE8FF"/><stop offset="42%" stop-color="#A855F7"/><stop offset="100%" stop-color="#3B0764"/></linearGradient>
                    <linearGradient id="${uid}_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF9C3"/><stop offset="48%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E0B36"/><stop offset="100%" stop-color="#090312"/></linearGradient>
                </defs>
                <!-- 3-Tier Arcane Sovereign Wings -->
                <polygon points="1,8 39,26 33,48 5,31" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="7,15 32,28 30,41 11,29" fill="url(#${uid}_m)"/>
                <polygon points="3,42 35,52 30,72 7,60" fill="url(#${uid}_m)" stroke="#F5D0FE" stroke-width="1.3"/>
                <polygon points="11,67 33,73 28,91 15,82" fill="#6B21A8" stroke="#FDE047" stroke-width="1.2"/>
                <polygon points="119,8 81,26 87,48 115,31" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="113,15 88,28 90,41 109,29" fill="url(#${uid}_m)"/>
                <polygon points="117,42 85,52 90,72 113,60" fill="url(#${uid}_m)" stroke="#F5D0FE" stroke-width="1.3"/>
                <polygon points="109,67 87,73 92,91 105,82" fill="#6B21A8" stroke="#FDE047" stroke-width="1.2"/>
                <!-- 5-Point Royal War Crown -->
                <polygon points="34,23 42,5 52,16 60,1 68,16 78,5 86,23" fill="url(#${uid}_g)" stroke="#FFFBEB" stroke-width="1.5"/>
                <polygon points="60,6 65,15 60,23 55,15" fill="#E879F9" stroke="#FFFFFF" stroke-width="1"/>
                <!-- Gold-Trimmed Violet Shield -->
                <polygon points="60,14 95,29 89,83 60,117 31,83 25,29" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="2"/>
                <polygon points="60,20 88,33 83,79 60,108 37,79 32,33" fill="url(#${uid}_i)" stroke="#C084FC" stroke-width="1.6"/>
                <polygon points="60,25 82,36 78,75 60,100 42,75 38,36" fill="none" stroke="#E879F9" stroke-opacity="0.5" stroke-width="1"/>
                <!-- Faceted Amethyst Phoenix Gem -->
                <polygon points="60,28 79,57 60,94 41,57" fill="#9333EA" stroke="#FFFFFF" stroke-width="1.6"/>
                <polygon points="60,28 79,57 60,57" fill="#D946EF"/>
                <polygon points="60,28 41,57 60,57" fill="#F5D0FE"/>
                <polygon points="60,94 41,57 60,57" fill="#A855F7"/>
                <polygon points="60,40 70,57 60,76 50,57" fill="#FAE8FF" stroke="#FACC15" stroke-width="1.1"/>
                <polygon points="60,47 65,57 60,67 55,57" fill="#FFFFFF"/>
            </svg>`;
        }

        if (key === 'grandmaster') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass}${clsTail}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_f" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="32%" stop-color="#F43F5E"/><stop offset="75%" stop-color="#BE123C"/><stop offset="100%" stop-color="#4C0519"/></linearGradient>
                    <linearGradient id="${uid}_g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFBEB"/><stop offset="48%" stop-color="#FACC15"/><stop offset="100%" stop-color="#92400E"/></linearGradient>
                    <linearGradient id="${uid}_d" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2A0A12"/><stop offset="100%" stop-color="#090306"/></linearGradient>
                </defs>
                <!-- Triple Dragon-Blade Wings -->
                <polygon points="0,6 41,25 34,47 3,29" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="6,13 34,27 31,40 10,27" fill="url(#${uid}_f)"/>
                <polygon points="1,39 37,51 31,72 5,59" fill="url(#${uid}_f)" stroke="#FECDD3" stroke-width="1.3"/>
                <polygon points="8,65 34,73 28,93 13,83" fill="#881337" stroke="#FACC15" stroke-width="1.2"/>
                <polygon points="120,6 79,25 86,47 117,29" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="114,13 86,27 89,40 110,27" fill="url(#${uid}_f)"/>
                <polygon points="119,39 83,51 89,72 115,59" fill="url(#${uid}_f)" stroke="#FECDD3" stroke-width="1.3"/>
                <polygon points="112,65 86,73 92,93 107,83" fill="#881337" stroke="#FACC15" stroke-width="1.2"/>
                <!-- 5-Spike Hellfire Crown -->
                <polygon points="32,23 41,2 52,15 60,0 68,15 79,2 88,23" fill="url(#${uid}_g)" stroke="#FFFFFF" stroke-width="1.5"/>
                <polygon points="60,4 66,15 60,24 54,15" fill="#FF2E4C" stroke="#FEF08A" stroke-width="1.1"/>
                <!-- Gold & Obsidian-Crimson War Shield -->
                <polygon points="60,14 96,29 90,84 60,118 30,84 24,29" fill="url(#${uid}_g)" stroke="#FEF08A" stroke-width="2"/>
                <polygon points="60,21 88,34 83,79 60,108 37,79 32,34" fill="url(#${uid}_d)" stroke="#FB7185" stroke-width="1.6"/>
                <!-- Crossed Golden War-Blades + Faceted Ruby Core -->
                <path d="M40 41 L80 81 M80 41 L40 81" stroke="#FACC15" stroke-width="3" stroke-linecap="square"/>
                <polygon points="60,29 78,58 60,92 42,58" fill="#BE123C" stroke="#FEF9C3" stroke-width="1.6"/>
                <polygon points="60,29 78,58 60,58" fill="#FB7185"/>
                <polygon points="60,29 42,58 60,58" fill="#FFE4E6"/>
                <polygon points="60,43 69,58 60,75 51,58" fill="url(#${uid}_g)" stroke="#FFFFFF" stroke-width="1"/>
                <polygon points="60,50 64,58 60,66 56,58" fill="#FFFFFF"/>
            </svg>`;
        }

        // IMMORTAL — Top 100 Mythic Radiant Sovereign Crest
        return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem rank-emblem-immortal${clsTail}" aria-hidden="true">
            <defs>
                <linearGradient id="${uid}_gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="30%" stop-color="#FEF08A"/><stop offset="65%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#92400E"/></linearGradient>
                <linearGradient id="${uid}_crim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FF4D6D"/><stop offset="50%" stop-color="#E11D48"/><stop offset="100%" stop-color="#4C0519"/></linearGradient>
                <radialGradient id="${uid}_aura" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FF3B5C" stop-opacity="0.62"/><stop offset="65%" stop-color="#F59E0B" stop-opacity="0.22"/><stop offset="100%" stop-color="#FF3B5C" stop-opacity="0"/></radialGradient>
            </defs>
            <!-- Mythic Energy Halo & Tactical Rune Ring -->
            <circle cx="60" cy="60" r="57" fill="url(#${uid}_aura)"/>
            <circle cx="60" cy="60" r="49" fill="none" stroke="#FDE047" stroke-width="1.3" stroke-dasharray="7 4" opacity="0.88"/>
            <!-- 3-Tier Seraph Sovereign Wings with Crimson Energy Veins -->
            <polygon points="0,8 43,26 35,45 3,27" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="1.3"/>
            <polygon points="7,15 36,28 33,39 11,26" fill="url(#${uid}_crim)"/>
            <polygon points="1,36 39,49 31,70 4,56" fill="url(#${uid}_crim)" stroke="#FEF08A" stroke-width="1.3"/>
            <polygon points="8,64 36,73 29,95 13,84" fill="url(#${uid}_gold)" stroke="#FEF9C3" stroke-width="1.2"/>
            <polygon points="120,8 77,26 85,45 117,27" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="1.3"/>
            <polygon points="113,15 84,28 87,39 109,26" fill="url(#${uid}_crim)"/>
            <polygon points="119,36 81,49 89,70 116,56" fill="url(#${uid}_crim)" stroke="#FEF08A" stroke-width="1.3"/>
            <polygon points="112,64 84,73 91,95 107,84" fill="url(#${uid}_gold)" stroke="#FEF9C3" stroke-width="1.2"/>
            <!-- Floating 7-Point Sovereign Crown -->
            <polygon points="30,22 39,3 49,14 55,2 60,0 65,2 71,14 81,3 90,22" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="1.5"/>
            <polygon points="60,2 66,13 60,22 54,13" fill="#FFFFFF"/>
            <!-- Double-Beveled Sovereign Shield -->
            <polygon points="60,13 97,29 90,85 60,119 30,85 23,29" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="2.1"/>
            <polygon points="60,20 88,34 83,80 60,109 37,80 32,34" fill="#09050F" stroke="#FF3B5C" stroke-width="1.8"/>
            <polygon points="60,25 82,37 78,76 60,101 42,76 38,37" fill="none" stroke="#FACC15" stroke-opacity="0.6" stroke-width="1.1"/>
            <!-- 8-Point Radiant Mythic Star & Faceted Crimson-Gold Core -->
            <polygon points="60,26 70,48 92,58 70,68 60,96 50,68 28,58 50,48" fill="url(#${uid}_crim)" stroke="#FEF08A" stroke-width="1.5"/>
            <polygon points="60,36 73,58 60,80 47,58" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="1.2"/>
            <polygon points="60,36 73,58 60,58" fill="#FFFFFF" opacity="0.75"/>
            <polygon points="60,46 66,58 60,70 54,58" fill="#FF3B5C" stroke="#FEF9C3" stroke-width="1"/>
            <polygon points="60,51 63,58 60,65 57,58" fill="#FFFFFF"/>
        </svg>`;
    }

    function meta(rankKey) {
        return RANK_META[rankKey] || RANK_META.bronze;
    }

    window.RankEmblems = {
        render,
        svg: render,
        meta,
        RANK_META,
        TIERS,
        keys: TIERS,
    };
})();
