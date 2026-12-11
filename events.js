// events.js - 라커룸 이벤트, 비서 상담, 주급 요구 등 랜덤 이벤트 및 처리 로직

class EventManager {
    constructor() {
        // 기존 기획안의 스탯 변동치를 1/3 수준으로 하향 조정하고, rating과 teamMorale로 매핑
        this.consultingScenarios = [
            {
                id: 'CONSULT_1',
                situation: '"발끝이 무거워요" (자신감 하락)',
                options: [
                    { text: "푹 쉬고 즐겨라.", result: { morale: 7, rating: -1 }, desc: "부담을 덜어주어 사기는 올랐지만 몸은 나태해졌습니다." },
                    { text: "남아서 100번 더 차!", result: { rating: 2, morale: -3 }, desc: "실력은 오르지만 선수는 피곤해합니다." },
                    { text: "나도 네 나이 땐 그랬어.", result: { morale: 2, rating: 0 }, desc: "유대감은 쌓였지만 실력 향상은 미미합니다." }
                ]
            },
            {
                id: 'CONSULT_2',
                situation: '"팬들 야유가 무서워요" (압박감 토로)',
                options: [
                    { text: "내가 다 책임질게.", result: { morale: 10, rating: -1 }, desc: "멘탈은 튼튼해졌지만 집중력이 느슨해졌습니다." },
                    { text: "야유를 환호로 바꿔라.", result: { rating: 2, morale: -1 }, desc: "독기가 올라 열심히 뛰지만 마음은 불안합니다." },
                    { text: "귀 막고 축구만 해.", result: { rating: 1, morale: 3 }, desc: "차분하게 자기 할 일은 수행하게 되었습니다." }
                ]
            },
            {
                id: 'CONSULT_3',
                situation: '"전술이 안 맞아요" (역할 불만)',
                options: [
                    { text: "네가 중심이야. 맞춰줄게.", result: { rating: 3, morale: -3 }, desc: "개인 기량은 뽐내지만 팀 전술에서 겉돌게 되었습니다." },
                    { text: "팀보다 위대한 선수는 없다.", result: { morale: 7, rating: -1 }, desc: "이타적인 플레이를 하지만 과감함이 사라졌습니다." },
                    { text: "비서랑 전술판 다시 봐.", result: { rating: 1, morale: 1 }, desc: "전술 이해도가 소폭 상승했습니다." }
                ]
            },
            {
                id: 'CONSULT_4',
                situation: '"몸싸움이 겁나요" (피지컬 열세)',
                options: [
                    { text: "넌 탱크야! 밀어붙여!", result: { rating: 3, morale: -1 }, desc: "투지 넘치게 뛰지만 다소 투박해졌습니다." },
                    { text: "영리하게 피해 다녀.", result: { rating: 2, morale: -1 }, desc: "충돌은 피하고 개인기로 승부합니다." },
                    { text: "근육은 폼이 아니야.", result: { rating: 1, morale: 1 }, desc: "기초 체력을 바탕으로 탄탄해졌습니다." }
                ]
            },
            {
                id: 'CONSULT_5',
                situation: '"실수할까 봐 불안해요" (결정력 저하)',
                options: [
                    { text: "실수해도 괜찮아, 쏴!", result: { rating: 2, morale: -1 }, desc: "난사하지만 득점 확률이 올라갔습니다." },
                    { text: "패스 위주로 안전하게 가.", result: { rating: 3, morale: -2 }, desc: "안정적이지만 공격적인 모습은 줄었습니다." },
                    { text: "자신 없으면 벤치 갈래?", result: { morale: 5, rating: 1 }, desc: "퇴출 공포에 눈에 불을 켜고 뛰게 되었습니다." }
                ]
            }
        ];

        this.lockerRoomEvents = [
            // A. 서포터즈 & 관중석 (팀 전체에 주로 영향)
            { id: 1, text: "물병 투척 사건: 지난 경기 판정에 분노한 서포터가 물병을 던졌습니다.", effect: { morale: 2, rating: 0 }, desc: "선수들이 분노로 똘똘 뭉쳤습니다." },
            { id: 2, text: "금손 피켓: 관중석에 선수를 찬양하는 화려한 피켓이 등장했습니다.", target: 'random', effect: { morale: 5, rating: 0 }, desc: "선수의 사기가 올랐습니다." },
            { id: 3, text: "응원가 떼창: 서포터즈가 전용 응원가를 만들었습니다.", target: 'random', effect: { morale: 3, rating: 1 }, desc: "선수가 힘을 냅니다." },
            { id: 4, text: "서포터즈 난투극: 우리 팬들과 상대 팬들이 다퉜습니다.", effect: { morale: -2, rating: 0 }, desc: "팀 분위기가 어수선합니다." },
            { id: 5, text: "훈련장 간식차: 팬클럽에서 간식차를 보냈습니다.", effect: { morale: 3, rating: 1 }, desc: "선수들이 에너지를 회복했습니다." },

            // B. 락커룸 시트콤 (선수 개인)
            { id: 11, text: "얼굴 낙서: 낮잠 자던 선수의 얼굴에 누군가 고양이 수염을 그렸습니다.", target: 'random', effect: { morale: 3, rating: 0 }, desc: "팀 분위기가 화기애애합니다." },
            { id: 14, text: "락커룸 댄스 배틀: 훈련 전 댄스 배틀이 열렸습니다.", effect: { morale: 5, rating: 0 }, desc: "팀워크가 상승했습니다." },
            { id: 15, text: "신발 끈 매듭: 누군가 축구화 끈을 묶어놨습니다.", effect: { morale: 2, rating: 1 }, desc: "가벼운 장난에 팀이 웃었습니다." },

            // C. 비서의 밀착 보고
            { id: 26, text: "얼리 버드: 오늘도 새벽에 출근해서 잔디에 물을 주었습니다.", target: 'random', effect: { morale: 0, rating: 1 }, desc: "성실함이 기량에 도움이 될 것입니다." },
            { id: 29, text: "지옥의 셔틀런: 혼자 운동장을 50바퀴 돌았습니다.", target: 'random', effect: { morale: -3, rating: 2 }, desc: "실력은 오르겠지만 체력이 조금 걱정됩니다." },
            { id: 33, text: "분위기 메이커: 오늘 훈련 분위기를 살렸습니다.", target: 'random', effect: { morale: 5, rating: 0 }, desc: "진짜 없으면 안 될 선수입니다." },
            { id: 38, text: "남아서 킥 연습: 비 오는데 남아서 프리킥 연습을 했습니다.", target: 'random', effect: { morale: 0, rating: 2 }, desc: "기술이 조금 상승했습니다." }
        ];
    }

