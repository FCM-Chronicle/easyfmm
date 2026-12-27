// worldEngine.js - EasyFMM 중앙 월드엔진 코어 (openfootmanager ofm_core + open-football 자율 생태계 패턴)
// 성능 가드레일:
//   - AI 경기는 풀 매치 엔진을 호출하지 않고 경량 통계형(recordsSystem.simulateSingleAIMatch) 경로를 사용
//   - FA/사전계약/임대 AI 틱은 4라운드 주기로만 실행하며 대상자 수/저장 배열에 상한(Cap) 적용
//   - 기존 세이브 파일과 100% 호환 (없는 필드만 ensureState()에서 자동 초기화)

(function (global) {
    'use strict';

    const LIMITS = {
        MAX_NEWS: 80,
        MAX_FREE_AGENTS: 60,
        MAX_PRE_CONTRACTS: 40,
        MAX_ACTIVE_LOANS: 80,
        AI_MARKET_INTERVAL_ROUNDS: 4
    };

    const BASE_LEAGUE_REPUTATION = {
        premier_league: 920,
        laliga: 890,
        bundesliga: 860,
        serie_a: 855,
        ligue_1: 815,
        eredivisie: 720,
        liga_portugal: 730,
        super_lig: 690,
        efl_championship: 685,
        mls: 640,
        kleague_1: 610
    };

    function nowMs() {
        if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
            return performance.now();
        }
        return Date.now();
    }

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function round1(val) {
        return Math.round((Number(val) || 0) * 10) / 10;
    }

    function getGameData(customGd) {
        if (customGd) return customGd;
        if (typeof global.gameData !== 'undefined' && global.gameData) return global.gameData;
        if (typeof gameData !== 'undefined' && gameData) return gameData;
        return null;
    }

    function getAllTeamsRef() {
        if (typeof global.allTeams !== 'undefined' && global.allTeams) return global.allTeams;
        if (typeof allTeams !== 'undefined' && allTeams) return allTeams;
        return null;
    }

    function getTeamsRef() {
        if (typeof global.teams !== 'undefined' && global.teams) return global.teams;
        if (typeof teams !== 'undefined' && teams) return teams;
        return null;
    }

    function getTeamDisplayName(teamKey) {
        if (!teamKey) return '';
        const names = (typeof global.teamNames !== 'undefined' && global.teamNames)
            ? global.teamNames
            : (typeof teamNames !== 'undefined' ? teamNames : null);
        if (names && names[teamKey]) return names[teamKey];
        return String(teamKey).replace(/_/g, ' ');
    }

    function getLeagueIdByTeam(teamKey) {
        const lm = (typeof global.LeagueManager !== 'undefined' && global.LeagueManager)
            ? global.LeagueManager
            : (typeof LeagueManager !== 'undefined' ? LeagueManager : null);
        if (lm && typeof lm.getLeagueIdByTeam === 'function') {
            return lm.getLeagueIdByTeam(teamKey);
        }
        const at = getAllTeamsRef();
        if (at && at[teamKey] && at[teamKey].leagueId) {
            return at[teamKey].leagueId;
        }
        return 'premier_league';
    }

    function computeTeamAvgRating(teamKey) {
        const tRef = getTeamsRef();
        const at = getAllTeamsRef();
        const roster = (tRef && Array.isArray(tRef[teamKey]))
            ? tRef[teamKey]
            : (at && at[teamKey] && Array.isArray(at[teamKey].players) ? at[teamKey].players : null);
        if (!roster || roster.length === 0) return 68;
        const sorted = roster
            .map(p => (p && typeof p.rating === 'number') ? p.rating : 65)
            .sort((a, b) => b - a);
        const topN = Math.min(11, sorted.length);
        let sum = 0;
        for (let i = 0; i < topN; i++) sum += sorted[i];
        return sum / topN;
    }

    function inferDefaultSquadRole(player, avgRating) {
        const r = (player && typeof player.rating === 'number') ? player.rating : 65;
        const age = (player && typeof player.age === 'number') ? player.age : 24;
        if (r >= avgRating + 3) return 'key';
        if (r >= avgRating - 1) return 'starter';
        if (age <= 21 && r >= avgRating - 8) return 'prospect';
        if (r >= avgRating - 5) return 'rotation';
        return 'backup';
    }

    const WorldEngine = {
        LIMITS,
        BASE_LEAGUE_REPUTATION,

        // 기존 세이브 파일과 100% 호환되는 자동 상태 초기화/마이그레이션
        ensureState(customGd = null) {
            const gd = getGameData(customGd);
            if (!gd) return null;

            if (!gd.world || typeof gd.world !== 'object') {
                gd.world = {};
            }

            const w = gd.world;
            if (typeof w.version !== 'number') w.version = 1;
            if (typeof w.season !== 'number') w.season = gd.startYear || 2025;
            if (!w.leagueReputation || typeof w.leagueReputation !== 'object') {
                w.leagueReputation = { ...BASE_LEAGUE_REPUTATION };
            } else {
                Object.keys(BASE_LEAGUE_REPUTATION).forEach(lid => {
                    if (typeof w.leagueReputation[lid] !== 'number') {
                        w.leagueReputation[lid] = BASE_LEAGUE_REPUTATION[lid];
                    }
                });
            }
            if (!w.clubReputation || typeof w.clubReputation !== 'object') {
                w.clubReputation = {};
            }
            if (!Array.isArray(w.freeAgents)) w.freeAgents = [];
            if (!Array.isArray(w.preContracts)) w.preContracts = [];
            if (!Array.isArray(w.activeLoans)) w.activeLoans = [];
            if (!Array.isArray(w.worldNews)) w.worldNews = [];
            if (!w.managerSecurity || typeof w.managerSecurity !== 'object') {
                w.managerSecurity = {};
            }
            if (typeof w.lastTickRound !== 'number') w.lastTickRound = 0;
            if (typeof w.lastTickSeason !== 'number') w.lastTickSeason = w.season;
            if (!w.metrics || typeof w.metrics !== 'object') {
                w.metrics = {
                    totalNews: 0,
                    totalFreeAgentsCreated: 0,
                    totalLoansCreated: 0,
                    totalPreContracts: 0,
                    lastTickMs: 0
                };
            }

            // 등록되지 않은 팀 명성만 최초 1회 초기화 (이후 누락 키는 getClubReputation 등에서 지연 초기화)
            const at = getAllTeamsRef();
            if (at && !w._clubsInitialized) {
                Object.keys(at).forEach(teamKey => {
                    if (typeof w.clubReputation[teamKey] !== 'number') {
                        w.clubReputation[teamKey] = this._calcInitialClubRep(teamKey, w);
                    }
                    if (typeof w.managerSecurity[teamKey] !== 'number') {
                        w.managerSecurity[teamKey] = 65;
                    }
                });
                w._clubsInitialized = true;
            }

            return w;
        },

        _calcInitialClubRep(teamKey, w) {
            const lid = getLeagueIdByTeam(teamKey);
            const leagueRep = (w && w.leagueReputation && w.leagueReputation[lid])
                ? w.leagueReputation[lid]
                : (BASE_LEAGUE_REPUTATION[lid] || 650);
            const avg = computeTeamAvgRating(teamKey);
            // 리그 위상(45%) + 팀 상위 11명 평균 OVR(55%)
            const ovrScore = clamp((avg - 52) / 40, 0, 1) * 1000;
            return Math.round(clamp(leagueRep * 0.45 + ovrScore * 0.55, 250, 990));
        },

        getClubReputation(teamKey, customGd = null) {
            const w = this.ensureState(customGd);
            if (!w || !teamKey) return 600;
            if (typeof w.clubReputation[teamKey] !== 'number') {
                w.clubReputation[teamKey] = this._calcInitialClubRep(teamKey, w);
            }
            return w.clubReputation[teamKey];
        },

        getLeagueReputation(leagueId, customGd = null) {
            const w = this.ensureState(customGd);
            if (!w || !leagueId) return 650;
            return typeof w.leagueReputation[leagueId] === 'number'
                ? w.leagueReputation[leagueId]
                : (BASE_LEAGUE_REPUTATION[leagueId] || 650);
        },

        // FA 영입에 필요한 구단 명성 기준 (AI/유저 공통 단일 기준)
        getFARequiredRep(rating) {
            return Math.round(clamp((Number(rating) - 50) * 20, 350, 900));
        },

        getFAMinRep(rating) {
            return this.getFARequiredRep(rating) - 120;
        },

        // 이적 협상 성공률/매력도 보정 계수 (명성 차이가 클수록 하위 구단의 빅클럽 선수 영입 난이도 상승)
        getTransferRepModifier(buyerTeam, sellerTeam, customGd = null) {
            const buyerRep = this.getClubReputation(buyerTeam, customGd);
            const sellerRep = this.getClubReputation(sellerTeam, customGd);
            const diff = buyerRep - sellerRep; // 양수: 빅클럽이 영입
            return clamp(diff / 1000, -0.25, 0.20);
        },

        // 재정(중계권/스폰서) 명성 배율 (0.85 ~ 1.25)
        getFinanceRepMultiplier(leagueId, teamKey = null, customGd = null) {
            const lRep = this.getLeagueReputation(leagueId, customGd);
            const baseL = BASE_LEAGUE_REPUTATION[leagueId] || 650;
            const leagueDelta = (lRep - baseL) / 1000;
            let teamDelta = 0;
            if (teamKey) {
                const cRep = this.getClubReputation(teamKey, customGd);
                teamDelta = (cRep - 680) / 1800;
            }
            return Math.round(clamp(1 + leagueDelta + teamDelta, 0.85, 1.25) * 100) / 100;
        },

        // 절차적 월드 뉴스 적재 (최대 MAX_NEWS건 롤링 보관)
        pushNews(entry, customGd = null) {
            const w = this.ensureState(customGd);
            const gd = getGameData(customGd);
            if (!w || !entry || !entry.title) return null;

            const record = {
                id: `wn_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
                season: gd ? (gd.startYear || w.season) : w.season,
                round: gd ? (gd.currentRound || 0) : 0,
                category: entry.category || 'match', // match | transfer | loan | fa | manager | award | season
                importance: entry.importance || 1,   // 1~3
                title: String(entry.title),
                body: entry.body ? String(entry.body) : '',
                teams: Array.isArray(entry.teams) ? entry.teams : [],
                createdAt: Date.now()
            };

            w.worldNews.unshift(record);
            if (w.worldNews.length > LIMITS.MAX_NEWS) {
                w.worldNews.length = LIMITS.MAX_NEWS;
            }
            w.metrics.totalNews = (w.metrics.totalNews || 0) + 1;
            return record;
        },

        getWorldNews(filter = null, limit = 30, customGd = null) {
            const w = this.ensureState(customGd);
            if (!w) return [];
            let list = w.worldNews;
            if (filter && filter !== 'all') {
                list = list.filter(n => n.category === filter);
            }
            return list.slice(0, Math.max(1, limit || 30));
        },

        // 경량 AI 경기 결과에서 빅매치/대승/이변 헤드라인 추출 (O(1))
        onMatchResult(matchResult, leagueId = null, customGd = null) {
            if (!matchResult || !matchResult.team1 || !matchResult.team2) return;
            const w = this.ensureState(customGd);
            if (!w) return;

            const s1 = Number(matchResult.score1) || 0;
            const s2 = Number(matchResult.score2) || 0;
            const diff = Math.abs(s1 - s2);
            const r1 = this.getClubReputation(matchResult.team1, customGd);
            const r2 = this.getClubReputation(matchResult.team2, customGd);
            const repDiff = r1 - r2;

            const t1Name = getTeamDisplayName(matchResult.team1);
            const t2Name = getTeamDisplayName(matchResult.team2);

            // 대승(4골차 이상) 또는 강팀 대상 이변
            if (diff >= 4) {
                const winner = s1 > s2 ? t1Name : t2Name;
                const loser = s1 > s2 ? t2Name : t1Name;
                this.pushNews({
                    category: 'match',
                    importance: 2,
                    title: `${winner}, ${loser}에 ${Math.max(s1, s2)}-${Math.min(s1, s2)} 대승`,
                    body: leagueId ? `[${leagueId}] 압도적인 화력전으로 대승을 거뒀습니다.` : '압도적인 대승 기록입니다.',
                    teams: [matchResult.team1, matchResult.team2]
                }, customGd);
            } else if ((repDiff >= 120 && s2 > s1) || (repDiff <= -120 && s1 > s2)) {
                const giant = repDiff > 0 ? t1Name : t2Name;
                const underdog = repDiff > 0 ? t2Name : t1Name;
                this.pushNews({
                    category: 'match',
                    importance: 3,
                    title: `[이변] ${underdog}, 강호 ${giant} 제압 (${s1}-${s2})`,
                    body: '객관적인 전력 열세를 뒤집은 값진 승리입니다.',
                    teams: [matchResult.team1, matchResult.team2]
                }, customGd);
            } else if (r1 >= 860 && r2 >= 860 && Math.random() < 0.45) {
                this.pushNews({
                    category: 'match',
                    importance: 2,
                    title: `[빅매치] ${t1Name} ${s1} - ${s2} ${t2Name}`,
                    body: '세계 최상위 구단 간의 맞대결 결과입니다.',
                    teams: [matchResult.team1, matchResult.team2]
                }, customGd);
            }
        },

        // 자유계약(FA) 풀 등록 (계약 만료/방출 선수)
        registerFreeAgent(player, originTeamKey = null, customGd = null) {
            const w = this.ensureState(customGd);
            if (!w || !player || !player.name) return null;

            const pid = player.playerid || player.playerId || player.id || null;
            const exists = w.freeAgents.some(fa => {
                if (!fa) return false;
                const faPid = fa.playerid || (fa.playerSnapshot && (fa.playerSnapshot.playerid || fa.playerSnapshot.playerId || fa.playerSnapshot.id)) || null;
                if (pid && faPid) return String(pid) === String(faPid);
                return fa.name === player.name && fa.position === (player.position || 'MF') && (fa.originTeam || null) === (originTeamKey || null);
            });
            if (exists) return null;

            const entry = {
                playerid: pid,
                name: player.name,
                position: player.position || 'MF',
                detailPosition: player.detailPosition || player.position || 'CM',
                rating: Number(player.rating) || 65,
                age: Number(player.age) || 25,
                country: player.country || '대한민국',
                maxPotential: player.maxPotential || null,
                weeklyWage: Number(player.weeklyWage) || 1.0,
                originTeam: originTeamKey || null,
                addedAtRound: getGameData(customGd)?.currentRound || 0,
                playerSnapshot: { ...player, contractYears: 0 }
            };

            w.freeAgents.push(entry);
            w.freeAgents.sort((a, b) => (b.rating || 0) - (a.rating || 0));
            if (w.freeAgents.length > LIMITS.MAX_FREE_AGENTS) {
                w.freeAgents.length = LIMITS.MAX_FREE_AGENTS;
            }
            w.metrics.totalFreeAgentsCreated = (w.metrics.totalFreeAgentsCreated || 0) + 1;
            return entry;
        },

        // 임대(Loan) 등록 (선택적으로 실제 로스터 이동 지원)
        createLoan({ player, fromTeam, toTeam, seasons = 1, wageShare = 0.5, buyOptionFee = null, moveRoster = false }, customGd = null) {
            const w = this.ensureState(customGd);
            if (!w || !player || !fromTeam || !toTeam || fromTeam === toTeam) return null;
            if (w.activeLoans.length >= LIMITS.MAX_ACTIVE_LOANS) return null;

            let moved = false;
            if (moveRoster) {
                const tRef = getTeamsRef();
                const at = getAllTeamsRef();
                if (tRef && Array.isArray(tRef[fromTeam]) && Array.isArray(tRef[toTeam])) {
                    const pIdx = tRef[fromTeam].findIndex(p => p && p.name === player.name);
                    if (pIdx !== -1 && tRef[fromTeam].length > 16 && tRef[toTeam].length < 30 && !tRef[toTeam].some(p => p && p.name === player.name)) {
                        const [movedPlayer] = tRef[fromTeam].splice(pIdx, 1);
                        movedPlayer.onLoanFrom = fromTeam;
                        movedPlayer.matchesPlayedThisSeason = 0;
                        movedPlayer.roundsInSquadThisSeason = 0;
                        tRef[toTeam].push(movedPlayer);
                        if (at && at[fromTeam] && Array.isArray(at[fromTeam].players) && at[fromTeam].players !== tRef[fromTeam]) {
                            const aIdx = at[fromTeam].players.findIndex(p => p && p.name === player.name);
                            if (aIdx !== -1) at[fromTeam].players.splice(aIdx, 1);
                        }
                        if (at && at[toTeam] && Array.isArray(at[toTeam].players) && at[toTeam].players !== tRef[toTeam]) {
                            if (!at[toTeam].players.some(p => p && p.name === movedPlayer.name)) {
                                at[toTeam].players.push(movedPlayer);
                            }
                        }
                        moved = true;
                    }
                }
                if (!moved) return null;
            }

            const loan = {
                id: `loan_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
                playerName: player.name,
                position: player.position || 'MF',
                fromTeam,
                toTeam,
                seasonsLeft: Math.max(1, Number(seasons) || 1),
                wageShare: clamp(Number(wageShare) || 0.5, 0, 1),
                buyOptionFee: buyOptionFee ? round1(buyOptionFee) : null, // 예약 필드 (향후 완전영입 옵션용)
                appearancesDuringLoan: 0,
                roundsOnLoan: 0,
                rosterMoved: moved,
                playerSnapshot: { ...player },
                createdAt: Date.now()
            };

            w.activeLoans.push(loan);
            w.metrics.totalLoansCreated = (w.metrics.totalLoansCreated || 0) + 1;

            this.pushNews({
                category: 'loan',
                importance: 1,
                title: `[임대] ${player.name}, ${getTeamDisplayName(fromTeam)} → ${getTeamDisplayName(toTeam)}`,
                body: `임대 기간 ${loan.seasonsLeft}시즌 · 주급 분담 ${Math.round(loan.wageShare * 100)}%`,
                teams: [fromTeam, toTeam]
            }, customGd);

            return loan;
        },

        // 선수 임대에 적합한 AI 구단 후보 추천 (출전 확률이 높은 팀 우선)
        getLoanDestinationCandidates(fromTeam, player, limit = 10, customGd = null) {
            const gd = getGameData(customGd);
            const tRef = getTeamsRef();
            if (!gd || !tRef || !fromTeam || !player) return [];

            const fromRep = this.getClubReputation(fromTeam, gd);
            const pOvr = Number(player.rating) || 68;
            const candidates = [];

            Object.keys(tRef).forEach(tk => {
                if (tk === fromTeam || tk === gd.selectedTeam) return;
                const roster = tRef[tk];
                if (!Array.isArray(roster) || roster.length === 0 || roster.length >= 30) return;
                if (roster.some(p => p && p.name === player.name)) return;

                const avgRating = computeTeamAvgRating(tk);
                const clubRep = this.getClubReputation(tk, gd);
                const diff = pOvr - avgRating;

                let expectedRole = '벤치';
                let playChancePct = 16;
                if (diff >= -1) { expectedRole = '주전'; playChancePct = 72; }
                else if (diff >= -5) { expectedRole = '로테이션'; playChancePct = 40; }

                // 주전~핵심으로 뛸 수 있고 원소속보다 살짝 낮은 구단에 가산점
                let score = 0;
                if (diff >= -1 && diff <= 5) score += 50;
                else if (diff > 5) score += 30 - (diff - 5) * 2;
                else if (diff >= -5) score += 20;
                else score -= 30;
                if (clubRep < fromRep) score += 12;
                if (clubRep > fromRep + 60) score -= 25;

                candidates.push({
                    teamKey: tk,
                    avgRating: round1(avgRating),
                    clubRep,
                    expectedRole,
                    playChancePct,
                    score
                });
            });

            candidates.sort((a, b) => b.score - a.score || b.clubRep - a.clubRep);
            return candidates.slice(0, Math.max(1, limit));
        },

        // 타 AI 구단에서 임대 영입 가능한 선수 후보 추천
        getLoanInCandidates(toTeam, limit = 15, customGd = null) {
            const gd = getGameData(customGd);
            const w = this.ensureState(gd);
            const tRef = getTeamsRef();
            if (!gd || !w || !tRef || !toTeam) return [];

            const myRoster = Array.isArray(tRef[toTeam]) ? tRef[toTeam] : [];
            const myNames = new Set(myRoster.filter(p => p && p.name).map(p => p.name));
            const loanedNames = new Set((w.activeLoans || []).map(l => l && l.playerName));
            const myRep = this.getClubReputation(toTeam, gd);
            const candidates = [];

            Object.keys(tRef).forEach(tk => {
                if (tk === toTeam || tk === gd.selectedTeam) return;
                const roster = tRef[tk];
                if (!Array.isArray(roster) || roster.length <= 18) return;
                const clubAvg = computeTeamAvgRating(tk);

                roster.forEach(p => {
                    if (!p || !p.name || p.onLoanFrom) return;
                    if (myNames.has(p.name) || loanedNames.has(p.name)) return;
                    const ovr = Number(p.rating) || 65;
                    const age = Number(p.age) || 25;
                    // 유망주(23세 이하) 또는 소속팀 주전 경쟁에서 밀린 선수(평균 -2 이하)만 임대 시장 노출
                    if (ovr < 60 || ovr > 82) return;
                    if (age > 23 && ovr > clubAvg - 2) return;

                    // 지나치게 높은 명성 구단과의 격차 완화 (유망주는 임대 허용)
                    const neededRep = clamp((ovr - 50) * 20, 350, 860);
                    if (myRep < neededRep - 140) return;

                    const baseWage = (typeof p.weeklyWage === 'number' && p.weeklyWage > 0)
                        ? p.weeklyWage
                        : Math.max(0.5, Math.round(Math.pow(ovr / 72, 6.2) * 10) / 10);

                    candidates.push({
                        playerName: p.name,
                        position: p.position || 'MF',
                        rating: ovr,
                        age,
                        fromTeam: tk,
                        wageShare: 0.5,
                        fullWeeklyWage: round1(baseWage),
                        myWeeklyWage: round1(baseWage * 0.5),
                        player: p
                    });
                });
            });

            candidates.sort((a, b) => b.rating - a.rating || a.age - b.age);
            return candidates.slice(0, Math.max(1, limit));
        },

        // 임대 조기 복귀 처리
        recallLoan(loanId, customGd = null) {
            const gd = getGameData(customGd);
            const w = this.ensureState(gd);
            if (!w || !loanId) return { ok: false, reason: 'invalid' };

            const idx = w.activeLoans.findIndex(l => l && l.id === loanId);
            if (idx === -1) return { ok: false, reason: 'not_found' };

            const [loan] = w.activeLoans.splice(idx, 1);
            const tRef = getTeamsRef();
            const at = getAllTeamsRef();
            let returnedPlayer = null;

            if (loan.rosterMoved && tRef && Array.isArray(tRef[loan.toTeam]) && Array.isArray(tRef[loan.fromTeam])) {
                const dIdx = tRef[loan.toTeam].findIndex(p => p && p.name === loan.playerName && p.onLoanFrom === loan.fromTeam);
                if (dIdx !== -1) {
                    [returnedPlayer] = tRef[loan.toTeam].splice(dIdx, 1);
                    delete returnedPlayer.onLoanFrom;
                } else if (loan.playerSnapshot) {
                    returnedPlayer = { ...loan.playerSnapshot };
                    delete returnedPlayer.onLoanFrom;
                }
                if (returnedPlayer) {
                    returnedPlayer.matchesPlayedThisSeason = 0;
                    returnedPlayer.roundsInSquadThisSeason = 0;
                    if (!tRef[loan.fromTeam].some(p => p && p.name === returnedPlayer.name)) {
                        tRef[loan.fromTeam].push(returnedPlayer);
                    }
                }
                if (at && at[loan.toTeam] && Array.isArray(at[loan.toTeam].players) && at[loan.toTeam].players !== tRef[loan.toTeam]) {
                    const aIdx = at[loan.toTeam].players.findIndex(p => p && p.name === loan.playerName);
                    if (aIdx !== -1) at[loan.toTeam].players.splice(aIdx, 1);
                }
                if (returnedPlayer && at && at[loan.fromTeam] && Array.isArray(at[loan.fromTeam].players) && at[loan.fromTeam].players !== tRef[loan.fromTeam]) {
                    if (!at[loan.fromTeam].players.some(p => p && p.name === returnedPlayer.name)) {
                        at[loan.fromTeam].players.push(returnedPlayer);
                    }
                }
            }

            const played = loan.appearancesDuringLoan || 0;
            this.pushNews({
                category: 'loan',
                importance: 1,
                title: `[임대 조기 복귀] ${loan.playerName}, ${getTeamDisplayName(loan.fromTeam)} 복귀`,
                body: `${getTeamDisplayName(loan.toTeam)}에서 ${played}경기 출전 후 조기 복귀했습니다.`,
                teams: [loan.fromTeam, loan.toTeam]
            }, gd);

            return { ok: true, loan, player: returnedPlayer };
        },

        // 중앙 라운드 틱 (중복 호출 방지 + 저비용 주기 실행)
        advanceRound(round, options = {}) {
            const t0 = nowMs();
            const gd = getGameData(options.gameData);
            const w = this.ensureState(gd);
            if (!gd || !w) return { skipped: true, reason: 'no_game_data' };

            const targetRound = Number(round || gd.currentRound || 1);
            const currentSeason = gd.startYear || w.season;

            if (!options.force && w.lastTickSeason === currentSeason && w.lastTickRound === targetRound) {
                return { skipped: true, reason: 'already_ticked', round: targetRound };
            }

            w.lastTickSeason = currentSeason;
            w.lastTickRound = targetRound;
            w.season = currentSeason;

            // 1) 유저 팀 선수 행복도/역할 경량 갱신 (O(유저 스쿼드 크기 ~25명))
            this._updateSquadHappinessLightweight(gd.selectedTeam, targetRound, gd);

            // 2) 주기적 AI 월드 시장 틱 (FA: 4라운드마다, 임대: 6라운드마다 실행)
            let marketActions = 0;
            if (targetRound > 0 && (targetRound % LIMITS.AI_MARKET_INTERVAL_ROUNDS === 0 || targetRound % 6 === 0)) {
                marketActions = this._runPeriodicMarketTick(gd, w, targetRound);
            }

            // 3) 활성 임대 출전 체크 (activeLoans 수만큼만 순회)
            this._updateLoansLightweight(w, gd);

            const elapsed = round1(nowMs() - t0);
            w.metrics.lastTickMs = elapsed;

            return {
                skipped: false,
                round: targetRound,
                marketActions,
                elapsedMs: elapsed
            };
        },

        _updateSquadHappinessLightweight(teamKey, round, customGd = null) {
            if (!teamKey) return;
            const tRef = getTeamsRef();
            const roster = tRef && Array.isArray(tRef[teamKey]) ? tRef[teamKey] : null;
            if (!roster || roster.length === 0) return;

            const gd = getGameData(customGd);
            const sq = gd && gd.squad ? gd.squad : null;
            const starterNames = new Set();
            if (sq) {
                [sq.gk, ...(sq.df || []), ...(sq.mf || []), ...(sq.fw || [])].forEach(p => {
                    if (p && p.name) starterNames.add(p.name);
                });
            }

            const avg = computeTeamAvgRating(teamKey);
            for (let i = 0; i < roster.length; i++) {
                const p = roster[i];
                if (!p) continue;
                if (typeof p.happiness !== 'number') p.happiness = 72;
                if (!p.squadRole) p.squadRole = inferDefaultSquadRole(p, avg);
                if (typeof p.matchesPlayedThisSeason !== 'number') p.matchesPlayedThisSeason = 0;
                if (typeof p.roundsInSquadThisSeason !== 'number') p.roundsInSquadThisSeason = 0;

                p.roundsInSquadThisSeason++;

                // 현재 선발 명단(gameData.squad) 기준으로 시즌 출장 수 자동 반영
                if (starterNames.has(p.name)) {
                    p.matchesPlayedThisSeason++;
                }

                // 주기적으로만 역할 대비 출전률 평가 (5라운드마다, 최소 3라운드 이상 합류한 선수만)
                if (round > 0 && round % 5 === 0 && p.roundsInSquadThisSeason >= 3) {
                    const playRate = p.matchesPlayedThisSeason / Math.max(1, p.roundsInSquadThisSeason);
                    if (p.squadRole === 'key' && playRate < 0.55) {
                        p.happiness = clamp(p.happiness - 6, 15, 100);
                    } else if (p.squadRole === 'starter' && playRate < 0.40) {
                        p.happiness = clamp(p.happiness - 4, 15, 100);
                    } else if (playRate >= 0.70) {
                        p.happiness = clamp(p.happiness + 2, 15, 100);
                    } else if (p.squadRole === 'backup' || p.squadRole === 'prospect') {
                        // 백업/유망주는 72 근처로 완만히 안정화
                        if (p.happiness < 68) p.happiness = clamp(p.happiness + 1, 15, 100);
                    }
                }
            }
        },

        _runPeriodicMarketTick(gd, w, round) {
            let actions = 0;
            const at = getAllTeamsRef();
            const tRef = getTeamsRef();
            if (!at || !tRef) return 0;

            const aiTeams = Object.keys(tRef).filter(tk => tk !== gd.selectedTeam && Array.isArray(tRef[tk]) && tRef[tk].length > 0);
            if (aiTeams.length === 0) return 0;

            // (A) FA 풀에서 AI 구단 명성/포지션 필요성에 맞는 후보 영입 (4라운드 주기, 최대 3개 구단)
            if (round % LIMITS.AI_MARKET_INTERVAL_ROUNDS === 0 && w.freeAgents.length > 0) {
                const targetCounts = { GK: 2, DF: 6, MF: 6, FW: 4 };
                const maxBuyers = Math.min(3, aiTeams.length);
                const triedBuyers = new Set();
                for (let b = 0; b < maxBuyers && w.freeAgents.length > 0; b++) {
                    const buyer = aiTeams[Math.floor(Math.random() * aiTeams.length)];
                    if (!buyer || triedBuyers.has(buyer)) continue;
                    triedBuyers.add(buyer);

                    const roster = tRef[buyer];
                    if (!Array.isArray(roster) || roster.length >= 30) continue;

                    const buyerRep = this.getClubReputation(buyer, gd);
                    const buyerAvg = computeTeamAvgRating(buyer);
                    const posCounts = { GK: 0, DF: 0, MF: 0, FW: 0 };
                    roster.forEach(p => { if (p && posCounts[p.position] !== undefined) posCounts[p.position]++; });

                    let bestIdx = -1;
                    let bestScore = -Infinity;
                    for (let i = 0; i < w.freeAgents.length; i++) {
                        const fa = w.freeAgents[i];
                        if (!fa) continue;
                        const minRep = this.getFAMinRep(fa.rating);
                        if (buyerRep < minRep) continue;
                        if (roster.some(p => p && p.name === fa.name)) continue;

                        const posDeficit = (targetCounts[fa.position] || 4) - (posCounts[fa.position] || 0);
                        const ovrFit = (Number(fa.rating) || 65) - buyerAvg;
                        const agePenalty = (Number(fa.age) || 25) >= 33 ? 6 : 0;
                        const score = ovrFit * 2 + posDeficit * 4 - agePenalty;
                        if (score > bestScore && ovrFit >= -8) {
                            bestScore = score;
                            bestIdx = i;
                        }
                    }

                    if (bestIdx !== -1) {
                        const [candidate] = w.freeAgents.splice(bestIdx, 1);
                        const signed = {
                            ...(candidate.playerSnapshot || candidate),
                            contractYears: (Number(candidate.age) || 25) >= 32 ? 1 : (2 + Math.floor(Math.random() * 2)),
                            happiness: 72,
                            matchesPlayedThisSeason: 0,
                            roundsInSquadThisSeason: 0,
                            originalTeam: buyer
                        };
                        delete signed.onLoanFrom;
                        roster.push(signed);
                        if (at[buyer] && Array.isArray(at[buyer].players) && at[buyer].players !== roster) {
                            if (!at[buyer].players.some(p => p && p.name === signed.name)) {
                                at[buyer].players.push(signed);
                            }
                        }
                        this.pushNews({
                            category: 'fa',
                            importance: candidate.rating >= 80 ? 3 : 1,
                            title: `[FA 영입] ${getTeamDisplayName(buyer)}, ${candidate.name}(${candidate.rating}) 자유계약 영입`,
                            body: `원소속팀 계약 만료 후 FA 시장에서 합류했습니다.`,
                            teams: [buyer]
                        }, gd);
                        actions++;
                    }
                }
            }

            // (B) 라운드 6/12/18/24/30/36 주기로 AI 유망주 임대 시도 (실제 로스터 이동)
            if (round % 6 === 0 && w.activeLoans.length < LIMITS.MAX_ACTIVE_LOANS && aiTeams.length >= 2) {
                const fromTeam = aiTeams[Math.floor(Math.random() * aiTeams.length)];
                const roster = tRef[fromTeam];
                const eligibleProspects = roster.filter(p =>
                    p && p.age <= 21 && p.rating >= 60 && p.rating <= 75 && !p.onLoanFrom &&
                    !w.activeLoans.some(l => l && l.playerName === p.name && l.fromTeam === fromTeam)
                );
                if (eligibleProspects.length > 0 && roster.length > 18) {
                    const prospect = eligibleProspects[Math.floor(Math.random() * eligibleProspects.length)];
                    const lowerPool = aiTeams.filter(tk =>
                        tk !== fromTeam &&
                        Array.isArray(tRef[tk]) && tRef[tk].length < 30 &&
                        !tRef[tk].some(p => p && p.name === prospect.name) &&
                        this.getClubReputation(tk, gd) < this.getClubReputation(fromTeam, gd) - 60
                    );
                    if (lowerPool.length > 0) {
                        const toTeam = lowerPool[Math.floor(Math.random() * lowerPool.length)];
                        this.createLoan({
                            player: prospect,
                            fromTeam,
                            toTeam,
                            seasons: 1,
                            wageShare: 0.5,
                            moveRoster: true
                        }, gd);
                        actions++;
                    }
                }
            }

            return actions;
        },

        _updateLoansLightweight(w, customGd = null) {
            if (!Array.isArray(w.activeLoans) || w.activeLoans.length === 0) return;
            const gd = getGameData(customGd);
            const tRef = getTeamsRef();
            const userStarterNames = new Set();
            if (gd && gd.squad) {
                [gd.squad.gk, ...(gd.squad.df || []), ...(gd.squad.mf || []), ...(gd.squad.fw || [])].forEach(p => {
                    if (p && p.name) userStarterNames.add(p.name);
                });
            }

            for (let i = 0; i < w.activeLoans.length; i++) {
                const loan = w.activeLoans[i];
                loan.roundsOnLoan = (loan.roundsOnLoan || 0) + 1;

                // 유저 팀으로 임대 영입된 선수는 난수가 아닌 실제 선발 명단 기준으로 출전 집계
                if (gd && gd.selectedTeam && loan.toTeam === gd.selectedTeam) {
                    if (userStarterNames.has(loan.playerName)) {
                        loan.appearancesDuringLoan = (loan.appearancesDuringLoan || 0) + 1;
                    }
                    continue;
                }

                const destAvg = computeTeamAvgRating(loan.toTeam);
                // 임대팀(로스터 이동된 경우) 또는 원소속팀에서 선수 OVR 조회
                const searchTeam = loan.rosterMoved ? loan.toTeam : loan.fromTeam;
                const searchRoster = tRef && Array.isArray(tRef[searchTeam]) ? tRef[searchTeam] : null;
                const found = searchRoster ? searchRoster.find(p => p && p.name === loan.playerName) : null;
                const playerOvr = found && typeof found.rating === 'number'
                    ? found.rating
                    : (loan.playerSnapshot && typeof loan.playerSnapshot.rating === 'number' ? loan.playerSnapshot.rating : (destAvg - 2));
                const diff = playerOvr - destAvg;

                let playProb = 0.40;
                if (diff >= -1) playProb = 0.72;      // 임대팀 주전급
                else if (diff >= -5) playProb = 0.40; // 로테이션급
                else playProb = 0.16;                 // 수준 미달 (벤치행)

                if (Math.random() < playProb) {
                    loan.appearancesDuringLoan = (loan.appearancesDuringLoan || 0) + 1;
                }
            }
        },

        // 시즌 종료 정산: 동적 명성 업데이트 + 임대 복귀 처리 + AI 감독 안정성 갱신
        onSeasonEnd(context = {}) {
            const t0 = nowMs();
            const gd = getGameData(context.gameData);
            const w = this.ensureState(gd);
            if (!gd || !w) return { skipped: true };

            const updatedClubs = this._rebalanceReputationsAtSeasonEnd(gd, w);
            const returnedLoans = this._processLoanReturnsAtSeasonEnd(gd, w);
            const sackedManagers = this._evaluateAIManagerSecurity(gd, w);

            w.season = (gd.startYear || w.season);
            w.lastTickRound = 0;
            w.lastTickSeason = w.season;

            // 새 시즌 진입 시 유저 팀 시즌 출장 카운트 초기화
            const tRef = getTeamsRef();
            if (gd.selectedTeam && tRef && Array.isArray(tRef[gd.selectedTeam])) {
                tRef[gd.selectedTeam].forEach(p => {
                    if (p) {
                        p.matchesPlayedThisSeason = 0;
                        p.roundsInSquadThisSeason = 0;
                    }
                });
            }

            this.pushNews({
                category: 'season',
                importance: 2,
                title: `[시즌 결산] ${w.season} 시즌 명성·임대·보드진 평가 완료`,
                body: `명성 갱신 ${updatedClubs}팀 · 임대 복귀 ${returnedLoans}건 · 감독 교체 ${sackedManagers}팀`,
                teams: gd.selectedTeam ? [gd.selectedTeam] : []
            }, gd);

            w.metrics.lastTickMs = round1(nowMs() - t0);
            return {
                skipped: false,
                updatedClubs,
                returnedLoans,
                sackedManagers,
                elapsedMs: w.metrics.lastTickMs
            };
        },

        _rebalanceReputationsAtSeasonEnd(gd, w) {
            const ld = gd.leagueData;
            if (!ld || typeof ld !== 'object') return 0;

            let updated = 0;
            const leagueIds = Object.keys(BASE_LEAGUE_REPUTATION);

            leagueIds.forEach(lid => {
                const table = ld[lid];
                if (!table || typeof table !== 'object') return;
                const sorted = Object.keys(table)
                    .map(tk => ({
                        team: tk,
                        points: table[tk].points || 0,
                        gd: (table[tk].goalsFor || 0) - (table[tk].goalsAgainst || 0)
                    }))
                    .sort((a, b) => b.points - a.points || b.gd - a.gd);

                const n = sorted.length;
                if (n === 0) return;

                sorted.forEach((row, idx) => {
                    const prev = this.getClubReputation(row.team, gd);
                    let delta = 0;
                    if (idx === 0) delta = 22;
                    else if (idx < Math.max(2, Math.round(n * 0.2))) delta = 12;
                    else if (idx < Math.round(n * 0.5)) delta = 3;
                    else if (idx >= n - Math.max(2, Math.round(n * 0.15))) delta = -14;
                    else delta = -3;

                    // 강팀은 천장 저항, 약팀은 바닥 저항 (장기 시즌 인플레이션/고착 방지)
                    let adjustedDelta = delta;
                    if (delta > 0 && prev >= 900) adjustedDelta = Math.round(delta * 0.55);
                    else if (delta < 0 && prev <= 380) adjustedDelta = Math.round(delta * 0.55);

                    w.clubReputation[row.team] = Math.round(clamp(prev + adjustedDelta, 250, 995));
                    updated++;

                    // AI 감독 안정성 갱신 (소규모 리그에서도 비례 하향 구간 적용)
                    const sec = typeof w.managerSecurity[row.team] === 'number' ? w.managerSecurity[row.team] : 65;
                    const dangerZone = Math.max(2, Math.round(n * 0.15));
                    w.managerSecurity[row.team] = Math.round(clamp(sec + (idx < Math.round(n * 0.35) ? 10 : idx >= n - dangerZone ? -22 : -2), 10, 100));
                });

                // 리그 위상: 전체 평균 대신 상위권(Top 25%) 구단 평균 명성을 소폭 반영하여 구조적 하향 드리프트 방지
                const topCount = Math.max(2, Math.round(n * 0.25));
                const topClubReps = sorted
                    .map(r => w.clubReputation[r.team] || 650)
                    .sort((a, b) => b - a)
                    .slice(0, topCount);
                const topAvgClubRep = topClubReps.reduce((acc, v) => acc + v, 0) / topClubReps.length;
                const baseLRep = BASE_LEAGUE_REPUTATION[lid] || 650;
                const prevLRep = this.getLeagueReputation(lid, gd);
                // 기준 위상(baseLRep) 대비 +-80 이내로 안정적 등락 유지
                const targetLRep = topAvgClubRep * 0.5 + baseLRep * 0.5;
                w.leagueReputation[lid] = Math.round(clamp(prevLRep * 0.90 + targetLRep * 0.10, Math.max(450, baseLRep - 80), Math.min(970, baseLRep + 80)));
            });

            return updated;
        },

        _processLoanReturnsAtSeasonEnd(gd, w) {
            if (!Array.isArray(w.activeLoans) || w.activeLoans.length === 0) return 0;
            const tRef = getTeamsRef();
            const at = getAllTeamsRef();
            let returned = 0;
            const remaining = [];

            w.activeLoans.forEach(loan => {
                loan.seasonsLeft = (loan.seasonsLeft || 1) - 1;
                if (loan.seasonsLeft <= 0) {
                    returned++;
                    // 실제 로스터 이동된 임대 선수는 원소속팀으로 안전 복귀
                    if (loan.rosterMoved && tRef && Array.isArray(tRef[loan.toTeam]) && Array.isArray(tRef[loan.fromTeam])) {
                        const dIdx = tRef[loan.toTeam].findIndex(p => p && p.name === loan.playerName && p.onLoanFrom === loan.fromTeam);
                        let returnedPlayer = null;
                        if (dIdx !== -1) {
                            [returnedPlayer] = tRef[loan.toTeam].splice(dIdx, 1);
                            delete returnedPlayer.onLoanFrom;
                        } else if (loan.playerSnapshot) {
                            returnedPlayer = { ...loan.playerSnapshot };
                            delete returnedPlayer.onLoanFrom;
                        }
                        if (returnedPlayer) {
                            returnedPlayer.matchesPlayedThisSeason = 0;
                            returnedPlayer.roundsInSquadThisSeason = 0;
                            // 임대 복귀 선수는 원소속팀(유저/AI 모두)에서 즉시 계약 만료로 방출되지 않도록 1년 유예 플래그 표시
                            returnedPlayer._justReturnedFromLoan = true;
                            if (!tRef[loan.fromTeam].some(p => p && p.name === returnedPlayer.name)) {
                                tRef[loan.fromTeam].push(returnedPlayer);
                            }
                        }
                        if (at && at[loan.toTeam] && Array.isArray(at[loan.toTeam].players) && at[loan.toTeam].players !== tRef[loan.toTeam]) {
                            const aIdx = at[loan.toTeam].players.findIndex(p => p && p.name === loan.playerName);
                            if (aIdx !== -1) at[loan.toTeam].players.splice(aIdx, 1);
                        }
                        if (returnedPlayer && at && at[loan.fromTeam] && Array.isArray(at[loan.fromTeam].players) && at[loan.fromTeam].players !== tRef[loan.fromTeam]) {
                            if (!at[loan.fromTeam].players.some(p => p && p.name === returnedPlayer.name)) {
                                at[loan.fromTeam].players.push(returnedPlayer);
                            }
                        }
                    }

                    const played = loan.appearancesDuringLoan || 0;
                    const growthTag = played >= 12 ? '출전시간 충분(+성장 보너스)' : played >= 5 ? '보통 출전' : '출전 부족';
                    this.pushNews({
                        category: 'loan',
                        importance: 1,
                        title: `[임대 복귀] ${loan.playerName}, ${getTeamDisplayName(loan.fromTeam)} 복귀`,
                        body: `${getTeamDisplayName(loan.toTeam)}에서 ${played}경기 출전 (${growthTag})`,
                        teams: [loan.fromTeam, loan.toTeam]
                    }, gd);
                } else {
                    // 다년 임대로 잔류 중인 선수는 계약 연수가 멈추지 않도록 차감 (최소 1년 유지)
                    if (loan.rosterMoved && tRef && Array.isArray(tRef[loan.toTeam])) {
                        const onLoanP = tRef[loan.toTeam].find(p => p && p.name === loan.playerName && p.onLoanFrom === loan.fromTeam);
                        if (onLoanP) {
                            const curYears = typeof onLoanP.contractYears === 'number' ? onLoanP.contractYears : 2;
                            onLoanP.contractYears = Math.max(1, curYears - 1);
                            if (loan.playerSnapshot) loan.playerSnapshot.contractYears = onLoanP.contractYears;
                        }
                    }
                    remaining.push(loan);
                }
            });

            w.activeLoans = remaining;
            return returned;
        },

        _evaluateAIManagerSecurity(gd, w) {
            let sacked = 0;
            const candidates = Object.keys(w.managerSecurity)
                .filter(teamKey => teamKey !== gd.selectedTeam && w.managerSecurity[teamKey] <= 25)
                .sort((a, b) => w.managerSecurity[a] - w.managerSecurity[b]);

            for (let i = 0; i < candidates.length && sacked < 5; i++) {
                const teamKey = candidates[i];
                w.managerSecurity[teamKey] = 72;
                sacked++;
                this.pushNews({
                    category: 'manager',
                    importance: 2,
                    title: `[감독 교체] ${getTeamDisplayName(teamKey)}, 성적 부진으로 감독 경질`,
                    body: '구단 보드진이 새 사령탑 선임 절차에 돌입했습니다.',
                    teams: [teamKey]
                }, gd);
            }
            return sacked;
        },

        // UI 없는 헤드리스 다시즌 시뮬레이션 (Node.js 장기 밸런스 검증용)
        simulateHeadlessSeasons(numSeasons = 5, options = {}) {
            const gd = getGameData(options.gameData);
            const w = this.ensureState(gd);
            if (!gd || !w) return { ok: false, reason: 'no_game_data' };

            const tStart = nowMs();
            const roundsPerSeason = options.roundsPerSeason || 38;
            const summary = [];

            for (let s = 0; s < numSeasons; s++) {
                for (let r = 1; r <= roundsPerSeason; r++) {
                    gd.currentRound = r;
                    this.advanceRound(r, { gameData: gd, force: true });
                }
                const endRes = this.onSeasonEnd({ gameData: gd });
                gd.startYear = (gd.startYear || 2025) + 1;
                summary.push({
                    season: gd.startYear,
                    updatedClubs: endRes.updatedClubs,
                    returnedLoans: endRes.returnedLoans,
                    sackedManagers: endRes.sackedManagers,
                    freeAgents: w.freeAgents.length,
                    activeLoans: w.activeLoans.length,
                    newsCount: w.worldNews.length
                });
            }

            return {
                ok: true,
                seasonsSimulated: numSeasons,
                totalElapsedMs: round1(nowMs() - tStart),
                summary
            };
        }
    };

    if (typeof global !== 'undefined') {
        global.WorldEngine = WorldEngine;
    }
    if (typeof window !== 'undefined') {
        window.WorldEngine = WorldEngine;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = WorldEngine;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
