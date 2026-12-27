// transferExtras.js - 이적 시장 탭 내 서브탭 (일반 이적 시장 · FA 시장 · 임대 현황/관리)
// 기존 transfer.js의 DOM/검색/협상 로직은 건드리지 않고, 탭 전환과 FA/임대 패널만 깔끔하게 통합.

(function () {
    'use strict';

    const STATE = {
        activeSubTab: 'market', // 'market' | 'fa' | 'loans'
        selectedLoanPlayerName: null
    };

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function teamName(key) {
        if (!key) return '-';
        if (typeof teamNames !== 'undefined' && teamNames && teamNames[key]) return teamNames[key];
        if (typeof allTeams !== 'undefined' && allTeams && allTeams[key] && allTeams[key].displayName) return allTeams[key].displayName;
        return String(key).replace(/_/g, ' ');
    }

    function getMinRepForFA(rating) {
        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getFAMinRep === 'function') {
            return WorldEngine.getFAMinRep(rating);
        }
        return Math.max(250, Math.min(820, Math.round((Number(rating) - 50) * 20) - 120));
    }

    function ensureStyles() {
        if (document.getElementById('transferExtrasStyles')) return;
        const style = document.createElement('style');
        style.id = 'transferExtrasStyles';
        style.textContent = `
            .tm-subtabs {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-bottom: 14px;
            }
            .tm-subtab-btn {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 9px 16px;
                border-radius: 10px;
                border: 1px solid rgba(148, 163, 184, 0.25);
                background: rgba(15, 23, 42, 0.72);
                color: #cbd5e1;
                font-size: 0.88rem;
                font-weight: 700;
                cursor: pointer;
                transition: all 0.15s ease;
            }
            .tm-subtab-btn:hover {
                border-color: rgba(56, 189, 248, 0.55);
                color: #fff;
            }
            .tm-subtab-btn.active {
                background: linear-gradient(135deg, rgba(14, 165, 233, 0.26), rgba(59, 130, 246, 0.22));
                border-color: rgba(56, 189, 248, 0.85);
                color: #e0f2fe;
                box-shadow: 0 4px 14px rgba(14, 165, 233, 0.18);
            }
            .tm-count-pill {
                display: inline-block;
                padding: 1px 7px;
                border-radius: 999px;
                font-size: 0.72rem;
                font-weight: 800;
                background: rgba(255, 255, 255, 0.1);
                color: #fde68a;
            }
            .tm-panel {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .tm-box {
                background: rgba(15, 23, 42, 0.78);
                border: 1px solid rgba(148, 163, 184, 0.2);
                border-radius: 14px;
                padding: 16px;
            }
            .tm-box-title {
                margin: 0 0 10px;
                font-size: 0.98rem;
                font-weight: 800;
                color: #f8fafc;
            }
            .tm-form-row {
                display: grid;
                grid-template-columns: 1.5fr 1.5fr 0.7fr auto;
                gap: 8px;
                align-items: center;
            }
            @media (max-width: 820px) {
                .tm-form-row {
                    grid-template-columns: 1fr;
                }
            }
            .tm-select {
                width: 100%;
                padding: 8px 10px;
                border-radius: 8px;
                border: 1px solid rgba(148, 163, 184, 0.28);
                background: rgba(2, 6, 23, 0.75);
                color: #f1f5f9;
                font-size: 0.84rem;
                outline: none;
            }
            .tm-select:focus {
                border-color: #38bdf8;
            }
            .tm-list {
                display: flex;
                flex-direction: column;
                gap: 9px;
            }
            .tm-card {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                padding: 12px 14px;
                border-radius: 11px;
                background: rgba(30, 41, 59, 0.52);
                border: 1px solid rgba(148, 163, 184, 0.16);
            }
            .tm-card-main {
                display: flex;
                flex-direction: column;
                gap: 3px;
                min-width: 0;
            }
            .tm-card-title {
                font-size: 0.92rem;
                font-weight: 800;
                color: #f8fafc;
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 6px;
            }
            .tm-card-desc {
                font-size: 0.78rem;
                color: #94a3b8;
            }
            .tm-badge {
                display: inline-block;
                padding: 2px 7px;
                border-radius: 6px;
                font-size: 0.7rem;
                font-weight: 800;
            }
            .tm-btn {
                padding: 7px 14px;
                border-radius: 8px;
                border: 1px solid rgba(56, 189, 248, 0.55);
                background: rgba(14, 165, 233, 0.18);
                color: #e0f2fe;
                font-size: 0.8rem;
                font-weight: 800;
                cursor: pointer;
                transition: all 0.14s ease;
                white-space: nowrap;
            }
            .tm-btn:hover {
                background: rgba(14, 165, 233, 0.34);
            }
            .tm-btn-danger {
                border-color: rgba(248, 113, 113, 0.55);
                background: rgba(239, 68, 68, 0.16);
                color: #fecaca;
            }
            .tm-btn-danger:hover {
                background: rgba(239, 68, 68, 0.3);
            }
            .tm-empty {
                padding: 26px 16px;
                text-align: center;
                color: #94a3b8;
                font-size: 0.86rem;
                background: rgba(15, 23, 42, 0.55);
                border: 1px dashed rgba(148, 163, 184, 0.25);
                border-radius: 12px;
            }
        `;
        document.head.appendChild(style);
    }

    function getCounts() {
        const w = (typeof WorldEngine !== 'undefined' && typeof WorldEngine.ensureState === 'function')
            ? WorldEngine.ensureState()
            : null;
        return {
            faCount: w && Array.isArray(w.freeAgents) ? w.freeAgents.length : 0,
            loanCount: w && Array.isArray(w.activeLoans) ? w.activeLoans.length : 0
        };
    }

    function updateSubTabBar() {
        const bar = document.getElementById('transferSubtabs');
        if (!bar) return;
        const { faCount, loanCount } = getCounts();
        bar.querySelectorAll('[data-tm-subtab]').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-tm-subtab') === STATE.activeSubTab);
        });
        const faBadge = document.getElementById('tmFaCount');
        if (faBadge) faBadge.textContent = faCount;
        const loanBadge = document.getElementById('tmLoanCount');
        if (loanBadge) loanBadge.textContent = loanCount;
    }

    function renderFAPanel() {
        const container = document.getElementById('transferFAPanel');
        if (!container) return;
        const w = (typeof WorldEngine !== 'undefined' && typeof WorldEngine.ensureState === 'function')
            ? WorldEngine.ensureState()
            : null;
        const list = (w && Array.isArray(w.freeAgents)) ? w.freeAgents : [];

        if (!list.length) {
            container.innerHTML = `<div class="tm-empty">현재 FA 시장에 등록된 선수가 없습니다. 시즌 종료 시 계약 만료 선수가 여기에 합류합니다.</div>`;
            return;
        }

        const myRep = (typeof gameData !== 'undefined' && gameData.selectedTeam && typeof WorldEngine !== 'undefined')
            ? Math.round(WorldEngine.getClubReputation(gameData.selectedTeam))
            : 700;

        container.innerHTML = `
            <div class="tm-box">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
                    <h4 class="tm-box-title" style="margin:0;">자유계약(FA) 선수 시장 (${list.length}명)</h4>
                    <span style="font-size:0.78rem;color:#38bdf8;font-weight:700;">내 구단 명성: ${myRep}</span>
                </div>
                <div class="tm-list">
                    ${list.map((fa, idx) => {
                        const minRep = getMinRepForFA(fa.rating);
                        const repBlocked = myRep < minRep;
                        return `
                            <div class="tm-card">
                                <div class="tm-card-main">
                                    <div class="tm-card-title">
                                        <span class="tm-badge" style="color:#34d399;background:rgba(52,211,153,0.16);border:1px solid rgba(52,211,153,0.4);">${esc(fa.position)}</span>
                                        <span>${esc(fa.name)}</span>
                                        <span style="color:#facc15;">OVR ${Math.floor(fa.rating)}</span>
                                        ${repBlocked ? `<span class="tm-badge" style="color:#f87171;background:rgba(248,113,113,0.16);border:1px solid rgba(248,113,113,0.4);">명성 부족(${minRep}+)</span>` : ''}
                                    </div>
                                    <div class="tm-card-desc">${fa.age}세 · ${esc(fa.country || '-')} · 원소속 ${esc(teamName(fa.originTeam))} · 희망 주급 ${Number(fa.weeklyWage || 1).toFixed(1)}억</div>
                                </div>
                                <button type="button" class="tm-btn" data-tm-fa-idx="${idx}" ${repBlocked ? 'style="opacity:0.55;border-color:rgba(248,113,113,0.5);color:#fca5a5;"' : ''}>자유계약 영입</button>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;

        container.querySelectorAll('[data-tm-fa-idx]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.getAttribute('data-tm-fa-idx'), 10);
                signFreeAgent(idx);
            });
        });
    }

    function signFreeAgent(idx) {
        if (typeof WorldEngine === 'undefined' || typeof gameData === 'undefined' || !gameData.selectedTeam) return;
        const w = WorldEngine.ensureState();
        const fa = w && w.freeAgents ? w.freeAgents[idx] : null;
        if (!fa) return;

        const myTeam = (typeof teams !== 'undefined' && teams[gameData.selectedTeam]) ? teams[gameData.selectedTeam] : null;
        if (!myTeam) return;

        if (myTeam.length >= 30) {
            alert('스쿼드 정원(30명)이 가득 차 자유계약(FA) 영입할 수 없습니다.');
            return;
        }

        if (myTeam.some(p => p && p.name === fa.name)) {
            alert(`${fa.name} 선수는 이미 우리 팀에 소속되어 있습니다.`);
            return;
        }

        const myRep = WorldEngine.getClubReputation(gameData.selectedTeam);
        const minRep = getMinRepForFA(fa.rating);
        if (myRep < minRep) {
            alert(`${fa.name} 선수가 구단 위상(명성) 부족을 이유로 협상을 거절했습니다.\n(내 구단 명성: ${Math.round(myRep)} / 최소 필요 명성: ${minRep})`);
            return;
        }

        const wage = Number(fa.weeklyWage) || 1.0;
        const curWage = (typeof calculateTotalWages === 'function') ? calculateTotalWages() : (gameData.totalWeeklyWage || 0);
        const budget = Number(gameData.wageBudget) || 0;
        if (curWage + wage > budget) {
            alert(`주급 예산이 부족합니다. (희망 주급 ${wage.toFixed(1)}억 / 여유 예산 ${Math.max(0, budget - curWage).toFixed(1)}억)`);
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

        if (typeof WorldEngine.pushNews === 'function') {
            WorldEngine.pushNews({
                category: 'fa',
                importance: fa.rating >= 80 ? 3 : 2,
                title: `[FA 영입] ${teamName(gameData.selectedTeam)}, ${fa.name}(${Math.floor(fa.rating)}) 영입 완료`,
                body: `이적료 없이 주급 ${wage.toFixed(1)}억 · 2년 계약으로 합류했습니다.`,
                teams: [gameData.selectedTeam]
            });
        }

        if (typeof calculateTotalWages === 'function') calculateTotalWages();
        if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
        if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
        if (typeof updateDisplay === 'function') updateDisplay();
        alert(`${fa.name} 선수를 자유계약(FA)으로 영입했습니다! (주급 ${wage.toFixed(1)}억 / 2년 계약)`);
        TransferExtras.render();
    }

    function renderLoansPanel() {
        const container = document.getElementById('transferLoansPanel');
        if (!container) return;
        const w = (typeof WorldEngine !== 'undefined' && typeof WorldEngine.ensureState === 'function')
            ? WorldEngine.ensureState()
            : null;
        if (!w) {
            container.innerHTML = `<div class="tm-empty">월드엔진 임대 데이터를 불러올 수 없습니다.</div>`;
            return;
        }

        const myTeamKey = (typeof gameData !== 'undefined' && gameData && gameData.selectedTeam) ? gameData.selectedTeam : null;
        const myRoster = (myTeamKey && typeof teams !== 'undefined' && Array.isArray(teams[myTeamKey])) ? teams[myTeamKey] : [];
        const eligiblePlayers = myRoster
            .filter(p => p && p.name && !p.onLoanFrom)
            .slice()
            .sort((a, b) => (Number(a.age) || 25) - (Number(b.age) || 25) || (Number(b.rating) || 65) - (Number(a.rating) || 65));

        let sendLoanHtml = '';
        let loanInHtml = '';

        if (myTeamKey && eligiblePlayers.length > 0) {
            const selectedPlayer = eligiblePlayers.find(p => p.name === STATE.selectedLoanPlayerName) || eligiblePlayers[0];
            STATE.selectedLoanPlayerName = selectedPlayer.name;
            const canSend = myRoster.length > 16;
            const destList = (typeof WorldEngine.getLoanDestinationCandidates === 'function')
                ? WorldEngine.getLoanDestinationCandidates(myTeamKey, selectedPlayer, 12)
                : [];

            sendLoanHtml = `
                <div class="tm-box" style="border-color:rgba(167,139,250,0.3);">
                    <h4 class="tm-box-title" style="color:#c4b5fd;">내 선수 임대 보내기</h4>
                    ${!canSend ? `<div class="tm-card-desc" style="color:#fca5a5;">최소 스쿼드 인원(16명) 유지를 위해 현재 임대를 보낼 수 없습니다. (현재 ${myRoster.length}명)</div>` : `
                        <div class="tm-form-row">
                            <select class="tm-select" id="tmLoanPlayerSelect">
                                ${eligiblePlayers.map(p => `<option value="${esc(p.name)}" ${p.name === selectedPlayer.name ? 'selected' : ''}>${esc(p.name)} (${esc(p.position || 'MF')} · OVR ${Math.floor(p.rating || 65)} · ${p.age || '-'}세)</option>`).join('')}
                            </select>
                            <select class="tm-select" id="tmLoanDestSelect">
                                ${destList.length ? destList.map(d => `<option value="${esc(d.teamKey)}">${esc(teamName(d.teamKey))} (평균 ${d.avgRating} · ${d.expectedRole} ${d.playChancePct}%)</option>`).join('') : `<option value="">적합한 구단 없음</option>`}
                            </select>
                            <select class="tm-select" id="tmLoanSeasonsSelect">
                                <option value="1">1시즌</option>
                                <option value="2">2시즌</option>
                            </select>
                            <button type="button" class="tm-btn" id="tmSendLoanBtn" ${destList.length ? '' : 'disabled style="opacity:0.5;cursor:not-allowed;"'}>임대 보내기</button>
                        </div>
                        <div class="tm-card-desc" style="margin-top:7px;">임대 기간 중 주급 분담 50% · 출전 12경기 이상 시 성장 가속(1.30x) 보너스가 적용됩니다.</div>
                    `}
                </div>
            `;
        }

        if (myTeamKey) {
            const loanInList = (typeof WorldEngine.getLoanInCandidates === 'function')
                ? WorldEngine.getLoanInCandidates(myTeamKey, 15)
                : [];
            const canLoanIn = myRoster.length < 30;

            loanInHtml = `
                <div class="tm-box" style="border-color:rgba(56,189,248,0.3);">
                    <h4 class="tm-box-title" style="color:#7dd3fc;">임대 영입 (Loan-in)</h4>
                    ${!canLoanIn ? `<div class="tm-card-desc" style="color:#fca5a5;">스쿼드 정원(30명)이 가득 차 임대 영입할 수 없습니다.</div>` : (loanInList.length ? `
                        <div class="tm-form-row" style="grid-template-columns: 2.2fr 0.7fr auto;">
                            <select class="tm-select" id="tmLoanInSelect">
                                ${loanInList.map(c => `<option value="${esc(c.fromTeam + '::' + c.playerName)}">${esc(c.playerName)} (${esc(c.position)} · OVR ${Math.floor(c.rating)} · ${c.age}세) — ${esc(teamName(c.fromTeam))} · 주급부담 ${c.myWeeklyWage.toFixed(1)}억</option>`).join('')}
                            </select>
                            <select class="tm-select" id="tmLoanInSeasonsSelect">
                                <option value="1">1시즌</option>
                                <option value="2">2시즌</option>
                            </select>
                            <button type="button" class="tm-btn" id="tmLoanInBtn">임대 영입</button>
                        </div>
                        <div class="tm-card-desc" style="margin-top:7px;">주급 50%만 우리 구단이 부담합니다. (원소속팀 계약 보호)</div>
                    ` : `<div class="tm-card-desc">현재 명성과 조건에 맞는 임대 영입 후보가 없습니다.</div>`)}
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
                <div class="tm-card">
                    <div class="tm-card-main">
                        <div class="tm-card-title">
                            <span class="tm-badge" style="color:${isIncoming ? '#38bdf8' : '#a78bfa'};background:${isIncoming ? 'rgba(56,189,248,0.16)' : 'rgba(167,139,250,0.16)'};border:1px solid ${isIncoming ? 'rgba(56,189,248,0.4)' : 'rgba(167,139,250,0.4)'};">${isMine ? (isIncoming ? '임대영입' : '임대발송') : esc(l.position || 'MF')}</span>
                            <span>${esc(l.playerName)}</span>
                        </div>
                        <div class="tm-card-desc">${esc(teamName(l.fromTeam))} → ${esc(teamName(l.toTeam))} · 잔여 ${l.seasonsLeft}시즌 · 임대 출전 ${apps}경기 · 주급분담 ${Math.round((typeof l.wageShare === 'number' ? l.wageShare : 0.5) * 100)}%</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <span class="tm-badge" style="color:${tag.c};background:${tag.c}22;border:1px solid ${tag.c}55;">${tag.txt}</span>
                        ${isMine ? `<button type="button" class="tm-btn tm-btn-danger" data-tm-recall-id="${esc(l.id)}">${isIncoming ? '임대 해지' : '조기 복귀'}</button>` : ''}
                    </div>
                </div>
            `;
        };

        container.innerHTML = `
            <div class="tm-panel">
                ${sendLoanHtml}
                ${loanInHtml}
                ${myLoans.length ? `
                    <div class="tm-box">
                        <h4 class="tm-box-title">내 구단 임대 현황 (${myLoans.length})</h4>
                        <div class="tm-list">${myLoans.map(l => renderLoanCard(l, true)).join('')}</div>
                    </div>
                ` : ''}
                <div class="tm-box">
                    <h4 class="tm-box-title">전체 임대 현황 (${otherLoans.length})</h4>
                    ${otherLoans.length ? `<div class="tm-list">${otherLoans.map(l => renderLoanCard(l, false)).join('')}</div>` : `<div class="tm-empty">현재 진행 중인 다른 구단 임대가 없습니다.</div>`}
                </div>
            </div>
        `;

        const playerSel = container.querySelector('#tmLoanPlayerSelect');
        if (playerSel) {
            playerSel.addEventListener('change', (e) => {
                STATE.selectedLoanPlayerName = e.target.value;
                renderLoansPanel();
            });
        }

        const sendBtn = container.querySelector('#tmSendLoanBtn');
        if (sendBtn) {
            sendBtn.addEventListener('click', () => {
                const pName = (container.querySelector('#tmLoanPlayerSelect') || {}).value;
                const toTeam = (container.querySelector('#tmLoanDestSelect') || {}).value;
                const seasons = parseInt((container.querySelector('#tmLoanSeasonsSelect') || {}).value || '1', 10);
                sendPlayerOnLoan(pName, toTeam, seasons);
            });
        }

        const loanInBtn = container.querySelector('#tmLoanInBtn');
        if (loanInBtn) {
            loanInBtn.addEventListener('click', () => {
                const raw = (container.querySelector('#tmLoanInSelect') || {}).value || '';
                const [fromTeam, playerName] = raw.split('::');
                const seasons = parseInt((container.querySelector('#tmLoanInSeasonsSelect') || {}).value || '1', 10);
                loanInPlayer(fromTeam, playerName, seasons);
            });
        }

        container.querySelectorAll('[data-tm-recall-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                recallLoan(btn.getAttribute('data-tm-recall-id'));
            });
        });
    }

    function sendPlayerOnLoan(playerName, toTeam, seasons = 1) {
        if (typeof WorldEngine === 'undefined' || typeof gameData === 'undefined' || !gameData.selectedTeam) return;
        const fromTeam = gameData.selectedTeam;
        const myRoster = (typeof teams !== 'undefined' && Array.isArray(teams[fromTeam])) ? teams[fromTeam] : null;
        if (!myRoster || !playerName || !toTeam) return;

        if (myRoster.length <= 16) {
            alert('최소 스쿼드 인원(16명)을 유지해야 하므로 임대를 보낼 수 없습니다.');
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
            alert('임대 처리에 실패했습니다. (상대 구단 로스터 또는 임대 한도를 확인하세요)');
            return;
        }

        if (typeof removePlayerFromSquad === 'function') removePlayerFromSquad(player);
        if (typeof refreshFormation === 'function') refreshFormation();
        if (typeof calculateTotalWages === 'function') calculateTotalWages();
        if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
        if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
        if (typeof updateDisplay === 'function') updateDisplay();

        STATE.selectedLoanPlayerName = null;
        alert(`${player.name} 선수를 ${teamName(toTeam)}(으)로 ${loan.seasonsLeft}시즌 임대 보냈습니다!`);
        TransferExtras.render();
    }

    function loanInPlayer(fromTeam, playerName, seasons = 1) {
        if (typeof WorldEngine === 'undefined' || typeof gameData === 'undefined' || !gameData.selectedTeam) return;
        const myTeamKey = gameData.selectedTeam;
        const myRoster = (typeof teams !== 'undefined' && Array.isArray(teams[myTeamKey])) ? teams[myTeamKey] : null;
        if (!myRoster || !fromTeam || !playerName) return;
        if (myRoster.length >= 30) {
            alert('스쿼드 정원(30명)이 가득 차 임대 영입할 수 없습니다.');
            return;
        }

        const srcRoster = (typeof teams !== 'undefined' && Array.isArray(teams[fromTeam])) ? teams[fromTeam] : null;
        const player = srcRoster ? srcRoster.find(p => p && p.name === playerName && !p.onLoanFrom) : null;
        if (!player) {
            alert('해당 선수를 더 이상 임대할 수 없습니다.');
            TransferExtras.render();
            return;
        }

        const ovr = Number(player.rating) || 65;
        const baseWage = (typeof player.weeklyWage === 'number' && player.weeklyWage > 0)
            ? player.weeklyWage
            : Math.max(0.5, Math.round(Math.pow(ovr / 72, 6.2) * 10) / 10);
        const myWageShare = Math.round(baseWage * 0.5 * 10) / 10;
        const curWage = (typeof calculateTotalWages === 'function') ? calculateTotalWages() : (gameData.totalWeeklyWage || 0);
        const budget = Number(gameData.wageBudget) || 0;
        if (curWage + myWageShare > budget) {
            alert(`주급 예산이 부족합니다. (임대 주급 분담 ${myWageShare.toFixed(1)}억 / 여유 예산 ${Math.max(0, budget - curWage).toFixed(1)}억)`);
            return;
        }

        const loan = WorldEngine.createLoan({
            player,
            fromTeam,
            toTeam: myTeamKey,
            seasons: Math.max(1, Math.min(2, Number(seasons) || 1)),
            wageShare: 0.5,
            moveRoster: true
        });
        if (!loan) {
            alert('임대 영입 처리에 실패했습니다.');
            return;
        }

        if (typeof calculateTotalWages === 'function') calculateTotalWages();
        if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
        if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
        if (typeof updateDisplay === 'function') updateDisplay();

        alert(`${player.name} 선수를 ${teamName(fromTeam)}에서 ${loan.seasonsLeft}시즌 임대 영입했습니다! (주급 부담 ${myWageShare.toFixed(1)}억)`);
        TransferExtras.render();
    }

    function recallLoan(loanId) {
        if (typeof WorldEngine === 'undefined' || !loanId || typeof WorldEngine.recallLoan !== 'function') return;
        const res = WorldEngine.recallLoan(loanId);
        if (!res || !res.ok) {
            alert('임대 해지/복귀 처리에 실패했습니다.');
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
        TransferExtras.render();
    }

    function bindSubTabButtons() {
        const bar = document.getElementById('transferSubtabs');
        if (!bar || bar.dataset.bound === '1') return;
        bar.dataset.bound = '1';
        bar.querySelectorAll('[data-tm-subtab]').forEach(btn => {
            btn.addEventListener('click', () => {
                STATE.activeSubTab = btn.getAttribute('data-tm-subtab') || 'market';
                TransferExtras.render();
            });
        });
    }

    const TransferExtras = {
        render() {
            ensureStyles();
            bindSubTabButtons();
            updateSubTabBar();

            const marketPanel = document.getElementById('transferMarketPanel');
            const faPanel = document.getElementById('transferFAPanel');
            const loansPanel = document.getElementById('transferLoansPanel');

            if (marketPanel) marketPanel.style.display = STATE.activeSubTab === 'market' ? 'block' : 'none';
            if (faPanel) {
                faPanel.style.display = STATE.activeSubTab === 'fa' ? 'block' : 'none';
                if (STATE.activeSubTab === 'fa') renderFAPanel();
            }
            if (loansPanel) {
                loansPanel.style.display = STATE.activeSubTab === 'loans' ? 'block' : 'none';
                if (STATE.activeSubTab === 'loans') renderLoansPanel();
            }
        }
    };

    window.TransferExtras = TransferExtras;
})();