    // 주급 인상 요구 생성 (contractSystem의 억/주 단위 통일)
    triggerWageDemand() {
        if (!gameData.selectedTeam) return null;

        const teamPlayers = teams[gameData.selectedTeam];
        if (!teamPlayers || teamPlayers.length === 0) return null;

        // 선발급 선수(rating 상위권) 중에서 랜덤 선택
        const sortedPlayers = [...teamPlayers].sort((a, b) => b.rating - a.rating);
        const topPlayers = sortedPlayers.slice(0, 6);
        const randomPlayer = topPlayers[Math.floor(Math.random() * topPlayers.length)];

        const currentWage = (typeof calculatePlayerWage === 'function')
            ? calculatePlayerWage(randomPlayer)
            : parseFloat((randomPlayer.weeklyWage || Math.max(0.3, Math.pow((randomPlayer.rating || 70) / 70, 3.8) * 0.7)).toFixed(2));
        const demandedWage = parseFloat(Math.max(currentWage + 0.05, currentWage * 1.25).toFixed(2));
        const wageDiff = parseFloat((demandedWage - currentWage).toFixed(2));

        return {
            type: 'wage_demand',
            player: randomPlayer,
            currentWage: currentWage,
            demandedWage: demandedWage,
            wageDiff: wageDiff,
            title: `[주급 인상 요구] ${randomPlayer.name} 면담 요청`,
            content: `감독님, ${randomPlayer.name} 선수가 제게 조용히 찾아와서 주급 인상을 요구하네요.\n\n현재 주급(${currentWage}억원/주)이 활약에 비해 적다면서 ${demandedWage}억원/주(+${wageDiff}억/주)로 인상해 달라고 합니다.\n거절하시면 팀 분위기가 흔들릴 수 있는데 어떻게 할까요?`
        };
    }

