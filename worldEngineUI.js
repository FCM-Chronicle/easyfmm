// worldEngineUI.js - 월드엔진 통합 패널 (월드 뉴스 · FA 시장 · 임대 현황 · 구단/리그 명성)
// 성능 원칙: 평상시 DOM/연산 부하 0. 유저가 패널을 열거나 탭을 전환할 때만 렌더링.

(function () {
    'use strict';

    const STATE = {
        isOpen: false,
        activeTab: 'news',      // 'news' | 'fa' | 'loans' | 'rep'
        newsFilter: 'all',
        selectedLoanPlayerName: null
    };

    const CATEGORY_META = {
        match: { label: '경기', color: '#38bdf8' },
        transfer: { label: '이적', color: '#fbbf24' },
        loan: { label: '임대', color: '#a78bfa' },
        fa: { label: 'FA', color: '#34d399' },
        manager: { label: '감독', color: '#f87171' },
        season: { label: '시즌', color: '#94a3b8' },
        award: { label: '수상', color: '#facc15' }
    };

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function teamName(key) {
        if (!key) return '-';
        if (typeof teamNames !== 'undefined' && teamNames && teamNames[key]) return teamNames[key];
        return String(key).replace(/_/g, ' ');
    }

    function leagueName(id) {
        if (typeof LEAGUES_CONFIG !== 'undefined' && LEAGUES_CONFIG && LEAGUES_CONFIG[id]) {
            return `${LEAGUES_CONFIG[id].flag || ''} ${LEAGUES_CONFIG[id].name}`.trim();
        }
        return id;
    }

    function ensureStyles() {
        if (document.getElementById('worldEngineUIStyles')) return;
        const style = document.createElement('style');
        style.id = 'worldEngineUIStyles';
        style.textContent = `
            #worldEngineFab {
                position: fixed;
                right: 18px;
                bottom: 18px;
                z-index: 9200;
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 10px 15px;
                border-radius: 999px;
                border: 1px solid rgba(56, 189, 248, 0.35);
                background: rgba(15, 23, 42, 0.92);
                color: #e2e8f0;
                font-size: 13px;
                font-weight: 700;
                cursor: pointer;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.38);
                backdrop-filter: blur(8px);
                transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
            }
            #worldEngineFab:hover {
                transform: translateY(-2px);
                border-color: rgba(56, 189, 248, 0.8);
                background: rgba(30, 41, 59, 0.96);
            }
            #worldEngineOverlay {
                position: fixed;
                inset: 0;
                z-index: 9500;
                display: none;
                align-items: center;
                justify-content: center;
                background: rgba(2, 6, 23, 0.72);
                backdrop-filter: blur(6px);
                padding: 16px;
            }
            #worldEngineOverlay.open {
                display: flex;
            }
            .we-panel {
                width: min(860px, 100%);
                max-height: min(82vh, 760px);
                display: flex;
                flex-direction: column;
                border-radius: 16px;
                border: 1px solid rgba(148, 163, 184, 0.25);
                background: #0f172a;
                color: #f1f5f9;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
                overflow: hidden;
            }
            .we-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 16px 20px;
                border-bottom: 1px solid rgba(148, 163, 184, 0.16);
                background: rgba(30, 41, 59, 0.65);
            }
            .we-title-wrap {
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            .we-title {
                font-size: 16px;
                font-weight: 800;
                letter-spacing: -0.01em;
            }
            .we-sub {
                font-size: 12px;
                color: #94a3b8;
            }
            .we-close {
                border: 1px solid rgba(148, 163, 184, 0.25);
                background: transparent;
                color: #cbd5e1;
                width: 32px;
                height: 32px;
                border-radius: 8px;
                cursor: pointer;
                font-size: 16px;
                line-height: 1;
            }
            .we-close:hover {
                background: rgba(148, 163, 184, 0.15);
                color: #fff;
            }
            .we-tabs {
                display: flex;
                gap: 6px;
                padding: 10px 20px;
                border-bottom: 1px solid rgba(148, 163, 184, 0.14);
                overflow-x: auto;
            }
            .we-tab {
                border: 1px solid rgba(148, 163, 184, 0.18);
                background: rgba(30, 41, 59, 0.5);
                color: #cbd5e1;
                padding: 7px 14px;
                border-radius: 999px;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                white-space: nowrap;
            }
            .we-tab.active {
                background: #0284c7;
                border-color: #38bdf8;
                color: #fff;
            }
            .we-body {
                padding: 16px 20px;
                overflow-y: auto;
                flex: 1;
            }
            .we-filters {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                margin-bottom: 12px;
            }
            .we-chip {
                border: 1px solid rgba(148, 163, 184, 0.22);
                background: transparent;
                color: #94a3b8;
                padding: 4px 10px;
                border-radius: 999px;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
            }
            .we-chip.active {
                border-color: #38bdf8;
                color: #38bdf8;
                background: rgba(56, 189, 248, 0.12);
            }
            .we-list {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            .we-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 12px 14px;
                border-radius: 10px;
                border: 1px solid rgba(148, 163, 184, 0.14);
                background: rgba(30, 41, 59, 0.45);
            }
            .we-card-main {
                display: flex;
                flex-direction: column;
                gap: 3px;
                min-width: 0;
            }
            .we-card-title {
                font-size: 13px;
                font-weight: 700;
                color: #f8fafc;
            }
            .we-card-desc {
                font-size: 12px;
                color: #94a3b8;
            }
            .we-badge {
                display: inline-block;
                padding: 2px 7px;
                border-radius: 6px;
                font-size: 11px;
                font-weight: 700;
                margin-right: 6px;
                vertical-align: middle;
            }
            .we-btn {
                border: 1px solid rgba(52, 211, 153, 0.5);
                background: rgba(16, 185, 129, 0.18);
                color: #6ee7b7;
                padding: 6px 12px;
                border-radius: 8px;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                white-space: nowrap;
            }
            .we-btn:hover {
                background: rgba(16, 185, 129, 0.32);
            }
            .we-btn-danger {
                border-color: rgba(248, 113, 113, 0.5);
                background: rgba(239, 68, 68, 0.16);
                color: #fca5a5;
            }
            .we-btn-danger:hover {
                background: rgba(239, 68, 68, 0.28);
            }
            .we-loan-box {
                padding: 14px;
                border-radius: 12px;
                border: 1px solid rgba(167, 139, 250, 0.28);
                background: rgba(30, 41, 59, 0.55);
                margin-bottom: 16px;
            }
            .we-loan-row {
                display: grid;
                grid-template-columns: 1.2fr 1.4fr 0.7fr auto;
                gap: 8px;
                align-items: center;
                margin-top: 8px;
            }
            .we-select {
                width: 100%;
                padding: 7px 10px;
                border-radius: 8px;
                border: 1px solid rgba(148, 163, 184, 0.28);
                background: #0f172a;
                color: #f1f5f9;
                font-size: 12px;
                font-weight: 600;
            }
            @media (max-width: 640px) {
                .we-loan-row {
                    grid-template-columns: 1fr;
                }
            }
            .we-empty {
                text-align: center;
                color: #64748b;
                padding: 36px 12px;
                font-size: 13px;
            }
            .we-grid-2 {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
                gap: 14px;
            }
            .we-section-title {
                font-size: 12px;
                font-weight: 800;
                color: #94a3b8;
                text-transform: uppercase;
                margin: 0 0 8px 0;
            }
            .we-bar-wrap {
                width: 90px;
                height: 6px;
                border-radius: 999px;
                background: rgba(148, 163, 184, 0.2);
                overflow: hidden;
                margin-top: 4px;
            }
            .we-bar {
                height: 100%;
                border-radius: 999px;
                background: linear-gradient(90deg, #0284c7, #38bdf8);
            }
        `;
        document.head.appendChild(style);
    }

    function ensureDOM() {
        ensureStyles();
        if (!document.getElementById('worldEngineFab')) {
            const fab = document.createElement('button');
            fab.id = 'worldEngineFab';
            fab.type = 'button';
            fab.textContent = '월드 리포트';
            fab.title = '월드 뉴스 · FA 시장 · 임대 · 구단 명성';
            fab.addEventListener('click', () => WorldEngineUI.open());
            document.body.appendChild(fab);
        }

        if (!document.getElementById('worldEngineOverlay')) {
            const overlay = document.createElement('div');
            overlay.id = 'worldEngineOverlay';
            overlay.innerHTML = `
                <div class="we-panel" role="dialog" aria-modal="true" aria-label="월드 리포트">
                    <div class="we-header">
                        <div class="we-title-wrap">
                            <div class="we-title">월드 리포트</div>
                            <div class="we-sub" id="weHeaderSub">동적 명성 · FA 시장 · 임대 현황 · 월드 뉴스</div>
                        </div>
                        <button type="button" class="we-close" id="weCloseBtn" aria-label="닫기">×</button>
                    </div>
                    <div class="we-tabs" id="weTabs">
                        <button type="button" class="we-tab" data-tab="news">월드 뉴스</button>
                        <button type="button" class="we-tab" data-tab="fa">FA 시장</button>
                        <button type="button" class="we-tab" data-tab="loans">임대 현황</button>
                        <button type="button" class="we-tab" data-tab="rep">명성 순위</button>
                    </div>
                    <div class="we-body" id="weBody"></div>
                </div>
            `;
            document.body.appendChild(overlay);

            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) WorldEngineUI.close();
            });
            overlay.querySelector('#weCloseBtn').addEventListener('click', () => WorldEngineUI.close());
            overlay.querySelectorAll('.we-tab').forEach(btn => {
                btn.addEventListener('click', () => {
                    STATE.activeTab = btn.getAttribute('data-tab') || 'news';
                    WorldEngineUI.render();
                });
            });
        }
    }

    function renderNews(w) {
        const filters = ['all', 'match', 'fa', 'loan', 'manager', 'season'];
        const filterHtml = `
            <div class="we-filters">
                ${filters.map(f => {
                    const label = f === 'all' ? '전체' : (CATEGORY_META[f]?.label || f);
                    return `<button type="button" class="we-chip ${STATE.newsFilter === f ? 'active' : ''}" data-filter="${f}">${label}</button>`;
                }).join('')}
            </div>
        `;

        const items = typeof WorldEngine.getWorldNews === 'function'
            ? WorldEngine.getWorldNews(STATE.newsFilter, 40)
            : [];

        if (!items.length) {
            return filterHtml + `<div class="we-empty">아직 기록된 월드 뉴스가 없습니다. 경기를 진행하면 자동으로 채워집니다.</div>`;
        }

        const listHtml = items.map(n => {
            const meta = CATEGORY_META[n.category] || { label: '소식', color: '#94a3b8' };
            return `
                <div class="we-card">
                    <div class="we-card-main">
                        <div class="we-card-title">
                            <span class="we-badge" style="color:${meta.color}; background:${meta.color}22; border:1px solid ${meta.color}55;">${escapeHtml(meta.label)}</span>
                            ${escapeHtml(n.title)}
                        </div>
                        <div class="we-card-desc">${escapeHtml(n.body)} · ${n.season}시즌 ${n.round || '-'}R</div>
                    </div>
                </div>
            `;
        }).join('');

        return filterHtml + `<div class="we-list">${listHtml}</div>`;
    }

    function getRequiredRepForFA(rating) {
        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getFARequiredRep === 'function') {
            return WorldEngine.getFARequiredRep(rating);
        }
        return Math.max(350, Math.min(900, Math.round((Number(rating) - 50) * 20)));
    }

    function getMinRepForFA(rating) {
        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getFAMinRep === 'function') {
            return WorldEngine.getFAMinRep(rating);
        }
        return getRequiredRepForFA(rating) - 120;
    }

    function renderFA(w) {
        const list = Array.isArray(w.freeAgents) ? w.freeAgents : [];
        if (!list.length) {
            return `<div class="we-empty">현재 FA 시장에 등록된 선수가 없습니다. 시즌 종료 시 계약 만료 선수가 여기에 합류합니다.</div>`;
        }

        const myRep = (typeof gameData !== 'undefined' && gameData.selectedTeam && typeof WorldEngine !== 'undefined')
            ? WorldEngine.getClubReputation(gameData.selectedTeam)
            : 700;

        return `
            <div class="we-list">
                ${list.map((fa, idx) => {
                    const minRep = getMinRepForFA(fa.rating);
                    const repBlocked = myRep < minRep;
                    return `
                    <div class="we-card">
                        <div class="we-card-main">
                            <div class="we-card-title">
                                <span class="we-badge" style="color:#34d399; background:rgba(52,211,153,0.16); border:1px solid rgba(52,211,153,0.4);">${escapeHtml(fa.position)}</span>
                                ${escapeHtml(fa.name)} <span style="color:#fbbf24; font-weight:800;">OVR ${Math.floor(fa.rating)}</span>
                                ${repBlocked ? `<span class="we-badge" style="color:#f87171; background:rgba(248,113,113,0.15); border:1px solid rgba(248,113,113,0.4);">명성 부족(${minRep}+)</span>` : ''}
                            </div>
                            <div class="we-card-desc">${fa.age}세 · ${escapeHtml(fa.country || '-')} · 원소속 ${escapeHtml(teamName(fa.originTeam))} · 희망 주급 ${Number(fa.weeklyWage || 1).toFixed(1)}억</div>
                        </div>
                        <button type="button" class="we-btn" data-fa-idx="${idx}" ${repBlocked ? 'style="opacity:0.55; border-color:rgba(248,113,113,0.5); color:#fca5a5;"' : ''}>자유계약 영입</button>
                    </div>`;
                }).join('')}
            </div>
        `;
    }

    function renderLoans(w) {
        const myTeamKey = (typeof gameData !== 'undefined' && gameData && gameData.selectedTeam) ? gameData.selectedTeam : null;
        const myRoster = (myTeamKey && typeof teams !== 'undefined' && Array.isArray(teams[myTeamKey])) ? teams[myTeamKey] : [];
        const eligiblePlayers = myRoster
            .filter(p => p && p.name && !p.onLoanFrom)
            .slice()
            .sort((a, b) => (Number(a.age) || 25) - (Number(b.age) || 25) || (Number(b.rating) || 65) - (Number(a.rating) || 65));

        let sendLoanHtml = '';
        let loanInHtml = '';
        if (myTeamKey && eligiblePlayers.length > 0) {
            let selectedPlayer = eligiblePlayers.find(p => p.name === STATE.selectedLoanPlayerName) || eligiblePlayers[0];
            STATE.selectedLoanPlayerName = selectedPlayer.name;

            const canSend = myRoster.length > 16;
            const destList = (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getLoanDestinationCandidates === 'function')
                ? WorldEngine.getLoanDestinationCandidates(myTeamKey, selectedPlayer, 12)
                : [];

            sendLoanHtml = `
                <div class="we-loan-box">
                    <h4 class="we-section-title" style="color:#c4b5fd;">내 선수 임대 보내기</h4>
                    ${!canSend ? `<div class="we-card-desc" style="color:#fca5a5;">최소 스쿼드 인원(16명) 유지를 위해 현재 임대를 보낼 수 없습니다. (현재 ${myRoster.length}명)</div>` : `
                    <div class="we-loan-row">
                        <select class="we-select" id="weLoanPlayerSelect" aria-label="임대 보낼 선수">
                            ${eligiblePlayers.map(p => `<option value="${escapeHtml(p.name)}" ${p.name === selectedPlayer.name ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.position || 'MF')} · OVR ${Math.floor(p.rating || 65)} · ${p.age || '-'}세)</option>`).join('')}
                        </select>
                        <select class="we-select" id="weLoanDestSelect" aria-label="임대 구단 선택">
                            ${destList.length ? destList.map(d => `<option value="${escapeHtml(d.teamKey)}">${escapeHtml(teamName(d.teamKey))} (평균 ${d.avgRating} · ${d.expectedRole} ${d.playChancePct}%)</option>`).join('') : `<option value="">적합한 구단 없음</option>`}
                        </select>
                        <select class="we-select" id="weLoanSeasonsSelect" aria-label="임대 기간">
                            <option value="1">1시즌</option>
                            <option value="2">2시즌</option>
                        </select>
                        <button type="button" class="we-btn" id="weSendLoanBtn" ${destList.length ? '' : 'disabled style="opacity:0.5; cursor:not-allowed;"'}>임대 보내기</button>
                    </div>
                    <div class="we-card-desc" style="margin-top:6px;">임대 기간 중 주급 분담 50% (재정 실제 반영) · 출전 12경기 이상 시 성장 가속(1.30x) 보너스가 적용됩니다.</div>
                    `}
                </div>
            `;
        }

        if (myTeamKey) {
            const loanInList = (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getLoanInCandidates === 'function')
                ? WorldEngine.getLoanInCandidates(myTeamKey, 15)
                : [];
            const canLoanIn = myRoster.length < 30;

            loanInHtml = `
                <div class="we-loan-box" style="border-color:rgba(56,189,248,0.28);">
                    <h4 class="we-section-title" style="color:#7dd3fc;">임대 영입 (Loan-in)</h4>
                    ${!canLoanIn ? `<div class="we-card-desc" style="color:#fca5a5;">스쿼드 정원(30명)이 가득 차 임대 영입할 수 없습니다.</div>` : (loanInList.length ? `
                    <div class="we-loan-row" style="grid-template-columns: 2fr 0.7fr auto;">
                        <select class="we-select" id="weLoanInSelect" aria-label="임대 영입 대상 선수">
                            ${loanInList.map((c) => `<option value="${escapeHtml(c.fromTeam + '::' + c.playerName)}">${escapeHtml(c.playerName)} (${escapeHtml(c.position)} · OVR ${Math.floor(c.rating)} · ${c.age}세) — ${escapeHtml(teamName(c.fromTeam))} · 주급부담 ${c.myWeeklyWage.toFixed(1)}억</option>`).join('')}
                        </select>
                        <select class="we-select" id="weLoanInSeasonsSelect" aria-label="임대 영입 기간">
                            <option value="1">1시즌</option>
                            <option value="2">2시즌</option>
                        </select>
                        <button type="button" class="we-btn" id="weLoanInBtn">임대 영입</button>
                    </div>
                    <div class="we-card-desc" style="margin-top:6px;">주급 50%만 우리 구단이 부담합니다. (원소속팀 소속 계약 보호)</div>
                    ` : `<div class="we-card-desc">현재 명성과 조건에 맞는 임대 영입 후보가 없습니다.</div>`)}
                </div>
            `;
        }

        const loans = Array.isArray(w.activeLoans) ? w.activeLoans : [];
        const myLoans = myTeamKey ? loans.filter(l => l && (l.fromTeam === myTeamKey || l.toTeam === myTeamKey)) : [];
        const otherLoans = myTeamKey ? loans.filter(l => l && l.fromTeam !== myTeamKey && l.toTeam !== myTeamKey) : loans;

        const renderLoanCard = (l, isMine) => {
            const apps = l.appearancesDuringLoan || 0;
            const isIncoming = myTeamKey && l.toTeam === myTeamKey;
            const tag = apps >= 12 ? { txt: '주전 활약 · 성장 가속', c: '#34d399' }
                : apps >= 5 ? { txt: '로테이션 · 보통 성장', c: '#38bdf8' }
                : { txt: '출전 부족', c: '#f87171' };
            return `
                <div class="we-card">
                    <div class="we-card-main">
                        <div class="we-card-title">
                            <span class="we-badge" style="color:${isIncoming ? '#38bdf8' : '#a78bfa'}; background:${isIncoming ? 'rgba(56,189,248,0.16)' : 'rgba(167,139,250,0.16)'}; border:1px solid ${isIncoming ? 'rgba(56,189,248,0.4)' : 'rgba(167,139,250,0.4)'};">${isMine ? (isIncoming ? '임대영입' : '임대발송') : escapeHtml(l.position || 'MF')}</span>
                            ${escapeHtml(l.playerName)}
                        </div>
                        <div class="we-card-desc">${escapeHtml(teamName(l.fromTeam))} → ${escapeHtml(teamName(l.toTeam))} · 잔여 ${l.seasonsLeft}시즌 · 임대 출전 ${apps}경기 · 주급분담 ${Math.round((typeof l.wageShare === 'number' ? l.wageShare : 0.5) * 100)}%</div>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span class="we-badge" style="margin-right:0; color:${tag.c}; background:${tag.c}22; border:1px solid ${tag.c}55;">${tag.txt}</span>
                        ${isMine ? `<button type="button" class="we-btn we-btn-danger" data-recall-id="${escapeHtml(l.id)}">${isIncoming ? '임대 해지' : '조기 복귀'}</button>` : ''}
                    </div>
                </div>
            `;
        };

        const myLoansHtml = myLoans.length ? `
            <h4 class="we-section-title" style="margin-top:4px;">내 구단 임대 현황 (${myLoans.length})</h4>
            <div class="we-list" style="margin-bottom:16px;">${myLoans.map(l => renderLoanCard(l, true)).join('')}</div>
        ` : '';

        const otherLoansHtml = `
            <h4 class="we-section-title">전체 임대 현황 (${otherLoans.length})</h4>
            ${otherLoans.length ? `<div class="we-list">${otherLoans.map(l => renderLoanCard(l, false)).join('')}</div>` : `<div class="we-empty">현재 진행 중인 다른 구단 임대가 없습니다.</div>`}
        `;

        return sendLoanHtml + loanInHtml + myLoansHtml + otherLoansHtml;
    }

    function renderRep(w) {
        // 활성 리그에 속한 구단만 TOP 15 집계 (레전드/국가대표 등 비리그 팀 제외)
        const activeLeagueTeams = new Set();
        if (typeof gameData !== 'undefined' && gameData && gameData.leagueData) {
            Object.values(gameData.leagueData).forEach(table => {
                if (table && typeof table === 'object') {
                    Object.keys(table).forEach(tk => activeLeagueTeams.add(tk));
                }
            });
        }
        const clubEntries = Object.entries(w.clubReputation || {})
            .filter(([tk]) => activeLeagueTeams.size === 0 || activeLeagueTeams.has(tk))
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15);
        const leagueEntries = Object.entries(w.leagueReputation || {})
            .sort((a, b) => b[1] - a[1]);

        const clubHtml = clubEntries.map(([tk, rep], i) => {
            const isMine = typeof gameData !== 'undefined' && gameData.selectedTeam === tk;
            return `
                <div class="we-card" style="${isMine ? 'border-color:rgba(56,189,248,0.65); background:rgba(14,116,144,0.2);' : ''}">
                    <div class="we-card-main">
                        <div class="we-card-title">${i + 1}. ${escapeHtml(teamName(tk))}${isMine ? ' <span style="color:#38bdf8;">(내 구단)</span>' : ''}</div>
                        <div class="we-bar-wrap"><div class="we-bar" style="width:${Math.min(100, Math.round(rep / 10))}%;"></div></div>
                    </div>
                    <strong style="color:#e2e8f0; font-size:13px;">${rep}</strong>
                </div>
            `;
        }).join('');

        const leagueHtml = leagueEntries.map(([lid, rep], i) => `
            <div class="we-card">
                <div class="we-card-main">
                    <div class="we-card-title">${i + 1}. ${escapeHtml(leagueName(lid))}</div>
                    <div class="we-bar-wrap"><div class="we-bar" style="width:${Math.min(100, Math.round(rep / 10))}%;"></div></div>
                </div>
                <strong style="color:#e2e8f0; font-size:13px;">${rep}</strong>
            </div>
        `).join('');

        return `
            <div class="we-grid-2">
                <div>
                    <h4 class="we-section-title">구단 명성 TOP 15</h4>
                    <div class="we-list">${clubHtml || '<div class="we-empty">데이터 없음</div>'}</div>
                </div>
                <div>
                    <h4 class="we-section-title">리그 위상 순위</h4>
                    <div class="we-list">${leagueHtml || '<div class="we-empty">데이터 없음</div>'}</div>
                </div>
            </div>
        `;
    }

    const WorldEngineUI = {
        init() {
            if (typeof document === 'undefined') return;
            ensureDOM();
        },

        open(tab = null) {
            ensureDOM();
            if (tab) STATE.activeTab = tab;
            STATE.isOpen = true;
            const overlay = document.getElementById('worldEngineOverlay');
            if (overlay) overlay.classList.add('open');
            this.render();
        },

        close() {
            STATE.isOpen = false;
            const overlay = document.getElementById('worldEngineOverlay');
            if (overlay) overlay.classList.remove('open');
        },

        signFreeAgentByIndex(idx) {
            if (typeof WorldEngine === 'undefined' || typeof gameData === 'undefined' || !gameData.selectedTeam) return;
            const w = WorldEngine.ensureState();
            const fa = w && w.freeAgents ? w.freeAgents[idx] : null;
            if (!fa) return;

            const myTeam = (typeof teams !== 'undefined' && teams[gameData.selectedTeam]) ? teams[gameData.selectedTeam] : null;
            if (!myTeam) return;

            if (myTeam.length >= 30) {
                if (typeof alert === 'function') {
                    alert('스쿼드 정원(30명)이 가득 차 자유계약(FA) 영입할 수 없습니다.');
                }
                return;
            }

            if (myTeam.some(p => p && p.name === fa.name)) {
                if (typeof alert === 'function') {
                    alert(`${fa.name} 선수는 이미 우리 팀에 소속되어 있습니다.`);
                }
                return;
            }

            const myRep = WorldEngine.getClubReputation(gameData.selectedTeam);
            const minRep = getMinRepForFA(fa.rating);
            if (myRep < minRep) {
                if (typeof alert === 'function') {
                    alert(`${fa.name} 선수가 구단 위상(명성) 부족을 이유로 협상을 거절했습니다.\n(내 구단 명성: ${myRep} / 최소 필요 명성: ${minRep})`);
                }
                return;
            }

            const wage = Number(fa.weeklyWage) || 1.0;
            const curWage = (typeof calculateTotalWages === 'function') ? calculateTotalWages() : (gameData.totalWeeklyWage || 0);
            const budget = Number(gameData.wageBudget) || 0;
            if (curWage + wage > budget) {
                if (typeof alert === 'function') {
                    alert(`주급 예산이 부족합니다. (희망 주급 ${wage.toFixed(1)}억 / 여유 예산 ${Math.max(0, budget - curWage).toFixed(1)}억)`);
                }
                return;
            }

            w.freeAgents.splice(idx, 1);
            const signed = {
                ...(fa.playerSnapshot || fa),
                weeklyWage: wage,
                contractYears: 2,
                happiness: 80,
                matchesPlayedThisSeason: 0,
                roundsInSquadThisSeason: 0,
                originalTeam: gameData.selectedTeam
            };
            delete signed.onLoanFrom;
            myTeam.push(signed);
            if (typeof allTeams !== 'undefined' && allTeams[gameData.selectedTeam] && Array.isArray(allTeams[gameData.selectedTeam].players) && allTeams[gameData.selectedTeam].players !== myTeam) {
                if (!allTeams[gameData.selectedTeam].players.some(p => p && p.name === signed.name)) {
                    allTeams[gameData.selectedTeam].players.push(signed);
                }
            }

            WorldEngine.pushNews({
                category: 'fa',
                importance: fa.rating >= 80 ? 3 : 2,
                title: `[FA 영입] ${teamName(gameData.selectedTeam)}, ${fa.name}(${Math.floor(fa.rating)}) 영입 완료`,
                body: `이적료 없이 주급 ${wage.toFixed(1)}억 · 2년 계약으로 합류했습니다.`,
                teams: [gameData.selectedTeam]
            });

            if (typeof calculateTotalWages === 'function') calculateTotalWages();
            if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
            if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
            if (typeof updateDisplay === 'function') updateDisplay();
            if (typeof alert === 'function') {
                alert(`${fa.name} 선수를 자유계약(FA)으로 영입했습니다! (주급 ${wage.toFixed(1)}억 / 2년 계약)`);
            }
            this.render();
        },

        sendPlayerOnLoan(playerName, toTeam, seasons = 1) {
            if (typeof WorldEngine === 'undefined' || typeof gameData === 'undefined' || !gameData.selectedTeam) return;
            const fromTeam = gameData.selectedTeam;
            const myRoster = (typeof teams !== 'undefined' && Array.isArray(teams[fromTeam])) ? teams[fromTeam] : null;
            if (!myRoster || !playerName || !toTeam) return;

            if (myRoster.length <= 16) {
                if (typeof alert === 'function') alert('최소 스쿼드 인원(16명)을 유지해야 하므로 임대를 보낼 수 없습니다.');
                return;
            }

            const player = myRoster.find(p => p && p.name === playerName && !p.onLoanFrom);
            if (!player) return;

            const loan = WorldEngine.createLoan({
                player,
                fromTeam,
                toTeam,
                seasons: Math.max(1, Math.min(2, Number(seasons) || 1)),
                wageShare: 0.5,
                moveRoster: true
            });

            if (!loan) {
                if (typeof alert === 'function') alert('임대 처리에 실패했습니다. (상대 구단 로스터 또는 임대 한도를 확인하세요)');
                return;
            }

            if (typeof removePlayerFromSquad === 'function') removePlayerFromSquad(player);
            if (typeof refreshFormation === 'function') refreshFormation();
            if (typeof calculateTotalWages === 'function') calculateTotalWages();
            if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
            if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
            if (typeof updateDisplay === 'function') updateDisplay();

            STATE.selectedLoanPlayerName = null;
            if (typeof alert === 'function') {
                alert(`${player.name} 선수를 ${teamName(toTeam)}(으)로 ${loan.seasonsLeft}시즌 임대 보냈습니다!`);
            }
            this.render();
        },

        loanInPlayerByKey(fromTeam, playerName, seasons = 1) {
            if (typeof WorldEngine === 'undefined' || typeof gameData === 'undefined' || !gameData.selectedTeam) return;
            const myTeamKey = gameData.selectedTeam;
            const myRoster = (typeof teams !== 'undefined' && Array.isArray(teams[myTeamKey])) ? teams[myTeamKey] : null;
            if (!myRoster || !fromTeam || !playerName) return;
            if (myRoster.length >= 30) {
                if (typeof alert === 'function') alert('스쿼드 정원(30명)이 가득 차 임대 영입할 수 없습니다.');
                return;
            }

            const srcRoster = (typeof teams !== 'undefined' && Array.isArray(teams[fromTeam])) ? teams[fromTeam] : null;
            const player = srcRoster ? srcRoster.find(p => p && p.name === playerName && !p.onLoanFrom) : null;
            if (!player) {
                if (typeof alert === 'function') alert('해당 선수를 더 이상 임대할 수 없습니다.');
                this.render();
                return;
            }
            const ovr = Number(player.rating) || 65;
            const baseWage = (typeof player.weeklyWage === 'number' && player.weeklyWage > 0)
                ? player.weeklyWage
                : Math.max(0.5, Math.round(Math.pow(ovr / 72, 6.2) * 10) / 10);
            const c = {
                playerName: player.name,
                fromTeam,
                wageShare: 0.5,
                myWeeklyWage: Math.round(baseWage * 0.5 * 10) / 10,
                player
            };

            const curWage = (typeof calculateTotalWages === 'function') ? calculateTotalWages() : (gameData.totalWeeklyWage || 0);
            const budget = Number(gameData.wageBudget) || 0;
            if (curWage + c.myWeeklyWage > budget) {
                if (typeof alert === 'function') {
                    alert(`주급 예산이 부족합니다. (분담 주급 ${c.myWeeklyWage.toFixed(1)}억 / 여유 예산 ${Math.max(0, budget - curWage).toFixed(1)}억)`);
                }
                return;
            }

            const loan = WorldEngine.createLoan({
                player: c.player,
                fromTeam: c.fromTeam,
                toTeam: myTeamKey,
                seasons: Math.max(1, Math.min(2, Number(seasons) || 1)),
                wageShare: c.wageShare,
                moveRoster: true
            });

            if (!loan) {
                if (typeof alert === 'function') alert('임대 영입 처리에 실패했습니다.');
                return;
            }

            if (typeof calculateTotalWages === 'function') calculateTotalWages();
            if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
            if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
            if (typeof updateDisplay === 'function') updateDisplay();

            if (typeof alert === 'function') {
                alert(`${c.playerName} 선수를 ${teamName(c.fromTeam)}에서 ${loan.seasonsLeft}시즌 임대 영입했습니다! (주급 부담 ${c.myWeeklyWage.toFixed(1)}억)`);
            }
            this.render();
        },

        recallPlayerFromLoan(loanId) {
            if (typeof WorldEngine === 'undefined' || !loanId) return;
            const res = WorldEngine.recallLoan(loanId);
            if (!res || !res.ok) {
                if (typeof alert === 'function') alert('임대 조기 복귀에 실패했습니다.');
                return;
            }

            if (res.loan && res.loan.toTeam === gameData?.selectedTeam && res.player && typeof removePlayerFromSquad === 'function') {
                removePlayerFromSquad(res.player);
            }
            if (typeof refreshFormation === 'function') refreshFormation();
            if (typeof calculateTotalWages === 'function') calculateTotalWages();
            if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
            if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
            if (typeof updateDisplay === 'function') updateDisplay();

            if (typeof alert === 'function') {
                alert(`${res.loan.playerName} 선수가 임대에서 조기 복귀했습니다!`);
            }
            this.render();
        },

        render() {
            const body = document.getElementById('weBody');
            const sub = document.getElementById('weHeaderSub');
            if (!body) return;

            if (typeof WorldEngine === 'undefined') {
                body.innerHTML = `<div class="we-empty">WorldEngine이 로드되지 않았습니다.</div>`;
                return;
            }

            const w = WorldEngine.ensureState();
            if (!w) {
                body.innerHTML = `<div class="we-empty">게임을 시작한 뒤 확인할 수 있습니다.</div>`;
                return;
            }

            if (sub && typeof gameData !== 'undefined' && gameData.selectedTeam) {
                const myRep = WorldEngine.getClubReputation(gameData.selectedTeam);
                sub.textContent = `${teamName(gameData.selectedTeam)} 명성 ${myRep} · FA ${w.freeAgents.length}명 · 임대 ${w.activeLoans.length}건 · 뉴스 ${w.worldNews.length}건`;
            }

            document.querySelectorAll('#weTabs .we-tab').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-tab') === STATE.activeTab);
            });

            if (STATE.activeTab === 'news') {
                body.innerHTML = renderNews(w);
                body.querySelectorAll('.we-chip').forEach(chip => {
                    chip.addEventListener('click', () => {
                        STATE.newsFilter = chip.getAttribute('data-filter') || 'all';
                        this.render();
                    });
                });
            } else if (STATE.activeTab === 'fa') {
                body.innerHTML = renderFA(w);
                body.querySelectorAll('[data-fa-idx]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const idx = Number(btn.getAttribute('data-fa-idx'));
                        this.signFreeAgentByIndex(idx);
                    });
                });
            } else if (STATE.activeTab === 'loans') {
                body.innerHTML = renderLoans(w);
                const playerSel = body.querySelector('#weLoanPlayerSelect');
                if (playerSel) {
                    playerSel.addEventListener('change', () => {
                        STATE.selectedLoanPlayerName = playerSel.value;
                        this.render();
                    });
                }
                const sendBtn = body.querySelector('#weSendLoanBtn');
                if (sendBtn) {
                    sendBtn.addEventListener('click', () => {
                        const pSel = body.querySelector('#weLoanPlayerSelect');
                        const dSel = body.querySelector('#weLoanDestSelect');
                        const sSel = body.querySelector('#weLoanSeasonsSelect');
                        if (pSel && dSel && dSel.value) {
                            this.sendPlayerOnLoan(pSel.value, dSel.value, sSel ? Number(sSel.value) : 1);
                        }
                    });
                }
                const loanInBtn = body.querySelector('#weLoanInBtn');
                if (loanInBtn) {
                    loanInBtn.addEventListener('click', () => {
                        const inSel = body.querySelector('#weLoanInSelect');
                        const sSel = body.querySelector('#weLoanInSeasonsSelect');
                        if (inSel && inSel.value && inSel.value.includes('::')) {
                            const sepIdx = inSel.value.indexOf('::');
                            const fromTeam = inSel.value.slice(0, sepIdx);
                            const playerName = inSel.value.slice(sepIdx + 2);
                            this.loanInPlayerByKey(fromTeam, playerName, sSel ? Number(sSel.value) : 1);
                        }
                    });
                }
                body.querySelectorAll('[data-recall-id]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const id = btn.getAttribute('data-recall-id');
                        if (id) this.recallPlayerFromLoan(id);
                    });
                });
            } else {
                body.innerHTML = renderRep(w);
            }
        }
    };

    window.WorldEngineUI = WorldEngineUI;
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => WorldEngineUI.init());
    } else {
        WorldEngineUI.init();
    }
})();
