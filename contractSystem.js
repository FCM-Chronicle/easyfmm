// contractSystem.js - 선수 계약 만료 및 따박따박 재계약 시스템

class ContractSystem {
    constructor() {
        this.initialized = false;
    }

    // 선수 계약 기간 초기화 및 조회 (미설정 시 나이/능력치 기반 자동 부여)
    getPlayerContractYears(player) {
        if (typeof player.contractYears === 'number' && !isNaN(player.contractYears)) {
            return player.contractYears;
        }

        // 기본 계약 기간 부여 (젊은 선수는 길게, 베테랑은 짧게)
        if (player.age <= 22) {
            // 22세 이하: 4~5년 랜덤
            player.contractYears = Math.floor(Math.random() * 2) + 4;
        } else if (player.age <= 29) {
            // 23~29세: 3~4년 랜덤
            player.contractYears = Math.floor(Math.random() * 2) + 3;
        } else {
            // 30세 이상: 1~3년 랜덤
            player.contractYears = Math.floor(Math.random() * 3) + 1;
        }

        return player.contractYears;
    }

    // 선수 재계약 요구 조건 계산 (오버롤 및 성적 반영)
    calculateRenewalDemand(player) {
        const currentWage = (typeof calculatePlayerWage === 'function') 
            ? calculatePlayerWage(player) 
            : (player.weeklyWage || 1.0);

        let wageMultiplier = 1.05; // 기본 5% 인상

        // 오버롤에 따른 인상률
        if (player.rating >= 92) {
            wageMultiplier = 1.40; // 월드클래스 종결 선수는 40% 대폭 인상 요구
        } else if (player.rating >= 88) {
            wageMultiplier = 1.25; // 25% 인상 요구
        } else if (player.rating >= 84) {
            wageMultiplier = 1.15; // 15% 인상 요구
        }

        // 베테랑 감가 (33세 이상은 동결 또는 소폭 감가 허용)
        if (player.age >= 34) {
            wageMultiplier = 0.90;
        } else if (player.age >= 32) {
            wageMultiplier = 1.0;
        }

        // [월드엔진] 행복도 반영: 불만 선수는 재계약 프리미엄 요구, 만족 선수는 소폭 완화
        if (typeof player.happiness === 'number') {
            if (player.happiness < 45) wageMultiplier += 0.12;
            else if (player.happiness >= 85) wageMultiplier -= 0.04;
        }

        const demandedWage = Math.max(0.3, parseFloat((currentWage * wageMultiplier).toFixed(2)));
        const wageDiff = parseFloat((demandedWage - currentWage).toFixed(2));

        return {
            currentWage: currentWage,
            demandedWage: demandedWage,
            wageDiff: wageDiff,
            extensionYears: 2
        };
    }

    // 재계약 실행
    renewContract(playerName) {
        if (!gameData || !gameData.selectedTeam || !teams[gameData.selectedTeam]) {
            return { success: false, message: "구단 정보를 찾을 수 없습니다." };
        }

        const myTeam = teams[gameData.selectedTeam];
        const player = myTeam.find(p => p.name === playerName);
        if (!player) {
            return { success: false, message: "선수를 찾을 수 없습니다." };
        }

        const demand = this.calculateRenewalDemand(player);
        const currentTotal = (typeof calculateTotalWages === 'function') ? calculateTotalWages() : (gameData.totalWeeklyWage || 0);
        const projectedTotal = parseFloat((currentTotal + demand.wageDiff).toFixed(2));
        const wageBudget = (gameData.wageBudget || 0);

        // 주급 자금 한도 체크
        if (projectedTotal > wageBudget) {
            const shortAmount = parseFloat((projectedTotal - wageBudget).toFixed(2));
            return {
                success: false,
                message: `주급 예산이 부족합니다!\n\n` +
                         `- 선수 요구 주급: ${demand.demandedWage}억원/주\n` +
                         `- 재계약 후 총 주급: ${projectedTotal}억원/주\n` +
                         `- 현재 주급 예산: ${wageBudget}억원/주 (부족분: ${shortAmount}억원)\n\n` +
                         `[재정] 탭에서 이적 자금을 주급 자금으로 전환하거나, 잉여 선수를 처분해 주급 공간을 확보해야 합니다.`
            };
        }

        // 재계약 성공 적용
        player.weeklyWage = demand.demandedWage;
        player.contractYears = Math.min(4, (this.getPlayerContractYears(player) + demand.extensionYears));

        if (typeof calculateTotalWages === 'function') {
            calculateTotalWages();
        }

        if (typeof updateFinanceDisplay === 'function') {
            updateFinanceDisplay();
        }

        if (typeof updateDisplay === 'function') {
            updateDisplay();
        }

        if (typeof displayTeamPlayers === 'function') {
            displayTeamPlayers();
        }

        const finPanel = document.getElementById('finance');
        if (finPanel && finPanel.classList.contains('active') && typeof renderFinanceTab === 'function') {
            renderFinanceTab();
        }

        return {
            success: true,
            message: `[재계약 성공!]\n${player.name} 선수와 계약을 2년 연장했습니다!\n\n` +
                     `- 신규 주급: ${player.weeklyWage}억원/주\n` +
                     `- 잔여 계약: ${player.contractYears}년`
        };
    }