    // 상담/라커룸/주급요구 랜덤 이벤트 생성
    triggerRandomEvent() {
        const rand = Math.random();

        if (rand < 0.15) {
            const wageEvent = this.triggerWageDemand();
            if (wageEvent) return wageEvent;
        }

        // 나머지 확률로 상담 이벤트 / 라커룸 이벤트 발생
        if (rand < 0.58) {
            // 상담 이벤트
            if (!gameData.selectedTeam) return null;
            const teamPlayers = teams[gameData.selectedTeam];
            const randomPlayer = teamPlayers[Math.floor(Math.random() * teamPlayers.length)];
            const scenario = this.consultingScenarios[Math.floor(Math.random() * this.consultingScenarios.length)];

            return {
                type: 'consulting',
                player: randomPlayer,
                scenario: scenario,
                title: `[면담 예약] ${randomPlayer.name} 선수의 고민`,
                content: `감독님, ${randomPlayer.name} 선수가 요즘 표정이 안 좋아서 물어봤더니 이렇게 말하네요.\n\n${scenario.situation}\n\n감독실로 불렀는데, 뭐라고 대답해주실 건가요?`
            };
        } else {
            // 라커룸 (자동 통보) 이벤트
            const event = this.lockerRoomEvents[Math.floor(Math.random() * this.lockerRoomEvents.length)];
            let targetPlayer = null;

            if (event.target === 'random' && gameData.selectedTeam) {
                const teamPlayers = teams[gameData.selectedTeam];
                targetPlayer = teamPlayers[Math.floor(Math.random() * teamPlayers.length)];
            }

            return {
                type: 'locker_room',
                event: event,
                player: targetPlayer,
                title: `[팀 소식] ${targetPlayer ? targetPlayer.name + '관련 소식' : '라커룸 소식'}`,
                content: `감독님, ${targetPlayer ? targetPlayer.name + '선수가 ' : ''}${event.text}`
            };
        }
    }
    
    // 아이콘 노드 생성 헬퍼 (icons.js 연동)
    _makeIcon(name, sizeClass = 'sm') {
        if (typeof window.createIcon === 'function') {
            return window.createIcon(name, sizeClass);
        }
        return null;
    }

    // 수치 변동 칩 생성 헬퍼
    _makeStatChip(label, tone = 'neutral') {
        const chip = document.createElement('span');
        chip.className = `event-stat-chip is-${tone}`;
        chip.textContent = label;
        return chip;
    }

    // 선택지 카드 버튼 생성 헬퍼
    _makeChoiceCard({ indexLabel, title, desc, chips = [], variant = 'default', onClick }) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `event-choice-card${variant !== 'default' ? ` is-${variant}` : ''}`;

        const badge = document.createElement('span');
        badge.className = 'event-choice-index';
        badge.textContent = indexLabel;

        const main = document.createElement('span');
        main.className = 'event-choice-main';

        const titleEl = document.createElement('span');
        titleEl.className = 'event-choice-title';
        titleEl.textContent = title;
        main.appendChild(titleEl);

        if (desc) {
            const descEl = document.createElement('span');
            descEl.className = 'event-choice-desc';
            descEl.textContent = desc;
            main.appendChild(descEl);
        }

