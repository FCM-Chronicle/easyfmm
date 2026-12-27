// databaseTab.js - 통합 데이터베이스 탭 (팀/선수 스탯 · 대회 현황 · 명성 순위)
// 성능 원칙: 평상시 DOM/연산 부하 0. 탭이 열리거나 필터를 바꿀 때만 렌더링.

(function () {
    'use strict';

    const STATE = {
        subTab: 'teams',          // 'teams' | 'competitions' | 'reputation'
        selectedLeague: null,     // leagueId (e.g. 'premier_league')
        selectedTeam: null,       // teamKey
        teamSearch: '',
        playerSearch: '',
        posFilter: 'ALL',         // 'ALL' | 'GK' | 'DF' | 'MF' | 'FW'
        sortBy: 'rating',         // 'rating' | 'age' | 'goals' | 'assists' | 'matches' | 'avgRating' | 'moms' | 'value' | 'wage'
        sortDir: 'desc',          // 'desc' | 'asc'
        compView: 'league',       // 'league' | 'fa' | 'ucl' | 'mls'
        compLeague: null,
        repLeagueFilter: 'ALL',
        repSearch: '',
        repLimit: 30              // 30 | 0 (all)
    };

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getTeamDisplayName(teamKey) {
        if (!teamKey) return '-';
        if (typeof teamNames !== 'undefined' && teamNames && teamNames[teamKey]) {
            return teamNames[teamKey];
        }
        if (typeof allTeams !== 'undefined' && allTeams && allTeams[teamKey] && allTeams[teamKey].displayName) {
            return allTeams[teamKey].displayName;
        }
        return String(teamKey).replace(/_/g, ' ');
    }

    function getTeamRoster(teamKey) {
        if (!teamKey) return [];
        if (typeof teams !== 'undefined' && teams && Array.isArray(teams[teamKey])) {
            return teams[teamKey];
        }
        if (typeof allTeams !== 'undefined' && allTeams && allTeams[teamKey] && Array.isArray(allTeams[teamKey].players)) {
            return allTeams[teamKey].players;
        }
        return [];
    }

    function getLeagueIds() {
        if (typeof LEAGUES_CONFIG !== 'undefined' && LEAGUES_CONFIG) {
            return Object.keys(LEAGUES_CONFIG);
        }
        const set = new Set();
        if (typeof allTeams !== 'undefined' && allTeams) {
            Object.values(allTeams).forEach(t => {
                if (t && t.leagueId) set.add(t.leagueId);
            });
        }
        return Array.from(set);
    }

    function getLeagueInfo(leagueId) {
        if (typeof LEAGUES_CONFIG !== 'undefined' && LEAGUES_CONFIG && LEAGUES_CONFIG[leagueId]) {
            return LEAGUES_CONFIG[leagueId];
        }
        return { id: leagueId, name: leagueId || '기타', flag: '' };
    }

    function getLeagueLogo(leagueId, size = 18) {
        if (typeof getLeagueLogoHTML === 'function') {
            return getLeagueLogoHTML(leagueId, size);
        }
        return '';
    }

    function getClubLogo(teamKey, size = 20) {
        if (typeof getClubMiniLogoHTML === 'function') {
            return getClubMiniLogoHTML(teamKey, size);
        }
        const t = (typeof allTeams !== 'undefined' && allTeams) ? allTeams[teamKey] : null;
        if (t && t.teamid) {
            return `<img src="assets/club_logos/${t.teamid}.png" alt="" style="width:${size}px;height:${size}px;object-fit:contain;vertical-align:middle;" onerror="this.style.display='none'">`;
        }
        return '';
    }

    function getActiveLeagueTeamsSet() {
        const set = new Set();
        if (typeof gameData !== 'undefined' && gameData && gameData.leagueData) {
            Object.values(gameData.leagueData).forEach(table => {
                if (table && typeof table === 'object') {
                    Object.keys(table).forEach(tk => set.add(tk));
                }
            });
        }
        if (set.size === 0 && typeof allTeams !== 'undefined' && allTeams) {
            Object.keys(allTeams).forEach(tk => {
                if (allTeams[tk] && allTeams[tk].leagueId) set.add(tk);
            });
        }
        return set;
    }

    function getTeamsForLeague(leagueId) {
        if (typeof LeagueManager !== 'undefined' && typeof LeagueManager.getTeamsInLeague === 'function') {
            return LeagueManager.getTeamsInLeague(leagueId);
        }
        if (typeof allTeams !== 'undefined' && allTeams) {
            return Object.keys(allTeams).filter(k => allTeams[k] && allTeams[k].leagueId === leagueId);
        }
        return [];
    }

    function getClubRep(teamKey) {
        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getClubReputation === 'function') {
            return Math.round(WorldEngine.getClubReputation(teamKey));
        }
        if (typeof allTeams !== 'undefined' && allTeams && allTeams[teamKey] && typeof allTeams[teamKey].reputation === 'number') {
            return Math.round(allTeams[teamKey].reputation);
        }
        return 500;
    }

    function getLeagueRep(leagueId) {
        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getLeagueReputation === 'function') {
            return Math.round(WorldEngine.getLeagueReputation(leagueId));
        }
        return 600;
    }

    function getPlayerSeasonStats(player, teamKey) {
        const fallback = { matches: 0, goals: 0, assists: 0, moms: 0, totw: 0, avgRating: 0 };
        if (!player || !player.name) return fallback;
        if (typeof leagueBasedRecordsSystem !== 'undefined' && leagueBasedRecordsSystem && leagueBasedRecordsSystem.playerStats) {
            const rec = leagueBasedRecordsSystem.playerStats.get(player.name);
            if (rec && (!rec.team || rec.team === teamKey)) {
                const avg = rec.ratingCount > 0 ? (rec.ratingSum / rec.ratingCount) : 0;
                return {
                    matches: rec.matches || 0,
                    goals: rec.goals || 0,
                    assists: rec.assists || 0,
                    moms: rec.moms || 0,
                    totw: rec.totw || 0,
                    avgRating: avg
                };
            }
        }
        return fallback;
    }

    function getAvgOvr(roster) {
        if (!Array.isArray(roster) || roster.length === 0) return 0;
        const sum = roster.reduce((acc, p) => acc + (Number(p && p.rating) || 0), 0);
        return Math.round((sum / roster.length) * 10) / 10;
    }

    function getLeagueStandingsSorted(leagueId) {
        if (typeof gameData === 'undefined' || !gameData || !gameData.leagueData) return [];
        const table = gameData.leagueData[leagueId];
        if (!table || typeof table !== 'object') return [];
        return Object.keys(table).map(tk => {
            const row = table[tk] || {};
            const gf = row.goalsFor || 0;
            const ga = row.goalsAgainst || 0;
            return {
                key: tk,
                name: getTeamDisplayName(tk),
                played: row.matches || row.played || ((row.wins || 0) + (row.draws || 0) + (row.losses || 0)),
                wins: row.wins || 0,
                draws: row.draws || 0,
                losses: row.losses || 0,
                gf,
                ga,
                gd: gf - ga,
                points: row.points != null ? row.points : ((row.wins || 0) * 3 + (row.draws || 0))
            };
        }).sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf);
    }

    function getTeamRankInLeague(teamKey, leagueId) {
        const rows = getLeagueStandingsSorted(leagueId);
        const idx = rows.findIndex(r => r.key === teamKey);
        return idx >= 0 ? idx + 1 : null;
    }

    function getPosColor(pos) {
        if (pos === 'FW') return '#f87171';
        if (pos === 'MF') return '#34d399';
        if (pos === 'DF') return '#60a5fa';
        return '#facc15';
    }

    function ensureDefaults() {
        const leagueIds = getLeagueIds();
        const myTeam = (typeof gameData !== 'undefined' && gameData) ? gameData.selectedTeam : null;
        const myLeague = (myTeam && typeof allTeams !== 'undefined' && allTeams[myTeam] && allTeams[myTeam].leagueId)
            ? allTeams[myTeam].leagueId
            : (leagueIds[0] || 'premier_league');

        if (!STATE.selectedLeague || !leagueIds.includes(STATE.selectedLeague)) {
            STATE.selectedLeague = myLeague;
        }
        if (!STATE.compLeague || !leagueIds.includes(STATE.compLeague)) {
            STATE.compLeague = myLeague;
        }
        const leagueTeams = getTeamsForLeague(STATE.selectedLeague);
        if (!STATE.selectedTeam || !leagueTeams.includes(STATE.selectedTeam)) {
            STATE.selectedTeam = (myTeam && leagueTeams.includes(myTeam)) ? myTeam : (leagueTeams[0] || null);
        }
    }

    function ensureStyles() {
        if (document.getElementById('databaseTabStyles')) return;
        const style = document.createElement('style');
        style.id = 'databaseTabStyles';
        style.textContent = `
            .db-shell {
                display: flex;
                flex-direction: column;
                gap: 16px;
                color: #f1f5f9;
            }
            .db-header {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 16px 20px;
                border-radius: 16px;
                background: linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 41, 59, 0.85));
                border: 1px solid rgba(148, 163, 184, 0.2);
            }
            .db-title-group h3 {
                margin: 0;
                font-size: 1.25rem;
                font-weight: 800;
                color: #f8fafc;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .db-title-sub {
                margin: 4px 0 0;
                font-size: 0.82rem;
                color: #94a3b8;
            }
            .db-subtabs {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }
            .db-subtab-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 9px 15px;
                border-radius: 10px;
                border: 1px solid rgba(148, 163, 184, 0.24);
                background: rgba(15, 23, 42, 0.7);
                color: #cbd5e1;
                font-size: 0.86rem;
                font-weight: 700;
                cursor: pointer;
                transition: all 0.16s ease;
            }
            .db-subtab-btn:hover {
                border-color: rgba(56, 189, 248, 0.55);
                color: #fff;
            }
            .db-subtab-btn.active {
                background: linear-gradient(135deg, rgba(14, 165, 233, 0.25), rgba(59, 130, 246, 0.22));
                border-color: rgba(56, 189, 248, 0.8);
                color: #e0f2fe;
                box-shadow: 0 4px 14px rgba(14, 165, 233, 0.18);
            }
            .db-panel {
                background: rgba(15, 23, 42, 0.78);
                border: 1px solid rgba(148, 163, 184, 0.18);
                border-radius: 16px;
                padding: 16px;
            }
            .db-league-bar {
                display: flex;
                gap: 8px;
                overflow-x: auto;
                padding-bottom: 8px;
                margin-bottom: 12px;
                scrollbar-width: thin;
            }
            .db-league-pill {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 7px 12px;
                border-radius: 999px;
                border: 1px solid rgba(148, 163, 184, 0.2);
                background: rgba(30, 41, 59, 0.6);
                color: #cbd5e1;
                font-size: 0.8rem;
                font-weight: 700;
                white-space: nowrap;
                cursor: pointer;
                transition: all 0.15s ease;
                flex-shrink: 0;
            }
            .db-league-pill:hover {
                border-color: rgba(250, 204, 21, 0.55);
                color: #fff;
            }
            .db-league-pill.active {
                background: rgba(250, 204, 21, 0.16);
                border-color: rgba(250, 204, 21, 0.75);
                color: #fde68a;
            }
            .db-teams-layout {
                display: grid;
                grid-template-columns: 270px minmax(0, 1fr);
                gap: 16px;
                align-items: start;
            }
            @media (max-width: 960px) {
                .db-teams-layout {
                    grid-template-columns: 1fr;
                }
            }
            .db-sidebar {
                background: rgba(2, 6, 23, 0.45);
                border: 1px solid rgba(148, 163, 184, 0.14);
                border-radius: 12px;
                padding: 10px;
                display: flex;
                flex-direction: column;
                gap: 8px;
                max-height: 620px;
            }
            .db-input, .db-select {
                background: rgba(15, 23, 42, 0.9);
                border: 1px solid rgba(148, 163, 184, 0.28);
                border-radius: 8px;
                color: #f1f5f9;
                padding: 7px 10px;
                font-size: 0.82rem;
                outline: none;
            }
            .db-input:focus, .db-select:focus {
                border-color: #38bdf8;
            }
            .db-team-list {
                display: flex;
                flex-direction: column;
                gap: 5px;
                overflow-y: auto;
                padding-right: 2px;
            }
            .db-team-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding: 8px 10px;
                border-radius: 9px;
                border: 1px solid transparent;
                background: rgba(30, 41, 59, 0.4);
                color: #e2e8f0;
                cursor: pointer;
                text-align: left;
                transition: all 0.14s ease;
            }
            .db-team-item:hover {
                background: rgba(51, 65, 85, 0.6);
                border-color: rgba(148, 163, 184, 0.25);
            }
            .db-team-item.active {
                background: rgba(14, 165, 233, 0.18);
                border-color: rgba(56, 189, 248, 0.72);
            }
            .db-team-item-left {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
            }
            .db-team-item-name {
                font-size: 0.84rem;
                font-weight: 700;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .db-team-item-meta {
                font-size: 0.72rem;
                color: #94a3b8;
                white-space: nowrap;
                font-variant-numeric: tabular-nums;
            }
            .db-club-banner {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 14px 16px;
                border-radius: 12px;
                background: linear-gradient(120deg, rgba(30, 41, 59, 0.82), rgba(15, 23, 42, 0.92));
                border: 1px solid rgba(148, 163, 184, 0.18);
                margin-bottom: 12px;
            }
            .db-club-identity {
                display: flex;
                align-items: center;
                gap: 12px;
            }
            .db-club-name {
                font-size: 1.15rem;
                font-weight: 800;
                color: #f8fafc;
            }
            .db-club-meta {
                font-size: 0.78rem;
                color: #94a3b8;
                margin-top: 2px;
            }
            .db-kpi-row {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }
            .db-kpi-chip {
                padding: 6px 11px;
                border-radius: 9px;
                background: rgba(2, 6, 23, 0.55);
                border: 1px solid rgba(148, 163, 184, 0.16);
                display: flex;
                flex-direction: column;
                align-items: center;
                min-width: 72px;
            }
            .db-kpi-chip .lbl {
                font-size: 0.68rem;
                color: #94a3b8;
                font-weight: 600;
            }
            .db-kpi-chip .val {
                font-size: 0.95rem;
                font-weight: 800;
                color: #f8fafc;
                font-variant-numeric: tabular-nums;
            }
            .db-toolbar {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px;
                margin-bottom: 10px;
            }
            .db-pos-chip {
                padding: 5px 10px;
                border-radius: 999px;
                border: 1px solid rgba(148, 163, 184, 0.2);
                background: rgba(30, 41, 59, 0.55);
                color: #cbd5e1;
                font-size: 0.75rem;
                font-weight: 700;
                cursor: pointer;
            }
            .db-pos-chip.active {
                background: rgba(56, 189, 248, 0.2);
                border-color: rgba(56, 189, 248, 0.75);
                color: #e0f2fe;
            }
            .db-table-wrap {
                overflow-x: auto;
                border-radius: 11px;
                border: 1px solid rgba(148, 163, 184, 0.14);
                background: rgba(2, 6, 23, 0.35);
            }
            .db-table {
                width: 100%;
                border-collapse: collapse;
                font-size: 0.8rem;
                font-variant-numeric: tabular-nums;
                min-width: 680px;
            }
            .db-table thead th {
                position: sticky;
                top: 0;
                background: rgba(15, 23, 42, 0.96);
                color: #94a3b8;
                font-weight: 700;
                text-align: center;
                padding: 9px 7px;
                border-bottom: 1px solid rgba(148, 163, 184, 0.2);
                white-space: nowrap;
                user-select: none;
            }
            .db-table thead th.sortable {
                cursor: pointer;
            }
            .db-table thead th.sortable:hover {
                color: #f8fafc;
            }
            .db-table thead th.left, .db-table tbody td.left {
                text-align: left;
            }
            .db-table tbody tr {
                border-bottom: 1px solid rgba(148, 163, 184, 0.08);
                transition: background 0.12s ease;
            }
            .db-table tbody tr.clickable {
                cursor: pointer;
            }
            .db-table tbody tr:hover {
                background: rgba(51, 65, 85, 0.38);
            }
            .db-table tbody tr.mine {
                background: rgba(14, 165, 233, 0.12);
            }
            .db-table tbody td {
                padding: 8px 7px;
                text-align: center;
                color: #e2e8f0;
                white-space: nowrap;
            }
            .db-pos-badge {
                display: inline-block;
                min-width: 34px;
                text-align: center;
                padding: 2px 6px;
                border-radius: 5px;
                font-size: 0.7rem;
                font-weight: 800;
                background: rgba(255, 255, 255, 0.08);
            }
            .db-attr-mini {
                display: inline-flex;
                gap: 4px;
                font-size: 0.72rem;
            }
            .db-attr-mini span {
                background: rgba(30, 41, 59, 0.75);
                padding: 2px 5px;
                border-radius: 4px;
                color: #cbd5e1;
            }
            .db-attr-mini span strong {
                color: #f8fafc;
                font-weight: 800;
            }
            .db-ovr-pill {
                display: inline-block;
                min-width: 28px;
                padding: 2px 6px;
                border-radius: 6px;
                font-weight: 800;
                font-size: 0.82rem;
            }
            .db-comp-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
                gap: 10px;
            }
            .db-match-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding: 10px 12px;
                border-radius: 10px;
                background: rgba(30, 41, 59, 0.5);
                border: 1px solid rgba(148, 163, 184, 0.14);
                font-size: 0.8rem;
            }
            .db-match-card.mine {
                border-color: rgba(56, 189, 248, 0.55);
                background: rgba(14, 116, 144, 0.18);
            }
            .db-match-team {
                display: flex;
                align-items: center;
                gap: 5px;
                min-width: 0;
                flex: 1;
            }
            .db-match-team.right {
                justify-content: flex-end;
                text-align: right;
            }
            .db-match-score {
                font-weight: 800;
                font-variant-numeric: tabular-nums;
                padding: 3px 8px;
                border-radius: 6px;
                background: rgba(2, 6, 23, 0.65);
                color: #fde68a;
                min-width: 52px;
                text-align: center;
                font-size: 0.78rem;
            }
            .db-rep-kpis {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
                gap: 10px;
                margin-bottom: 14px;
            }
            .db-rep-kpi-card {
                padding: 12px 14px;
                border-radius: 12px;
                background: rgba(30, 41, 59, 0.55);
                border: 1px solid rgba(148, 163, 184, 0.16);
            }
            .db-rep-kpi-card .lbl {
                font-size: 0.72rem;
                color: #94a3b8;
                font-weight: 700;
            }
            .db-rep-kpi-card .val {
                font-size: 1.15rem;
                font-weight: 800;
                color: #f8fafc;
                margin-top: 4px;
            }
            .db-rep-kpi-card .sub {
                font-size: 0.74rem;
                color: #38bdf8;
                margin-top: 2px;
            }
            .db-rep-grid {
                display: grid;
                grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
                gap: 16px;
                align-items: start;
            }
            @media (max-width: 960px) {
                .db-rep-grid {
                    grid-template-columns: 1fr;
                }
            }
            .db-rep-bar-wrap {
                height: 6px;
                border-radius: 999px;
                background: rgba(148, 163, 184, 0.18);
                overflow: hidden;
                margin-top: 5px;
            }
            .db-rep-bar {
                height: 100%;
                border-radius: 999px;
                background: linear-gradient(90deg, #38bdf8, #818cf8);
            }
            .db-rep-bar.gold {
                background: linear-gradient(90deg, #f59e0b, #facc15);
            }
            .db-empty {
                padding: 28px 16px;
                text-align: center;
                color: #94a3b8;
                font-size: 0.88rem;
            }
            .db-section-head {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 10px;
            }
            .db-section-head h4 {
                margin: 0;
                font-size: 0.96rem;
                font-weight: 800;
                color: #f8fafc;
            }
        `;
        document.head.appendChild(style);
    }

    function ovrStyle(rating) {
        const r = Math.floor(Number(rating) || 0);
        if (r >= 86) return 'background:rgba(250,204,21,0.22);color:#fde047;border:1px solid rgba(250,204,21,0.45);';
        if (r >= 80) return 'background:rgba(52,211,153,0.2);color:#6ee7b7;border:1px solid rgba(52,211,153,0.4);';
        if (r >= 74) return 'background:rgba(56,189,248,0.18);color:#7dd3fc;border:1px solid rgba(56,189,248,0.38);';
        if (r >= 68) return 'background:rgba(148,163,184,0.2);color:#cbd5e1;border:1px solid rgba(148,163,184,0.32);';
        return 'background:rgba(248,113,113,0.16);color:#fca5a5;border:1px solid rgba(248,113,113,0.3);';
    }

    function renderAttrMini(player) {
        const a = player && player.attributes;
        if (!a) return '<span style="color:#64748b;">-</span>';
        const isGK = player.position === 'GK';
        const labels = isGK
            ? [['DIV', a.pace], ['HAN', a.shooting], ['KIC', a.passing], ['REF', a.dribbling], ['SPD', a.defending], ['POS', a.physical]]
            : [['PAC', a.pace], ['SHO', a.shooting], ['PAS', a.passing], ['DRI', a.dribbling], ['DEF', a.defending], ['PHY', a.physical]];
        return `<div class="db-attr-mini">${labels.map(([k, v]) => `<span>${k} <strong>${Math.round(v || 0)}</strong></span>`).join('')}</div>`;
    }

    function renderTeamsSubTab() {
        const leagueIds = getLeagueIds();
        const myTeam = (typeof gameData !== 'undefined' && gameData) ? gameData.selectedTeam : null;
        const leagueTeams = getTeamsForLeague(STATE.selectedLeague);
        const searchQ = STATE.teamSearch.trim().toLowerCase();

        const filteredTeams = leagueTeams
            .filter(tk => !searchQ || getTeamDisplayName(tk).toLowerCase().includes(searchQ) || tk.toLowerCase().includes(searchQ))
            .map(tk => {
                const roster = getTeamRoster(tk);
                return {
                    key: tk,
                    name: getTeamDisplayName(tk),
                    count: roster.length,
                    avgOvr: getAvgOvr(roster),
                    rep: getClubRep(tk),
                    rank: getTeamRankInLeague(tk, STATE.selectedLeague)
                };
            })
            .sort((a, b) => (a.rank || 999) - (b.rank || 999) || b.avgOvr - a.avgOvr);

        const leagueBarHtml = `
            <div class="db-league-bar">
                ${leagueIds.map(lid => {
                    const info = getLeagueInfo(lid);
                    return `
                        <button type="button" class="db-league-pill ${STATE.selectedLeague === lid ? 'active' : ''}" data-db-league="${esc(lid)}">
                            ${getLeagueLogo(lid, 16)}
                            <span>${esc(info.flag || '')} ${esc(info.name)}</span>
                        </button>
                    `;
                }).join('')}
            </div>
        `;

        const teamListHtml = filteredTeams.length
            ? filteredTeams.map(t => `
                <button type="button" class="db-team-item ${STATE.selectedTeam === t.key ? 'active' : ''}" data-db-team="${esc(t.key)}">
                    <div class="db-team-item-left">
                        ${getClubLogo(t.key, 20)}
                        <span class="db-team-item-name">${t.rank ? `${t.rank}. ` : ''}${esc(t.name)}${myTeam === t.key ? ' ★' : ''}</span>
                    </div>
                    <span class="db-team-item-meta">OVR ${t.avgOvr} · ${t.count}명</span>
                </button>
            `).join('')
            : '<div class="db-empty" style="padding:14px;">검색 결과가 없습니다.</div>';

        const activeTeamKey = STATE.selectedTeam;
        const activeRoster = getTeamRoster(activeTeamKey);
        const activeMeta = (typeof allTeams !== 'undefined' && allTeams) ? allTeams[activeTeamKey] : null;
        const activeRank = getTeamRankInLeague(activeTeamKey, STATE.selectedLeague);
        const activeRep = getClubRep(activeTeamKey);
        const activeAvgOvr = getAvgOvr(activeRoster);
        const activeAvgAge = activeRoster.length
            ? (activeRoster.reduce((s, p) => s + (Number(p.age) || 0), 0) / activeRoster.length).toFixed(1)
            : '-';

        const pSearch = STATE.playerSearch.trim().toLowerCase();
        const dirMul = STATE.sortDir === 'asc' ? 1 : -1;

        const enrichedPlayers = activeRoster
            .filter(p => p && (STATE.posFilter === 'ALL' || p.position === STATE.posFilter))
            .filter(p => !pSearch || String(p.name || '').toLowerCase().includes(pSearch) || String(p.country || '').toLowerCase().includes(pSearch) || String(p.detailPosition || '').toLowerCase().includes(pSearch))
            .map(p => ({
                player: p,
                stats: getPlayerSeasonStats(p, activeTeamKey)
            }))
            .sort((a, b) => {
                let va = 0, vb = 0;
                switch (STATE.sortBy) {
                    case 'age': va = a.player.age || 0; vb = b.player.age || 0; break;
                    case 'goals': va = a.stats.goals; vb = b.stats.goals; break;
                    case 'assists': va = a.stats.assists; vb = b.stats.assists; break;
                    case 'matches': va = a.stats.matches; vb = b.stats.matches; break;
                    case 'moms': va = a.stats.moms; vb = b.stats.moms; break;
                    case 'avgRating': va = a.stats.avgRating; vb = b.stats.avgRating; break;
                    case 'value': va = a.player.value || 0; vb = b.player.value || 0; break;
                    case 'wage': va = a.player.weeklyWage || 0; vb = b.player.weeklyWage || 0; break;
                    default: va = Number(a.player.rating) || 0; vb = Number(b.player.rating) || 0; break;
                }
                if (va !== vb) return (va - vb) * dirMul;
                return (Number(b.player.rating) || 0) - (Number(a.player.rating) || 0);
            });

        const sortArrow = (col) => STATE.sortBy === col ? (STATE.sortDir === 'desc' ? ' ▼' : ' ▲') : '';

        const clubBannerHtml = activeTeamKey ? `
            <div class="db-club-banner">
                <div class="db-club-identity">
                    ${getClubLogo(activeTeamKey, 40)}
                    <div>
                        <div class="db-club-name">${esc(getTeamDisplayName(activeTeamKey))}${myTeam === activeTeamKey ? ' <span style="font-size:0.74rem;color:#38bdf8;font-weight:700;">(내 구단)</span>' : ''}</div>
                        <div class="db-club-meta">
                            ${esc(getLeagueInfo(STATE.selectedLeague).name)}
                            ${activeMeta && activeMeta.city ? ` · ${esc(activeMeta.city)}` : ''}
                            ${activeMeta && activeMeta.stadium && activeMeta.stadium.name ? ` · ${esc(activeMeta.stadium.name)}` : ''}
                        </div>
                    </div>
                </div>
                <div class="db-kpi-row">
                    <div class="db-kpi-chip"><span class="lbl">리그 순위</span><span class="val" style="color:#facc15;">${activeRank ? `${activeRank}위` : '-'}</span></div>
                    <div class="db-kpi-chip"><span class="lbl">평균 OVR</span><span class="val" style="color:#34d399;">${activeAvgOvr}</span></div>
                    <div class="db-kpi-chip"><span class="lbl">구단 명성</span><span class="val" style="color:#38bdf8;">${activeRep}</span></div>
                    <div class="db-kpi-chip"><span class="lbl">평균 나이</span><span class="val">${activeAvgAge}</span></div>
                    <div class="db-kpi-chip"><span class="lbl">선수 수</span><span class="val">${activeRoster.length}명</span></div>
                </div>
            </div>
        ` : '';

        const rowsHtml = enrichedPlayers.length
            ? enrichedPlayers.map(({ player: p, stats }, idx) => {
                const posColor = getPosColor(p.position);
                const detailPos = p.detailPosition || p.position;
                const avgText = stats.avgRating > 0 ? stats.avgRating.toFixed(2) : '-';
                return `
                    <tr class="clickable" data-db-player-idx="${idx}" title="클릭하여 선수 상세 능력치 및 레이더 차트 보기">
                        <td><span class="db-pos-badge" style="color:${posColor};border:1px solid ${posColor}55;">${esc(detailPos)}</span></td>
                        <td class="left">
                            <div style="font-weight:800;color:#f8fafc;">${esc(p.name)}</div>
                            <div style="font-size:0.7rem;color:#94a3b8;">${esc(p.country || '국적 미상')}${p.onLoanFrom ? ` · 임대(${esc(getTeamDisplayName(p.onLoanFrom))})` : ''}</div>
                        </td>
                        <td>${p.age || '-'}</td>
                        <td><span class="db-ovr-pill" style="${ovrStyle(p.rating)}">${Math.floor(Number(p.rating) || 0)}</span></td>
                        <td class="left">${renderAttrMini(p)}</td>
                        <td>${stats.matches}</td>
                        <td style="color:${stats.goals > 0 ? '#fde047' : '#94a3b8'};font-weight:${stats.goals > 0 ? 800 : 400};">${stats.goals}</td>
                        <td style="color:${stats.assists > 0 ? '#6ee7b7' : '#94a3b8'};font-weight:${stats.assists > 0 ? 800 : 400};">${stats.assists}</td>
                        <td>${stats.moms}</td>
                        <td style="color:${stats.avgRating >= 7.2 ? '#38bdf8' : '#cbd5e1'};font-weight:${stats.avgRating > 0 ? 700 : 400};">${avgText}</td>
                        <td>${p.value != null ? `${Number(p.value).toFixed(0)}억` : '-'}</td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="11" class="db-empty">조건에 맞는 선수가 없습니다.</td></tr>`;

        // Store last rendered players for click -> openPlayerDetail
        STATE._lastRenderedPlayers = enrichedPlayers.map(x => x.player);

        return `
            <div class="db-panel">
                ${leagueBarHtml}
                <div class="db-teams-layout">
                    <div class="db-sidebar">
                        <input type="text" class="db-input" id="dbTeamSearchInput" placeholder="팀 이름 검색..." value="${esc(STATE.teamSearch)}">
                        <div class="db-team-list">${teamListHtml}</div>
                    </div>
                    <div style="min-width:0;">
                        ${clubBannerHtml}
                        <div class="db-toolbar">
                            ${['ALL', 'GK', 'DF', 'MF', 'FW'].map(pos => `
                                <button type="button" class="db-pos-chip ${STATE.posFilter === pos ? 'active' : ''}" data-db-pos="${pos}">
                                    ${pos === 'ALL' ? '전체' : pos}
                                </button>
                            `).join('')}
                            <input type="text" class="db-input" id="dbPlayerSearchInput" placeholder="선수 / 국적 / 세부포지션 검색" value="${esc(STATE.playerSearch)}" style="margin-left:auto;min-width:190px;">
                        </div>
                        <div class="db-table-wrap">
                            <table class="db-table">
                                <thead>
                                    <tr>
                                        <th>포지션</th>
                                        <th class="left">선수</th>
                                        <th class="sortable" data-db-sort="age">나이${sortArrow('age')}</th>
                                        <th class="sortable" data-db-sort="rating">OVR${sortArrow('rating')}</th>
                                        <th class="left">주요 능력치</th>
                                        <th class="sortable" data-db-sort="matches">경기${sortArrow('matches')}</th>
                                        <th class="sortable" data-db-sort="goals">득점${sortArrow('goals')}</th>
                                        <th class="sortable" data-db-sort="assists">도움${sortArrow('assists')}</th>
                                        <th class="sortable" data-db-sort="moms">MOM${sortArrow('moms')}</th>
                                        <th class="sortable" data-db-sort="avgRating">평점${sortArrow('avgRating')}</th>
                                        <th class="sortable" data-db-sort="value">가치${sortArrow('value')}</th>
                                    </tr>
                                </thead>
                                <tbody>${rowsHtml}</tbody>
                            </table>
                        </div>
                        <div style="margin-top:8px;font-size:0.74rem;color:#64748b;">
                            * 선수 행을 클릭하면 상세 능력치 레이더 차트 및 계약 정보를 확인할 수 있습니다. (GK: DIV/HAN/KIC/REF/SPD/POS)
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function renderMatchCard(m, myTeam) {
        if (!m) return '';
        const h = m.home;
        const a = m.away;
        const isMine = myTeam && (h === myTeam || a === myTeam);
        const played = m.played || (m.homeScore != null && m.awayScore != null);
        const scoreText = played ? `${m.homeScore ?? '-'} : ${m.awayScore ?? '-'}` : '예정';
        return `
            <div class="db-match-card ${isMine ? 'mine' : ''}">
                <div class="db-match-team">
                    ${getClubLogo(h, 18)}
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(getTeamDisplayName(h))}</span>
                </div>
                <div class="db-match-score">${scoreText}${m.penaltyWinner ? ' (P)' : ''}</div>
                <div class="db-match-team right">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(getTeamDisplayName(a))}</span>
                    ${getClubLogo(a, 18)}
                </div>
            </div>
        `;
    }

    function renderCompetitionsSubTab() {
        const myTeam = (typeof gameData !== 'undefined' && gameData) ? gameData.selectedTeam : null;
        const hasMLSPlayoff = typeof gameData !== 'undefined' && gameData && gameData.mlsPlayoff;

        const subNavHtml = `
            <div class="db-toolbar" style="margin-bottom:14px;">
                <button type="button" class="db-subtab-btn ${STATE.compView === 'league' ? 'active' : ''}" data-db-comp="league">리그 순위표</button>
                <button type="button" class="db-subtab-btn ${STATE.compView === 'fa' ? 'active' : ''}" data-db-comp="fa">FA컵 현황</button>
                <button type="button" class="db-subtab-btn ${STATE.compView === 'ucl' ? 'active' : ''}" data-db-comp="ucl">UCL 현황</button>
                ${hasMLSPlayoff ? `<button type="button" class="db-subtab-btn ${STATE.compView === 'mls' ? 'active' : ''}" data-db-comp="mls">MLS 플레이오프</button>` : ''}
                ${(STATE.compView === 'fa' || STATE.compView === 'ucl') && typeof cupCompetitionManager !== 'undefined' ? `
                    <button type="button" class="btn btn-sm" style="margin-left:auto;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;font-weight:700;" data-db-open-cup="${STATE.compView}">
                        전체 대진표 모달 열기
                    </button>
                ` : ''}
            </div>
        `;

        let bodyHtml = '';

        if (STATE.compView === 'league') {
            const leagueIds = getLeagueIds();
            const standings = getLeagueStandingsSorted(STATE.compLeague);
            const info = getLeagueInfo(STATE.compLeague);

            const leagueBar = `
                <div class="db-league-bar">
                    ${leagueIds.map(lid => {
                        const li = getLeagueInfo(lid);
                        return `
                            <button type="button" class="db-league-pill ${STATE.compLeague === lid ? 'active' : ''}" data-db-comp-league="${esc(lid)}">
                                ${getLeagueLogo(lid, 16)}
                                <span>${esc(li.flag || '')} ${esc(li.name)}</span>
                            </button>
                        `;
                    }).join('')}
                </div>
            `;

            const tableHtml = standings.length
                ? `
                    <div class="db-table-wrap">
                        <table class="db-table">
                            <thead>
                                <tr>
                                    <th>순위</th>
                                    <th class="left">팀</th>
                                    <th>경기</th>
                                    <th>승</th>
                                    <th>무</th>
                                    <th>패</th>
                                    <th>득</th>
                                    <th>실</th>
                                    <th>득실</th>
                                    <th>승점</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${standings.map((row, idx) => {
                                    const rank = idx + 1;
                                    const isMine = myTeam === row.key;
                                    const rankColor = rank === 1 ? '#facc15' : rank <= 4 ? '#38bdf8' : rank >= standings.length - 2 ? '#f87171' : '#94a3b8';
                                    return `
                                        <tr class="clickable ${isMine ? 'mine' : ''}" data-db-jump-team="${esc(row.key)}" data-db-jump-league="${esc(STATE.compLeague)}" title="클릭하여 팀 선수단 보기">
                                            <td style="font-weight:800;color:${rankColor};">${rank}</td>
                                            <td class="left">
                                                <div style="display:flex;align-items:center;gap:8px;font-weight:${isMine ? 800 : 700};">
                                                    ${getClubLogo(row.key, 20)}
                                                    <span>${esc(row.name)}${isMine ? ' <span style="color:#38bdf8;font-size:0.72rem;">(내 구단)</span>' : ''}</span>
                                                </div>
                                            </td>
                                            <td>${row.played}</td>
                                            <td>${row.wins}</td>
                                            <td>${row.draws}</td>
                                            <td>${row.losses}</td>
                                            <td>${row.gf}</td>
                                            <td>${row.ga}</td>
                                            <td style="color:${row.gd > 0 ? '#34d399' : row.gd < 0 ? '#f87171' : '#94a3b8'};">${row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                                            <td style="font-weight:900;color:#f8fafc;">${row.points}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                `
                : `<div class="db-empty">${esc(info.name)} 순위 데이터가 아직 없습니다.</div>`;

            bodyHtml = leagueBar + tableHtml;
        } else if (STATE.compView === 'fa') {
            const fa = (typeof gameData !== 'undefined' && gameData) ? gameData.faCup : null;
            if (!fa) {
                bodyHtml = '<div class="db-empty">진행 중인 FA컵 데이터가 없습니다.</div>';
            } else {
                const stages = fa.matches ? Object.keys(fa.matches) : [];
                const activeStage = fa.currentStage || (stages[stages.length - 1] || '');
                const stageNames = (typeof cupCompetitionManager !== 'undefined' && cupCompetitionManager.stageNames) ? cupCompetitionManager.stageNames : {};
                bodyHtml = `
                    <div class="db-club-banner">
                        <div class="db-club-identity">
                            <div>
                                <div class="db-club-name">${esc(fa.name || 'FA컵')}</div>
                                <div class="db-club-meta">
                                    현재 라운드: <strong style="color:#facc15;">${esc(stageNames[activeStage] || activeStage || '-')}</strong>
                                    ${fa.winner ? ` · 우승: <strong style="color:#fde047;">${esc(getTeamDisplayName(fa.winner))}</strong>` : ''}
                                    ${fa.userEliminated ? ' · <span style="color:#f87171;">내 구단 탈락</span>' : ' · <span style="color:#34d399;">내 구단 참가/진행 중</span>'}
                                </div>
                            </div>
                        </div>
                    </div>
                    ${stages.length ? stages.slice().reverse().map(st => {
                        const list = Array.isArray(fa.matches[st]) ? fa.matches[st] : [];
                        if (!list.length) return '';
                        return `
                            <div style="margin-bottom:14px;">
                                <div class="db-section-head"><h4>${esc(stageNames[st] || st)} (${list.length}경기)</h4></div>
                                <div class="db-comp-grid">${list.map(m => renderMatchCard(m, myTeam)).join('')}</div>
                            </div>
                        `;
                    }).join('') : '<div class="db-empty">아직 배정된 대진이 없습니다.</div>'}
                `;
            }
        } else if (STATE.compView === 'ucl') {
            const ucl = (typeof gameData !== 'undefined' && gameData) ? gameData.ucl : null;
            if (!ucl) {
                bodyHtml = '<div class="db-empty">진행 중인 UEFA 챔피언스리그 데이터가 없습니다.</div>';
            } else {
                const stageNames = (typeof cupCompetitionManager !== 'undefined' && cupCompetitionManager.uclStageNames) ? cupCompetitionManager.uclStageNames : {};
                const lpStandings = ucl.table
                    ? Object.keys(ucl.table).map(tk => {
                        const r = ucl.table[tk] || {};
                        const gf = r.goalsFor || 0, ga = r.goalsAgainst || 0;
                        return {
                            key: tk,
                            name: getTeamDisplayName(tk),
                            played: r.matches || r.played || ((r.wins || 0) + (r.draws || 0) + (r.losses || 0)),
                            wins: r.wins || 0,
                            draws: r.draws || 0,
                            losses: r.losses || 0,
                            gd: gf - ga,
                            points: r.points != null ? r.points : ((r.wins || 0) * 3 + (r.draws || 0))
                        };
                    }).sort((a, b) => b.points - a.points || b.gd - a.gd)
                    : [];

                const koStages = ucl.matches ? Object.keys(ucl.matches).filter(s => ['PO', 'R16', 'QF', 'SF', 'FINAL'].includes(s)) : [];

                bodyHtml = `
                    <div class="db-club-banner">
                        <div class="db-club-identity">
                            <div>
                                <div class="db-club-name">UEFA 챔피언스리그</div>
                                <div class="db-club-meta">
                                    현재 단계: <strong style="color:#38bdf8;">${esc(stageNames[ucl.currentStage] || ucl.currentStage || '-')}</strong>
                                    ${ucl.winner ? ` · 우승: <strong style="color:#fde047;">${esc(getTeamDisplayName(ucl.winner))}</strong>` : ''}
                                </div>
                            </div>
                        </div>
                    </div>
                    ${koStages.length ? koStages.slice().reverse().map(st => {
                        const list = Array.isArray(ucl.matches[st]) ? ucl.matches[st] : [];
                        if (!list.length) return '';
                        return `
                            <div style="margin-bottom:14px;">
                                <div class="db-section-head"><h4>${esc(stageNames[st] || st)} (${list.length}경기)</h4></div>
                                <div class="db-comp-grid">${list.map(m => renderMatchCard(m, myTeam)).join('')}</div>
                            </div>
                        `;
                    }).join('') : ''}
                    ${lpStandings.length ? `
                        <div class="db-section-head"><h4>리그 페이즈 순위 (${lpStandings.length}팀)</h4></div>
                        <div class="db-table-wrap">
                            <table class="db-table">
                                <thead>
                                    <tr>
                                        <th>순위</th>
                                        <th class="left">팀</th>
                                        <th>경기</th>
                                        <th>승</th>
                                        <th>무</th>
                                        <th>패</th>
                                        <th>득실</th>
                                        <th>승점</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${lpStandings.map((r, i) => {
                                        const rank = i + 1;
                                        const isMine = myTeam === r.key;
                                        const zoneColor = rank <= 8 ? '#34d399' : rank <= 24 ? '#38bdf8' : '#64748b';
                                        return `
                                            <tr class="${isMine ? 'mine' : ''}">
                                                <td style="font-weight:800;color:${zoneColor};">${rank}</td>
                                                <td class="left"><div style="display:flex;align-items:center;gap:7px;">${getClubLogo(r.key, 18)}<span>${esc(r.name)}${isMine ? ' ★' : ''}</span></div></td>
                                                <td>${r.played}</td>
                                                <td>${r.wins}</td>
                                                <td>${r.draws}</td>
                                                <td>${r.losses}</td>
                                                <td>${r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                                                <td style="font-weight:800;">${r.points}</td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : ''}
                `;
            }
        } else if (STATE.compView === 'mls') {
            const mp = (typeof gameData !== 'undefined' && gameData) ? gameData.mlsPlayoff : null;
            bodyHtml = mp
                ? `<div class="db-club-banner"><div class="db-club-name">MLS 컵 플레이오프</div><div class="db-club-meta">현재 라운드: ${esc(mp.round || mp.stage || '진행 중')}${mp.champion ? ` · 우승: ${esc(getTeamDisplayName(mp.champion))}` : ''}</div></div>`
                : '<div class="db-empty">진행 중인 MLS 플레이오프 데이터가 없습니다.</div>';
        }

        return `<div class="db-panel">${subNavHtml}${bodyHtml}</div>`;
    }

    function renderReputationSubTab() {
        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.ensureState === 'function') {
            WorldEngine.ensureState();
        }
        const myTeam = (typeof gameData !== 'undefined' && gameData) ? gameData.selectedTeam : null;
        const myLeague = (myTeam && typeof allTeams !== 'undefined' && allTeams[myTeam]) ? allTeams[myTeam].leagueId : null;
        const activeTeams = getActiveLeagueTeamsSet();
        const leagueIds = getLeagueIds();

        const allClubs = Array.from(activeTeams)
            .map(tk => ({
                key: tk,
                name: getTeamDisplayName(tk),
                leagueId: (typeof allTeams !== 'undefined' && allTeams[tk]) ? allTeams[tk].leagueId : '',
                rep: getClubRep(tk)
            }))
            .sort((a, b) => b.rep - a.rep);

        const rankMap = new Map();
        allClubs.forEach((c, idx) => rankMap.set(c.key, idx + 1));

        const leagueRankings = leagueIds
            .map(lid => ({
                id: lid,
                info: getLeagueInfo(lid),
                rep: getLeagueRep(lid)
            }))
            .sort((a, b) => b.rep - a.rep);

        const myClubRank = myTeam ? rankMap.get(myTeam) : null;
        const myClubRep = myTeam ? getClubRep(myTeam) : null;
        const myLeagueIdx = myLeague ? leagueRankings.findIndex(l => l.id === myLeague) : -1;
        const topClub = allClubs[0] || null;

        const q = STATE.repSearch.trim().toLowerCase();
        const filteredClubs = allClubs
            .filter(c => STATE.repLeagueFilter === 'ALL' || c.leagueId === STATE.repLeagueFilter)
            .filter(c => !q || c.name.toLowerCase().includes(q) || c.key.toLowerCase().includes(q));
        const shownClubs = STATE.repLimit > 0 ? filteredClubs.slice(0, STATE.repLimit) : filteredClubs;

        return `
            <div class="db-panel">
                <div class="db-rep-kpis">
                    <div class="db-rep-kpi-card">
                        <div class="lbl">내 구단 명성</div>
                        <div class="val" style="color:#38bdf8;">${myClubRep != null ? myClubRep : '-'}</div>
                        <div class="sub">${myClubRank ? `전체 ${allClubs.length}팀 중 ${myClubRank}위` : '순위 정보 없음'}</div>
                    </div>
                    <div class="db-rep-kpi-card">
                        <div class="lbl">내 소속 리그 위상</div>
                        <div class="val" style="color:#facc15;">${myLeagueIdx >= 0 ? leagueRankings[myLeagueIdx].rep : '-'}</div>
                        <div class="sub">${myLeagueIdx >= 0 ? `${esc(leagueRankings[myLeagueIdx].info.name)} (${myLeagueIdx + 1}위)` : '-'}</div>
                    </div>
                    <div class="db-rep-kpi-card">
                        <div class="lbl">세계 1위 구단</div>
                        <div class="val" style="color:#fde047;">${topClub ? esc(topClub.name) : '-'}</div>
                        <div class="sub">${topClub ? `명성 ${topClub.rep}` : ''}</div>
                    </div>
                </div>

                <div class="db-rep-grid">
                    <div>
                        <div class="db-section-head">
                            <h4>구단 명성 순위 (${filteredClubs.length}팀)</h4>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                <select class="db-select" id="dbRepLeagueFilter">
                                    <option value="ALL">모든 리그</option>
                                    ${leagueIds.map(lid => `<option value="${esc(lid)}" ${STATE.repLeagueFilter === lid ? 'selected' : ''}>${esc(getLeagueInfo(lid).name)}</option>`).join('')}
                                </select>
                                <input type="text" class="db-input" id="dbRepSearchInput" placeholder="구단 검색..." value="${esc(STATE.repSearch)}" style="width:130px;">
                                <button type="button" class="db-pos-chip ${STATE.repLimit === 0 ? 'active' : ''}" id="dbRepToggleLimit">
                                    ${STATE.repLimit === 0 ? 'TOP 30만' : '전체 보기'}
                                </button>
                            </div>
                        </div>
                        <div class="db-table-wrap" style="max-height:520px;overflow-y:auto;">
                            <table class="db-table" style="min-width:440px;">
                                <thead>
                                    <tr>
                                        <th>순위</th>
                                        <th class="left">구단</th>
                                        <th class="left">리그</th>
                                        <th>명성</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${shownClubs.map(c => {
                                        const r = rankMap.get(c.key);
                                        const isMine = myTeam === c.key;
                                        const li = getLeagueInfo(c.leagueId);
                                        const pct = Math.min(100, Math.round(c.rep / 10));
                                        return `
                                            <tr class="clickable ${isMine ? 'mine' : ''}" data-db-jump-team="${esc(c.key)}" data-db-jump-league="${esc(c.leagueId)}" title="클릭하여 팀 선수단 보기">
                                                <td style="font-weight:800;color:${r <= 3 ? '#facc15' : '#cbd5e1'};">${r}</td>
                                                <td class="left">
                                                    <div style="display:flex;align-items:center;gap:8px;font-weight:${isMine ? 800 : 700};">
                                                        ${getClubLogo(c.key, 20)}
                                                        <div>
                                                            <div>${esc(c.name)}${isMine ? ' <span style="color:#38bdf8;font-size:0.7rem;">(내 구단)</span>' : ''}</div>
                                                            <div class="db-rep-bar-wrap" style="width:120px;"><div class="db-rep-bar ${r <= 5 ? 'gold' : ''}" style="width:${pct}%;"></div></div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td class="left" style="font-size:0.74rem;color:#94a3b8;">${esc(li.flag || '')} ${esc(li.name)}</td>
                                                <td style="font-weight:800;color:#f8fafc;">${c.rep}</td>
                                            </tr>
                                        `;
                                    }).join('') || '<tr><td colspan="4" class="db-empty">검색 결과가 없습니다.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div>
                        <div class="db-section-head"><h4>리그 위상 순위</h4></div>
                        <div class="db-table-wrap">
                            <table class="db-table" style="min-width:260px;">
                                <thead>
                                    <tr>
                                        <th>순위</th>
                                        <th class="left">리그</th>
                                        <th>위상</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${leagueRankings.map((l, idx) => {
                                        const isMine = myLeague === l.id;
                                        const pct = Math.min(100, Math.round(l.rep / 10));
                                        return `
                                            <tr class="clickable ${isMine ? 'mine' : ''}" data-db-jump-league-standings="${esc(l.id)}" title="클릭하여 리그 순위표 보기">
                                                <td style="font-weight:800;color:${idx === 0 ? '#facc15' : '#cbd5e1'};">${idx + 1}</td>
                                                <td class="left">
                                                    <div style="display:flex;align-items:center;gap:8px;font-weight:${isMine ? 800 : 700};">
                                                        ${getLeagueLogo(l.id, 18)}
                                                        <div>
                                                            <div>${esc(l.info.flag || '')} ${esc(l.info.name)}</div>
                                                            <div class="db-rep-bar-wrap" style="width:120px;"><div class="db-rep-bar ${idx < 2 ? 'gold' : ''}" style="width:${pct}%;"></div></div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td style="font-weight:800;color:#f8fafc;">${l.rep}</td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function bindEvents(root) {
        // Sub-tabs
        root.querySelectorAll('[data-db-subtab]').forEach(btn => {
            btn.addEventListener('click', () => {
                STATE.subTab = btn.getAttribute('data-db-subtab');
                DatabaseTab.render();
            });
        });

        // League bar in teams view
        root.querySelectorAll('[data-db-league]').forEach(btn => {
            btn.addEventListener('click', () => {
                const lid = btn.getAttribute('data-db-league');
                STATE.selectedLeague = lid;
                const ts = getTeamsForLeague(lid);
                STATE.selectedTeam = ts[0] || null;
                STATE.teamSearch = '';
                STATE.playerSearch = '';
                DatabaseTab.render();
            });
        });

        // Team list selection
        root.querySelectorAll('[data-db-team]').forEach(btn => {
            btn.addEventListener('click', () => {
                STATE.selectedTeam = btn.getAttribute('data-db-team');
                DatabaseTab.render();
            });
        });

        // Team search
        const teamSearch = root.querySelector('#dbTeamSearchInput');
        if (teamSearch) {
            teamSearch.addEventListener('input', (e) => {
                STATE.teamSearch = e.target.value;
                const pos = e.target.selectionStart;
                DatabaseTab.render();
                const el = document.getElementById('dbTeamSearchInput');
                if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
            });
        }

        // Player search
        const playerSearch = root.querySelector('#dbPlayerSearchInput');
        if (playerSearch) {
            playerSearch.addEventListener('input', (e) => {
                STATE.playerSearch = e.target.value;
                const pos = e.target.selectionStart;
                DatabaseTab.render();
                const el = document.getElementById('dbPlayerSearchInput');
                if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
            });
        }

        // Position filter
        root.querySelectorAll('[data-db-pos]').forEach(btn => {
            btn.addEventListener('click', () => {
                STATE.posFilter = btn.getAttribute('data-db-pos');
                DatabaseTab.render();
            });
        });

        // Sort columns
        root.querySelectorAll('[data-db-sort]').forEach(th => {
            th.addEventListener('click', () => {
                const col = th.getAttribute('data-db-sort');
                if (STATE.sortBy === col) {
                    STATE.sortDir = STATE.sortDir === 'desc' ? 'asc' : 'desc';
                } else {
                    STATE.sortBy = col;
                    STATE.sortDir = col === 'age' ? 'asc' : 'desc';
                }
                DatabaseTab.render();
            });
        });

        // Player detail modal
        root.querySelectorAll('[data-db-player-idx]').forEach(tr => {
            tr.addEventListener('click', () => {
                const idx = parseInt(tr.getAttribute('data-db-player-idx'), 10);
                const player = STATE._lastRenderedPlayers && STATE._lastRenderedPlayers[idx];
                if (player && typeof openPlayerDetail === 'function') {
                    openPlayerDetail(player, getTeamDisplayName(STATE.selectedTeam));
                }
            });
        });

        // Competition sub-views
        root.querySelectorAll('[data-db-comp]').forEach(btn => {
            btn.addEventListener('click', () => {
                STATE.compView = btn.getAttribute('data-db-comp');
                DatabaseTab.render();
            });
        });
        root.querySelectorAll('[data-db-comp-league]').forEach(btn => {
            btn.addEventListener('click', () => {
                STATE.compLeague = btn.getAttribute('data-db-comp-league');
                DatabaseTab.render();
            });
        });
        root.querySelectorAll('[data-db-open-cup]').forEach(btn => {
            btn.addEventListener('click', () => {
                const view = btn.getAttribute('data-db-open-cup');
                if (typeof cupCompetitionManager !== 'undefined' && typeof cupCompetitionManager.openCupModal === 'function') {
                    cupCompetitionManager.openCupModal(view);
                }
            });
        });

        // Jump to team from standings / reputation
        root.querySelectorAll('[data-db-jump-team]').forEach(el => {
            el.addEventListener('click', () => {
                const tk = el.getAttribute('data-db-jump-team');
                const lid = el.getAttribute('data-db-jump-league');
                if (tk) {
                    if (lid) STATE.selectedLeague = lid;
                    STATE.selectedTeam = tk;
                    STATE.subTab = 'teams';
                    DatabaseTab.render();
                }
            });
        });

        // Jump to league standings from reputation
        root.querySelectorAll('[data-db-jump-league-standings]').forEach(el => {
            el.addEventListener('click', () => {
                const lid = el.getAttribute('data-db-jump-league-standings');
                if (lid) {
                    STATE.compLeague = lid;
                    STATE.compView = 'league';
                    STATE.subTab = 'competitions';
                    DatabaseTab.render();
                }
            });
        });

        // Reputation filters
        const repLeagueSel = root.querySelector('#dbRepLeagueFilter');
        if (repLeagueSel) {
            repLeagueSel.addEventListener('change', (e) => {
                STATE.repLeagueFilter = e.target.value;
                DatabaseTab.render();
            });
        }
        const repSearch = root.querySelector('#dbRepSearchInput');
        if (repSearch) {
            repSearch.addEventListener('input', (e) => {
                STATE.repSearch = e.target.value;
                const pos = e.target.selectionStart;
                DatabaseTab.render();
                const el = document.getElementById('dbRepSearchInput');
                if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
            });
        }
        const repToggle = root.querySelector('#dbRepToggleLimit');
        if (repToggle) {
            repToggle.addEventListener('click', () => {
                STATE.repLimit = STATE.repLimit === 0 ? 30 : 0;
                DatabaseTab.render();
            });
        }
    }

    const DatabaseTab = {
        render(containerId = 'databaseTabContent') {
            const root = document.getElementById(containerId);
            if (!root) return;
            ensureStyles();
            ensureDefaults();

            const ico = (name) => (typeof iconSVG === 'function' ? iconSVG(name, 'sm') : '');

            let bodyHtml = '';
            if (STATE.subTab === 'teams') bodyHtml = renderTeamsSubTab();
            else if (STATE.subTab === 'competitions') bodyHtml = renderCompetitionsSubTab();
            else bodyHtml = renderReputationSubTab();

            root.innerHTML = `
                <div class="db-shell">
                    <div class="db-header">
                        <div class="db-title-group">
                            <h3>${ico('database')} <span>월드 데이터베이스</span></h3>
                            <p class="db-title-sub">전 세계 구단 선수단 · 능력치 및 시즌 스탯 · 대회 현황 · 구단/리그 명성 순위</p>
                        </div>
                        <div class="db-subtabs">
                            <button type="button" class="db-subtab-btn ${STATE.subTab === 'teams' ? 'active' : ''}" data-db-subtab="teams">
                                ${ico('squad')} <span>팀 · 선수 스탯</span>
                            </button>
                            <button type="button" class="db-subtab-btn ${STATE.subTab === 'competitions' ? 'active' : ''}" data-db-subtab="competitions">
                                ${ico('trophy')} <span>대회 현황</span>
                            </button>
                            <button type="button" class="db-subtab-btn ${STATE.subTab === 'reputation' ? 'active' : ''}" data-db-subtab="reputation">
                                ${ico('star')} <span>명성 순위</span>
                            </button>
                        </div>
                    </div>
                    ${bodyHtml}
                </div>
            `;

            bindEvents(root);
        },

        openTeam(teamKey, leagueId = null) {
            if (leagueId) STATE.selectedLeague = leagueId;
            else if (typeof allTeams !== 'undefined' && allTeams[teamKey] && allTeams[teamKey].leagueId) {
                STATE.selectedLeague = allTeams[teamKey].leagueId;
            }
            STATE.selectedTeam = teamKey;
            STATE.subTab = 'teams';
            if (typeof showTab === 'function') showTab('database');
            else this.render();
        }
    };

    window.DatabaseTab = DatabaseTab;
})();