    // 시즌 종료 시 계약 연수 차감 및 만료(FA) 처리 (endSeason.js 연동)
    processSeasonEndContracts() {
        if (!gameData || !gameData.selectedTeam || !teams[gameData.selectedTeam]) return;

        const myTeam = teams[gameData.selectedTeam];
        const expiredPlayers = [];
        const warningPlayers = [];

        // 1. 유저 팀 계약 차감
        for (let i = myTeam.length - 1; i >= 0; i--) {
            const player = myTeam[i];
            const years = this.getPlayerContractYears(player);
            player.contractYears = years - 1;

            if (player.contractYears <= 0) {
                // 방금 임대 복귀한 선수는 유저에게 재계약 기회를 주기 위해 즉시 방출 대신 1년 유예
                if (player._justReturnedFromLoan) {
                    delete player._justReturnedFromLoan;
                    player.contractYears = 1;
                    warningPlayers.push(player);
                    continue;
                }
                // 계약 만료 -> FA 방출 (월드엔진 FA 풀에 등록)
                expiredPlayers.push(player);
                if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.registerFreeAgent === 'function') {
                    WorldEngine.registerFreeAgent(player, gameData.selectedTeam);
                }
                myTeam.splice(i, 1);
                if (typeof removePlayerFromSquad === 'function') {
                    removePlayerFromSquad(player);
                }
            } else if (player.contractYears === 1) {
                if (player._justReturnedFromLoan) delete player._justReturnedFromLoan;
                // 1년 남음 경고
                warningPlayers.push(player);
            } else if (player._justReturnedFromLoan) {
                delete player._justReturnedFromLoan;
            }
        }

        // 2. AI 팀 계약 차감 및 현실적 재계약/FA 방출 로직
        let aiRenewedCount = 0;
        let aiReleasedCount = 0;
        const minPosKeep = { GK: 2, DF: 5, MF: 5, FW: 3 };
        const minSquadSize = 18;

        Object.keys(teams).forEach(teamKey => {
            if (teamKey === gameData.selectedTeam) return;
            const aiTeam = teams[teamKey];
            if (!Array.isArray(aiTeam) || aiTeam.length === 0) return;

            // 팀 전력 및 포지션 현황 사전 계산 (임대 영입 선수는 제외)
            const ownedPlayers = aiTeam.filter(p => p && !p.onLoanFrom);
            const teamAvgOvr = ownedPlayers.length > 0
                ? ownedPlayers.reduce((sum, p) => sum + (Number(p.rating) || 65), 0) / ownedPlayers.length
                : 70;
            const clubRep = (typeof WorldEngine !== 'undefined' && typeof WorldEngine.getClubReputation === 'function')
                ? WorldEngine.getClubReputation(teamKey)
                : (teamAvgOvr >= 80 ? 860 : 650);
            const isBigClub = clubRep >= 850 || teamAvgOvr >= 80;
            const top11Set = new Set(
                [...ownedPlayers]
                    .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))
                    .slice(0, 11)
                    .map(p => p.name)
            );
            const posCounts = { GK: 0, DF: 0, MF: 0, FW: 0 };
            ownedPlayers.forEach(p => {
                if (p && posCounts[p.position] !== undefined) posCounts[p.position]++;
            });

            const calcExtensionYears = (age) => {
                if (age <= 23) return 4;
                if (age <= 28) return 3;
                if (age <= 31) return 2;
                return 1;
            };