        if (chips.length > 0) {
            const chipRow = document.createElement('span');
            chipRow.className = 'event-chip-row';
            chips.forEach((c) => chipRow.appendChild(this._makeStatChip(c.label, c.tone)));
            main.appendChild(chipRow);
        }

        const arrow = document.createElement('span');
        arrow.className = 'event-choice-arrow';
        const chev = this._makeIcon('chevron_right', 'sm');
        if (chev) arrow.appendChild(chev);
        else arrow.textContent = '›';

        btn.append(badge, main, arrow);
        btn.addEventListener('click', onClick);
        return btn;
    }

    // 선수 메타 배지 채우기
    _renderPlayerMeta(container, player, extraLabel = '') {
        container.replaceChildren();
        if (!player) {
            if (extraLabel) {
                const span = document.createElement('span');
                span.className = 'event-meta-text';
                span.textContent = extraLabel;
                container.appendChild(span);
            }
            return;
        }

        if (player.position) {
            const posBadge = document.createElement('span');
            posBadge.className = 'event-pos-badge';
            posBadge.textContent = player.position;
            container.appendChild(posBadge);
        }
        if (typeof player.rating === 'number') {
            const ovrBadge = document.createElement('span');
            ovrBadge.className = 'event-ovr-badge';
            ovrBadge.textContent = `OVR ${player.rating}`;
            container.appendChild(ovrBadge);
        }
        if (player.age) {
            const ageText = document.createElement('span');
            ageText.className = 'event-meta-text';
            ageText.textContent = `${player.age}세`;
            container.appendChild(ageText);
        }
        if (extraLabel) {
            const sep = document.createElement('span');
            sep.className = 'event-meta-dot';
            sep.textContent = '·';
            const tag = document.createElement('span');
            tag.className = 'event-meta-text';
            tag.textContent = extraLabel;
            container.append(sep, tag);
        }
    }

    // 모달을 표시하는 기능
    showEventModal(eventData, callback) {
        if (!eventData) {
            if (callback) callback();
            return;
        }

        const modal = document.getElementById('randomEventModal');
        if (!modal) {
            if (callback) callback();
            return;
        }

        const card = document.getElementById('eventModalCard');
        const categoryBadge = document.getElementById('eventCategoryBadge');
        const topbarMeta = document.getElementById('eventTopbarMeta');
        const playerImg = document.getElementById('eventPlayerImg');
        const emblemIcon = document.getElementById('eventEmblemIcon');
        const titleEl = document.getElementById('eventTitle');
        const subjectMetaEl = document.getElementById('eventSubjectMeta');
        const quoteBox = document.getElementById('eventQuoteBox');
        const contentEl = document.getElementById('eventContent');
        const extraPanel = document.getElementById('eventExtraPanel');
        const optionsContainer = document.getElementById('eventOptionsContainer');

        // 초기화
        if (quoteBox) {
            quoteBox.style.display = 'none';
            quoteBox.replaceChildren();
        }
        if (extraPanel) {
            extraPanel.style.display = 'none';
            extraPanel.replaceChildren();
        }
        if (contentEl) {
            contentEl.style.display = 'block';
            contentEl.textContent = '';
        }

        // 이벤트 유형별 테마 & 상단 배지
        let visualType = eventData.type || 'consulting';
        if (eventData.type === 'locker_room' && eventData.event && eventData.event.effect) {
            const eff = eventData.event.effect;
            if ((eff.morale || 0) < 0 && (eff.rating || 0) <= 0) {
                visualType = 'locker_negative';
            }
        }
        if (card) card.setAttribute('data-event-type', visualType);

        const badgeMetaMap = {
            consulting: { icon: 'chat', label: '1:1 면담', meta: 'PLAYER CONSULTATION' },
            wage_demand: { icon: 'coins', label: '주급 협상', meta: 'CONTRACT REQUEST' },
            locker_room: { icon: 'squad', label: '라커룸 리포트', meta: 'TEAM REPORT' },
            locker_negative: { icon: 'alert', label: '라커룸 이슈', meta: 'TEAM ALERT' }
        };
        const badgeCfg = badgeMetaMap[visualType] || badgeMetaMap.consulting;

        if (categoryBadge) {
            categoryBadge.replaceChildren();
            const ic = this._makeIcon(badgeCfg.icon, 'xs');
            if (ic) categoryBadge.appendChild(ic);
            const txt = document.createElement('span');
            txt.textContent = badgeCfg.label;
            categoryBadge.appendChild(txt);
        }
        if (topbarMeta) topbarMeta.textContent = badgeCfg.meta;

        // 아바타 / 엠블럼 처리
        if (eventData.player) {
            if (playerImg) {
                setPlayerPhoto(playerImg, eventData.player);
                playerImg.style.display = 'block';
            }
            if (emblemIcon) emblemIcon.style.display = 'none';
        } else {
            if (playerImg) playerImg.style.display = 'none';
            if (emblemIcon) {
                emblemIcon.replaceChildren();
                const ic = this._makeIcon(visualType === 'locker_negative' ? 'alert' : 'squad', 'md');
                if (ic) emblemIcon.appendChild(ic);
                emblemIcon.style.display = 'flex';
            }
        }

        // 유형별 본문 및 선택지 구성
        if (optionsContainer) optionsContainer.replaceChildren();

        if (eventData.type === 'consulting') {
            const player = eventData.player;
            const scenario = eventData.scenario;

            // '"발끝이 무거워요" (자신감 하락)' 파싱
            const match = scenario.situation.match(/^"([^"]+)"\s*(?:\(([^)]+)\))?/);
            const quoteText = match ? match[1] : scenario.situation;
            const moodTag = match && match[2] ? match[2] : '면담 요청';

            if (titleEl) titleEl.textContent = player ? player.name : '선수 면담';
            if (subjectMetaEl) this._renderPlayerMeta(subjectMetaEl, player, moodTag);

            if (quoteBox) {
                const quoteMark = document.createElement('span');
                quoteMark.className = 'event-quote-mark';
                quoteMark.textContent = '“';
                const quoteSpan = document.createElement('span');
                quoteSpan.className = 'event-quote-text';
                quoteSpan.textContent = quoteText;
                quoteBox.append(quoteMark, quoteSpan);
                quoteBox.style.display = 'flex';
            }

            if (contentEl) {
                contentEl.textContent = `비서 보고: ${player ? player.name + ' 선수가' : '선수가'} 요즘 표정이 어두워 감독실로 불렀습니다. 어떻게 답변하시겠습니까?`;
            }

            if (optionsContainer) {
                const promptLabel = document.createElement('div');
                promptLabel.className = 'event-options-label';
                promptLabel.textContent = '감독의 답변 선택';
                optionsContainer.appendChild(promptLabel);

                scenario.options.forEach((opt, idx) => {
                    const chips = [];
                    if (opt.result.morale !== 0) {
                        const m = opt.result.morale;
                        chips.push({ label: `팀 사기 ${m > 0 ? '+' : ''}${m}`, tone: m > 0 ? 'pos' : 'neg' });
                    }
                    if (opt.result.rating !== 0) {
                        const r = opt.result.rating;
                        chips.push({ label: `능력치 ${r > 0 ? '+' : ''}${r}`, tone: r > 0 ? 'pos' : 'neg' });
                    }
                    if (chips.length === 0) {
                        chips.push({ label: '변동 없음', tone: 'neutral' });
                    }

                    const cardBtn = this._makeChoiceCard({
                        indexLabel: String(idx + 1),
                        title: `"${opt.text}"`,
                        desc: opt.desc,
                        chips,
                        onClick: () => window.eventManager.handleEventChoice(idx)
                    });
                    optionsContainer.appendChild(cardBtn);
                });
            }
        } else if (eventData.type === 'wage_demand') {
            const player = eventData.player;
            if (titleEl) titleEl.textContent = player ? player.name : '주급 인상 요구';
            if (subjectMetaEl) this._renderPlayerMeta(subjectMetaEl, player, '주급 인상 요청');

            if (contentEl) {
                contentEl.textContent = `${player ? player.name + ' 선수가' : '선수가'} 최근 활약에 걸맞은 대우를 원하며 주급 인상을 요청했습니다. 거절 시 라커룸 분위기가 흔들릴 수 있습니다.`;
            }

            // 주급 비교 카드 & 예산 여유 체크
            const currentTotal = (typeof calculateTotalWages === 'function')
                ? calculateTotalWages()
                : ((typeof gameData !== 'undefined' && gameData.totalWeeklyWage) || 0);
            const wageBudget = (typeof gameData !== 'undefined' && gameData.wageBudget) ? gameData.wageBudget : 0;
            const projectedTotal = parseFloat((currentTotal + (eventData.wageDiff || 0)).toFixed(2));
            const overBudget = wageBudget > 0 && projectedTotal > wageBudget;

            if (extraPanel) {
                const compareWrap = document.createElement('div');
                compareWrap.className = 'event-wage-compare';

                const curBox = document.createElement('div');
                curBox.className = 'event-wage-col';
                const curLbl = document.createElement('span');
                curLbl.className = 'event-wage-label';
                curLbl.textContent = '현재 주급';
                const curVal = document.createElement('strong');
                curVal.className = 'event-wage-value';
                curVal.textContent = `${eventData.currentWage}억`;
                curBox.append(curLbl, curVal);

                const midBox = document.createElement('div');
                midBox.className = 'event-wage-arrow';
                const diffPill = document.createElement('span');
                diffPill.className = 'event-wage-diff';
                diffPill.textContent = `+${eventData.wageDiff}억/주`;
                const arrowEl = document.createElement('span');
                arrowEl.className = 'event-wage-arrow-glyph';
                const arrIcon = this._makeIcon('arrow_right', 'sm');
                if (arrIcon) arrowEl.appendChild(arrIcon);
                else arrowEl.textContent = '→';
                midBox.append(diffPill, arrowEl);

                const reqBox = document.createElement('div');
                reqBox.className = 'event-wage-col is-highlight';
                const reqLbl = document.createElement('span');
                reqLbl.className = 'event-wage-label';
                reqLbl.textContent = '요구 주급';
                const reqVal = document.createElement('strong');
                reqVal.className = 'event-wage-value';
                reqVal.textContent = `${eventData.demandedWage}억`;
                reqBox.append(reqLbl, reqVal);

                compareWrap.append(curBox, midBox, reqBox);
                extraPanel.appendChild(compareWrap);

                if (wageBudget > 0) {
                    const budgetBar = document.createElement('div');
                    budgetBar.className = `event-budget-note${overBudget ? ' is-over' : ''}`;
                    budgetBar.textContent = overBudget
                        ? `주급 예산 초과 (수락 시 ${projectedTotal}억 / 한도 ${wageBudget}억)`
                        : `수락 후 팀 주급: ${projectedTotal}억 / 한도 ${wageBudget}억`;
                    extraPanel.appendChild(budgetBar);
                }

                extraPanel.style.display = 'block';
            }

            if (optionsContainer) {
                const promptLabel = document.createElement('div');
                promptLabel.className = 'event-options-label';
                promptLabel.textContent = '구단 결정';
                optionsContainer.appendChild(promptLabel);

                const acceptChips = [
                    { label: `주급 +${eventData.wageDiff}억/주`, tone: 'warn' },
                    { label: '팀 사기 +3', tone: 'pos' }
                ];
                if (overBudget) acceptChips.push({ label: '예산 부족', tone: 'neg' });

                const acceptBtn = this._makeChoiceCard({
                    indexLabel: '수락',
                    title: `${eventData.demandedWage}억원/주로 인상`,
                    desc: '선수의 요구를 수용해 사기를 끌어올립니다.',
                    chips: acceptChips,
                    variant: 'accept',
                    onClick: () => window.eventManager.handleWageDemandChoice(true)
                });

                const rejectBtn = this._makeChoiceCard({
                    indexLabel: '거절',
                    title: `현재 주급(${eventData.currentWage}억원/주) 유지`,
                    desc: '주급 지출을 방어하지만 팀 분위기가 하락합니다.',
                    chips: [
                        { label: '주급 동결', tone: 'neutral' },
                        { label: '팀 사기 -4', tone: 'neg' }
                    ],
                    variant: 'reject',
                    onClick: () => window.eventManager.handleWageDemandChoice(false)
                });

                optionsContainer.append(acceptBtn, rejectBtn);
            }
        } else if (eventData.type === 'locker_room') {
            const ev = eventData.event;
            const player = eventData.player;

            // '제목: 본문' 형태 분리
            const colonIdx = ev.text.indexOf(':');
            const headline = colonIdx > -1 ? ev.text.slice(0, colonIdx).trim() : '라커룸 소식';
            const bodyText = colonIdx > -1 ? ev.text.slice(colonIdx + 1).trim() : ev.text;

            if (player) {
                if (titleEl) titleEl.textContent = player.name;
                if (subjectMetaEl) this._renderPlayerMeta(subjectMetaEl, player, headline);
                if (contentEl) contentEl.textContent = `${player.name} 선수와 관련해 소식이 전해졌습니다. ${bodyText}`;
            } else {
                if (titleEl) titleEl.textContent = headline;
                if (subjectMetaEl) this._renderPlayerMeta(subjectMetaEl, null, '선수단 전체 영향');
                if (contentEl) contentEl.textContent = bodyText;
            }

            if (extraPanel) {
                const impactCard = document.createElement('div');
                impactCard.className = `event-impact-card${visualType === 'locker_negative' ? ' is-neg' : ' is-pos'}`;

                const impactTop = document.createElement('div');
                impactTop.className = 'event-impact-label';
                impactTop.textContent = '발생 효과';

                const impactDesc = document.createElement('div');
                impactDesc.className = 'event-impact-desc';
                impactDesc.textContent = ev.desc;

                const chipRow = document.createElement('div');
                chipRow.className = 'event-chip-row';
                if (ev.effect.morale !== 0) {
                    const m = ev.effect.morale;
                    chipRow.appendChild(this._makeStatChip(`팀 사기 ${m > 0 ? '+' : ''}${m}`, m > 0 ? 'pos' : 'neg'));
                }
                if (ev.effect.rating !== 0) {
                    const r = ev.effect.rating;
                    chipRow.appendChild(this._makeStatChip(`${player ? player.name + ' ' : ''}능력치 ${r > 0 ? '+' : ''}${r}`, r > 0 ? 'pos' : 'neg'));
                }

                impactCard.append(impactTop, impactDesc, chipRow);
                extraPanel.appendChild(impactCard);
                extraPanel.style.display = 'block';
            }

            if (optionsContainer) {
                const confirmBtn = document.createElement('button');
                confirmBtn.type = 'button';
                confirmBtn.className = 'event-confirm-btn';
                confirmBtn.textContent = '확인하고 계속하기';
                confirmBtn.addEventListener('click', () => window.eventManager.closeEventModal());
                optionsContainer.appendChild(confirmBtn);
            }
        }

        modal.style.display = 'flex';
        this.currentEvent = eventData;
        this.onCloseCallback = callback;
    }

    handleWageDemandChoice(accepted) {
        if (!this.currentEvent || this.currentEvent.type !== 'wage_demand') return;
        const player = this.currentEvent.player;
        const demandedWage = this.currentEvent.demandedWage;
        const wageDiff = this.currentEvent.wageDiff || 0;

        if (accepted && player && typeof gameData !== 'undefined') {
            const currentTotal = (typeof calculateTotalWages === 'function') ? calculateTotalWages() : (gameData.totalWeeklyWage || 0);
            const wageBudget = gameData.wageBudget || 0;
            if (wageBudget > 0 && parseFloat((currentTotal + wageDiff).toFixed(2)) > wageBudget) {
                alert(`주급 예산이 부족합니다! (필요: ${parseFloat((currentTotal + wageDiff).toFixed(2))}억/주, 현재 한도: ${wageBudget}억/주)\n[재정] 탭에서 예산을 먼저 확보해 주세요.`);
                return;
            }
            player.weeklyWage = demandedWage;
            if (typeof calculateTotalWages === 'function') calculateTotalWages();
            if (typeof updateFinanceDisplay === 'function') updateFinanceDisplay();
            if (typeof displayTeamPlayers === 'function') displayTeamPlayers();
            if (window.GameState) window.GameState.adjustTeamMorale(3);
            else gameData.teamMorale = Math.max(0, Math.min(100, (gameData.teamMorale || 70) + 3));
        } else if (!accepted && typeof gameData !== 'undefined') {
            if (window.GameState) window.GameState.adjustTeamMorale(-4);
            else gameData.teamMorale = Math.max(0, Math.min(100, (gameData.teamMorale || 70) - 4));
        }

        this.closeEventModal();
    }

    handleEventChoice(optionIndex) {
        if (!this.currentEvent || this.currentEvent.type !== 'consulting') return;
        
        const option = this.currentEvent.scenario.options[optionIndex];
        const player = this.currentEvent.player;
        
        if (typeof gameData !== 'undefined') {
            if (!gameData.tempEventBuffs) gameData.tempEventBuffs = { morale: 0, players: [] };
            
            if (player) {
                const boost = option.result.rating;
                player.rating = Math.max(1, Math.min(99, player.rating + boost));
                gameData.tempEventBuffs.players.push({ name: player.name, boost: boost });
            }
            
            const moraleBoost = option.result.morale;
            if (window.GameState) {
                window.GameState.adjustTeamMorale(moraleBoost);
            } else {
                gameData.teamMorale = Math.max(0, Math.min(100, gameData.teamMorale + moraleBoost));
            }
            gameData.tempEventBuffs.morale += moraleBoost;
        }
        
        this.closeEventModal();
    }

    closeEventModal() {
        const modal = document.getElementById('randomEventModal');
        if (modal) modal.style.display = 'none';
        
        if (this.currentEvent && this.currentEvent.type === 'locker_room') {
            const effect = this.currentEvent.event.effect;
            
            if (typeof gameData !== 'undefined') {
                if (!gameData.tempEventBuffs) gameData.tempEventBuffs = { morale: 0, players: [] };
                
                if (this.currentEvent.player) {
                    const boost = effect.rating;
                    this.currentEvent.player.rating = Math.max(1, Math.min(99, this.currentEvent.player.rating + boost));
                    gameData.tempEventBuffs.players.push({ name: this.currentEvent.player.name, boost: boost });
                }
                
                const moraleBoost = effect.morale;
                if (window.GameState) {
                    window.GameState.adjustTeamMorale(moraleBoost);
                } else {
                    gameData.teamMorale = Math.max(0, Math.min(100, gameData.teamMorale + moraleBoost));
                }
                gameData.tempEventBuffs.morale += moraleBoost;
            }
        }

        // [추가] 사기나 능력치 변동 후 화면 갱신 (상단바 UI 업데이트)
        if (typeof updateDisplay === 'function') {
            updateDisplay();
        }

        if (this.onCloseCallback) {
            this.onCloseCallback();
            this.onCloseCallback = null;
        }
        this.currentEvent = null;
    }
}

window.eventManager = new EventManager();
