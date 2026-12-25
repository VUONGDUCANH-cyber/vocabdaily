/**
 * VocabDaily IELTS Arena — 8 Badass Esports SVG Rank Emblems
 * Tiers: bronze, silver, gold, platinum, diamond, master, grandmaster, immortal
 */
(function () {
    'use strict';

    const RANK_META = {
        bronze: {
            name: 'ĐỒNG',
            sub: 'Band 4.5–5.0',
            color: '#D97706',
            glow: 'rgba(217, 119, 6, 0.45)',
            accent: '#F59E0B',
            bgTint: 'rgba(180, 83, 9, 0.16)',
        },
        silver: {
            name: 'BẠC',
            sub: 'Band 5.5',
            color: '#CBD5E1',
            glow: 'rgba(148, 163, 184, 0.45)',
            accent: '#E2E8F0',
            bgTint: 'rgba(148, 163, 184, 0.14)',
        },
        gold: {
            name: 'VÀNG',
            sub: 'Band 6.0',
            color: '#FACC15',
            glow: 'rgba(250, 204, 21, 0.5)',
            accent: '#FDE047',
            bgTint: 'rgba(234, 179, 8, 0.16)',
        },
        platinum: {
            name: 'BẠCH KIM',
            sub: 'Band 6.5',
            color: '#22D3EE',
            glow: 'rgba(34, 211, 238, 0.5)',
            accent: '#67E8F9',
            bgTint: 'rgba(6, 182, 212, 0.16)',
        },
        diamond: {
            name: 'KIM CƯƠNG',
            sub: 'Band 7.0',
            color: '#60A5FA',
            glow: 'rgba(96, 165, 250, 0.55)',
            accent: '#93C5FD',
            bgTint: 'rgba(59, 130, 246, 0.18)',
        },
        master: {
            name: 'CAO THỦ',
            sub: 'Band 7.5',
            color: '#C084FC',
            glow: 'rgba(192, 132, 252, 0.58)',
            accent: '#E879F9',
            bgTint: 'rgba(168, 85, 247, 0.18)',
        },
        grandmaster: {
            name: 'ĐẠI KIỆN TƯỚNG',
            sub: 'Band 8.0–8.5',
            color: '#FB7185',
            glow: 'rgba(239, 68, 68, 0.65)',
            accent: '#FF2E4C',
            bgTint: 'rgba(220, 38, 38, 0.2)',
        },
        immortal: {
            name: 'IMMORTAL',
            sub: 'Top 100 · Band 8.5–9.0',
            color: '#FF3B5C',
            glow: 'rgba(255, 59, 92, 0.72)',
            accent: '#FACC15',
            bgTint: 'rgba(255, 59, 92, 0.22)',
        },
    };

    let uidCounter = 0;

    function render(rankKey, size = 64, extraClass = '') {
        const key = RANK_META[rankKey] ? rankKey : 'bronze';
        const uid = `re_${key}_${++uidCounter}`;
        const s = Number(size) || 64;
        const mythicClass = (key === 'immortal' || key === 'grandmaster') ? ' rank-emblem-mythic' : '';

        if (key === 'bronze') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F59E0B"/><stop offset="50%" stop-color="#B45309"/><stop offset="100%" stop-color="#451A03"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#78350F"/><stop offset="100%" stop-color="#1C0A00"/></linearGradient>
                </defs>
                <!-- Forged Iron Side Spikes -->
                <polygon points="14,34 32,26 28,62 12,50" fill="#78350F" stroke="#F59E0B" stroke-width="1.5"/>
                <polygon points="106,34 88,26 92,62 108,50" fill="#78350F" stroke="#F59E0B" stroke-width="1.5"/>
                <!-- Heavy Angular Shield -->
                <polygon points="60,10 96,24 90,74 60,110 30,74 24,24" fill="url(#${uid}_m)" stroke="#FDE68A" stroke-width="2"/>
                <polygon points="60,19 87,30 82,70 60,99 38,70 33,30" fill="url(#${uid}_i)" stroke="#B45309" stroke-width="1.5"/>
                <!-- Forged Chevron & Ember Core -->
                <polygon points="60,34 74,56 60,78 46,56" fill="#D97706" stroke="#FEF3C7" stroke-width="1.5"/>
                <polygon points="60,44 67,56 60,68 53,56" fill="#FDE047"/>
                <path d="M40 36 L60 27 L80 36" fill="none" stroke="#F59E0B" stroke-width="2.5"/>
            </svg>`;
        }

        if (key === 'silver') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="50%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#334155"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0F172A"/></linearGradient>
                </defs>
                <!-- Twin Steel Wings -->
                <polygon points="6,26 30,22 34,58 14,66 18,46" fill="url(#${uid}_m)" stroke="#F8FAFC" stroke-width="1.3"/>
                <polygon points="114,26 90,22 86,58 106,66 102,46" fill="url(#${uid}_m)" stroke="#F8FAFC" stroke-width="1.3"/>
                <!-- Armored Shield -->
                <polygon points="60,8 92,24 88,74 60,112 32,74 28,24" fill="url(#${uid}_m)" stroke="#FFFFFF" stroke-width="2"/>
                <polygon points="60,18 83,30 80,70 60,100 40,70 37,30" fill="url(#${uid}_i)" stroke="#94A3B8" stroke-width="1.5"/>
                <!-- Double Steel Chevrons -->
                <polyline points="42,50 60,36 78,50" fill="none" stroke="#E2E8F0" stroke-width="3.5" stroke-linejoin="miter"/>
                <polyline points="45,65 60,53 75,65" fill="none" stroke="#94A3B8" stroke-width="3"/>
                <polygon points="60,64 68,76 60,88 52,76" fill="#E2E8F0"/>
            </svg>`;
        }

        if (key === 'gold') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="45%" stop-color="#FACC15"/><stop offset="100%" stop-color="#A16207"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#422006"/><stop offset="100%" stop-color="#1A0D02"/></linearGradient>
                </defs>
                <!-- Solar Armored Wings -->
                <polygon points="4,22 34,26 32,62 12,72 16,48 6,42" fill="url(#${uid}_m)" stroke="#FEF9C3" stroke-width="1.3"/>
                <polygon points="116,22 86,26 88,62 108,72 104,48 114,42" fill="url(#${uid}_m)" stroke="#FEF9C3" stroke-width="1.3"/>
                <!-- Crown Spikes -->
                <polygon points="42,20 50,6 60,18 70,6 78,20" fill="url(#${uid}_m)" stroke="#FEF9C3" stroke-width="1.5"/>
                <!-- Main Shield -->
                <polygon points="60,14 94,28 88,78 60,114 32,78 26,28" fill="url(#${uid}_m)" stroke="#FEF9C3" stroke-width="2"/>
                <polygon points="60,23 84,34 80,73 60,101 40,73 36,34" fill="url(#${uid}_i)" stroke="#EAB308" stroke-width="1.5"/>
                <!-- Radiant Star Blade -->
                <polygon points="60,30 68,54 84,58 68,64 60,90 52,64 36,58 52,54" fill="url(#${uid}_m)"/>
                <circle cx="60" cy="59" r="5" fill="#FFFFFF"/>
            </svg>`;
        }

        if (key === 'platinum') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#CFFAFE"/><stop offset="45%" stop-color="#06B6D4"/><stop offset="100%" stop-color="#155E75"/></linearGradient>
                    <linearGradient id="${uid}_i" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#083344"/><stop offset="100%" stop-color="#020617"/></linearGradient>
                </defs>
                <!-- Razor Cyber-Wings -->
                <polygon points="2,18 36,28 32,54 10,48" fill="url(#${uid}_m)" stroke="#ECFEFF" stroke-width="1.2"/>
                <polygon points="8,54 34,58 30,78 14,76" fill="#0891B2" stroke="#67E8F9" stroke-width="1.2"/>
                <polygon points="118,18 84,28 88,54 110,48" fill="url(#${uid}_m)" stroke="#ECFEFF" stroke-width="1.2"/>
                <polygon points="112,54 86,58 90,78 106,76" fill="#0891B2" stroke="#67E8F9" stroke-width="1.2"/>
                <!-- Spear Crest -->
                <polygon points="60,4 72,22 92,28 88,80 60,116 32,80 28,28 48,22" fill="url(#${uid}_m)" stroke="#ECFEFF" stroke-width="2"/>
                <polygon points="60,16 83,34 79,75 60,103 41,75 37,34" fill="url(#${uid}_i)" stroke="#22D3EE" stroke-width="1.5"/>
                <!-- Twin Crystal Spears -->
                <polygon points="60,26 76,58 60,92 44,58" fill="url(#${uid}_m)" stroke="#ECFEFF" stroke-width="1.5"/>
                <polygon points="60,38 69,58 60,78 51,58" fill="#ECFEFF"/>
            </svg>`;
        }

        if (key === 'diamond') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#DBEAFE"/><stop offset="40%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#1E3A8A"/></linearGradient>
                    <linearGradient id="${uid}_c" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#93C5FD"/><stop offset="50%" stop-color="#2563EB"/><stop offset="100%" stop-color="#172554"/></linearGradient>
                </defs>
                <!-- Triple Shard Wings -->
                <polygon points="2,14 38,30 30,48 6,36" fill="url(#${uid}_m)" stroke="#EFF6FF" stroke-width="1.2"/>
                <polygon points="6,46 34,54 28,74 10,66" fill="#2563EB" stroke="#93C5FD" stroke-width="1.2"/>
                <polygon points="118,14 82,30 90,48 114,36" fill="url(#${uid}_m)" stroke="#EFF6FF" stroke-width="1.2"/>
                <polygon points="114,46 86,54 92,74 110,66" fill="#2563EB" stroke="#93C5FD" stroke-width="1.2"/>
                <!-- Outer Prism Shield -->
                <polygon points="60,4 96,26 90,82 60,116 30,82 24,26" fill="url(#${uid}_m)" stroke="#EFF6FF" stroke-width="2"/>
                <polygon points="60,15 86,33 81,77 60,104 39,77 34,33" fill="#0B132B" stroke="#60A5FA" stroke-width="1.5"/>
                <!-- Faceted Sapphire Core -->
                <polygon points="60,24 80,54 60,94 40,54" fill="url(#${uid}_c)" stroke="#DBEAFE" stroke-width="1.6"/>
                <polygon points="60,24 70,54 60,94 50,54" fill="#93C5FD" opacity="0.65"/>
                <line x1="40" y1="54" x2="80" y2="54" stroke="#EFF6FF" stroke-width="1.4"/>
            </svg>`;
        }

        if (key === 'master') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F5D0FE"/><stop offset="45%" stop-color="#A855F7"/><stop offset="100%" stop-color="#4C1D95"/></linearGradient>
                    <linearGradient id="${uid}_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FDE047"/><stop offset="100%" stop-color="#D97706"/></linearGradient>
                </defs>
                <!-- Swept Energy Horns & Wings -->
                <polygon points="2,10 38,28 32,52 8,36" fill="url(#${uid}_m)" stroke="#FAE8FF" stroke-width="1.3"/>
                <polygon points="4,46 34,56 26,84 10,72" fill="#6B21A8" stroke="#E879F9" stroke-width="1.3"/>
                <polygon points="118,10 82,28 88,52 112,36" fill="url(#${uid}_m)" stroke="#FAE8FF" stroke-width="1.3"/>
                <polygon points="116,46 86,56 94,84 110,72" fill="#6B21A8" stroke="#E879F9" stroke-width="1.3"/>
                <!-- Royal War Crown -->
                <polygon points="36,24 46,4 60,16 74,4 84,24" fill="url(#${uid}_g)" stroke="#FEF9C3" stroke-width="1.4"/>
                <!-- Armored Frame -->
                <polygon points="60,14 94,30 88,82 60,116 32,82 26,30" fill="url(#${uid}_m)" stroke="#FAE8FF" stroke-width="2"/>
                <polygon points="60,23 84,36 79,77 60,103 41,77 36,36" fill="#170B2B" stroke="#C084FC" stroke-width="1.5"/>
                <!-- Violet Phoenix Gem -->
                <polygon points="60,30 76,58 60,90 44,58" fill="#E879F9" stroke="#FFFFFF" stroke-width="1.6"/>
                <polygon points="60,42 68,58 60,74 52,58" fill="#FFFFFF"/>
            </svg>`;
        }

        if (key === 'grandmaster') {
            return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem${mythicClass} ${extraClass}" aria-hidden="true">
                <defs>
                    <linearGradient id="${uid}_f" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="35%" stop-color="#EF4444"/><stop offset="100%" stop-color="#7F1D1D"/></linearGradient>
                    <linearGradient id="${uid}_d" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#271014"/><stop offset="100%" stop-color="#090507"/></linearGradient>
                </defs>
                <!-- Dragon Blade Wings -->
                <polygon points="0,8 40,26 32,50 4,34" fill="url(#${uid}_f)" stroke="#FECACA" stroke-width="1.3"/>
                <polygon points="2,42 36,54 28,84 6,72" fill="#991B1B" stroke="#FB7185" stroke-width="1.3"/>
                <polygon points="120,8 80,26 88,50 116,34" fill="url(#${uid}_f)" stroke="#FECACA" stroke-width="1.3"/>
                <polygon points="118,42 84,54 92,84 114,72" fill="#991B1B" stroke="#FB7185" stroke-width="1.3"/>
                <!-- Hellfire Crown -->
                <polygon points="34,24 44,2 56,15 60,2 64,15 76,2 86,24" fill="url(#${uid}_f)" stroke="#FEF08A" stroke-width="1.5"/>
                <!-- Obsidian-Crimson Shield -->
                <polygon points="60,14 96,30 90,84 60,118 30,84 24,30" fill="url(#${uid}_f)" stroke="#FEF08A" stroke-width="2"/>
                <polygon points="60,24 85,37 80,78 60,105 40,78 35,37" fill="url(#${uid}_d)" stroke="#EF4444" stroke-width="1.6"/>
                <!-- Crossed Blades + Blazing Core -->
                <path d="M40 42 L80 80 M80 42 L40 80" stroke="#F87171" stroke-width="3" stroke-linecap="square"/>
                <polygon points="60,32 74,58 60,88 46,58" fill="url(#${uid}_f)" stroke="#FEF9C3" stroke-width="1.6"/>
                <polygon points="60,46 67,58 60,72 53,58" fill="#FEF9C3"/>
            </svg>`;
        }

        // IMMORTAL — God-tier Mythic Radiant Crimson-Gold Crest (Top 100)
        return `<svg width="${s}" height="${s}" viewBox="0 0 120 120" class="rank-emblem rank-emblem-immortal ${extraClass}" aria-hidden="true">
            <defs>
                <linearGradient id="${uid}_gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF9C3"/><stop offset="45%" stop-color="#FACC15"/><stop offset="100%" stop-color="#B45309"/></linearGradient>
                <linearGradient id="${uid}_crim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FF3B5C"/><stop offset="55%" stop-color="#BE123C"/><stop offset="100%" stop-color="#3B0719"/></linearGradient>
                <radialGradient id="${uid}_aura" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FF3B5C" stop-opacity="0.55"/><stop offset="100%" stop-color="#FF3B5C" stop-opacity="0"/></radialGradient>
            </defs>
            <!-- Mythic Energy Halo -->
            <circle cx="60" cy="60" r="56" fill="url(#${uid}_aura)"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#FACC15" stroke-width="1.2" stroke-dasharray="6 4" opacity="0.8"/>
            <!-- 3-Tier Seraph/Dragon Wings -->
            <polygon points="0,12 42,28 34,46 4,30" fill="url(#${uid}_gold)" stroke="#FFFBEB" stroke-width="1.2"/>
            <polygon points="2,38 38,50 30,70 4,58" fill="url(#${uid}_crim)" stroke="#FDA4AF" stroke-width="1.2"/>
            <polygon points="10,66 36,74 30,94 14,84" fill="url(#${uid}_gold)" stroke="#FEF08A" stroke-width="1.2"/>
            <polygon points="120,12 78,28 86,46 116,30" fill="url(#${uid}_gold)" stroke="#FFFBEB" stroke-width="1.2"/>
            <polygon points="118,38 82,50 90,70 116,58" fill="url(#${uid}_crim)" stroke="#FDA4AF" stroke-width="1.2"/>
            <polygon points="110,66 84,74 90,94 106,84" fill="url(#${uid}_gold)" stroke="#FEF08A" stroke-width="1.2"/>
            <!-- Floating Sovereign Crown -->
            <polygon points="34,22 44,2 54,14 60,0 66,14 76,2 86,22" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="1.5"/>
            <!-- Obsidian Sovereign Shield -->
            <polygon points="60,14 96,30 89,84 60,118 31,84 24,30" fill="url(#${uid}_gold)" stroke="#FFFFFF" stroke-width="2"/>
            <polygon points="60,22 86,35 81,79 60,107 39,79 34,35" fill="#0B0710" stroke="#FF3B5C" stroke-width="1.8"/>
            <!-- Inner Radiant Star & Crimson Core -->
            <polygon points="60,28 70,50 90,58 70,66 60,94 50,66 30,58 50,50" fill="url(#${uid}_crim)" stroke="#FEF08A" stroke-width="1.5"/>
            <polygon points="60,40 69,58 60,76 51,58" fill="url(#${uid}_gold)"/>
            <polygon points="60,49 64,58 60,67 56,58" fill="#FFFFFF"/>
        </svg>`;
    }

    function meta(rankKey) {
        return RANK_META[rankKey] || RANK_META.bronze;
    }

    window.RankEmblems = { render, meta, RANK_META };
})();