            const applyAIRenewal = (p) => {
                const age = Number(p.age) || 25;
                const ovr = Number(p.rating) || 65;
                const extYears = calcExtensionYears(age);
                p.contractYears = extYears;

                // 현실적 주급 조정 (전성기/핵심 소폭 인상, 32세+ 동결 또는 감가)
                if (typeof p.weeklyWage === 'number' && p.weeklyWage > 0) {
                    let mult = 1.04;
                    if (ovr - teamAvgOvr >= 4) mult = 1.12;
                    else if (ovr - teamAvgOvr >= 1) mult = 1.06;
                    if (age >= 34) mult = 0.88;
                    else if (age >= 32) mult = 0.97;
                    if (typeof p.happiness === 'number' && p.happiness < 45) mult += 0.08;
                    p.weeklyWage = Math.max(0.3, Math.round(p.weeklyWage * mult * 100) / 100);
                }
                if (typeof p.happiness === 'number') {
                    p.happiness = Math.min(95, p.happiness + 5);
                }
                aiRenewedCount++;
            };

            for (let i = aiTeam.length - 1; i >= 0; i--) {
                const p = aiTeam[i];
                if (!p || p.onLoanFrom) continue; // 임대 중인 선수는 임대팀에서 계약 만료/방출하지 않음

                const prevYears = this.getPlayerContractYears(p);
                p.contractYears = prevYears - 1;

                const age = Number(p.age) || 25;
                const ovr = Number(p.rating) || 65;
                const pot = Number(p.potential) || ovr;
                const relDiff = ovr - teamAvgOvr;
                const isCore = top11Set.has(p.name) || relDiff >= 2;
                const isStar = ovr >= 85 && age <= 32;
                const isProspect = age <= 22 && pot >= Math.max(teamAvgOvr + 2, 72);

                // 임대 복귀 직후 선수는 AI 팀에서도 1년 유예하여 즉시 FA 방출 방지
                if (p._justReturnedFromLoan) {
                    delete p._justReturnedFromLoan;
                    if (p.contractYears <= 0) {
                        p.contractYears = 1;
                        continue;
                    }
                }

                // 조기 재계약: 잔여 1년 남은 핵심/스타/유망주는 선제 연장 (빅클럽·핵심은 높은 확률)
                if (p.contractYears === 1 && (isCore || isStar || isProspect) && age <= 32) {
                    const happyOk = typeof p.happiness !== 'number' || p.happiness >= (isBigClub ? 35 : 45);
                    const earlyProb = (isBigClub && (isCore || isStar)) ? 0.80 : (isStar ? 0.75 : 0.60);
                    if (happyOk && Math.random() < earlyProb) {
                        applyAIRenewal(p);
                        continue;
                    }
                }

                if (p.contractYears <= 0) {
                    const posCount = posCounts[p.position] ?? 99;
                    const posMin = minPosKeep[p.position] ?? 2;
                    const mustKeep = ownedPlayers.length <= minSquadSize || posCount <= posMin;

                    let renewProb = 0.55;
                    if (mustKeep) {
                        renewProb = 0.98;
                    } else if (isBigClub && (isCore || isStar)) {
                        renewProb = age <= 31 ? 0.98 : (age <= 33 ? 0.88 : 0.60);
                    } else if (isProspect) {
                        renewProb = 0.94;
                    } else if (isCore || isStar) {
                        renewProb = age <= 30 ? 0.96 : (age <= 33 ? 0.82 : 0.52);
                    } else if (relDiff >= -3) {
                        renewProb = age <= 29 ? 0.80 : (age <= 32 ? 0.62 : 0.35);
                    } else {
                        // 팀 평균보다 많이 낮은 로테이션/잉여 자원
                        renewProb = age <= 26 ? 0.48 : (age <= 30 ? 0.28 : 0.12);
                    }

                    // 35세 이상 노장 감가 (핵심/필수 잔류 자원은 완화)
                    if (age >= 36 && !mustKeep) renewProb *= 0.45;
                    else if (age >= 34 && !mustKeep) renewProb *= (isCore ? 0.85 : 0.75);

                    // 행복도 반영 (불만이면 이적/FA 선호, 빅클럽 핵심은 페널티 완화)
                    if (typeof p.happiness === 'number') {
                        if (p.happiness < 40) renewProb -= (isBigClub && (isCore || isStar) ? 0.10 : 0.22);
                        else if (p.happiness < 55) renewProb -= (isBigClub && (isCore || isStar) ? 0.04 : 0.10);
                        else if (p.happiness >= 85) renewProb += 0.06;
                    }

                    renewProb = Math.max(0.05, Math.min(0.99, renewProb));

                    if (Math.random() < renewProb) {
                        applyAIRenewal(p);
                    } else {
                        // 재계약 결렬 / 세대교체 -> FA 풀 등록
                        if (typeof WorldEngine !== 'undefined' && typeof WorldEngine.registerFreeAgent === 'function' && ovr >= 62 && age <= 36) {
                            WorldEngine.registerFreeAgent(p, teamKey);
                        }
                        if (posCounts[p.position] !== undefined) posCounts[p.position]--;
                        aiTeam.splice(i, 1);
                        if (typeof allTeams !== 'undefined' && allTeams[teamKey] && Array.isArray(allTeams[teamKey].players) && allTeams[teamKey].players !== aiTeam) {
                            const aIdx = allTeams[teamKey].players.findIndex(ap => ap && ap.name === p.name && !ap.onLoanFrom);
                            if (aIdx !== -1) allTeams[teamKey].players.splice(aIdx, 1);
                        }
                        aiReleasedCount++;
                    }
                }
            }
        });
        console.log(`[Contract] AI 재계약 정산: 연장 ${aiRenewedCount}명 / FA 방출 ${aiReleasedCount}명`);

        // 3. 유저 팀 주급 재계산 및 UI 동기화
        if (typeof calculateTotalWages === 'function') {
            calculateTotalWages();
        }
        if (typeof updateFinanceDisplay === 'function') {
            updateFinanceDisplay();
        }
        if (typeof updateDisplay === 'function') {
            updateDisplay();
        }

        // 4. 메일 발송
        if (typeof mailManager !== 'undefined') {
            if (expiredPlayers.length > 0) {
                const expiredNames = expiredPlayers.map(p => `- ${p.name} (${p.position}, OVR ${Math.floor(p.rating)})`).join('\n');
                mailManager.addMail(
                    `[계약 만료] 선수 ${expiredPlayers.length}명 자유계약(FA) 방출 안내`,
                    '구단 법무/선수계약팀',
                    `감독님, 이번 시즌을 끝으로 계약이 만료된 다음 선수들이 재계약 없이 구단을 떠났습니다:\n\n` +
                    `${expiredNames}\n\n` +
                    `이들은 자유계약(FA) 신분이 되어 이적료 없이 팀을 떠났습니다. 스쿼드 공백을 메우기 위해 유망주 콜업 또는 이적시장 영입을 검토하세요.`
                );
            }

            if (warningPlayers.length > 0) {
                const warningNames = warningPlayers.map(p => `- ${p.name} (${p.position}, ${p.age}세, OVR ${Math.floor(p.rating)})`).join('\n');
                mailManager.addMail(
                    `[경고] 계약 만료 1년 전 선수단 (${warningPlayers.length}명) 재계약 요망`,
                    '구단 법무/선수계약팀',
                    `감독님, 다음 선수들의 계약 기간이 이제 1년밖에 남지 않았습니다:\n\n` +
                    `${warningNames}\n\n` +
                    `이번 시즌 내에 스쿼드 탭에서 [재계약]을 완료하지 않으면, 다음 시즌 종료 시 이적료 없이 FA로 팀을 떠나게 됩니다. 서둘러 재계약을 진행해 주세요!`
                );
            }
        }

        console.log(`[Contract] 계약 연수 차감 완료: FA 방출 ${expiredPlayers.length}명, 1년 잔여 경고 ${warningPlayers.length}명`);
    }

    // 재계약 협상 모달 UI 열기 (EA FC On Call 통화 UI로 통합)
    openRenewalModal(player) {
        if (!player) return;
        const demand = this.calculateRenewalDemand(player);

        if (typeof transferSystem !== 'undefined' && typeof transferSystem.openRenewalNegotiation === 'function') {
            transferSystem.openRenewalNegotiation(player, demand);
            return;
        }
    }
}

const contractSystem = new ContractSystem();
if (typeof window !== 'undefined') {
    window.contractSystem = contractSystem;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ContractSystem, contractSystem };
}

