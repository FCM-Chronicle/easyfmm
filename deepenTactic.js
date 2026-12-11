// deepenTactic.js  —  v3.0  COMPLETE REWRITE! (Flow-Based Architecture)
// External API preserved 100% compatible with visualizer/match UI
// ─────────────────────────────────────────────────────────────────────────────
//   window.RealSoccerEngine   (class)
//   window.DeepTacticManager  (object, .init(), .renderUI())
//   BallState                 (const object)
//   SimBall / SimPlayer       (classes)
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

// =============================================================================
// [SECTION 0]  CONSTANTS & UTILITIES
// =============================================================================

const BallState = { LOOSE: 0, CONTROLLED: 1, IN_FLIGHT: 2, DEAD: 3 };

const ROLE_BEHAVIOR = {
    // Forwards
    AF: { runBehind: 1.0, linkup: 0.2, hugLine: 0.0, pressBias: 0.9, attackBias: 1.0, defenseBias: 0.1, cutInside: false, dropDeep: false, lateRun: false, overlap: false },
    CF: { runBehind: 0.7, linkup: 0.7, hugLine: 0.0, pressBias: 0.6, attackBias: 0.9, defenseBias: 0.2, cutInside: false, dropDeep: false, lateRun: false, overlap: false },
    P:  { runBehind: 1.0, linkup: 0.05, hugLine: 0.0, pressBias: 0.8, attackBias: 1.0, defenseBias: 0.0, cutInside: false, dropDeep: false, lateRun: false, overlap: false },
    F9: { runBehind: 0.25, linkup: 1.0, hugLine: 0.0, pressBias: 0.5, attackBias: 0.9, defenseBias: 0.3, cutInside: false, dropDeep: true, lateRun: false, overlap: false, throughBallBias: 1.0 },
    TM: { runBehind: 0.2, linkup: 1.0, hugLine: 0.0, pressBias: 0.4, attackBias: 0.85, defenseBias: 0.2, cutInside: false, dropDeep: true, postPlay: true, overlap: false },
    SS: { runBehind: 0.9, linkup: 0.4, hugLine: 0.1, pressBias: 0.7, attackBias: 1.0, defenseBias: 0.15, cutInside: true, dropDeep: false, lateRun: true, overlap: false },
    PF: { runBehind: 0.6, linkup: 0.6, hugLine: 0.0, pressBias: 1.0, attackBias: 0.9, defenseBias: 0.5, cutInside: false, dropDeep: false, lateRun: false, overlap: false },
    RD: { runBehind: 0.8, linkup: 0.4, hugLine: 0.0, pressBias: 0.7, attackBias: 0.95, defenseBias: 0.2, cutInside: true, dropDeep: false, lateRun: true, overlap: false },
    W:  { runBehind: 0.8, linkup: 0.1, hugLine: 1.0, pressBias: 0.5, attackBias: 0.9, defenseBias: 0.2, cutInside: false, dropDeep: false, crossBias: 1.0, overlap: false },
    IF: { runBehind: 0.85, linkup: 0.3, hugLine: 0.1, pressBias: 0.6, attackBias: 0.95, defenseBias: 0.2, cutInside: true, dropDeep: false, longShotBias: 0.8, overlap: false },
    IW: { runBehind: 0.75, linkup: 0.4, hugLine: 0.15, pressBias: 0.6, attackBias: 0.9, defenseBias: 0.3, cutInside: true, dropDeep: false, longShotBias: 0.8, overlap: false },
    WP: { runBehind: 0.4, linkup: 0.8, hugLine: 0.8, pressBias: 0.5, attackBias: 0.85, defenseBias: 0.3, cutInside: false, dropDeep: false, throughBallBias: 0.9, overlap: false },
    DLF: { runBehind: 0.3, linkup: 0.95, hugLine: 0.0, pressBias: 0.4, attackBias: 0.85, defenseBias: 0.3, cutInside: false, dropDeep: true, overlap: false },
    // Midfielders
    AP:  { runBehind: 0.6, linkup: 0.7, hugLine: 0.0, pressBias: 0.5, attackBias: 0.95, defenseBias: 0.15, cutInside: false, dropDeep: false, lateRun: true, longShotBias: 0.9, throughBallBias: 1.0 },
    AM:  { runBehind: 0.7, linkup: 0.6, hugLine: 0.0, pressBias: 0.5, attackBias: 0.95, defenseBias: 0.15, cutInside: false, dropDeep: false, lateRun: true, longShotBias: 0.85 },
    BBM: { runBehind: 0.85, linkup: 0.5, hugLine: 0.0, pressBias: 0.9, attackBias: 0.9, defenseBias: 0.7, cutInside: false, dropDeep: false, lateRun: true, boxToBox: true },
    MEZ: { runBehind: 0.8, linkup: 0.5, hugLine: 0.4, pressBias: 0.7, attackBias: 0.9, defenseBias: 0.4, cutInside: true, dropDeep: false, lateRun: true },
    CAR: { runBehind: 0.4, linkup: 0.7, hugLine: 0.3, pressBias: 0.8, attackBias: 0.8, defenseBias: 0.6, cutInside: false, dropDeep: false, lateRun: false },
    REG: { runBehind: 0.2, linkup: 0.85, hugLine: 0.0, pressBias: 0.5, attackBias: 0.75, defenseBias: 0.4, cutInside: false, dropDeep: false, switchPlay: true, throughBallBias: 1.0 },
    DLP: { runBehind: 0.1, linkup: 1.0, hugLine: 0.0, pressBias: 0.4, attackBias: 0.55, defenseBias: 0.45, cutInside: false, dropDeep: false, switchPlay: true, throughBallBias: 1.0 },
    BWM: { runBehind: 0.3, linkup: 0.5, hugLine: 0.0, pressBias: 1.0, attackBias: 0.4, defenseBias: 0.95, cutInside: false, dropDeep: false, lateRun: false },
    CM:  { runBehind: 0.4, linkup: 0.6, hugLine: 0.0, pressBias: 0.6, attackBias: 0.7, defenseBias: 0.5, cutInside: false, dropDeep: false, lateRun: false },
    LM:  { runBehind: 0.7, linkup: 0.3, hugLine: 1.0, pressBias: 0.5, attackBias: 0.8, defenseBias: 0.4, cutInside: false, dropDeep: false, crossBias: 0.9 },
    RM:  { runBehind: 0.7, linkup: 0.3, hugLine: 1.0, pressBias: 0.5, attackBias: 0.8, defenseBias: 0.4, cutInside: false, dropDeep: false, crossBias: 0.9 },
    WM:  { runBehind: 0.5, linkup: 0.4, hugLine: 0.9, pressBias: 0.5, attackBias: 0.8, defenseBias: 0.4, cutInside: false, dropDeep: false, crossBias: 0.8 },
    SV:  { runBehind: 0.6, linkup: 0.5, hugLine: 0.0, pressBias: 0.6, attackBias: 0.8, defenseBias: 0.8, cutInside: false, dropDeep: false, lateRun: true },
    ANC: { runBehind: 0.05, linkup: 0.8, hugLine: 0.0, pressBias: 0.7, attackBias: 0.25, defenseBias: 0.95, cutInside: false, dropDeep: false },
    DM:  { runBehind: 0.1, linkup: 0.8, hugLine: 0.0, pressBias: 0.7, attackBias: 0.35, defenseBias: 0.9, cutInside: false, dropDeep: false },
    CDM: { runBehind: 0.05, linkup: 0.85, hugLine: 0.0, pressBias: 0.8, attackBias: 0.3, defenseBias: 0.95, cutInside: false, dropDeep: false },
    EG:  { runBehind: 0.2, linkup: 0.8, hugLine: 0.0, pressBias: 0.4, attackBias: 0.75, defenseBias: 0.3, cutInside: false, dropDeep: false, throughBallBias: 1.0 },
    // Defenders
    CD:  { runBehind: 0.0, linkup: 0.2, hugLine: 0.0, pressBias: 0.5, attackBias: 0.05, defenseBias: 1.0, cutInside: false, dropDeep: false, overlap: false },
    BPD: { runBehind: 0.0, linkup: 0.5, hugLine: 0.0, pressBias: 0.4, attackBias: 0.2, defenseBias: 0.9, cutInside: false, dropDeep: false, switchPlay: true, throughBallBias: 0.8 },
    NCB: { runBehind: 0.0, linkup: 0.1, hugLine: 0.0, pressBias: 0.6, attackBias: 0.05, defenseBias: 0.95, cutInside: false, dropDeep: false, overlap: false },
    LIB: { runBehind: 0.2, linkup: 0.5, hugLine: 0.0, pressBias: 0.4, attackBias: 0.35, defenseBias: 0.85, cutInside: false, dropDeep: false, overlap: true },
    FB:  { runBehind: 0.4, linkup: 0.3, hugLine: 0.95, pressBias: 0.6, attackBias: 0.4, defenseBias: 0.85, cutInside: false, dropDeep: false, overlap: true },
    WB:  { runBehind: 0.7, linkup: 0.3, hugLine: 1.0, pressBias: 0.6, attackBias: 0.6, defenseBias: 0.7, cutInside: false, dropDeep: false, overlap: true, crossBias: 1.0 },
    CWB: { runBehind: 0.8, linkup: 0.2, hugLine: 1.0, pressBias: 0.6, attackBias: 0.75, defenseBias: 0.55, cutInside: false, dropDeep: false, overlap: true, crossBias: 1.0 },
    IWB: { runBehind: 0.6, linkup: 0.4, hugLine: 0.2, pressBias: 0.6, attackBias: 0.6, defenseBias: 0.7, cutInside: true, dropDeep: false, overlap: true, underlap: true },
    IFB: { runBehind: 0.15, linkup: 0.45, hugLine: 0.15, pressBias: 0.55, attackBias: 0.25, defenseBias: 0.92, cutInside: true, dropDeep: false, overlap: false },
    GK:  { runBehind: 0.0, linkup: 0.0, hugLine: 0.0, pressBias: 0.0, attackBias: 0.0, defenseBias: 1.0, cutInside: false, dropDeep: false, overlap: false },
    SK:  { runBehind: 0.0, linkup: 0.4, hugLine: 0.0, pressBias: 0.3, attackBias: 0.15, defenseBias: 1.0, cutInside: false, dropDeep: false, overlap: false, sweeperKeeper: true }
};

const POSITION_STAT_WEIGHTS = {
    FW: { speed: 1.3, shooting: 1.5, passing: 0.9, dribble: 1.35, defense: 0.4, decision: 1.1, physical: 1.0 },
    MF: { speed: 1.0, shooting: 0.92, passing: 1.4, dribble: 1.20, defense: 0.9, decision: 1.3, physical: 0.9 },
    DF: { speed: 1.0, shooting: 0.35, passing: 0.9, dribble: 0.65, defense: 1.6, decision: 1.0, physical: 1.2 },
    GK: { speed: 0.5, shooting: 0.1, passing: 0.7, dribble: 0.20, defense: 1.8, decision: 1.1, physical: 1.0 }
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function deriveStatsFromOverall(overall, position) {
    const w = POSITION_STAT_WEIGHTS[position] || POSITION_STAT_WEIGHTS.MF;
    const out = {};
    for (const [k, weight] of Object.entries(w)) {
        const noise = (Math.random() - 0.5) * 4;
        out[k] = Math.max(10, Math.min(99, overall * weight + noise));
    }
    out.tackle = out.defense;
    out.dribble = Math.max(10, Math.min(99, overall * (w.dribble || 1.0) + (Math.random() - 0.5) * 4));
    return out;
}

// =============================================================================
// =============================================================================
// [SECTION 0.5]  8대 코어 전술 시스템 & DEEP TACTICS MANAGER (FM 스타일 통합)
// =============================================================================

function getDefaultTacticSettings(tacticPreset = 'balanced') {
    const presets = {
        gegenpress:       { buildUp: 'short',  defensiveLine: 'high', pressIntensity: 'aggressive', offensiveTrans: 'counter', defensiveTrans: 'counterpress', passLength: 'mixed',  tempo: 'fast',     width: 'wide' },
        tikitaka:         { buildUp: 'short',  defensiveLine: 'high', pressIntensity: 'aggressive', offensiveTrans: 'hold',    defensiveTrans: 'counterpress', passLength: 'short',  tempo: 'standard', width: 'narrow' },
        verticalTikitaka: { buildUp: 'back3',  defensiveLine: 'high', pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'counterpress', passLength: 'short',  tempo: 'fast',     width: 'narrow' },
        possession:       { buildUp: 'short',  defensiveLine: 'mid',  pressIntensity: 'balanced',   offensiveTrans: 'hold',    defensiveTrans: 'regroup',      passLength: 'short',  tempo: 'slow',     width: 'standard' },
        wingPlay:         { buildUp: 'mixed',  defensiveLine: 'mid',  pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'mixed',  tempo: 'fast',     width: 'wide' },
        directCounter:    { buildUp: 'direct', defensiveLine: 'mid',  pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'standard' },
        lowBlockCounter:  { buildUp: 'direct', defensiveLine: 'low',  pressIntensity: 'cautious',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'narrow' },
        catenaccio:       { buildUp: 'direct', defensiveLine: 'low',  pressIntensity: 'cautious',   offensiveTrans: 'hold',    defensiveTrans: 'regroup',      passLength: 'mixed',  tempo: 'slow',     width: 'narrow' },
        routeOne:         { buildUp: 'direct', defensiveLine: 'low',  pressIntensity: 'cautious',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'wide' },
        totalFootball:    { buildUp: 'back3',  defensiveLine: 'high', pressIntensity: 'aggressive', offensiveTrans: 'counter', defensiveTrans: 'counterpress', passLength: 'mixed',  tempo: 'fast',     width: 'wide' },
        balanced:         { buildUp: 'short',  defensiveLine: 'mid',  pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'mixed',  tempo: 'standard', width: 'standard' },
        // 구형 키 하위 호환
        lavolpiana:       { buildUp: 'back3',  defensiveLine: 'high', pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'counterpress', passLength: 'short',  tempo: 'fast',     width: 'narrow' },
        twoLine:          { buildUp: 'direct', defensiveLine: 'mid',  pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'standard' },
        counter:          { buildUp: 'direct', defensiveLine: 'mid',  pressIntensity: 'balanced',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'standard' },
        parkBus:          { buildUp: 'direct', defensiveLine: 'low',  pressIntensity: 'cautious',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'narrow' },
        longBall:         { buildUp: 'direct', defensiveLine: 'low',  pressIntensity: 'cautious',   offensiveTrans: 'counter', defensiveTrans: 'regroup',      passLength: 'direct', tempo: 'fast',     width: 'wide' }
    };
    const out = Object.assign({}, presets[tacticPreset] || presets.balanced);
    if (out.buildUp === 'mixed') out.buildUp = 'short';
    return out;
}
if (typeof window !== 'undefined') window.getDefaultTacticSettings = getDefaultTacticSettings;

function getTeamTacticSettings(teamId, tacticPreset = 'balanced') {
    if (typeof gameData !== 'undefined' && gameData) {
        const isUserTeam = (teamId === 'home' && gameData.isHomeGame) || (teamId === 'away' && !gameData.isHomeGame);
        if (isUserTeam && gameData.tacticSettings && (!tacticPreset || tacticPreset === gameData.currentTactic)) {
            const def = getDefaultTacticSettings(gameData.currentTactic || tacticPreset);
            return Object.assign({}, def, gameData.tacticSettings);
        }
    }
    return getDefaultTacticSettings(tacticPreset);
}
if (typeof window !== 'undefined') window.getTeamTacticSettings = getTeamTacticSettings;

function migrateDeepTactics() {
    if (typeof gameData === 'undefined' || !gameData) return false;
    if (!gameData.tacticSettings) {
        const cur = gameData.currentTactic || 'balanced';
        gameData.tacticSettings = getDefaultTacticSettings(cur);
    }
    if (!gameData.deepTactics) {
        gameData.deepTactics = {
            attackFocus: 'mixed', passStyle: { shortRatio: 7, longRatio: 3 },
            pressIntensity: 'mid', defensiveLine: 'standard',
            passTempo: 'normal', passLength: 'mixed',
            attackStyle: 'mixed'
        };
    }
    const dt = gameData.deepTactics;
    const ts = gameData.tacticSettings;
    // 동기화
    if (ts.defensiveLine === 'high') dt.defensiveLine = 'high';
    else if (ts.defensiveLine === 'low') dt.defensiveLine = 'deep';
    else dt.defensiveLine = 'standard';

    if (ts.pressIntensity === 'aggressive') dt.pressIntensity = 'high';
    else if (ts.pressIntensity === 'cautious') dt.pressIntensity = 'low';
    else dt.pressIntensity = 'mid';

    if (ts.tempo === 'fast') dt.passTempo = 'fast';
    else if (ts.tempo === 'slow') dt.passTempo = 'slow';
    else dt.passTempo = 'normal';

    if (ts.passLength === 'direct') dt.passLength = 'long';
    else if (ts.passLength === 'short') dt.passLength = 'short';
    else dt.passLength = 'mixed';

    dt.attackStyle = (ts.offensiveTrans === 'counter') ? 'counter' : (ts.buildUp === 'direct' ? 'counter' : 'possession');
    return true;
}

const DeepTacticManager = {
    init() {
        migrateDeepTactics();
        this.renderUI();
    },
    renderUI() {
        // tactics.js의 신규 6대 전술 UI가 tacticsContent에 렌더링되므로 레거시 컨테이너는 숨김 처리
        let c = document.getElementById('deepTacticsContainer');
        if (c) c.style.display = 'none';
    }
};

// =============================================================================
// [SECTION 1]  SIMBALL / SIMPLAYER  (v3: lean + state for flow)
// =============================================================================

class SimBall {
    constructor() {
        this.x = 50; this.y = 50; this.z = 0;
        this.vz = 0;
        this.state = BallState.DEAD;
        this.owner = null;
        this.intendedReceiver = null;
        this.lastOwner = null;
        this.targetPos = { x: 50, y: 50 };
        this.velocity = { x: 0, y: 0 };
        this._flightOrigin = { x: 50, y: 50 };
        this._flightDir = { x: 1, y: 0 };
    }
}

class SimPlayer {
    constructor(data, teamId, role, lineStats, morale = 50, tacticMultiplier = 1.0) {
        this.rawPlayer = data;
        this.id = data.name;
        this.name = data.name;
        this.position = data.position;
        this.detailPosition = data._tacticalSlotPos || data.detailPosition || data.position;
        this.rating = data.rating || 70;
        this.teamId = teamId;
        this.role = role;
        this.attributes = data.attributes || null;
        this.traits = Array.isArray(data.traits) ? data.traits : [];
        this.preferredFoot = data.preferredFoot || 'Right';
        this.weakFoot = data.weakFoot !== undefined ? data.weakFoot : 3;
        this.skillMoves = data.skillMoves !== undefined ? data.skillMoves : 3;
        this.x = 0; this.y = 0;
        this.vx = 0; this.vy = 0;
        this.facing = teamId === 'home' ? 0 : Math.PI;
        this._holdTicks = 0;
        this._sprintLoad = 0;
        this.baseX = 0; this.baseY = 0;
        this.slotY = 0; // New: assigned vertical slot (for MF Y spread fix!)
        this.stamina = data.condition !== undefined ? data.condition : 100;
        this._stealCooldown = 0;
        this.burstTimer = 0;
        this.forceReturnTimer = 0;
        // v3 FLOW state for off-ball runs
        this._fwMode = 'shadow';  // shadow | burst | linkup
        this._fbMode = 'hold';    // hold | overlap | underlap
        this._timer = 0;         // general timer per player
        this._markTargetId = null;
        this._dribbleDistance = 0;
        this._kickoffTicks = 0;
        this.stats = this._buildStats(data, role, lineStats, morale, tacticMultiplier);
    }

    _buildStats(data, role, lineStats, morale, tacticMultiplier) {
        const moraleFactor = 1 + ((morale - 50) * 0.0005);
        let out = {};

        // 1. 선수의 실제 attributes 6대 스탯이 있는 경우 최우선 직결!
        if (data.attributes && typeof data.attributes === 'object') {
            const a = data.attributes;
            out.speed = Number(a.pace) || data.rating || 70;
            out.shooting = Number(a.shooting) || data.rating || 70;
            out.passing = Number(a.passing) || data.rating || 70;
            out.dribble = Number(a.dribbling) || data.rating || 70;
            if (data.position === 'GK') {
                // FC 데이터 포맷상 GK의 defending은 주력이므로 다이빙/핸들링/반응속도/위치선정 평균으로 선방 능력 계산
                const gkAvg = ((Number(a.pace) || data.rating || 70) +
                    (Number(a.shooting) || data.rating || 70) +
                    (Number(a.dribbling) || data.rating || 70) +
                    (Number(a.physical) || data.rating || 70)) / 4;
                out.defense = Math.round(Math.max(gkAvg, Number(data.rating) || 70));
            } else {
                out.defense = Number(a.defending) || data.rating || 70;
            }
            out.tackle = out.defense;
            out.physical = Number(a.physical) || data.rating || 70;
            out.decision = Math.round((out.passing * 0.35) + (out.defense * 0.35) + ((data.rating || 70) * 0.3));
        }
        // 2. 레거시 lineStats가 있는 경우 (하위 호환)
        else if (lineStats && lineStats.attack) {
            let line;
            if (data.position === 'FW') line = 'attack';
            else if (data.position === 'MF') line = 'midfield';
            else line = 'defense';
            const bs = lineStats[line].stats;
            const map = { passing: 'technique', shooting: 'attack', defense: 'defense', speed: 'speed', decision: 'mentality', physical: 'physical' };
            for (const [ss, ds] of Object.entries(map)) {
                const v = bs[ds] || data.rating || 70;
                out[ss] = (typeof TacticsManager !== 'undefined') ? TacticsManager.calculateFinalPower(v, role, ds) : v;
            }
            out.tackle = out.defense;
            out.dribble = ((out.passing * 0.65) + (out.speed * 0.35));
            if (data.position === 'FW') out.dribble *= 1.1;
        }
        // 3. 둘 다 없는 경우 폴백
        else {
            const overall = data.rating || 70;
            out = deriveStatsFromOverall(overall, data.position);
        }

        // 4. FM 롤(Role)에 따른 스탯 가중치 보정 (스트라이커 슈팅 99 상한 과집중 완화)
        if (typeof TacticsManager !== 'undefined' && role) {
            const rData = TacticsManager.getRoleData(role);
            if (rData) {
                if (rData.attack) out.shooting *= (1 + rData.attack * 0.14);
                if (rData.technique) {
                    out.passing *= (1 + rData.technique * 0.20);
                    out.dribble *= (1 + rData.technique * 0.18);
                }
                if (rData.mobility) out.speed *= (1 + rData.mobility * 0.20);
                if (rData.defense && data.position !== 'GK') {
                    out.defense *= (1 + rData.defense * 0.20);
                    out.tackle *= (1 + rData.defense * 0.20);
                }
                if (rData.physical) out.physical *= (1 + rData.physical * 0.20);
                if (rData.mentality) out.decision *= (1 + rData.mentality * 0.20);
            }
        }

        // 5. 특성(Traits)에 따른 고유 시너지 스탯 보너스
        const traits = Array.isArray(data.traits) ? data.traits : [];
        if (traits.some(t => t.includes('스피드스터') || t.includes('래피드'))) out.speed += 3;
        if (traits.some(t => t.includes('파워슛') || t.includes('예리한 감아차기'))) out.shooting += 3;
        if (traits.some(t => t.includes('패스 마스터') || t.includes('핑 패스') || t.includes('긴 패스'))) out.passing += 3;
        if (traits.some(t => t.includes('테크니션') || t.includes('퍼스트 터치'))) out.dribble += 3;
        if (traits.some(t => t.includes('견제') || t.includes('예측') || t.includes('가로막기'))) out.defense += 3;
        if (traits.some(t => t.includes('공중의 성벽') || t.includes('강력한 어깨') || t.includes('행동대장'))) out.physical += 3;

        for (const k of Object.keys(out)) {
            out[k] = Math.max(15, Math.min(99, out[k] * moraleFactor * tacticMultiplier));
        }
        return out;
    }
}

// =============================================================================
// [SECTION 2]  REAL SOCCER ENGINE V3 — FLOW BASED ARCHITECTURE
// =============================================================================

class RealSoccerEngine {

    // ─────────────────────────────────────────────────────────────
    //  CONSTRUCTOR + TEAM INIT
    // ─────────────────────────────────────────────────────────────
    constructor(homeSquad, awaySquad, homeTactic = 'balanced', awayTactic = 'balanced') {
        this.players = [];
        this.ball = new SimBall();
        this.matchTime = 0;
        this.eventsQueue = [];
        this.pendingShot = null;
        this.pendingOffside = null; // [신규] 공식 오프사이드 판정 및 VAR 취소 연출용 객체

        this.celebrationTimer = 0;
        this.celebrationActor = null;
        this.celebrationTarget = null;
        this.celebrationType = null;
        this.lastScorerTeam = null;
        this.homeScore = 0;
        this.awayScore = 0;
        this.userStats = null;
        this.aiStats = null;

        this.teamTactics = { home: homeTactic, away: awayTactic };
        this.tacticSettings = {
            home: getTeamTacticSettings('home', homeTactic),
            away: getTeamTacticSettings('away', awayTactic)
        };
        const initMentality = (typeof gameData !== 'undefined' && gameData && gameData.tacticMentality) ? gameData.tacticMentality : 'balanced';
        const isUserHomeInit = (typeof gameData !== 'undefined' && gameData) ? Boolean(gameData.isHomeGame) : true;
        this.liveDirectives = {
            home: { mentality: isUserHomeInit ? initMentality : 'balanced', pressAll: false, counterPrepare: false, timeWasting: false },
            away: { mentality: !isUserHomeInit ? initMentality : 'balanced', pressAll: false, counterPrepare: false, timeWasting: false }
        };
        this._counterpressTicks = { home: 0, away: 0 };

        // Exit animation (post-match compatibility)
        this.exitAnimActive = false;
        this.exitAnimTicks = 0;
        this.exitAnimDone = false;
        this.exitWinner = null;
        this.postMatchRecoveryApplied = false;

        //  V3 FLOW STATE (possession + phase + memories)
        this._possession = { teamId: null, duration: 0 };
        this._phase = { home: 'building', away: 'building' }; // building | progressing | finalThird | counter
        this._phaseTimer = { home: 0, away: 0 };
        this._attackProgressX = { home: 0, away: 0 }; // track how far we pushed, detect stuck
        this._attackMemories = { home: new Array(8).fill(null), away: new Array(8).fill(null) };
        this._attackMemIdx = { home: 0, away: 0 };
        this._fwBurstCooldown = { home: 0, away: 0 };
        this._fwLinkupCooldown = { home: 0, away: 0 };
        this._postKickoffDefRealignTicks = 12;

        this.teamStrength = { home: 70, away: 70 };
        this.teamStrength.home = this.calcTeamStrength(homeSquad);
        this.teamStrength.away = this.calcTeamStrength(awaySquad);

        // [신규] 월드엔진 고도화 필드
        this.matchContext = null;
        this.awayHostility = 0.04;
        this.aiTacticState = 'initial';
        this.panicTimer = { home: 0, away: 0 };
        this.momentumBoost = { home: 0, away: 0 };
        this.setPiece = null;
        this._firstHalfKickoffTeam = 'home';
        this.halftimeTalk = { home: null, away: null };
        this.halftimeEffect = { home: null, away: null };

        this.initTeam(homeSquad, 'home', homeTactic);
        this.initTeam(awaySquad, 'away', awayTactic);
        this._assignVerticalSlots();
        this.resetPositions('home');
    }

    getHalftimeSituation(teamId, matchData = null) {
        const isHome = teamId === 'home';
        const myScore = isHome ? (this.homeScore || 0) : (this.awayScore || 0);
        const oppScore = isHome ? (this.awayScore || 0) : (this.homeScore || 0);
        const diff = myScore - oppScore;

        const ls = (matchData && matchData.liveStats) ? matchData.liveStats : null;
        const myPoss = ls && ls.possessionPct ? (isHome ? ls.possessionPct.home : ls.possessionPct.away) : 50;
        const oppPoss = ls && ls.possessionPct ? (isHome ? ls.possessionPct.away : ls.possessionPct.home) : 50;
        const myOnTarget = ls && ls.shotsOnTarget ? (isHome ? ls.shotsOnTarget.home : ls.shotsOnTarget.away) : 0;
        const oppOnTarget = ls && ls.shotsOnTarget ? (isHome ? ls.shotsOnTarget.away : ls.shotsOnTarget.home) : 0;
        const possDiff = myPoss - oppPoss;
        const shotsDiff = myOnTarget - oppOnTarget;

        let situationKey = 'drawEven';
        let situationLabel = '팽팽한 균형';
        if (diff >= 2) {
            situationKey = 'bigLead';
            situationLabel = `${diff}골 차 여유 있는 리드`;
        } else if (diff === 1) {
            situationKey = 'narrowLead';
            situationLabel = '1골 차 근소한 리드';
        } else if (diff === -1) {
            situationKey = 'narrowTrail';
            situationLabel = '1골 차 열세';
        } else if (diff <= -2) {
            situationKey = 'bigTrail';
            situationLabel = `${Math.abs(diff)}골 차 열세`;
        } else if (shotsDiff >= 2 || possDiff >= 8) {
            situationKey = 'drawDominant';
            situationLabel = '동점 · 경기 주도';
        } else if (shotsDiff <= -2 || possDiff <= -8) {
            situationKey = 'drawUnderdog';
            situationLabel = '동점 · 열세 흐름';
        }

        return { situationKey, situationLabel, diff, possDiff, shotsDiff };
    }

    getHalftimeTalkOptions(teamId, matchData = null) {
        const sit = this.getHalftimeSituation(teamId, matchData);
        const k = sit.situationKey;

        const matrix = {
            positive: {
                bigLead: {
                    speech: '전반전 완벽했다. 이 분위기 그대로 즐기면서 마무리하자.',
                    effectSummary: '방심 위험: 패스·드리블 +2%, 팀 사기 +2 / 판단력·수비 -4%',
                    statMults: { passing: 1.02, dribble: 1.02, decision: 0.96, defense: 0.96, tackle: 0.96 },
                    staminaDelta: 0, momentumBoost: 0, moraleDelta: 2
                },
                narrowLead: {
                    speech: '좋은 흐름이다. 자신감을 갖고 후반전에도 계속 압도하자.',
                    effectSummary: '흐름 유지: 드리블·슈팅·패스 +3%, 팀 사기 +2',
                    statMults: { dribble: 1.03, shooting: 1.03, passing: 1.03 },
                    staminaDelta: 0, momentumBoost: 2, moraleDelta: 2
                },
                drawDominant: {
                    speech: '경기 내용은 우리가 앞서고 있다. 침착하게 두드리면 골은 따라온다.',
                    effectSummary: '공격 탄력: 드리블·슈팅·패스 +4%, 팀 사기 +2',
                    statMults: { dribble: 1.04, shooting: 1.04, passing: 1.04 },
                    staminaDelta: 0, momentumBoost: 3, moraleDelta: 2
                },
                drawEven: {
                    speech: '잘 버티고 있다. 서로를 믿고 자신 있게 플레이하자.',
                    effectSummary: '안정감 상승: 패스·드리블 +3%, 체력 소모 -5%, 팀 사기 +1',
                    statMults: { passing: 1.03, dribble: 1.03 },
                    staminaDelta: -0.05, momentumBoost: 0, moraleDelta: 1
                },
                drawUnderdog: {
                    speech: '결과는 아직 동점이다. 부담 내려놓고 우리 플레이를 보여줘.',
                    effectSummary: '긴장 완화: 드리블·패스 +2%, 체력 소모 -6%, 팀 사기 +1',
                    statMults: { dribble: 1.02, passing: 1.02 },
                    staminaDelta: -0.06, momentumBoost: 0, moraleDelta: 1
                },
                narrowTrail: {
                    speech: '충분히 따라갈 수 있다. 고개 숙이지 말고 끝까지 해보자.',
                    effectSummary: '자신감 회복: 드리블·패스 +3%, 팀 사기 +1',
                    statMults: { dribble: 1.03, passing: 1.03 },
                    staminaDelta: 0, momentumBoost: 2, moraleDelta: 1
                },
                bigTrail: {
                    speech: '아직 끝나지 않았다. 편하게 마음먹고 한 골씩 쫓아가자.',
                    effectSummary: '절박함 부족: 패스 +1%, 팀 사기 +1 / 수비·판단력 -3%',
                    statMults: { passing: 1.01, defense: 0.97, tackle: 0.97, decision: 0.97 },
                    staminaDelta: 0, momentumBoost: 0, moraleDelta: 1
                }
            },
            neutral: {
                bigLead: {
                    speech: '아직 45분 남았다. 방심하지 말고 수비 간격과 전술 규율만 유지해.',
                    effectSummary: '방심 차단: 수비·판단력 +4%, 체력 소모 -8%',
                    statMults: { defense: 1.04, tackle: 1.04, decision: 1.04 },
                    staminaDelta: -0.08, momentumBoost: 0, moraleDelta: 0
                },
                narrowLead: {
                    speech: '한 골 차이는 안전하지 않다. 후반전에도 집중력을 흐트러뜨리지 마.',
                    effectSummary: '집중력 유지: 수비·패스·판단력 +3%, 체력 소모 -7%',
                    statMults: { defense: 1.03, tackle: 1.03, passing: 1.03, decision: 1.03 },
                    staminaDelta: -0.07, momentumBoost: 0, moraleDelta: 0
                },
                drawDominant: {
                    speech: '전반전 흐름을 정리하자. 패스 선택과 간격만 더 정교하게 가져가면 된다.',
                    effectSummary: '전술 정교화: 패스·판단력 +4%, 체력 소모 -6%',
                    statMults: { passing: 1.04, decision: 1.04 },
                    staminaDelta: -0.06, momentumBoost: 0, moraleDelta: 0
                },
                drawEven: {
                    speech: '전반전 흐름을 정리하자. 패스 선택과 포지션 간격 유지에 집중해.',
                    effectSummary: '안정 운영: 패스·판단력 +4%, 체력 소모 -6%',
                    statMults: { passing: 1.04, decision: 1.04 },
                    staminaDelta: -0.06, momentumBoost: 0, moraleDelta: 0
                },
                drawUnderdog: {
                    speech: '상대 압박에 흔들리지 마. 라인을 재정비하고 실수를 줄이는 데 집중하자.',
                    effectSummary: '조직 재정비: 수비·판단력 +4%, 체력 소모 -7%',
                    statMults: { defense: 1.04, tackle: 1.04, decision: 1.04 },
                    staminaDelta: -0.07, momentumBoost: 0, moraleDelta: 0
                },
                narrowTrail: {
                    speech: '감정에 휩쓸리지 마라. 빌드업 간격을 맞추고 찬스를 침착하게 만들어.',
                    effectSummary: '냉정한 추격: 패스·판단력·슈팅 +3%, 체력 소모 -5%',
                    statMults: { passing: 1.03, decision: 1.03, shooting: 1.03 },
                    staminaDelta: -0.05, momentumBoost: 0, moraleDelta: 0
                },
                bigTrail: {
                    speech: '지금은 전술 원칙을 지킬 때다. 무리한 개인 플레이 대신 패스로 풀어가.',
                    effectSummary: '밸런스 수습: 패스·판단력·수비 +3%, 체력 소모 -5%',
                    statMults: { passing: 1.03, decision: 1.03, defense: 1.03, tackle: 1.03 },
                    staminaDelta: -0.05, momentumBoost: 0, moraleDelta: 0
                }
            },
            negative: {
                bigLead: {
                    speech: '이 정도 경기력으로 만족하나? 더 집중하지 않으면 바로 따라잡힌다.',
                    effectSummary: '과도한 질책 역효과: 패스·판단력·드리블 -5%, 체력 소모 +10%, 팀 사기 -4',
                    statMults: { passing: 0.95, decision: 0.95, dribble: 0.95 },
                    staminaDelta: 0.10, momentumBoost: 0, moraleDelta: -4
                },
                narrowLead: {
                    speech: '겨우 한 골 앞서 있다고 안주하지 마. 더 강하게 몰아붙여야 해.',
                    effectSummary: '압박 과부하: 스피드·피지컬 +2% / 패스·판단력 -3%, 팀 사기 -2',
                    statMults: { speed: 1.02, physical: 1.02, passing: 0.97, decision: 0.97 },
                    staminaDelta: 0.06, momentumBoost: 2, moraleDelta: -2
                },
                drawDominant: {
                    speech: '기회를 이만큼 만들고도 왜 아직 동점인가? 결정력이 형편없다.',
                    effectSummary: '선수단 위축 우려: 슈팅·피지컬 +2% / 패스·판단력 -3%, 팀 사기 -2',
                    statMults: { shooting: 1.02, physical: 1.02, passing: 0.97, decision: 0.97 },
                    staminaDelta: 0.05, momentumBoost: 2, moraleDelta: -2
                },
                drawEven: {
                    speech: '지금 수준으로는 승점을 못 가져온다. 몸싸움부터 더 거칠게 붙어.',
                    effectSummary: '투지 자극: 슈팅·스피드·피지컬 +3%, 초반 모멘텀 / 체력 소모 +8%, 팀 사기 -1',
                    statMults: { shooting: 1.03, speed: 1.03, physical: 1.03 },
                    staminaDelta: 0.08, momentumBoost: 4, moraleDelta: -1
                },
                drawUnderdog: {
                    speech: '완전히 밀리고 있다. 정신 바짝 차리고 초반부터 강하게 부딪혀!',
                    effectSummary: '흐름 반전 각성: 슈팅·스피드·피지컬·수비 +4%, 초반 모멘텀 / 체력 소모 +9%, 팀 사기 -1',
                    statMults: { shooting: 1.04, speed: 1.04, physical: 1.04, defense: 1.04, tackle: 1.04 },
                    staminaDelta: 0.09, momentumBoost: 6, moraleDelta: -1
                },
                narrowTrail: {
                    speech: '이대로 질 셈인가? 후반 시작하자마자 라인 올리고 사력을 다해 뛰어!',
                    effectSummary: '강력한 추격 의지: 초반 모멘텀 + 슈팅·스피드·피지컬 +5% / 체력 소모 +10%, 팀 사기 -1',
                    statMults: { shooting: 1.05, speed: 1.05, physical: 1.05 },
                    staminaDelta: 0.10, momentumBoost: 8, moraleDelta: -1
                },
                bigTrail: {
                    speech: '전반전은 최악이었다. 자존심이 있다면 후반 45분은 죽을 힘을 다해 뛰어라!',
                    effectSummary: '필사적 반격 각성: 초반 모멘텀 + 슈팅·스피드·피지컬·수비 +6% / 체력 소모 +12%, 팀 사기 -2',
                    statMults: { shooting: 1.06, speed: 1.06, physical: 1.06, defense: 1.06, tackle: 1.06 },
                    staminaDelta: 0.12, momentumBoost: 10, moraleDelta: -2
                }
            }
        };

        return [
            { id: 'positive', tone: '긍정적', situationLabel: sit.situationLabel, ...matrix.positive[k] },
            { id: 'neutral',  tone: '중립',   situationLabel: sit.situationLabel, ...matrix.neutral[k] },
            { id: 'negative', tone: '부정적', situationLabel: sit.situationLabel, ...matrix.negative[k] }
        ];
    }

    applyHalftimeTalk(teamId, talkType, matchData = null) {
        if (!this.halftimeTalk) this.halftimeTalk = { home: null, away: null };
        if (!this.halftimeEffect) this.halftimeEffect = { home: null, away: null };

        const legacyMap = { encourage: 'positive', tactical: 'neutral', fireup: 'negative' };
        const normalized = legacyMap[talkType] || talkType;
        this.halftimeTalk[teamId] = normalized;

        const options = this.getHalftimeTalkOptions(teamId, matchData);
        const chosen = options.find(o => o.id === normalized) || options[1];
        this.halftimeEffect[teamId] = chosen;

        if (chosen.momentumBoost > 0 && this.momentumBoost) {
            this.momentumBoost[teamId] = Math.max(this.momentumBoost[teamId] || 0, chosen.momentumBoost);
        }
        return chosen;
    }

    halfTimeReset() {
        this.setPiece = null;
        this.pendingShot = null;
        this.pendingOffside = null;
        this.celebrationTimer = 0;
        this.celebrationActor = null;
        this.celebrationTarget = null;
        this.celebrationType = null;
        const secondHalfKickoff = this._firstHalfKickoffTeam === 'home' ? 'away' : 'home';
        this.resetPositions(secondHalfKickoff);
    }

    setMatchContext(ctx) {
        this.matchContext = ctx;
        if (ctx && ctx.stadiumInfo) {
            const factor = (typeof MatchTuning !== 'undefined' && MatchTuning.awayHostilityFactor !== undefined)
                ? MatchTuning.awayHostilityFactor : 1.0;
            const att = ctx.stadiumInfo.attendance || 0;
            if (att >= 60000) this.awayHostility = 0.08 * factor;
            else if (att >= 40000) this.awayHostility = 0.06 * factor;
            else if (att >= 20000) this.awayHostility = 0.04 * factor;
            else this.awayHostility = 0.02 * factor;
        }
    }

    calcTeamStrength(squad) {
        if (!squad) return 70;
        const all = Array.isArray(squad)
            ? squad
            : [squad.gk, ...(squad.df || []), ...(squad.mf || []), ...(squad.fw || [])].filter(Boolean);
        if (!all.length) return 70;
        return all.reduce((s, p) => s + (p.rating || 70), 0) / all.length;
    }

    calcTacticAdvantage(myTactic, oppTactic) {
        // 전술 상성에 따른 스탯·전력 가감 제거 (실제 포지셔닝·패스·압박 인과관계로만 승부)
        return 0;
    }

    getMidfieldStrength(teamId) {
        const mfs = this.players.filter(p => p.teamId === teamId && p.position === 'MF');
        if (!mfs.length) return 70;
        const total = mfs.reduce((acc, p) => {
            const pass = this.getEffectiveStat(p, 'passing');
            const def = this.getEffectiveStat(p, 'defense');
            const phy = this.getEffectiveStat(p, 'physical');
            return acc + (pass * 0.4 + def * 0.3 + phy * 0.3);
        }, 0);
        return total / mfs.length;
    }

    getRoleBehavior(role) { return ROLE_BEHAVIOR[role] || ROLE_BEHAVIOR.CM; }

    getEffectiveStat(p, stat) {
        let v = p.stats[stat];
        if (v === undefined) {
            if (stat === 'dribble') v = (p.stats.passing || p.rating || 70) * 0.65 + (p.stats.speed || p.rating || 70) * 0.35;
            else if (stat === 'tackle') v = p.stats.defense || p.rating || 50;
            else v = 50;
        }
        let f = 1.0;
        // [체력 방전 곡선 완만화: 후반 급격한 스탯 붕괴 방지]
        if (p.stamina >= 70) f = 1.0;
        else if (p.stamina >= 55) f = 0.94;
        else if (p.stamina >= 40) f = 0.86;
        else if (p.stamina >= 25) f = 0.76;
        else f = 0.64; // 극단적 탈진

        // [원정 지옥 페널티] 관중 위압감에 따른 멘탈/패스/판단력 감소
        if (this.matchContext && p.teamId === 'away' && (stat === 'passing' || stat === 'decision')) {
            const pen = this.awayHostility || 0.04;
            f *= (1.0 - pen);
        }
        // [실점 후 반응 페이스]
        // 실점 팀을 무너뜨리는 패널티 대신, 짧은 시간 동안 판단과 패스
        // 선택을 적극적으로 만들어 추격전이 시작될 수 있게 한다.
        if (this.panicTimer && this.panicTimer[p.teamId] > 0 && (stat === 'defense' || stat === 'decision' || stat === 'passing')) {
            f *= stat === 'defense' ? 0.98 : 1.08;
        }
        // [하프타임 팀토크 보정 (경기 상황 연동)]
        const htEffect = this.halftimeEffect && this.halftimeEffect[p.teamId];
        if (htEffect && htEffect.statMults && this.matchTime >= 45) {
            const mult = htEffect.statMults[stat];
            if (typeof mult === 'number') {
                f *= mult;
            }
        }
        // [전술 숙련도(Familiarity) 보정] 20% = -7%, 50% = 0% 기준, 100% = +3% (전술 수행 전반 스탯에 적용)
        if (stat === 'passing' || stat === 'decision' || stat === 'shooting' || stat === 'dribble' || stat === 'defense' || stat === 'tackle') {
            let masteryPct = 60; // AI 구단 기본 전술 숙련도 기준치(60%)
            if (this.matchContext && typeof gameData !== 'undefined' && gameData) {
                const userSide = this.matchContext.isHomeGame ? 'home' : 'away';
                if (p.teamId === userSide) {
                    const curTac = this.getTeamTactic(p.teamId);
                    if (typeof window !== 'undefined' && typeof window.getTacticMasteryPct === 'function') {
                        masteryPct = window.getTacticMasteryPct(curTac);
                    } else if (gameData.tacticMastery && typeof gameData.tacticMastery[curTac] === 'number') {
                        masteryPct = clamp(gameData.tacticMastery[curTac], 0, 100);
                    } else {
                        masteryPct = 50;
                    }
                }
            }
            const fallbackFactor = masteryPct <= 50
                ? Math.max(0.90, 1.0 - ((50 - masteryPct) / 30) * 0.07)
                : 1.0 + ((masteryPct - 50) / 50) * 0.03;
            const factor = (typeof window !== 'undefined' && typeof window.getTacticMasteryEffect === 'function')
                ? window.getTacticMasteryEffect(masteryPct).stabilityFactor
                : fallbackFactor;
            f *= factor;
        }

        return v * f;
    }

    generateAIStats(squad, tactic = 'balanced') {
        const s = { attack: { stats: {} }, midfield: { stats: {} }, defense: { stats: {} } };
        const avg = a => a.length > 0 ? Math.round(a.reduce((x, y) => x + (y.rating || 70), 0) / a.length) : 70;
        let fwList = [], mfList = [], dfList = [], gkObj = null;

        if (squad && squad.squadLines) {
            const sl = squad.squadLines;
            gkObj = sl.GK && sl.GK[0];
            dfList = [...(sl.DF || [])];
            (sl.DM || []).forEach(p => {
                if (!p) return;
                const dp = ((p.detailPosition || p.position) || '').toUpperCase();
                if (['LWB', 'RWB', 'DF', 'CB', 'LB', 'RB'].includes(dp)) dfList.push(p);
                else mfList.push(p);
            });
            (sl.CM || []).forEach(p => { if (p) mfList.push(p); });
            (sl.AM || []).forEach(p => {
                if (!p) return;
                const dp = ((p.detailPosition || p.position) || '').toUpperCase();
                if (['LW', 'RW', 'ST', 'CF', 'FW'].includes(dp)) fwList.push(p);
                else { mfList.push(p); fwList.push(p); }
            });
            (sl.TOP || []).forEach(p => { if (p) fwList.push(p); });
        } else if (Array.isArray(squad)) {
            fwList = squad.filter(p => p && p.position === 'FW');
            mfList = squad.filter(p => p && p.position === 'MF');
            dfList = squad.filter(p => p && p.position === 'DF');
            gkObj = squad.find(p => p && p.position === 'GK');
        } else if (squad) {
            fwList = (squad.fw || []).filter(Boolean);
            mfList = (squad.mf || []).filter(Boolean);
            dfList = (squad.df || []).filter(Boolean);
            gkObj = squad.gk;
        }
        const fw = avg(fwList);
        const mf = avg(mfList);
        const df = avg([...dfList, gkObj].filter(Boolean));
        
        const dnaPriority = {
            tikitaka: ['technique', 'mentality', 'attack', 'speed', 'defense', 'physical'],
            possession: ['technique', 'mentality', 'physical', 'attack', 'defense', 'speed'],
            lavolpiana: ['technique', 'defense', 'mentality', 'speed', 'attack', 'physical'],
            gegenpress: ['physical', 'speed', 'defense', 'mentality', 'attack', 'technique'],
            totalFootball: ['mentality', 'technique', 'physical', 'speed', 'attack', 'defense'],
            counter: ['speed', 'attack', 'physical', 'mentality', 'defense', 'technique'],
            longBall: ['physical', 'attack', 'defense', 'speed', 'mentality', 'technique'],
            twoLine: ['speed', 'defense', 'attack', 'physical', 'mentality', 'technique'],
            parkBus: ['defense', 'physical', 'mentality', 'speed', 'attack', 'technique'],
            catenaccio: ['defense', 'mentality', 'physical', 'technique', 'attack', 'speed'],
            balanced: ['attack', 'speed', 'technique', 'physical', 'defense', 'mentality']
        };
        const priorities = dnaPriority[tactic] || dnaPriority.balanced;
        const offsets = [6, 3, 1, -1, -3, -6];

        for (const [line, ovr] of Object.entries({ attack: fw, midfield: mf, defense: df })) {
            const total = ovr * 6, base = Math.floor(total / 6);
            let rem = total % 6;
            priorities.forEach((k, i) => {
                s[line].stats[k] = base + offsets[i] + (rem-- > 0 ? 1 : 0);
            });
        }
        return s;
    }

    _getPlayerLateralOrder(player) {
        if (!player) return 50;
        const dp = ((player.detailPosition || player.position) || '').toUpperCase();
        if (['LB', 'LWB'].includes(dp)) return 10;
        if (['LW', 'LM'].includes(dp)) return 15;
        if (['LCB', 'LCM'].includes(dp)) return 35;
        if (['CB', 'CCB', 'CDM', 'CM', 'CAM', 'CF', 'ST', 'GK'].includes(dp)) return 50;
        if (['RCB', 'RCM'].includes(dp)) return 65;
        if (['RW', 'RM'].includes(dp)) return 85;
        if (['RB', 'RWB'].includes(dp)) return 90;
        return 50;
    }

    _sortLinePlayersLeftToRight(players) {
        if (!Array.isArray(players) || players.length <= 1) return players || [];
        return [...players].sort((a, b) => this._getPlayerLateralOrder(a) - this._getPlayerLateralOrder(b));
    }

    _calcLineSlotY(linePos, sortedList, idx, player) {
        const n = sortedList.length;
        if (n <= 1) return 50;

        if (linePos === 'GK') return 50;

        if (linePos === 'DF') {
            if (n === 4) return [10, 37, 63, 90][idx];
            if (n === 3) return [28, 50, 72][idx];
            if (n === 5) return [8, 28, 50, 72, 92][idx];
            return (100 / (n + 1)) * (idx + 1);
        }

        if (linePos === 'DM') {
            if (n === 1) return 50;
            if (n === 2) {
                const lat0 = this._getPlayerLateralOrder(sortedList[0]);
                const lat1 = this._getPlayerLateralOrder(sortedList[1]);
                if (lat0 <= 20 && lat1 >= 80) return [10, 90][idx];
                return [37, 63][idx];
            }
            if (n === 3) return [10, 50, 90][idx];
            return (100 / (n + 1)) * (idx + 1);
        }

        if (linePos === 'CM') {
            if (n === 1) return 50;
            if (n === 2) return [37, 63][idx];
            if (n === 3) return [26, 50, 74][idx];
            if (n === 4) return [12, 38, 62, 88][idx];
            if (n === 5) return [10, 30, 50, 70, 90][idx];
            return (100 / (n + 1)) * (idx + 1);
        }

        if (linePos === 'AM') {
            if (n === 1) return 50;
            if (n === 2) {
                const isWideWingers = sortedList.every(p => {
                    const pdp = ((p.detailPosition || p.position) || '').toUpperCase();
                    return ['LW', 'RW', 'LM', 'RM'].includes(pdp) || (this._getPlayerLateralOrder(p) <= 25 || this._getPlayerLateralOrder(p) >= 75);
                });
                if (isWideWingers) return [15, 85][idx];
                return [36, 64][idx];
            }
            if (n === 3) return [15, 50, 85][idx];
            if (n === 4) return [12, 38, 62, 88][idx];
            return (100 / (n + 1)) * (idx + 1);
        }

        if (linePos === 'TOP') {
            if (n === 1) return 50;
            if (n === 2) return [37, 63][idx];
            if (n === 3) return [25, 50, 75][idx];
            return (100 / (n + 1)) * (idx + 1);
        }

        if (linePos === 'MF') {
            if (n === 4) return [12, 38, 62, 88][idx];
            if (n === 3) return [26, 50, 74][idx];
            if (n === 2) return [37, 63][idx];
            if (n === 5) return [10, 30, 50, 70, 90][idx];
        }
        if (linePos === 'FW') {
            if (n === 3) return [15, 50, 85][idx];
            if (n === 2) return [37, 63][idx];
            if (n === 1) return 50;
        }

        return (100 / (n + 1)) * (idx + 1);
    }

    initTeam(squad, teamId, tactic) {
        // 전술 상성은 경기 의사결정과 경합에 반영하며, 선수의 원래 능력치에는
        // 적용하지 않는다. 상대 전술에 따라 속도 같은 개인 스탯이 급락하면
        // 같은 선수가 경기마다 걷는 것처럼 보이게 된다.
        const mul = 1.0;
        const hasGameData = (typeof gameData !== 'undefined' && gameData);
        const isUser = hasGameData
            ? ((teamId === 'home' && gameData.isHomeGame) || (teamId === 'away' && !gameData.isHomeGame))
            : (teamId === 'home');

        const setupLine = (list, baseX, linePos = null) => {
            let lineStats, morale = 50;
            let finalMul = mul;
            
            if (isUser && hasGameData) { 
                lineStats = gameData.lineStats || this.generateAIStats(squad, tactic); 
                this.userStats = lineStats; 
                morale = gameData.teamMorale || 75; 
            } else { 
                lineStats = (isUser ? this.userStats : this.aiStats) || this.generateAIStats(squad, tactic); 
                if (isUser) this.userStats = lineStats;
                else this.aiStats = lineStats; 
                morale = 65 + Math.floor(Math.random() * 21); // AI 팀 안정적인 사기 유지 (65~85)
            }
            
            // 라인 내 좌우 순서 정렬 (LB -> LCB -> RCB -> RB / LW -> CAM -> RW 등)
            const sortedList = this._sortLinePlayersLeftToRight((list || []).filter(Boolean));

            sortedList.forEach((p, i) => {
                if (!p) return;
                // 세부 정보 보충 (allTeams 참조)
                if (!p.attributes && typeof allTeams !== 'undefined') {
                    for (const t in allTeams) {
                        const found = (allTeams[t].players || []).find(x => x.name === p.name);
                        if (found && found.attributes) {
                            ['attributes', 'traits', 'detailPosition', 'otherPositions', 'preferredFoot', 'weakFoot', 'skillMoves'].forEach(k => {
                                if (p[k] === undefined && found[k] !== undefined) p[k] = found[k];
                            });
                            break;
                        }
                    }
                }
                // [선수 롤(Role) 배정 정상화] 선수 객체의 p.role 최우선 -> 유저 지정 롤 -> 포지션/세부포지션 맞춤 최적 롤
                let role = p.role;
                if (!role || role === 'None' || !ROLE_BEHAVIOR[role]) {
                    role = (typeof gameData !== 'undefined' && gameData.playerRoles && gameData.playerRoles[p.name])
                        ? gameData.playerRoles[p.name]
                        : this._bestRoleForTactic(tactic, linePos || p.position, i, sortedList.length, p.detailPosition);
                }
                const sp = new SimPlayer(p, teamId, role, lineStats, morale, finalMul);
                sp.linePos = linePos;
                sp._hasCustomSlot = true;
                sp.detailPosition = ((p.detailPosition || p.position) || '').toUpperCase();
                sp.otherPositions = p.otherPositions || [];

                let resolvedPos = 'MF';
                if (linePos === 'GK') {
                    resolvedPos = 'GK';
                } else if (linePos === 'DF') {
                    resolvedPos = 'DF';
                } else if (linePos === 'DM') {
                    const dp = sp.detailPosition;
                    resolvedPos = ['LWB', 'RWB', 'DF', 'CB', 'LB', 'RB'].includes(dp) ? 'DF' : 'MF';
                } else if (linePos === 'CM') {
                    resolvedPos = 'MF';
                } else if (linePos === 'AM') {
                    const dp = sp.detailPosition;
                    resolvedPos = ['LW', 'RW', 'FW', 'ST', 'CF'].includes(dp) ? 'FW' : 'MF';
                } else if (linePos === 'TOP' || linePos === 'FW') {
                    resolvedPos = 'FW';
                } else if (['GK', 'DF', 'MF', 'FW'].includes(p.position)) {
                    resolvedPos = p.position;
                }
                sp.position = resolvedPos; // 모든 라인 선수의 포지션을 GK, DF, MF, FW 4대 핵심 포지션으로 완전 정규화
                sp.baseX = baseX;
                sp.slotY = this._calcLineSlotY(linePos, sortedList, i, p);
                sp.baseY = sp.slotY;
                sp.x = sp.baseX;
                sp.y = sp.slotY;
                this.players.push(sp);
            });
        };
        if (!squad) return;
        if (Array.isArray(squad)) {
            const list = squad.filter(Boolean);
            const gk = list.find(p => p.position === 'GK') || list[0];
            const outfield = list.filter(p => p !== gk);
            const df = outfield.filter(p => p.position === 'DF').slice(0, 4);
            const mf = outfield.filter(p => p.position === 'MF').slice(0, 4);
            const fw = outfield.filter(p => p.position === 'FW').slice(0, 3);
            squad = { gk, df, mf, fw };
        }
        const lines = (squad && squad.squadLines) || (isUser && hasGameData && gameData.squadLines ? gameData.squadLines : null);
        if (lines) {
            if (teamId === 'home') {
                if (lines.GK && lines.GK.length > 0) setupLine(lines.GK, 3.2, 'GK');
                if (lines.DF && lines.DF.length > 0) setupLine(lines.DF, 22, 'DF');
                if (lines.DM && lines.DM.length > 0) setupLine(lines.DM, 34, 'DM');
                if (lines.CM && lines.CM.length > 0) setupLine(lines.CM, 44, 'CM');
                if (lines.AM && lines.AM.length > 0) setupLine(lines.AM, 58, 'AM');
                if (lines.TOP && lines.TOP.length > 0) setupLine(lines.TOP, 72, 'TOP');
            } else {
                if (lines.GK && lines.GK.length > 0) setupLine(lines.GK, 96.8, 'GK');
                if (lines.DF && lines.DF.length > 0) setupLine(lines.DF, 78, 'DF');
                if (lines.DM && lines.DM.length > 0) setupLine(lines.DM, 66, 'DM');
                if (lines.CM && lines.CM.length > 0) setupLine(lines.CM, 56, 'CM');
                if (lines.AM && lines.AM.length > 0) setupLine(lines.AM, 42, 'AM');
                if (lines.TOP && lines.TOP.length > 0) setupLine(lines.TOP, 28, 'TOP');
            }
        } else {
            if (teamId === 'home') {
                if (squad.gk) setupLine([squad.gk], 3.2, 'GK');
                setupLine(squad.df, 22, 'DF');
                setupLine(squad.mf, 45, 'MF');
                setupLine(squad.fw, 72, 'FW');
            } else {
                if (squad.gk) setupLine([squad.gk], 96.8, 'GK');
                setupLine(squad.df, 78, 'DF');
                setupLine(squad.mf, 55, 'MF');
                setupLine(squad.fw, 28, 'FW');
            }
        }
    }

    _bestRoleForTactic(tactic, pos, i, lineLen = 4, detailPos = '') {
        if (pos === 'GK') return 'GK';
        const dp = (detailPos || '').toUpperCase();

        // 1. 세부 포지션(detailPosition)이 명시되어 있는 경우 최우선 매칭!
        if (['LB', 'LWB'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'lavolpiana') return 'IWB';
            if (tactic === 'gegenpress' || tactic === 'totalFootball') return 'CWB';
            if (tactic === 'possession') return 'WB';
            return 'FB';
        }
        if (['RB', 'RWB'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'lavolpiana') return 'IWB';
            if (tactic === 'gegenpress' || tactic === 'totalFootball') return 'CWB';
            if (tactic === 'possession') return 'WB';
            return 'FB';
        }
        if (['CB', 'SW'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'possession' || tactic === 'totalFootball') return 'BPD';
            return 'CD';
        }
        if (['LW', 'LM'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'possession') return 'IW';
            if (tactic === 'counter' || tactic === 'gegenpress') return 'IF';
            return 'W';
        }
        if (['RW', 'RM'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'possession') return 'IW';
            if (tactic === 'counter' || tactic === 'gegenpress') return 'IF';
            return 'W';
        }
        if (['CAM', 'AM'].includes(dp)) {
            if (tactic === 'gegenpress' || tactic === 'counter') return 'SS';
            return 'AP';
        }
        if (['CDM', 'DM'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'possession') return 'DLP';
            return 'DM';
        }
        if (['ST', 'CF'].includes(dp)) {
            if (tactic === 'tikitaka' || tactic === 'totalFootball') return 'F9';
            if (tactic === 'longBall') return 'TM';
            if (tactic === 'counter') return 'AF';
            return 'CF';
        }

        // 2. 라인 내 물리적 위치(좌/중앙/우)에 따른 정밀 롤 배정
        if (pos === 'DF') {
            if (lineLen === 4) {
                if (i === 0) return (tactic === 'gegenpress' ? 'CWB' : (tactic === 'tikitaka' ? 'IWB' : 'WB'));
                if (i === 1) return (tactic === 'tikitaka' || tactic === 'possession' ? 'BPD' : 'CD');
                if (i === 2) return 'CD';
                if (i === 3) return (tactic === 'gegenpress' ? 'CWB' : (tactic === 'tikitaka' ? 'IWB' : 'WB'));
            } else if (lineLen === 5) {
                if (i === 0) return 'CWB';
                if (i === 4) return 'CWB';
                return (i === 2 && tactic === 'tikitaka' ? 'LIB' : 'CD');
            } else if (lineLen === 3) {
                return (i === 1 && tactic === 'tikitaka' ? 'LIB' : (i === 0 ? 'BPD' : 'CD'));
            }
            return (i === 0 || i === lineLen - 1) ? 'FB' : 'CD';
        }

        if (['MF', 'DM', 'CM', 'AM'].includes(pos)) {
            if (pos === 'AM') {
                if (lineLen === 1) return (tactic === 'gegenpress' || tactic === 'counter' ? 'SS' : 'AP');
                if (i === 0 || i === lineLen - 1) return (tactic === 'tikitaka' || tactic === 'possession' ? 'IW' : 'IF');
                return 'AP';
            }
            if (pos === 'DM') {
                return (tactic === 'tikitaka' || tactic === 'possession' ? 'DLP' : 'BWM');
            }
            if (lineLen === 4) {
                // 4-4-2 등: 양쪽 날개(LM/RM)는 반드시 윙어 롤!
                if (i === 0) return (tactic === 'tikitaka' ? 'IW' : (tactic === 'counter' ? 'IF' : 'W'));
                if (i === 1) return (tactic === 'tikitaka' ? 'DLP' : 'BBM');
                if (i === 2) return (tactic === 'tikitaka' ? 'AP' : 'BBM');
                if (i === 3) return (tactic === 'tikitaka' ? 'IW' : (tactic === 'counter' ? 'IF' : 'W'));
            } else if (lineLen === 3) {
                if (i === 0) return 'MEZ';
                if (i === 1) return (tactic === 'tikitaka' ? 'DLP' : 'BWM');
                if (i === 2) return (tactic === 'tikitaka' ? 'AP' : 'BBM');
            } else if (lineLen === 2) {
                return i === 0 ? (tactic === 'tikitaka' ? 'DLP' : 'BWM') : 'BBM';
            } else if (lineLen === 5) {
                if (i === 0) return 'W';
                if (i === 1) return 'MEZ';
                if (i === 2) return 'DLP';
                if (i === 3) return 'AP';
                if (i === 4) return 'W';
            }
            return (i === 0 || i === lineLen - 1) ? 'BBM' : 'AP';
        }

        if (['FW', 'TOP'].includes(pos)) {
            if (lineLen === 3) {
                // 4-3-3: LW, ST, RW
                if (i === 0) return (tactic === 'tikitaka' ? 'IW' : 'IF');
                if (i === 1) return (tactic === 'tikitaka' ? 'F9' : (tactic === 'longBall' ? 'TM' : 'AF'));
                if (i === 2) return (tactic === 'tikitaka' ? 'IW' : 'IF');
            } else if (lineLen === 2) {
                // 투톱
                if (i === 0) return (tactic === 'tikitaka' ? 'F9' : (tactic === 'longBall' ? 'TM' : 'AF'));
                if (i === 1) return (tactic === 'counter' ? 'P' : 'CF');
            }
            return (tactic === 'longBall' ? 'TM' : 'AF');
        }

        return 'CM';
    }

    // 5선 라인 기반 슬롯 보존 및 레거시 스쿼드 fallback
    _assignVerticalSlots() {
        for (const teamId of ['home', 'away']) {
            const teamPlayers = this.players.filter(p => p.teamId === teamId);
            // 만약 이미 squadLines를 통해 slotY가 정밀 지정되어 있다면 보존!
            const hasCustomSlots = teamPlayers.some(p => p._hasCustomSlot && p.slotY);
            if (hasCustomSlots) continue;

            // 레거시 스쿼드(라인 구분 없는 경우)를 위한 안전망 fallback
            const dfs = teamPlayers.filter(p => p.position === 'DF').sort((a, b) => (this._getPlayerLateralOrder(a) - this._getPlayerLateralOrder(b)) || (a.baseY - b.baseY));
            if (dfs.length === 4) { dfs[0].slotY = 10; dfs[1].slotY = 37; dfs[2].slotY = 63; dfs[3].slotY = 90; }
            else if (dfs.length === 5) { dfs[0].slotY = 8; dfs[1].slotY = 28; dfs[2].slotY = 50; dfs[3].slotY = 72; dfs[4].slotY = 92; }
            else if (dfs.length === 3) { dfs[0].slotY = 28; dfs[1].slotY = 50; dfs[2].slotY = 72; }
            else { dfs.forEach((p, idx) => { p.slotY = (100 / (dfs.length + 1)) * (idx + 1); }); }

            const mfs = teamPlayers.filter(p => p.position === 'MF').sort((a, b) => (this._getPlayerLateralOrder(a) - this._getPlayerLateralOrder(b)) || (a.baseY - b.baseY));
            const n = mfs.length;
            if (n === 4) { mfs[0].slotY = 12; mfs[1].slotY = 38; mfs[2].slotY = 62; mfs[3].slotY = 88; }
            else if (n === 3) { mfs[0].slotY = 26; mfs[1].slotY = 50; mfs[2].slotY = 74; }
            else if (n === 5) { mfs[0].slotY = 10; mfs[1].slotY = 30; mfs[2].slotY = 50; mfs[3].slotY = 70; mfs[4].slotY = 90; }
            else if (n === 2) { mfs[0].slotY = 37; mfs[1].slotY = 63; }
            else { mfs.forEach((p, idx) => { p.slotY = (100 / (n + 1)) * (idx + 1); }); }

            const fws = teamPlayers.filter(p => p.position === 'FW').sort((a, b) => (this._getPlayerLateralOrder(a) - this._getPlayerLateralOrder(b)) || (a.baseY - b.baseY));
            const nfw = fws.length;
            if (nfw === 3) { fws[0].slotY = 15; fws[1].slotY = 50; fws[2].slotY = 85; }
            else if (nfw === 2) { fws[0].slotY = 37; fws[1].slotY = 63; }
            else if (nfw === 1) { fws[0].slotY = 50; }
            else { fws.forEach((p, idx) => { p.slotY = (100 / (nfw + 1)) * (idx + 1); }); }
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  RESET / KICKOFF
    // ─────────────────────────────────────────────────────────────
    resetPositions(kickoffTeamId = null) {
        this.ball.x = 50; this.ball.y = 50;
        this.ball.lastOwner = null; this.ball._flightOrigin = { x: 50, y: 50 };
        this.ball.intendedReceiver = null;
        this._possession = { teamId: null, duration: 0 };
        this._phase = { home: 'building', away: 'building' };
        this._phaseTimer = { home: 0, away: 0 };
        this._transitionDrive = { home: null, away: null };
        this._attackProgressX = { home: 0, away: 0 };
        this._attackMemories = { home: new Array(8).fill(null), away: new Array(8).fill(null) };
        this._attackMemIdx = { home: 0, away: 0 };
        this._fwBurstCooldown = { home: 0, away: 0 };
        this._fwLinkupCooldown = { home: 0, away: 0 };
        this._postKickoffDefRealignTicks = 12;
        this.players.forEach(p => {
            p.burstTimer = 0;
            p.forceReturnTimer = 0;
            p._timer = 0;
            p._fwMode = 'shadow';
            p._fbMode = 'hold';
            p._stealCooldown = 0;
            p._protectionTicks = 0;
            p._ballHoldTicks = 0;
            p._dribbleCommit = 0;
            p._dribbleDistance = 0;
            p._kickoffTicks = 0;
            p._postPassSupportTicks = 0;
            p._postPassSupportTarget = null;
            p._isTriangleSupport = false;
        });

        let kicker = null;
        if (kickoffTeamId) {
            kicker = this.players.find(p => p.teamId === kickoffTeamId && p.position === 'FW')
                || this.players.find(p => p.teamId === kickoffTeamId && p.position === 'MF')
                || this.players.find(p => p.teamId === kickoffTeamId);
        }
        if (kicker) {
            this.ball.state = BallState.CONTROLLED;
            this.ball.owner = kicker;
            kicker._kickoffTicks = 24;
            kicker.x = 50; kicker.y = 50; kicker.vx = 0; kicker.vy = 0;
        } else {
            this.ball.state = BallState.LOOSE;
            this.ball.owner = null;
        }
        this.players.forEach(p => {
            if (p === kicker) return;
            p.vx = 0; p.vy = 0;
            p.y = p.slotY || p.baseY;  // Use SLOT! not arbitrary baseY!
            if (p.teamId === 'home') {
                if (p.position === 'GK') p.x = 3.2;
                else if (p.position === 'FW') p.x = Math.min(p.baseX, 46);
                else if (p.position === 'MF') p.x = Math.min(p.baseX, 38);
                else p.x = Math.min(p.baseX, 22);
            } else {
                if (p.position === 'GK') p.x = 96.8;
                else if (p.position === 'FW') p.x = Math.max(p.baseX, 54);
                else if (p.position === 'MF') p.x = Math.max(p.baseX, 62);
                else p.x = Math.max(p.baseX, 78);
            }
        });
    }

    consumeStamina() {
        // 분당 소모량 (기존 대비 약 2/3 수준으로 완화: 90분 풀타임 기준 MF ~26, FW ~23, DF ~18 소모)
        const rates = { FW: 0.24, MF: 0.27, DF: 0.19, GK: 0.05 };
        this.players.forEach(p => {
            const tSet = (this.tacticSettings && this.tacticSettings[p.teamId]) || {};
            const live = (this.liveDirectives && this.liveDirectives[p.teamId]) || {};
            let styleMult = 1.0;
            if (p.position !== 'GK') {
                if (tSet.pressIntensity === 'aggressive') styleMult += 0.12;
                else if (tSet.pressIntensity === 'cautious') styleMult -= 0.07;
                if (tSet.defensiveTrans === 'counterpress') styleMult += 0.05;
                else if (tSet.defensiveTrans === 'regroup') styleMult -= 0.03;
                if (tSet.tempo === 'fast') styleMult += 0.06;
                else if (tSet.tempo === 'slow') styleMult -= 0.05;
                if (live.pressAll) styleMult += 0.14;
                if (live.timeWasting) styleMult -= 0.08;
                if (live.mentality === 'veryAttacking') styleMult += 0.06;
                else if (live.mentality === 'veryDefensive') styleMult -= 0.05;
                const htEffect = this.halftimeEffect && this.halftimeEffect[p.teamId];
                if (htEffect && typeof htEffect.staminaDelta === 'number' && this.matchTime >= 45) {
                    styleMult += htEffect.staminaDelta;
                }
            }
            const r = (rates[p.position] || 0.20) * Math.max(0.65, styleMult);
            const sprintExtra = Math.min(0.09, (p._sprintLoad || 0) * 0.045);
            p._sprintLoad = 0;
            p.stamina = Math.max(0, p.stamina - (r * (0.85 + Math.random() * 0.3) + sprintExtra));
        });
    }

    setUserLiveDirectives(teamId, directives = {}) {
        if (!this.liveDirectives) this.liveDirectives = { home: {}, away: {} };
        this.liveDirectives[teamId] = Object.assign({
            mentality: 'balanced',
            pressAll: false,
            counterPrepare: false,
            timeWasting: false
        }, this.liveDirectives[teamId] || {}, directives);
    }

    applyLiveTacticChange(teamId, presetKey, newSettings, directives = null) {
        if (presetKey && this.teamTactics) {
            this.teamTactics[teamId] = presetKey;
        }
        if (newSettings && this.tacticSettings) {
            this.tacticSettings[teamId] = Object.assign({}, getDefaultTacticSettings(presetKey || 'balanced'), newSettings);
        }
        if (directives) {
            this.setUserLiveDirectives(teamId, directives);
        }
    }

    getTeamTactic(teamId) {
        if (this.teamTactics && this.teamTactics[teamId]) {
            return this.teamTactics[teamId];
        }
        if (this.matchContext && typeof gameData !== 'undefined' && gameData) {
            const u = this.matchContext.isHomeGame ? 'home' : 'away';
            if (teamId === u && gameData.currentTactic) return gameData.currentTactic;
        }
        return 'balanced';
    }

    getTacticProfile(teamId) {
        const tSet = (this.tacticSettings && this.tacticSettings[teamId]) || getDefaultTacticSettings(this.getTeamTactic(teamId));
        const live = (this.liveDirectives && this.liveDirectives[teamId]) || {};
        const inCounterpressWindow = (this._counterpressTicks && this._counterpressTicks[teamId] > 0);

        // 1. 폭(width): narrow / standard / wide
        let width = tSet.width === 'wide' ? 1.04 : (tSet.width === 'narrow' ? 0.82 : 0.92);
        // 2. 템포(tempo): slow / standard / fast
        let tempo = tSet.tempo === 'fast' ? 1.10 : (tSet.tempo === 'slow' ? 0.84 : 0.95);
        // 3. 직선성(directness): passLength + buildUp + offensiveTrans
        let directness = tSet.passLength === 'direct' ? 1.14 : (tSet.passLength === 'short' ? 0.74 : 0.88);
        if (tSet.buildUp === 'direct') directness += 0.08;
        else if (tSet.buildUp === 'short') directness -= 0.04;
        if (tSet.offensiveTrans === 'counter') {
            directness += 0.06;
            tempo += 0.04;
        } else if (tSet.offensiveTrans === 'hold') {
            directness -= 0.05;
        }
        // 4. 압박(press) & 박스 수비 밀도(boxPress): pressIntensity + defensiveLine + defensiveTrans
        let press = tSet.pressIntensity === 'aggressive' ? 1.04 : (tSet.pressIntensity === 'cautious' ? 0.50 : 0.72);
        if (tSet.defensiveLine === 'high') press += 0.08;
        else if (tSet.defensiveLine === 'low') press -= 0.06;

        let boxPress = tSet.defensiveLine === 'low' ? 0.96 : (tSet.defensiveLine === 'high' ? 0.82 : 0.86);
        if (tSet.defensiveTrans === 'counterpress') {
            press += inCounterpressWindow ? 0.18 : 0.06;
        } else if (tSet.defensiveTrans === 'regroup') {
            boxPress += 0.08;
            if (!inCounterpressWindow) press -= 0.04;
        }

        // 5. 공격 리스크(attackRisk): 라인 높이 + 빌드업 + 전환 + 성향(mentality)
        let attackRisk = 0.74;
        if (tSet.defensiveLine === 'high') attackRisk += 0.08;
        else if (tSet.defensiveLine === 'low') attackRisk -= 0.12;
        if (tSet.offensiveTrans === 'counter') attackRisk += 0.05;
        if (tSet.pressIntensity === 'aggressive') attackRisk += 0.04;

        // 6. 실시간 5단계 경기 성향(Mentality) & 터치라인 지침 반영
        const mentality = live.mentality || 'balanced';
        if (mentality === 'veryDefensive') {
            attackRisk -= 0.16; tempo -= 0.08; press -= 0.12; boxPress += 0.12;
        } else if (mentality === 'defensive') {
            attackRisk -= 0.08; tempo -= 0.04; press -= 0.06; boxPress += 0.06;
        } else if (mentality === 'attacking') {
            attackRisk += 0.08; tempo += 0.05; press += 0.06; directness += 0.04;
        } else if (mentality === 'veryAttacking') {
            attackRisk += 0.16; tempo += 0.10; press += 0.12; directness += 0.08; width += 0.04;
        }

        if (live.pressAll) {
            press += 0.20; boxPress += 0.08; tempo += 0.05;
        }
        if (live.counterPrepare) {
            attackRisk -= 0.10; boxPress += 0.10; press -= 0.06;
        }
        if (live.timeWasting) {
            tempo -= 0.14; directness -= 0.10; attackRisk -= 0.10;
        }

        return {
            width: clamp(width, 0.75, 1.15),
            tempo: clamp(tempo, 0.72, 1.25),
            directness: clamp(directness, 0.65, 1.30),
            press: clamp(press, 0.40, 1.28),
            boxPress: clamp(boxPress, 0.68, 1.15),
            attackRisk: clamp(attackRisk, 0.45, 1.05)
        };
    }

    // ─────────────────────────────────────────────────────────────
    //  [6단계] 상대 전술 프로파일 실시간 판별
    // ─────────────────────────────────────────────────────────────
    _getOpponentTacticalProfile(tid) {
        const opp = (tid === 'home' ? 'away' : 'home');
        const oppTactic = this.getTeamTactic(opp);
        const oppTSet = (this.tacticSettings && this.tacticSettings[opp]) || {};
        const oppDFs = this.players.filter(p => p.teamId === opp && p.position === 'DF');

        // 1. 수비 라인 높이 판별 (하이라인 vs 로우블록)
        let isHighLine = oppTSet.defensiveLine === 'high' || oppTactic === 'gegenpress' || oppTactic === 'totalFootball';
        let isLowBlock = oppTSet.defensiveLine === 'low' || oppTactic === 'catenaccio' || oppTactic === 'parkBus';
        if (oppDFs.length) {
            const avgDfX = oppDFs.reduce((sum, p) => sum + p.x, 0) / oppDFs.length;
            if (opp === 'home') {
                if (avgDfX >= 44) isHighLine = true;
                if (avgDfX <= 26) isLowBlock = true;
            } else {
                if (avgDfX <= 56) isHighLine = true;
                if (avgDfX >= 74) isLowBlock = true;
            }
        }

        // 2. 압박 강도 판별
        const isAggressivePress = oppTSet.pressIntensity === 'aggressive' || oppTactic === 'gegenpress' || oppTactic === 'totalFootball';
        const isCautiousPress = oppTSet.pressIntensity === 'cautious' || oppTactic === 'catenaccio' || oppTactic === 'parkBus';

        // 3. 중앙 밀집도 판별 (중앙 32~68 채널에 위치한 상대 미드필더/수비수 수)
        const centralDefendersCount = this.players.filter(p => p.teamId === opp && p.position !== 'GK' && p.y >= 32 && p.y <= 68).length;
        const isCentralDense = centralDefendersCount >= 6 || oppTSet.width === 'narrow' || oppTactic === 'catenaccio' || oppTactic === 'parkBus';

        // 4. 빌드업 스타일 판별
        const isDirectOpponent = oppTactic === 'longBall' || oppTactic === 'twoLine' || oppTactic === 'counter' || oppTSet.buildUp === 'direct';
        const isPossessionOpponent = oppTactic === 'tikitaka' || oppTactic === 'possession' || oppTSet.buildUp === 'short';

        return {
            opp,
            oppTactic,
            oppTSet,
            isHighLine,
            isLowBlock,
            isAggressivePress,
            isCautiousPress,
            isCentralDense,
            isDirectOpponent,
            isPossessionOpponent
        };
    }

    _checkAIInGameTactics(minute) {
        if (!this.matchContext || minute < 65) return;
        const userSide = this.matchContext.isHomeGame ? 'home' : 'away';
        const aiSide = userSide === 'home' ? 'away' : 'home';
        const aiScore = aiSide === 'home' ? this.homeScore : this.awayScore;
        const userScore = userSide === 'home' ? this.homeScore : this.awayScore;

        if (aiScore < userScore && this.aiTacticState !== 'allOutAttack') {
            this.aiTacticState = 'allOutAttack';
            this.teamTactics[aiSide] = 'gegenpress';
            if (this.tacticSettings) this.tacticSettings[aiSide] = getDefaultTacticSettings('gegenpress');
            this.eventsQueue.push({
                type: 'tactical_change',
                team: aiSide,
                desc: '🚨 [상대 전술 변경] 상대 감독이 승부수를 던집니다! 라인을 극단적으로 올리고 전원 공격(게겐프레싱)으로 전환!'
            });
        } else if (minute >= 78 && aiScore > userScore && this.aiTacticState !== 'catenaccio') {
            this.aiTacticState = 'catenaccio';
            this.teamTactics[aiSide] = 'catenaccio';
            if (this.tacticSettings) this.tacticSettings[aiSide] = getDefaultTacticSettings('catenaccio');
            this.eventsQueue.push({
                type: 'tactical_change',
                team: aiSide,
                desc: '🛡️ [상대 전술 변경] 상대 감독이 걸어 잠그기(카테나치오)를 지시합니다! 밀집 수비로 1골 차 리드를 지키려 합니다!'
            });
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  MAIN UPDATE LOOP
    // ─────────────────────────────────────────────────────────────
    update(minute, isNewMinute) {
        this.eventsQueue = [];
        if (isNewMinute) {
            this.consumeStamina();
            this.matchTime = minute;
            if (this.panicTimer && this.panicTimer.home > 0) this.panicTimer.home--;
            if (this.panicTimer && this.panicTimer.away > 0) this.panicTimer.away--;
            if (this.momentumBoost && this.momentumBoost.home > 0) this.momentumBoost.home--;
            if (this.momentumBoost && this.momentumBoost.away > 0) this.momentumBoost.away--;
            this._checkAIInGameTactics(minute);
        }

        // Exit animation (post-match)
        if (this.exitAnimActive && !this.exitAnimDone) {
            return this.updatePostMatch();
        }

        // Celebration (세리머니 중에는 쿨다운/난수 시드 등 인게임 물리 상태를 변경하지 않아 배속/스킵 여부와 무관하게 100% 동일한 결과 보장)
        if (this.celebrationTimer > 0) {
            this._processCelebration();
            this.celebrationTimer--;
            if (this.celebrationTimer <= 0) {
                const next = this.lastScorerTeam === 'home' ? 'away' : 'home';
                this.resetPositions(next);
            }
            return this.getSnapshot(true);
        }

        // 세트피스 대기 및 전개 (스로인, 골킥, 코너킥, 프리킥, 페널티킥)
        if (this.setPiece) {
            this._processSetPiece();
            return this.getSnapshot();
        }

        this.players.forEach(p => {
            if (p._stealCooldown > 0) p._stealCooldown--;
            if (p._protectionTicks > 0) p._protectionTicks--;
            if (p.burstTimer > 0) p.burstTimer--;
            if (p.forceReturnTimer > 0) p.forceReturnTimer--;
            if (p._timer > 0) p._timer--;
            if (p._kickoffTicks > 0) p._kickoffTicks--;
            if (p._postPassSupportTicks > 0) p._postPassSupportTicks--;
        });
        if (this._postKickoffDefRealignTicks > 0) this._postKickoffDefRealignTicks--;
        if (this._fwBurstCooldown) {
            if (this._fwBurstCooldown.home > 0) this._fwBurstCooldown.home--;
            if (this._fwBurstCooldown.away > 0) this._fwBurstCooldown.away--;
        }
        if (this._fwLinkupCooldown) {
            if (this._fwLinkupCooldown.home > 0) this._fwLinkupCooldown.home--;
            if (this._fwLinkupCooldown.away > 0) this._fwLinkupCooldown.away--;
        }

        // 1) BALL FLIGHT
        let justReceivedPass = false;
        if (this.ball.state === BallState.IN_FLIGHT) {
            this._stepBallFlight();
            if (this.ball.state === BallState.LOOSE && this.pendingShot) { this._handleShotResult(); return this.getSnapshot(); }
            if (this.ball.state === BallState.CONTROLLED && this.ball.owner) {
                justReceivedPass = true;
            }
        }

        // 2) LOOSE BALL PHYSICS (실제 잔디 마찰 감속 + 바운드 + 아웃오브바운즈 판정 + 현실적 픽업 반경)
        if (this.ball.state === BallState.LOOSE) {
            if (this.ball.velocity) {
                this.ball.x += this.ball.velocity.x;
                this.ball.y += this.ball.velocity.y;
                const friction = this.ball.z > 0.1 ? 0.96 : 0.85;
                this.ball.velocity.x *= friction;
                this.ball.velocity.y *= friction;
                if (Math.hypot(this.ball.velocity.x, this.ball.velocity.y) < 0.05) {
                    this.ball.velocity.x = 0;
                    this.ball.velocity.y = 0;
                }
            }
            if (this.ball.z > 0 || (this.ball.vz && Math.abs(this.ball.vz) > 0.01)) {
                this.ball.z += (this.ball.vz || 0);
                this.ball.vz = (this.ball.vz || 0) - 0.42;
                if (this.ball.z <= 0) {
                    this.ball.z = 0;
                    this.ball.vz = Math.abs(this.ball.vz) > 0.55 ? -this.ball.vz * 0.46 : 0;
                }
            }
            // 실제 터치라인/골라인 아웃오브바운즈 판정
            if (this.ball.y <= 0.4 || this.ball.y >= 99.6) {
                const opp = (this.ball.lastOwner && this.ball.lastOwner.teamId === 'home') ? 'away' : 'home';
                this.ball.velocity.x = 0; this.ball.velocity.y = 0; this.ball.z = 0; this.ball.vz = 0;
                this._startSetPiece('throwin', opp, clamp(this.ball.x, 4, 96), this.ball.y < 50 ? 1.2 : 98.8);
                return this.getSnapshot();
            }
            if (this.ball.x <= 0.4 || this.ball.x >= 99.6) {
                const isLeftLine = this.ball.x <= 0.4;
                const lastWasHome = this.ball.lastOwner ? (this.ball.lastOwner.teamId === 'home') : !isLeftLine;
                this.ball.velocity.x = 0; this.ball.velocity.y = 0; this.ball.z = 0; this.ball.vz = 0;
                if (isLeftLine) {
                    // 왼쪽(홈 골라인) 아웃: 홈이 마지막 터치면 어웨이 코너킥, 어웨이면 홈 골킥
                    if (lastWasHome) {
                        this._startSetPiece('corner', 'away', 1.2, this.ball.y < 50 ? 1.2 : 98.8);
                    } else {
                        this._startSetPiece('goalkick', 'home', 5.5, 50);
                    }
                } else {
                    // 오른쪽(어웨이 골라인) 아웃: 어웨이가 마지막 터치면 홈 코너킥, 홈이면 어웨이 골킥
                    if (!lastWasHome) {
                        this._startSetPiece('corner', 'home', 98.8, this.ball.y < 50 ? 1.2 : 98.8);
                    } else {
                        this._startSetPiece('goalkick', 'away', 94.5, 50);
                    }
                }
                return this.getSnapshot();
            }

            const contenders = [];
            const ballSpd = this.ball.velocity ? Math.hypot(this.ball.velocity.x, this.ball.velocity.y) : 0;
            const pickupRadius = this.ball.z > 2.2 ? 0 : (ballSpd > 1.8 ? 2.2 : 2.6);
            if (pickupRadius > 0) {
                this.players.forEach(p => {
                    const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
                    if (d < pickupRadius) contenders.push({ p, d });
                });
            }
            if (contenders.length > 0) {
                contenders.sort((a, b) => {
                    const scoreA = a.d - (this.getEffectiveStat(a.p, 'physical') - 70) * 0.035 - (this.getEffectiveStat(a.p, 'speed') - 70) * 0.02;
                    const scoreB = b.d - (this.getEffectiveStat(b.p, 'physical') - 70) * 0.035 - (this.getEffectiveStat(b.p, 'speed') - 70) * 0.02;
                    return scoreA - scoreB;
                });
                const nearest = contenders[0].p;
                const prevTeam = this._possession ? this._possession.teamId : null;
                this.ball.state = BallState.CONTROLLED;
                this.ball.owner = nearest;
                this.ball.intendedReceiver = null;
                this.ball.velocity.x = 0; this.ball.velocity.y = 0; this.ball.z = 0; this.ball.vz = 0;
                nearest._holdTicks = 0;
                this.ball.x = nearest.x; this.ball.y = nearest.y;
                if (prevTeam !== nearest.teamId) {
                    this._triggerTurnover(nearest.teamId);
                }
            }
        }

        // 3)  V3 POSSESSION + PHASE TICK (flow!)
        this._tickPossessionAndPhase();

        // 4) ON-BALL DECISION (패스 리시브 첫 프레임에는 볼 터치/소유 상태를 유지하되, 앞이 열려 있으면 멈칫하지 않고 전진 퍼스트 터치)
        if (this.ball.state === BallState.CONTROLLED && this.ball.owner) {
            if (!justReceivedPass) {
                this._onBallDecision(this.ball.owner);
            } else if (this.ball.owner.position !== 'GK') {
                const rec = this.ball.owner;
                const recHome = rec.teamId === 'home';
                const recDir = recHome ? 1 : -1;
                if (this._forwardClearSpace(rec) >= 8.0) {
                    const touchX = clamp(rec.x + recDir * 3.5, 3, 97);
                    const touchY = clamp(rec.y + (50 - rec.y) * 0.08, 4, 96);
                    this._physicsStep(rec, touchX, touchY, 0.72);
                    this.ball.x = rec.x;
                    this.ball.y = rec.y;
                }
            }
        }

        // 5) OFF-BALL AI (ALL players)
        this._processAllOffBall();

        // 6)  V3: TEAMMATE COLLISION RESOLUTION (passive, no teleport!)
        this._resolveTeammateCollisions();

        // 7) Defensive line adjust + offside enforcement (smooth)
        this._adjustDefensiveLines();
        this._enforceAllOffside();

        return this.getSnapshot();
    }

    getSnapshot(forceCelebration = false) {
        return {
            ball: {
                x: this.ball.x,
                y: this.ball.y,
                z: this.ball.z,
                vx: this.ball.velocity ? this.ball.velocity.x : 0,
                vy: this.ball.velocity ? this.ball.velocity.y : 0,
                state: this.ball.state
            },
            players: this.players.map(p => ({
                id: p.id,
                name: p.name,
                x: p.x,
                y: p.y,
                vx: p.vx,
                vy: p.vy,
                facing: Number.isFinite(p.facing) ? p.facing : (p.teamId === 'home' ? 0 : Math.PI),
                team: p.teamId,
                teamId: p.teamId,
                position: p.position,
                hasBall: this.ball.owner === p,
                stamina: Math.max(0, Math.min(100, Math.round(p.stamina || 100)))
            })),
            events: [...this.eventsQueue],
            possessionTeam: this._possession ? this._possession.teamId : null,
            isCelebration: forceCelebration || this.celebrationTimer > 0,
            isSuspense: Boolean(this.setPiece && (this.setPiece.type === 'penalty' || (this.setPiece.type === 'freekick' && this.setPiece.meta && this.setPiece.meta.isShotRange))),
            setPiece: this.setPiece ? { type: this.setPiece.type, teamId: this.setPiece.teamId } : null
        };
    }

    // ─────────────────────────────────────────────────────────────
    //  [V3 CORE]  POSSESSION + PHASE MANAGEMENT (FLOW)
    // ─────────────────────────────────────────────────────────────
    _tickPossessionAndPhase() {
        if (!this._counterpressTicks) this._counterpressTicks = { home: 0, away: 0 };
        if (this._counterpressTicks.home > 0) this._counterpressTicks.home--;
        if (this._counterpressTicks.away > 0) this._counterpressTicks.away--;
        if (!this._transitionDrive) this._transitionDrive = { home: null, away: null };
        for (const tid of ['home', 'away']) {
            const td = this._transitionDrive[tid];
            if (!td) continue;
            td.ticks--;
            const ownX = tid === 'home' ? 0 : 100;
            const prog = Math.abs(this.ball.x - ownX);
            if (td.ticks <= 0 || this._possession.teamId !== tid || prog >= 72) {
                this._transitionDrive[tid] = null;
            }
        }

        const teamId = this.ball.owner ? this.ball.owner.teamId
            : (this.ball.state === BallState.IN_FLIGHT && this.ball.lastOwner ? this.ball.lastOwner.teamId : null);
        if (teamId && teamId === this._possession.teamId) {
            this._possession.duration++;
        } else if (teamId) {
            const lostTeam = this._possession.teamId;
            if (lostTeam && lostTeam !== teamId) {
                const lostTSet = (this.tacticSettings && this.tacticSettings[lostTeam]) || {};
                const lostLive = (this.liveDirectives && this.liveDirectives[lostTeam]) || {};
                if ((lostTSet.defensiveTrans === 'counterpress' || lostLive.pressAll) && !lostLive.counterPrepare) {
                    this._counterpressTicks[lostTeam] = 55; // 약 3초간 즉각 재압박(게겐프레싱) 윈도우
                } else {
                    this._counterpressTicks[lostTeam] = 0;
                }
            }
            this._possession = { teamId, duration: 0 };
        } else {
            this._possession.duration = Math.max(0, this._possession.duration - 1);
            if (this._possession.duration <= 0) this._possession.teamId = null;
        }

        // Phase for each team: based on where ball is located when team has it
        for (const tid of ['home', 'away']) {
            const have = this._possession.teamId === tid;
            const ballX = this.ball.x;
            const myGoalX = tid === 'home' ? 0 : 100;
            const theirGoalX = 100 - myGoalX;
            const distFromMyGoal = Math.abs(ballX - myGoalX);

            if (this._phaseTimer[tid] > 0) this._phaseTimer[tid]--;
            const prev = this._phase[tid];

            if (have && prev === 'counter' && this._phaseTimer[tid] > 0) {
                // 실제 역습 전술만 짧은 전환 상태를 유지한다.
                const prog = distFromMyGoal;
                if (prog > this._attackProgressX[tid] + 3) this._attackProgressX[tid] = prog;
            } else if (have) {
                // Determine phase from progression
                let newPhase;
                if (distFromMyGoal < 35) newPhase = 'building';
                else if (distFromMyGoal < 70) newPhase = 'progressing';
                else newPhase = 'finalThird';
                if (newPhase !== prev) { this._phase[tid] = newPhase; this._phaseTimer[tid] = 15; }
                // Track attack progress vs stuck detection
                const prog = distFromMyGoal;
                if (prog > this._attackProgressX[tid] + 3) this._attackProgressX[tid] = prog;
            } else {
                // Not having ball: if phase was 'counter'timer, keep else revert to building
                if (prev === 'counter' && this._phaseTimer[tid] > 0) {
                    // keep
                } else if (this._phase[tid] !== 'building') {
                    this._phase[tid] = 'building';
                    this._attackProgressX[tid] = 0;
                }
            }
        }
    }

    _isAttackStuck(teamId) {
        // true if 20+ frames of possession AND no progress for 15+ frames
        if (this._possession.teamId !== teamId || this._possession.duration < 25) return false;
        const prog = teamId === 'home' ? this.ball.x : (100 - this.ball.x);
        return prog < this._attackProgressX[teamId] + 5;
    }

    _getAdvancedSupportPlayer(teamId, position) {
        const fwd = teamId === 'home' ? 1 : -1;
        const pool = this.players.filter(p => p.teamId === teamId && p.position === position && p !== this.ball.owner);
        if (!pool.length) return null;
        return pool.slice().sort((a, b) => {
            const ab = this.getRoleBehavior(a.role);
            const bb = this.getRoleBehavior(b.role);
            const ax = a.x * fwd + ((ab.attackBias || 0) + (ab.runBehind || 0)) * 8 - Math.abs(a.slotY - this.ball.y) * 0.08;
            const bx = b.x * fwd + ((bb.attackBias || 0) + (bb.runBehind || 0)) * 8 - Math.abs(b.slotY - this.ball.y) * 0.08;
            return bx - ax;
        })[0];
    }

    _findKillerPassTarget(from, phase) {
        const isHome = from.teamId === 'home';
        const goalX = isHome ? 100 : 0;
        const candidates = this.players.filter(p =>
            p.teamId === from.teamId &&
            p !== from &&
            (p.position === 'FW' || p.position === 'MF')
        );
        let best = null;
        let bestScore = -Infinity;
        const offX = this._calcOffsideLineX(isHome);
        for (const to of candidates) {
            const dist = Math.hypot(from.x - to.x, from.y - to.y);
            const minDist = (to._fwMode === 'burst' || to.burstTimer > 0) ? 9 : 12;
            if (dist < minDist || dist > 42) continue;
            // 가로지르는 대각선 장거리 스루패스 억제: 동일/인접 채널(y차이 28 이하)로만 침투 패스
            if (Math.abs(to.y - from.y) > 28) continue;
            const progressive = isHome ? (to.x - from.x) : (from.x - to.x);
            if (progressive < 8) continue;
            if (this._numOpponentsAhead(to, 6, 14) > 1) continue;
            let score = this._scorePass(from, to, phase);
            if (to._fwMode === 'burst' || to.burstTimer > 0) score += 28;
            if (to.position === 'FW' || ['LW', 'RW', 'ST', 'CF'].includes(to.detailPosition)) score += 16;
            if (['CAM', 'AM'].includes(to.detailPosition) || (to.position === 'MF' && ['AM', 'AP', 'SS', 'MEZ', 'BBM'].includes(to.role))) score += 14;
            if (['LW', 'RW'].includes(to.detailPosition) && Math.abs(to.slotY - 50) > 22 && Math.abs(to.y - from.y) <= 22) score += 10;
            if (['CAM', 'AM'].includes(from.detailPosition) || ['AP', 'AM', 'DLP'].includes(from.role)) score += 15;
            const onShoulder = isHome ? (to.x >= offX - 2.5) : (to.x <= offX + 2.5);
            if (this._isReceiverBehindDefLine(from, to) || (onShoulder && to._fwMode === 'burst')) score += 16;
            if (Math.abs(to.x - goalX) < 30) score += 10;
            if (score > bestScore) { bestScore = score; best = to; }
        }
        return best ? { target: best, score: bestScore } : null;
    }

    // [NEW] Long Ball target finder (지공 모드 롱킥 시스템)
    // Finds a FW in the same/adjacent channel (피치를 가로지르는 대각선 롱볼 자제)
    _findLongBallTarget(from, phase) {
        const isHome = from.teamId === 'home';
        const tid = from.teamId;
        const goalX = isHome ? 100 : 0;
        const candidates = this.players.filter(p =>
            p.teamId === tid &&
            p !== from &&
            p.position === 'FW'
        );
        let best = null;
        let bestScore = -Infinity;
        for (const to of candidates) {
            const dist = Math.hypot(from.x - to.x, from.y - to.y);
            if (dist < 24 || dist > 52) continue;
            if (Math.abs(to.y - from.y) > 26) continue; // 가로지르는 장거리 대각선 패스 차단
            const progressive = isHome ? (to.x - from.x) : (from.x - to.x);
            if (progressive < 16) continue;
            // Check space around target
            const oppNear = this.players.filter(p =>
                p.teamId !== tid && p.position !== 'GK' &&
                Math.hypot(p.x - to.x, p.y - to.y) < 14
            ).length;
            if (oppNear > 2) continue;
            let score = progressive * 1.3 - oppNear * 14 - Math.abs(to.y - from.y) * 0.8;
            // Burst FW bonus
            if (to._fwMode === 'burst') score += 25;
            // Proximity to goal
            score += Math.max(0, 42 - Math.abs(to.x - goalX)) * 0.6;
            // Check lane is not too congested
            const laneBlocked = this._numOpponentsAhead(from, 10, 20) >= 3;
            if (laneBlocked) score -= 20;
            if (score > bestScore) { bestScore = score; best = to; }
        }
        return best && bestScore > 22 ? { target: best, score: bestScore } : null;
    }

    _chooseDribbleYTarget(player, phase, nDef, preferWide = false) {
        const isHome = player.teamId === 'home';
        const probeX = isHome ? player.x + 12 : player.x - 12;
        let upCrowd = 0, downCrowd = 0;
        for (const opp of this.players) {
            if (opp.teamId === player.teamId || opp.position === 'GK') continue;
            if (Math.abs(opp.x - probeX) > 16) continue;
            if (opp.y < player.y) upCrowd++;
            else downCrowd++;
        }
        let dir;
        if (preferWide) dir = player.y < 50 ? -1 : 1;
        else if (upCrowd === downCrowd) dir = nDef ? (nDef.player.y > player.y ? -1 : 1) : (player.y < 50 ? 1 : -1);
        else dir = upCrowd < downCrowd ? -1 : 1;

        let span = 8;
        if (phase === 'building') span = 5;
        else if (phase === 'progressing') span = 9;
        else span = 7;
        return clamp(player.y + dir * span, 8, 92);
    }

    _getTeamBlockLines(teamId) {
        const isHome = teamId === 'home';
        const fwd = isHome ? 1 : -1;
        const phase = this._phase[teamId];
        const tSet = (this.tacticSettings && this.tacticSettings[teamId]) || {};
        const profile = this.getTacticProfile(teamId);
        // 팀별 고유 전술 라인 성향 반영
        const tacticLineBias = (profile.press - 0.62) * 10;
        const lineBias = (tSet.defensiveLine === 'high' ? 4 : (tSet.defensiveLine === 'low' ? -4 : 0)) + tacticLineBias;
        const ballX = this.ball.x;
        const haveBall = this._possession.teamId === teamId ||
            (this.ball.state === BallState.IN_FLIGHT && this.ball.lastOwner && this.ball.lastOwner.teamId === teamId);
        const threatX = !haveBall && this.ball.state === BallState.IN_FLIGHT && this.ball.targetPos
            ? this.ball.targetPos.x
            : ballX;

        let dfX, mfX, fwX;
        const tdState = (this._transitionDrive && this._transitionDrive[teamId]) ? this._transitionDrive[teamId] : null;
        const tdPush = tdState ? 6 : 0;
        if (haveBall) {
            // [미드필더 과도한 최전방 쏠림 방지: 미드필더는 중원/박스 외곽(2선)을 지키고 공격수와 명확한 간격 유지]
            if (phase === 'building') {
                mfX = isHome ? clamp(ballX + 10 + tdPush, 28, 54) : clamp(ballX - 10 - tdPush, 46, 72);
                fwX = isHome ? clamp(mfX + 19, 50, 72) : clamp(mfX - 19, 28, 50);
            } else if (phase === 'progressing' || phase === 'counter') {
                mfX = isHome ? clamp(ballX + 8 + tdPush * 0.6, 42, 70) : clamp(ballX - 8 - tdPush * 0.6, 30, 58);
                fwX = isHome ? clamp(ballX + 23, 60, 86) : clamp(ballX - 23, 14, 40);
            } else {
                const phasePush = phase === 'finalThird' ? 20 : 16;
                fwX = isHome ? clamp(ballX + 14 + phasePush, 74, 91)
                    : clamp(ballX - 14 - phasePush, 9, 26);
                // 파이널 서드에서 미드필더가 박스 외곽(2선, 62~78)까지 따라 올라와 공격 전개와 세컨드볼을 지원
                mfX = isHome ? clamp(ballX - 2, 62, 78) : clamp(ballX + 2, 22, 38);
            }
            // [안정적 레스트 디펜스] 공격 시 수비 라인은 전술 라인 설정에 맞춰 적정선(30~43) 유지
            const highCapHome = tSet.defensiveLine === 'high' ? 45 : (tSet.defensiveLine === 'low' ? 36 : 41);
            const highCapAway = tSet.defensiveLine === 'high' ? 55 : (tSet.defensiveLine === 'low' ? 64 : 59);
            dfX = isHome
                ? clamp(ballX > 50 ? 36 + (ballX - 50) * 0.14 : 26 + ballX * 0.20, 26, highCapHome)
                : clamp(ballX < 50 ? 64 - (50 - ballX) * 0.14 : 74 - (100 - ballX) * 0.20, highCapAway, 74);
        } else {
            // [전술별 수비 블록 및 전방 압박 라인 차별화]
            const isHighPressBlock = tSet.defensiveLine === 'high' || tSet.pressIntensity === 'aggressive';
            const isLowBlock = tSet.defensiveLine === 'low' || tSet.pressIntensity === 'cautious';
            if (isHome) {
                if (threatX < 28) {
                    dfX = clamp(threatX - 4.5, 7, 20);
                    mfX = clamp(dfX + 9.5, 16, 30);
                    fwX = clamp(mfX + 16, 34, 50);
                } else {
                    const maxDfHome = isHighPressBlock ? 44 : (isLowBlock ? 26 : 35);
                    const maxMfHome = isHighPressBlock ? 60 : (isLowBlock ? 38 : 48);
                    const maxFwHome = isHighPressBlock ? 82 : (isLowBlock ? 48 : 68);
                    dfX = clamp(16 + lineBias * 0.8 + (threatX - 28) * (isHighPressBlock ? 0.42 : (isLowBlock ? 0.18 : 0.32)), 12, maxDfHome);
                    mfX = clamp(dfX + (isHighPressBlock ? 14.5 : (isLowBlock ? 10.5 : 12.5)), 24, maxMfHome);
                    fwX = clamp(isLowBlock ? mfX + 11 : Math.max(mfX + 15, threatX - 2), 38, maxFwHome);
                }
            } else {
                if (threatX > 72) {
                    dfX = clamp(threatX + 4.5, 80, 93);
                    mfX = clamp(dfX - 9.5, 70, 84);
                    fwX = clamp(mfX - 16, 50, 66);
                } else {
                    const minDfAway = isHighPressBlock ? 56 : (isLowBlock ? 74 : 65);
                    const minMfAway = isHighPressBlock ? 40 : (isLowBlock ? 62 : 52);
                    const minFwAway = isHighPressBlock ? 18 : (isLowBlock ? 52 : 32);
                    dfX = clamp(84 - lineBias * 0.8 - (72 - threatX) * (isHighPressBlock ? 0.42 : (isLowBlock ? 0.18 : 0.32)), minDfAway, 88);
                    mfX = clamp(dfX - (isHighPressBlock ? 14.5 : (isLowBlock ? 10.5 : 12.5)), minMfAway, 76);
                    fwX = clamp(isLowBlock ? mfX - 11 : Math.min(mfX - 15, threatX + 2), minFwAway, 62);
                }
            }
        }

        return {
            dfX: clamp(dfX, 4, 96),
            mfX: clamp(mfX, 4, 96),
            fwX: clamp(fwX, 4, 96),
            haveBall
        };
    }

    // ─────────────────────────────────────────────────────────────
    //  [V3 CORE]  ON-BALL DECISION (build-up → progress → final)
    // ─────────────────────────────────────────────────────────────
    _onBallDecision(player) {
        if (player.position === 'GK') { this._gkAI(player); return; }

        const isHome = player.teamId === 'home';
        const tid = player.teamId;
        const goalX = isHome ? 100 : 0;
        const moveDir = isHome ? 1 : -1;
        const phase = this._phase[tid];
        const distToGoal = Math.abs(player.x - goalX);
        const behavior = this.getRoleBehavior(player.role);
        const onFlank = player.y < 25 || player.y > 75;
        const nDef = this._nearestOpponent(player);
        // 등 뒤에서 쫓아오는 수비수(ahead < -1.2, dist >= 2.6)는 전방 압박으로 간주하지 않아 돌파 중 주저함 방지
        const nDefAhead = nDef ? (isHome ? (nDef.player.x - player.x) : (player.x - nDef.player.x)) : 99;
        const underPressure = Boolean(nDef && (nDef.dist < 2.6 || (nDef.dist < 4.5 && nDefAhead >= -1.2)));
        const openForwardSpace = this._forwardClearSpace(player);
        const hasWideOpenSpace = !underPressure && openForwardSpace >= 11.5;
        const effectSpeed = this.getEffectiveStat(player, 'speed');
        const effDrib = this.getEffectiveStat(player, 'dribble');
        const isWinger = (behavior.hugLine && onFlank) || Math.abs(player.y - 50) > 20 || ['LW', 'RW', 'LM', 'RM'].includes(player.detailPosition);
        const isFlankWinger = isWinger || ['LW', 'RW', 'LM', 'RM'].includes(player.detailPosition);
        const isConfidentDribbler = isFlankWinger || player.position === 'FW' || effDrib >= 72 || ['AM', 'AP', 'MEZ', 'BBM', 'SS', 'IW', 'IF', 'W', 'CWB', 'WB'].includes(player.role);

        // [1단계] 패스 후보를 확인하기 전에 드리블을 강제하지 않는다.
        // 열린 공간이어도 팀의 첫 선택은 패스/재순환이어야 하며, 드리블은
        // 아래의 상황·역할 비교 로직을 통과한 경우에만 실행한다.
        if (!player._ballHoldTicks) player._ballHoldTicks = 0;
        player._ballHoldTicks++;
        player._dribbleCommit = 0;

        // 2) PASS OR DRIBBLE based on PHASE + role!
        const teammates = this.players.filter(p => p.teamId === tid && p !== player);
        let bestPassTarget = null;
        let bestPassScore = -Infinity;
        for (const tm of teammates) {
            const s = this._scorePass(player, tm, phase);
            if (s > bestPassScore) { bestPassScore = s; bestPassTarget = tm; }
        }

        // 빌드업/중원에서 전방 타겟이 3명 이상에게 완전히 포위됐을 때만 안전한 3선·2선 순환으로 전환한다.
        if (phase !== 'finalThird' && bestPassTarget) {
            const targetPressure = this.players.filter(opp =>
                opp.teamId !== tid &&
                opp.position !== 'GK' &&
                Math.hypot(opp.x - bestPassTarget.x, opp.y - bestPassTarget.y) < 8
            ).length;
            if (bestPassTarget.position === 'FW' && targetPressure >= 3 && bestPassScore < 20) {
                const safeTarget = this._findSafeCirculationTarget(player, phase);
                if (safeTarget && this._scorePass(player, safeTarget, phase) > -15) {
                    bestPassTarget = safeTarget;
                    bestPassScore = this._scorePass(player, safeTarget, phase);
                }
            }
        }
        if (!bestPassTarget || !Number.isFinite(bestPassScore)) {
            const safeTarget = this._findSafeCirculationTarget(player, phase);
            if (safeTarget) {
                bestPassTarget = safeTarget;
                bestPassScore = this._scorePass(player, safeTarget, phase);
            }
        }

        const killerPass = this._findKillerPassTarget(player, phase);
        if (killerPass && killerPass.score > bestPassScore + 6) {
            bestPassTarget = killerPass.target;
            bestPassScore = killerPass.score;
        }

        // [팀별 공격 스타일 & 전환 전술 연동]
        const myTactic = this.getTeamTactic(tid);
        const myTSet = (this.tacticSettings && this.tacticSettings[tid]) || {};
        const myLive = (this.liveDirectives && this.liveDirectives[tid]) || {};
        const progFromOwn = isHome ? player.x : (100 - player.x);
        const tdState = (this._transitionDrive && this._transitionDrive[tid]) ? this._transitionDrive[tid] : null;
        const isConservativeHold = Boolean(myLive.timeWasting || myLive.mentality === 'veryDefensive' || ['catenaccio', 'parkBus'].includes(myTactic));
        const inTransitionDrive = Boolean(tdState && tdState.ticks > 0 && !isConservativeHold);
        const isCounterStyle = ['counter', 'directCounter', 'lowBlockCounter'].includes(myTactic) ||
            (myTSet.offensiveTrans === 'counter' && ['longBall', 'routeOne', 'twoLine'].includes(myTactic));
        const isLongBallTactic = ['longBall', 'routeOne', 'twoLine'].includes(myTactic) || myTSet.passLength === 'direct';
        const isDirectBuildUpPhase = isLongBallTactic || (phase === 'building' && myTSet.buildUp === 'direct');
        const frontCrowdEarly = this._numOpponentsAhead(player, 10, 16);
        const mfNeedsMoreAdvanceBeforeLaunch = player.position === 'MF' && !isLongBallTactic && !isConservativeHold &&
            progFromOwn < (isCounterStyle ? 45 : 52) && (!tdState || tdState.mfLinks < 2 || progFromOwn < (isCounterStyle ? 42 : 46));

        if (isDirectBuildUpPhase && (phase === 'building' || phase === 'progressing' || phase === 'counter')) {
            const longBall = this._findLongBallTarget(player, phase);
            if (longBall && (player.position === 'DF' || longBall.score > bestPassScore + 2)) {
                bestPassTarget = longBall.target;
                bestPassScore = longBall.score + 14;
            }
        }
        if ((isCounterStyle || (myTSet.offensiveTrans === 'counter' && phase === 'counter')) &&
            !['longBall', 'routeOne', 'twoLine'].includes(myTactic) &&
            (phase === 'counter' || (isCounterStyle && phase === 'progressing'))) {
            // 역습 전환 시 자기 진영 깊숙이(44 미만)이고 앞이 열려 있으면 잠깐 전진/연계 후 찌르되, 44 이상에서는 즉시 역습 개시!
            const readyToLaunchCounter = player.position !== 'MF' || progFromOwn >= 44 || underPressure || frontCrowdEarly >= 2 || (tdState && tdState.mfLinks >= 1 && progFromOwn >= 40);
            if (readyToLaunchCounter) {
                const counterBurst = this.players.find(p =>
                    p.teamId === tid && p !== player && p.position === 'FW' && (p._fwMode === 'burst' || p.burstTimer > 0)
                ) || this.players.find(p => p.teamId === tid && p !== player && p.position === 'FW');
                if (counterBurst) {
                    const cs = this._scorePass(player, counterBurst, phase);
                    if (cs > bestPassScore - 15) {
                        bestPassTarget = counterBurst;
                        bestPassScore = cs + 22;
                    }
                }
            }
        }

        // Situation-first choice: compare best pass with carry value
        const passProb = this._calcPassProbV3(player, phase, underPressure, isWinger, distToGoal, nDef);
        const carryScore = this._scoreCarryChoice(player, phase, underPressure, isWinger, distToGoal, nDef);
        const bestTargetIsSupport = bestPassTarget &&
            Math.hypot(player.x - bestPassTarget.x, player.y - bestPassTarget.y) <= 24 &&
            this.players.filter(opp =>
                opp.teamId !== tid && opp.position !== 'GK' &&
                Math.hypot(opp.x - bestPassTarget.x, opp.y - bestPassTarget.y) < 9
            ).length <= 1;
        const combinationBonus = player.position === 'FW' && bestTargetIsSupport
            ? (underPressure ? 24 : 14)
            : 0;
        const isShortCombinationTactic = ['tikitaka', 'verticalTikitaka', 'possession'].includes(myTactic) || myTSet.passLength === 'short';
        const isHighCirculationTactic = isShortCombinationTactic || ['gegenpress', 'totalFootball', 'lavolpiana'].includes(myTactic);
        const tacticPassBonus = isShortCombinationTactic ? 14 : (isHighCirculationTactic ? 8 : 0);
        const passScore = (Number.isFinite(bestPassScore) ? bestPassScore * 0.72 : -999) + combinationBonus + tacticPassBonus + (passProb - 0.5) * 18;
        const isBuildUpFirstTactic = isHighCirculationTactic || isLongBallTactic;

        // 킥오프 직후에는 스트라이커가 혼자 질주하지 않고 먼저 빌드업을 시작한다.
        if (player._kickoffTicks > 0 && bestPassTarget && Number.isFinite(bestPassScore)) {
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }

        // [전환 전진 운반(Progressive Midfield Drive)]
        // - 앵커/홀딩 DM은 3선 보호를 위해 짧게(최대 2틱·4.2야드)만 전진해 각을 열고 앞선 CM/AM에게 빠르게 연결한다.
        // - CM/BBM/MEZ/AM 등은 앞이 열려 있으면 먼저 3~5틱 전진 운반으로 블록을 끌어올린 뒤 주고받거나 전방으로 쭉 뿌린다.
        // - 역습 전술은 짧고 빠르게 치고 나간 뒤 즉시 킬패스를 우선하며, 시간끌기/극수비 지시 시에는 발동하지 않는다.
        const isHoldingAnchorDM = player.position === 'MF' && (
            ['DM', 'CDM', 'ANC', 'HB', 'BWM', 'DLP', 'REG'].includes(player.role) ||
            ['CDM', 'DM'].includes(player.detailPosition)
        );
        let maxMfDriveDist = isHoldingAnchorDM ? 5.5 : (isCounterStyle ? 9.0 : (inTransitionDrive ? 15.0 : 12.5));
        let maxMfHoldTicks = isHoldingAnchorDM ? 3 : (isCounterStyle ? 4 : (inTransitionDrive ? 8 : 6));
        if (effDrib < 64) {
            maxMfDriveDist = Math.min(maxMfDriveDist, 7.5);
            maxMfHoldTicks = Math.min(maxMfHoldTicks, 4);
        }
        const hasOpenMidfieldRunway = player.position === 'MF' && !isLongBallTactic && !isConservativeHold &&
            !underPressure && frontCrowdEarly === 0 &&
            openForwardSpace >= 10.5 &&
            distToGoal > 20 && progFromOwn < (isHoldingAnchorDM ? 56 : 74) &&
            (player._dribbleDistance || 0) < maxMfDriveDist &&
            player._ballHoldTicks <= maxMfHoldTicks;
        const bestPassIsGoodForwardMF = bestPassTarget && bestPassTarget.position === 'MF' &&
            (isHome ? (bestPassTarget.x - player.x) : (player.x - bestPassTarget.x)) >= 5.5 &&
            Math.hypot(bestPassTarget.x - player.x, bestPassTarget.y - player.y) <= 22 &&
            bestPassScore >= 46;
        const hasBurstKiller = killerPass && killerPass.target &&
            (killerPass.target._fwMode === 'burst' || killerPass.target.burstTimer > 0) &&
            killerPass.score >= 66 && progFromOwn >= 42;
        const hasImmediateKillerFinish = hasBurstKiller || (killerPass && killerPass.score >= 72 && progFromOwn >= 44);
        if (hasOpenMidfieldRunway && !hasImmediateKillerFinish) {
            // 전진하는 동료 MF와 주고받을 타이밍(DM은 1틱, 일반 MF는 2틱 이상 몰았을 때)이 아니면 먼저 앞으로 치고 나간다.
            const readyToHandOff = bestPassIsGoodForwardMF && (
                isHoldingAnchorDM
                    ? player._ballHoldTicks >= 1
                    : (player._ballHoldTicks >= 2 && (player._dribbleDistance || 0) >= 3.5)
            );
            if (!readyToHandOff) {
                player._dribbleCommit = isHoldingAnchorDM ? 1 : 2;
                if (!isHoldingAnchorDM && player.burstTimer <= 0 && inTransitionDrive && effDrib >= 68) player.burstTimer = 6;
                this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
                return;
            }
        }

        // [6단계] 역습 전환 시 스트라이커 단독 질주 억제 & 열린 전방 동료에게 즉시 킬패스 방출
        if (phase === 'counter' && bestPassTarget && Number.isFinite(bestPassScore)) {
            const isFwd = Math.abs(bestPassTarget.x - goalX) < distToGoal - 2.0;
            const passDistNow = Math.hypot(bestPassTarget.x - player.x, bestPassTarget.y - player.y);
            const skipEarlyLaunch = mfNeedsMoreAdvanceBeforeLaunch && bestPassTarget.position === 'FW' && passDistNow > 22 && !underPressure && frontCrowdEarly <= 1;
            if (isFwd && !underPressure && !skipEarlyLaunch) {
                this._executePassV3(player, bestPassTarget, phase);
                return;
            }
        }
        const carryPassIsTooDeep = bestPassTarget &&
            Math.abs(bestPassTarget.x - goalX) > distToGoal + 8;
        const longCarryPassChance = bestPassTarget && player._dribbleDistance > 20
            ? clamp((player._dribbleDistance - 20) * 0.012, 0, 0.38)
            : 0;
        if (longCarryPassChance > 0 && !carryPassIsTooDeep &&
            passScore >= carryScore - 18 && Math.random() < longCarryPassChance) {
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }

        // [긴급 슈팅] 골문 정면 바로 앞 (실제 골포스트 폭 안쪽의 확실한 탭인만 허용, 사각 슈팅 금지)
        const shotGeom = this._getShotGeometry(player, goalX);
        const dYToGoal = shotGeom.dY;
        const shotAngleToGoal = shotGeom.shotAngle;
        if (distToGoal <= 5.0 && dYToGoal <= 6.2 && shotGeom.laneBlockers === 0 && player.position !== 'GK') {
            this._attemptShoot(player, goalX);
            return;
        }

        // 컷백 및 크로스 기회 감지: 엔드라인/측면에서 페널티 박스 및 아크 정면 2선으로 꺾어주거나 올려주는 찬스
        const isCutback = distToGoal <= 24 && Math.abs(player.y - 50) > 14 &&
            bestPassTarget && (Math.abs(bestPassTarget.x - goalX) <= 22) &&
            (Math.abs(bestPassTarget.y - 50) <= 20) &&
            (Math.abs(bestPassTarget.x - goalX) >= distToGoal - 2);
        const isCross = distToGoal <= 36 && Math.abs(player.y - 50) > 16 &&
            bestPassTarget && (Math.abs(bestPassTarget.x - goalX) <= 19) &&
            (Math.abs(bestPassTarget.y - 50) <= 20) &&
            (Math.abs(bestPassTarget.x - goalX) < distToGoal + 2);
        const bestPassIsRetreat = bestPassTarget &&
            Math.abs(bestPassTarget.x - goalX) > distToGoal + 1.5 &&
            !isCutback && !isCross;
        const bestPassIsSideways = bestPassTarget &&
            !bestPassIsRetreat && !isCutback && !isCross &&
            Math.abs(bestPassTarget.x - goalX) >= distToGoal - 2.5;

        // [공격 다변화: 아크 정면 2선 중거리 슈팅 & ZD 감아차기 (17 ~ 28m, 각도와 슛 코스가 열린 정면/하프스페이스 한정)]
        if (distToGoal >= 17 && distToGoal <= 28 && !shotGeom.isDeadAngle && shotAngleToGoal <= 0.48 && shotGeom.laneBlockers === 0 && player.position !== 'DF' && player.position !== 'GK') {
            const effSh = this.getEffectiveStat(player, 'shooting');
            const frontCrowd = this._numOpponentsAhead(player, 8, 15);
            const oppTSet = (this.tacticSettings && this.tacticSettings[tid === 'home' ? 'away' : 'home']) || {};
            const isOppLowBlock = oppTSet.defensiveLine === 'low' || this.players.filter(q => q.teamId !== tid && q.position === 'DF' && Math.abs(q.x - goalX) < 22).length >= 4;
            const traits = player.traits || [];
            const hasFinesse = traits.some(t => t.includes('예리한 감아차기') || t.includes('감아차기'));
            const hasPowerShot = traits.some(t => t.includes('파워슛') || t.includes('빨랫줄 슈팅'));
            const isLongShotRole = behavior.longShotBias || ['AP', 'AM', 'BBM', 'MEZ', 'CM', 'IW', 'IF', 'SS'].includes(player.role);

            // 공격수(FW)는 박스 안 침투를 우선하고, 2선(MF) 및 슈팅 특화 롤 중심으로 절제된 중거리 시도
            let longShotProb = player.position === 'MF'
                ? (effSh >= 74 ? 0.075 : 0.045)
                : (effSh >= 78 ? 0.032 : 0.018);
            if (player.position === 'MF' && !underPressure && frontCrowd <= 1) longShotProb += 0.045;
            else if (isFlankWinger && dYToGoal <= 16 && !underPressure && frontCrowd <= 1) longShotProb += 0.025;
            if (isOppLowBlock) longShotProb += 0.025;
            if (hasFinesse || hasPowerShot) longShotProb += 0.030;
            if (isLongShotRole) longShotProb += 0.020;
            if (frontCrowd >= 2 || underPressure) longShotProb *= 0.45;

            // 각도가 좁아질수록 중거리 슛 확률 급감 (측면에서는 크로스/패스/컷인 우선)
            const longAngleScale = clamp(1.0 - (shotAngleToGoal / 0.62) * 0.85, 0.08, 1.0);
            const longMod = (typeof MatchTuning !== 'undefined' && MatchTuning.longShotSuppression !== undefined)
                ? MatchTuning.longShotSuppression : 0.52;
            const freqMod = (typeof MatchTuning !== 'undefined' && MatchTuning.shotFrequencyMultiplier !== undefined)
                ? MatchTuning.shotFrequencyMultiplier : 0.88;
            longShotProb *= longAngleScale * longMod * freqMod;

            if (effSh >= 60 && longShotProb > 0 && Math.random() < longShotProb) {
                this._attemptShoot(player, goalX);
                if (hasFinesse) {
                    this.eventsQueue.push({ type: 'shoot', player: player.name, desc: ` ${player.name}, 수비 틈 사이로 환상적인 궤적의 ZD 감아차기 슈팅!!` });
                } else if (hasPowerShot) {
                    this.eventsQueue.push({ type: 'shoot', player: player.name, desc: ` ${player.name}, 아크 정면에서 골문을 찢을 듯한 벼락 레이저 파워슛!!` });
                } else {
                    this.eventsQueue.push({ type: 'shoot', player: player.name, desc: ` ${player.name}, 아크 정면에서 기습 중거리 슈팅!!` });
                }
                return;
            }
        }

        const frontCrowdPre = this._numOpponentsAhead(player, 10, 12);
        // 티키타카/점유는 전진·연결 패스를 우선하되, 앞 공간이 크게 열려있으면 주저하지 않고 먼저 치고 나가 수비를 끌어낸다.
        const isForwardCandidate = bestPassTarget && Math.abs(bestPassTarget.x - goalX) < distToGoal - 3.0;
        const allowFirstTouchHold = !underPressure && frontCrowdPre === 0 &&
            player.position !== 'DF' && distToGoal > 18 &&
            (player._ballHoldTicks <= 2 || (hasWideOpenSpace && player._ballHoldTicks <= 5 && !isForwardCandidate)) &&
            !(killerPass && killerPass.score >= 70) &&
            !(isForwardCandidate && passScore >= 72);
        if (isShortCombinationTactic && bestPassTarget && Number.isFinite(bestPassScore) &&
            !bestPassIsRetreat && !allowFirstTouchHold &&
            !(hasWideOpenSpace && bestPassIsSideways && player.position !== 'DF') &&
            (!underPressure || passScore >= carryScore - 8) &&
            (isForwardCandidate || underPressure || frontCrowdPre > 0 || player._ballHoldTicks >= 3) &&
            passScore >= carryScore + 6) {
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }

        // [슈팅 판단 개선] 페널티 박스 안 (distToGoal <= 22) 의사결정:
        if (distToGoal <= 22 && player.position !== 'GK') {
            // 슈팅 직전 코앞(2.1m 이내) 밀착 수비수만 저지 시도
            if (nDef && nDef.dist < 2.1 && !player._protectionTicks) {
                const defTackleStat = this.getEffectiveStat(nDef.player, 'tackle') || this.getEffectiveStat(nDef.player, 'defense');
                if (Math.random() * 100 < clamp(22 + (defTackleStat - 65) * 0.35, 16, 48)) {
                    if (this._attemptTackle(nDef.player, player)) return;
                }
            }

            const sc = this._shootChance(player, goalX, distToGoal);
            const clearSight = shotGeom.laneBlockers === 0 && !this._isFrontalBlocked(player, goalX);
            const isCentralST = player.position === 'FW' && !isFlankWinger && Math.abs(player.slotY - 50) <= 15;
            const isAttackingWideOrAM = isFlankWinger || ['AM', 'AP', 'SS', 'IW', 'IF', 'W', 'BBM', 'MEZ', 'LM', 'RM'].includes(player.role);
            const roleShotBonus = isCentralST ? 16 : (isAttackingWideOrAM ? 16 : (player.position === 'MF' ? 13 : 8));
            // 골대 개방각과 슛 코스 차단 여부를 엄격 반영 (없는 각에서는 슛 금지 -> 컷백·크로스·안쪽 드리블)
            const isVeryNarrowAngle = shotGeom.isDeadAngle;
            const narrowAnglePenalty = dYToGoal > 7.0 && shotAngleToGoal > 0.42
                ? (shotAngleToGoal - 0.42) * 55
                : 0;
            const blockerPenalty = shotGeom.laneBlockers * (distToGoal > 8 ? 22 : 10);
            const shootScore = sc * 100 + roleShotBonus + (clearSight ? 12 : 0) - (underPressure ? 8 : 0) - narrowAnglePenalty - blockerPenalty;
            const shootThreshold = distToGoal <= 8 ? 30 : (distToGoal <= 14 ? 40 : (distToGoal <= 19 ? 49 : 57));

            // 컷백이나 크로스: 각도가 좁은 측면/엔드라인일수록 직접 슈팅 대신 중앙 컷백/크로스 적극 선택
            if ((isCutback || isCross) && (isVeryNarrowAngle || (dYToGoal > 14 && passScore >= carryScore - 14 && (distToGoal > 10 || shotAngleToGoal > 0.58 || Math.random() < 0.70)))) {
                this._executePassV3(player, bestPassTarget, phase);
                return;
            }

            // 중앙 ST가 수비 압박을 받을 때 2선/윙어 오픈 동료에게 레이오프·연계 허용 (스트라이커 단독 슈팅 독점 완화)
            const isTargetOpenNonST = bestPassTarget && bestPassTarget !== player &&
                (bestPassTarget.position === 'MF' || ['LW', 'RW', 'LM', 'RM'].includes(bestPassTarget.detailPosition) || ['IW', 'IF', 'W', 'AM', 'AP', 'SS', 'BBM', 'MEZ'].includes(bestPassTarget.role)) &&
                Math.abs(bestPassTarget.x - goalX) <= 21 && Math.abs(bestPassTarget.y - 50) <= 19 &&
                this.players.filter(o => o.teamId !== tid && o.position !== 'GK' && Math.hypot(o.x - bestPassTarget.x, o.y - bestPassTarget.y) < 6.5).length === 0;
            if (isCentralST && isTargetOpenNonST && (underPressure || shotGeom.laneBlockers >= 1 || (distToGoal > 12 && Math.random() < 0.28))) {
                this._executePassV3(player, bestPassTarget, phase);
                return;
            }

            // 골문 앞 탭인/오픈 찬스 타겟 확인
            const isTargetForwardOrBox = bestPassTarget && (
                isCutback || isCross ||
                ((Math.abs(bestPassTarget.x - goalX) <= distToGoal + 1.0) && Math.abs(bestPassTarget.y - 50) <= 20)
            );
            const isPassBetterFinish = bestPassTarget && (
                isCutback || isCross ||
                ((Math.abs(bestPassTarget.x - goalX) < distToGoal - 5.5) && Math.abs(bestPassTarget.y - 50) < 14 && (Math.abs(player.y - 50) > 14 || !clearSight)) ||
                (shotAngleToGoal > 0.62 && Math.abs(bestPassTarget.y - 50) < dYToGoal - 5 && Math.abs(bestPassTarget.x - goalX) <= 18)
            );

            // 박스 안 정면이 열렸거나 슈팅 점수가 임계값을 넘으면 슈팅 (단, 사각이거나 슛 코스가 막혀있으면 슈팅 억제 -> 패스/드리블!)
            const isClearCloseTapIn = distToGoal <= 6.5 && dYToGoal <= 6.5 && shotGeom.laneBlockers === 0;
            const shotLanePlayable = shotGeom.laneBlockers === 0 || (distToGoal <= 7.5 && dYToGoal <= 7.0);
            if (!isVeryNarrowAngle && shotLanePlayable && (isClearCloseTapIn || ((shootScore >= shootThreshold) && (!isPassBetterFinish || (clearSight && distToGoal <= 15 && shotAngleToGoal <= 0.55) || Math.random() < (shotGeom.isTightAngle ? 0.18 : 0.62))))) {
                this._attemptShoot(player, goalX);
                return;
            }

            // 앞이 열려 있고 더 좋은 각도/거리로 파고들 수 있으면 주저하며 패스하지 말고 과감히 박스 안으로 전진 돌파!
            const canDriveIntoBox = !underPressure && openForwardSpace >= 7.5 && distToGoal > 8.0 && !isPassBetterFinish && (!isVeryNarrowAngle || dYToGoal <= 24);
            if (canDriveIntoBox && (!isVeryNarrowAngle || !isTargetForwardOrBox)) {
                player._dribbleCommit = 2;
                if (player.burstTimer <= 0 && isConfidentDribbler) player.burstTimer = 8;
                this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
                return;
            }

            // 동료가 더 좋은 골문 앞 위치에 있으면 패스 (각도가 좁을수록 패스 선호)
            if (bestPassTarget && (isTargetForwardOrBox || isVeryNarrowAngle) && (isPassBetterFinish || isVeryNarrowAngle || passScore >= carryScore - 4)) {
                this._executePassV3(player, bestPassTarget, phase);
                return;
            }

            // 각도를 열기 위한 짧은 드리블 돌파
            this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
            return;
        }

        const frontCrowd = this._numOpponentsAhead(player, 10, 10);
        const roleCanCarry = player.position === 'FW' ||
            isFlankWinger ||
            ['CM', 'BBM', 'MEZ'].includes(player.role) ||
            ['AM', 'AP', 'SS', 'IW', 'IF', 'W', 'WB', 'CWB'].includes(player.role);
        const isCentralForward = player.position === 'FW' && !isFlankWinger;
        const clearForwardRun = !underPressure && frontCrowd === 0 &&
            !this._isFrontalBlocked(player, goalX);

        // 전방이 완전히 비어 있을 때는 안전한 후퇴/횡패스가 전진 돌파 판단을 덮어쓰지 못하게 한다.
        const hasClear1v1Runway = !underPressure &&
            (frontCrowd === 0 || openForwardSpace >= 11.5) &&
            !this._isFrontalBlocked(player, goalX) &&
            distToGoal > 12 &&
            player.position !== 'DF';
        if (hasClear1v1Runway && (bestPassIsRetreat || bestPassIsSideways || !bestPassTarget)) {
            if (!roleCanCarry && !hasWideOpenSpace) {
                if (bestPassTarget) this._executePassV3(player, bestPassTarget, phase);
                return;
            }
            player._dribbleCommit = 2;
            if (player.burstTimer <= 0 && isConfidentDribbler) player.burstTimer = 10;
            this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
            return;
        }

        // 넓은 전방 공간이 열려 있으면(11.5야드 이상) 확실한 킬패스가 아닌 이상 주저하지 않고 전진 운반!
        const hasSuperiorForwardPass = Boolean(
            (killerPass && killerPass.score >= 66) ||
            (isForwardCandidate && bestPassTarget && passScore >= carryScore + 12)
        );
        if (hasWideOpenSpace && player.position !== 'DF' && !isConservativeHold && !hasSuperiorForwardPass &&
            (roleCanCarry || openForwardSpace >= 14.0)) {
            player._dribbleCommit = 2;
            if (player.burstTimer <= 0 && isConfidentDribbler) player.burstTimer = 9;
            this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
            return;
        }

        // 방금 태클을 이겨내거나 볼을 탈환한 직후(_protectionTicks / burstTimer)에는 무조건 백패스하지 않고 전진/돌파 우선
        const justWonOrBeatTackle = (player._protectionTicks > 0 || player.burstTimer > 0) && player.position !== 'DF';
        if (justWonOrBeatTackle && bestPassIsRetreat && roleCanCarry && !this._isFrontalBlocked(player, goalX)) {
            player._dribbleCommit = 2;
            this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
            return;
        }

        // 앞이 열려있거나 측면 윙어가 1v1 찬스를 맞이했을 때는 자신감 있게 전진 드리블 선택 (패스와 균형 유지)
        const midfielderCarryBias = ['CM', 'BBM', 'MEZ'].includes(player.role) &&
            !underPressure && frontCrowd === 0 && phase !== 'finalThird' &&
            carryScore >= passScore + 4;
        const wingerDribbleBias = isFlankWinger && (!underPressure || !nDef || nDef.dist >= 4.5) && frontCrowd <= 1 && distToGoal <= 56 && carryScore >= passScore - 6;
        const forwardDribbleBias = isCentralForward && clearForwardRun &&
            (distToGoal <= 26 || carryScore >= passScore + 2);
        const shouldHoldTouchCarry = !underPressure && frontCrowd === 0 &&
            distToGoal > 24 &&
            player._ballHoldTicks <= 1 &&
            (!bestPassTarget || bestPassIsRetreat || passScore < 52);
        if (bestPassTarget && (!isCutback && !isCross) &&
            (roleCanCarry || (!underPressure && frontCrowd === 0)) &&
            (shouldHoldTouchCarry ||
             (player.position !== 'DF' &&
              (!isBuildUpFirstTactic || bestPassIsRetreat || passScore < carryScore - 4) &&
              (wingerDribbleBias || midfielderCarryBias || forwardDribbleBias)))) {
            player._dribbleCommit = isFlankWinger ? 2 : 1;
            if (player.burstTimer <= 0 && isConfidentDribbler && !underPressure && frontCrowd <= 1) player.burstTimer = 9;
            this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
            return;
        }

        // [4단계] 볼 순환(Circulation) & 패스 전개 (패스 우선순위: 전진 > 지원 > 원투 > 재순환 > 최후 수단 드리블)
        if (bestPassTarget && Number.isFinite(bestPassScore) && (
            passScore >= carryScore - (isShortCombinationTactic ? 12 : (isHighCirculationTactic ? 6 : 2)) ||
            (player.position === 'DF' && (underPressure || frontCrowd > 0 || !shouldHoldTouchCarry)) ||
            underPressure || (isBuildUpFirstTactic && phase === 'building' && (passScore >= 32 || frontCrowd > 0)))) {
            const isBackwardPass = Math.abs(bestPassTarget.x - goalX) > distToGoal + 1.5;
            // 공격 및 중원 전개(distToGoal <= 55) 중 백패스를 선택하려 할 때, 전방/동일선상 대안이 있으면 우선!
            if ((player.position === 'FW' || distToGoal <= 55) && isBackwardPass && !isCutback && !isCross) {
                let forwardAlt = null;
                let forwardAltScore = -Infinity;
                for (const tm of teammates) {
                    const tmDistToGoal = Math.abs(tm.x - goalX);
                    if (tmDistToGoal <= distToGoal + 1.5) {
                        const s = this._scorePass(player, tm, phase);
                        if (s > forwardAltScore) {
                            forwardAltScore = s;
                            forwardAlt = tm;
                        }
                    }
                }
                if (forwardAlt && forwardAltScore >= 16) {
                    this._executePassV3(player, forwardAlt, phase);
                    return;
                }
                // 전진 선택지가 없고 방금 태클을 이겨낸 상황이면 무리한 백패스 대신 전진 드리블 시도
                if (justWonOrBeatTackle && roleCanCarry && distToGoal > 16) {
                    this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
                    return;
                }
                // 전진 선택지가 없으면 안전한 2선/3선 재순환 실행
                this._executePassV3(player, bestPassTarget, phase);
                return;
            }
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }

        // 4) 최후의 수단: 패스 선택지가 전혀 없거나 극도로 불리할 때만 드리블 carry / 볼 보호
        if (bestPassTarget && Number.isFinite(bestPassScore) && !roleCanCarry) {
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }
        if (bestPassTarget && Number.isFinite(bestPassScore) && (player.position === 'FW' && (underPressure || frontCrowd >= 2))) {
            // [6단계] 고립된 스트라이커(ST)는 무리한 단독 돌파 대신 원터치 벽패스/지원 패스 선택!
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }
        if (bestPassTarget && Number.isFinite(bestPassScore) && (!underPressure && frontCrowd >= 2)) {
            // 전방이 밀집 수비로 꽉 막혔을 때는 무리한 단독 드리블 대신 패스 선택!
            this._executePassV3(player, bestPassTarget, phase);
            return;
        }
        player._dribbleCommit = player.position === 'DF' ? 0 : 1;
        if (player.burstTimer <= 0 && isConfidentDribbler && !underPressure) player.burstTimer = 8;
        this._dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effectSpeed);
    }

    _gkAI(gk) {
        const under = this._isUnderPressure(gk);
        const tid = gk.teamId;
        const isHome = tid === 'home';
        gk._holdTicks = (gk._holdTicks || 0) + 1;
        gk.vx *= 0.35; gk.vy *= 0.35;
        const homeX = gk.baseX || (isHome ? 4.0 : 96.0);
        gk.x += (homeX - gk.x) * 0.22 + gk.vx;
        gk.y += (clamp(50 + (this.ball.y - 50) * 0.10, 42, 58) - gk.y) * 0.22 + gk.vy;
        gk.facing = isHome ? 0 : Math.PI;
        if (this.ball.owner === gk) { this.ball.x = gk.x; this.ball.y = gk.y; }

        // GK도 1~2틱 주변을 스캔한 뒤 배급 (강한 압박 시에는 즉시 배급)
        if (!under && gk._holdTicks < 3) return;

        const mates = this.players.filter(p => p.teamId === tid && p !== gk);
        const opps = this.players.filter(p => p.teamId !== tid && p.position !== 'GK');
        const minOppDist = (m) => {
            let best = 999;
            for (const o of opps) {
                const d = Math.hypot(o.x - m.x, o.y - m.y);
                if (d < best) best = d;
            }
            return best;
        };

        // 마킹이 느슨한 DF/MF 중 가장 안전한 빌드업 대상 선택 (전방 압박 시 미드필더/장거리 배급)
        const candidates = mates
            .filter(m => m.position === 'DF' || m.position === 'MF')
            .map(m => {
                const openSpace = minOppDist(m);
                const d = Math.hypot(m.x - gk.x, m.y - gk.y);
                const roleBonus = (m.position === 'DF' && ['CD', 'BPD', 'NCB'].includes(m.role)) ? 8 : (m.position === 'DF' ? 5 : 2);
                const distPenalty = d > 48 ? (d - 48) * 0.5 : 0;
                return { m, score: openSpace * 2.2 + roleBonus - distPenalty };
            })
            .sort((a, b) => b.score - a.score);

        let target = candidates.length ? candidates[0].m : mates[0];
        if (target) {
            gk._holdTicks = 0;
            this._executePassV3(gk, target, 'building');
            return;
        }
    }

    _isUnderPressure(player) {
        return this.players.some(p => p.teamId !== player.teamId && Math.hypot(p.x - player.x, p.y - player.y) < 4.8);
    }

    _nearestOpponent(player) {
        let best = null, bd = 9999;
        for (const p of this.players) {
            if (p.teamId === player.teamId) continue;
            if (p.position === 'GK') continue;
            const d = Math.hypot(p.x - player.x, p.y - player.y);
            if (d < bd) { bd = d; best = p; }
        }
        return best ? { player: best, dist: bd } : null;
    }

    _findSafeCirculationTarget(from, phase) {
        const teammates = this.players.filter(p =>
            p.teamId === from.teamId &&
            p !== from &&
            p.position !== 'GK' &&
            (p.position === 'DF' || p.position === 'MF')
        );
        let best = null;
        let bestScore = -Infinity;
        let fallback = null;
        let fallbackScore = -Infinity;
        for (const to of teammates) {
            const score = this._scorePass(from, to, phase);
            if (!Number.isFinite(score)) continue;
            const nearOpponents = this.players.filter(opp =>
                opp.teamId !== from.teamId &&
                opp.position !== 'GK' &&
                Math.hypot(opp.x - to.x, opp.y - to.y) < 9
            ).length;

            const goalX = from.teamId === 'home' ? 100 : 0;
            const fromDist = Math.abs(from.x - goalX);
            const toDist = Math.abs(to.x - goalX);
            const isBackwardOrLateral = toDist >= fromDist - 1;
            const supportBonus = isBackwardOrLateral ? 28 : 0;
            const sameChannelBonus = Math.abs(to.y - from.y) <= 26 ? 10 : 0;
            const safeScore = score + supportBonus + sameChannelBonus - nearOpponents * 20;
            if (safeScore > fallbackScore) {
                fallbackScore = safeScore;
                fallback = to;
            }
            if (nearOpponents >= 2) continue;
            if (safeScore > bestScore) {
                bestScore = safeScore;
                best = to;
            }
        }
        return best || fallback;
    }

    // ─────────────────────────────────────────────────────────────
    //  PASS SCORING + PROBABILITY V3 (FLOW AWARE!)
    // ─────────────────────────────────────────────────────────────
    _scorePass(from, to, phase) {
        const isHome = from.teamId === 'home';
        const tid = from.teamId;
        const tSettings = (this.tacticSettings && this.tacticSettings[tid]) ? this.tacticSettings[tid] : {};
        const goalX = isHome ? 100 : 0;
        const dist = Math.hypot(from.x - to.x, from.y - to.y);
        const dFromGoal = Math.abs(from.x - goalX);
        const dToGoal = Math.abs(to.x - goalX);
        const forward = dToGoal < dFromGoal - 1;
        const back = dToGoal > dFromGoal + 1.5;
        const later = !forward && !back;
        const fromUnderPressure = this.players.some(opp =>
            opp.teamId !== tid &&
            opp.position !== 'GK' &&
            Math.hypot(opp.x - from.x, opp.y - from.y) < 7.5
        );

        // Lane check: immediate passer-side block vs partial lane congestion
        let laneBlock = 0;
        let hardExitBlocked = false;
        for (const opp of this.players) {
            if (opp.teamId === tid) continue;
            if (opp.position === 'GK') continue;
            const tx = to.x - from.x, ty = to.y - from.y;
            const len2 = tx * tx + ty * ty;
            if (len2 < 0.01) continue;
            const t = clamp(((opp.x - from.x) * tx + (opp.y - from.y) * ty) / len2, 0, 1);
            const cx = from.x + t * tx, cy = from.y + t * ty;
            const dLine = Math.hypot(opp.x - cx, opp.y - cy);
            if (dLine < 2.2 && t > 0.05 && t < 0.45) hardExitBlocked = true;
            if (dLine < 3.2) laneBlock += 1;
        }
        // 패서 바로 앞 출발 길목이 완전히 막혔거나 3명 이상이 겹친 경로만 제외하고, 1~2명 경합은 점수로 차등 평가한다.
        if (hardExitBlocked || laneBlock >= 3) return -Infinity;

        // Space around receiver
        let oppNearRecv = 0;
        for (const opp of this.players) {
            if (opp.teamId === tid || opp.position === 'GK') continue;
            if (Math.hypot(opp.x - to.x, opp.y - to.y) < 7.5) oppNearRecv++;
        }

        const isDirectBuildUp = tSettings.buildUp === 'direct' || tSettings.passLength === 'direct';
        const isLinkupTarget = to._fwMode === 'linkup' || to._comingShort;
        const isBurstTarget = to._fwMode === 'burst' || to.burstTimer > 0;
        let score = 0;
        if (phase === 'building' && to.position === 'FW' && !isDirectBuildUp && !isLinkupTarget && !isBurstTarget) {
            score -= 22;
        }
        if (oppNearRecv >= 2) {
            if (phase !== 'finalThird' && to.position === 'FW' && !isLinkupTarget && !isBurstTarget) {
                score -= 28;
            } else {
                score -= (phase === 'finalThird' ? 18 : 34);
            }
        }
        if (oppNearRecv >= 3 && phase !== 'finalThird') score -= 35;

        // [공격 다변화: 컷백, 크로스, 사이드 체인지 전환, 2대1 원투 연계 판별]
        const isCutbackCandidate = (dFromGoal <= 24 && Math.abs(from.y - 50) > 14 && dToGoal <= 26 && Math.abs(to.y - 50) <= 26 && dToGoal >= dFromGoal - 2);
        const isCrossCandidate = (dFromGoal <= 36 && Math.abs(from.y - 50) > 16 && dToGoal <= 22 && Math.abs(to.y - 50) <= 26 && dToGoal < dFromGoal + 2);
        const isBoxEntryToMid = (phase === 'finalThird' && dFromGoal <= 30 && dToGoal <= 26 && Math.abs(to.y - 50) <= 26 && to.position === 'MF');
        const isSwitchPlay = Math.abs(from.y - 50) > 18 && Math.abs(to.y - 50) > 18 && (Math.sign(from.y - 50) !== Math.sign(to.y - 50)) && dist > 28;
        const isOneTwoCandidate = from._receivedFromId && to.id === from._receivedFromId;

        // [4단계] 후퇴 패스 정상화: 과도한 후퇴만 제한하고 적당한 후퇴/재순환은 허용
        if (back && !isCutbackCandidate) {
            if (dFromGoal <= 18 && (dToGoal - dFromGoal > 10 || to.position === 'DF')) return -Infinity;
            if (from.position === 'FW' && to.position === 'DF' && dToGoal - dFromGoal > 16) return -Infinity;
            if (to.position === 'GK' && dFromGoal <= 55) return -Infinity;
        }

        // [장거리 패스 감점 강화 & 탁구 축구 억제]
        if (dist < 5) score -= 8;
        if (dist > 45) score -= ((dist - 45) * 1.8 + 24);
        else if (dist > 28) score -= ((dist - 28) * 1.1 + 8);

        // [대각선/사이드 전환 정상화: 빈 반대 측면으로의 전환 허용 + 짧은 인접 연계 균형]
        const yShift = Math.abs(to.y - from.y);
        const isSameOrAdjChannel = yShift <= 28;
        const isShortCombination = dist >= 5 && dist <= 24 && yShift <= 24 && laneBlock === 0;
        const isSafeSupportTarget = oppNearRecv <= 1 && isShortCombination;
        if (isCrossCandidate || isCutbackCandidate || isBoxEntryToMid) {
            // 박스 안 크로스·컷백·2선 아크 투입은 yShift 감점 면제
        } else if (isSwitchPlay && oppNearRecv === 0 && laneBlock === 0 && this.getEffectiveStat(from, 'passing') >= 70) {
            // 반대 측면에 노마크 동료가 열려 있으면 스위치 플레이(사이드 체인지) 우대!
            score += 14;
        } else {
            if (yShift > 42) score -= 18;
            else if (yShift > 28) score -= 8;
            else if (dist <= 22) score += 12;
        }

        // [밑에서 받으러 오는 선수(Check-to-Ball / Link-up) 패스 우대]
        if ((to._fwMode === 'linkup' || to._comingShort) && isSameOrAdjChannel && dist >= 6 && dist <= 26 && laneBlock === 0 && !back) {
            score += 36;
        }

        // 공격수도 고립되면 돌파보다 벽패스/원투패스를 선택할 수 있어야 한다.
        if (from.position === 'FW' && isSafeSupportTarget && !back) {
            if (to.position === 'MF') score += 16;
            else if (to.position === 'FW') score += 14;
            else if (to.position === 'DF' && fromUnderPressure) score += 10;
        }
        if (from.position === 'FW' && isOneTwoCandidate && !back) score += 16;

        // [4단계] 삼각형 유지 보너스: from과 to 사이에 제3의 아군이 삼각형(열린 패스 각도)을 형성할 때
        const matesPool = this.players.filter(p => p.teamId === tid && p !== from && p !== to && p.position !== 'GK');
        const hasTriangleSupport = matesPool.some(tm => {
            const d1 = Math.hypot(from.x - tm.x, from.y - tm.y);
            const d2 = Math.hypot(to.x - tm.x, to.y - tm.y);
            if (d1 < 5 || d1 > 22 || d2 < 5 || d2 > 22) return false;
            const area = Math.abs((to.x - from.x) * (tm.y - from.y) - (to.y - from.y) * (tm.x - from.x));
            return area > 24;
        });
        if (hasTriangleSupport && dist <= 24 && laneBlock === 0) {
            score += 16;
        }

        // [볼 순환(Possession Circulation) & 전개 템포 조절]
        const isFrontBlocked = this._isFrontalBlocked(from, goalX);
        const frontDefCount = this._numOpponentsAhead(from, 8, 14);
        const myTSet = (this.tacticSettings && this.tacticSettings[tid]) || {};
        const isLowTempo = myTSet.tempo === 'slow' || myTSet.tempo === 'standard' || myTSet.tempo === 'low' || myTSet.tempo === 'normal';

        if (forward) {
            score += phase === 'building' ? 24 : (phase === 'progressing' ? 40 : 48);
        } else if (later) {
            // 횡패스: 피치를 길게 가로지르지 않는 인접 동료(yShift <= 24)에게 순환 보너스 부여
            if ((isFrontBlocked || frontDefCount >= 2 || fromUnderPressure) && yShift <= 24) {
                if (oppNearRecv === 0) score += 26;
                else score += 12;
            } else {
                score += (isLowTempo && phase === 'building' && yShift <= 18 ? 4 : -8);
            }
        } else if (back) {
            if (isCutbackCandidate) {
                score += 95; // 컷백 패스는 최우선 찬스로 가산!
            } else if (from.position === 'FW') {
                // 공격수가 전방이 막혔거나 압박을 받을 때 2선 침투 미드필더에게 내주는 레이오프(Lay-off) 패스 활성화
                const isShortDropBack = (to.position === 'MF' || ['DM', 'CM', 'AM', 'BBM', 'MEZ', 'AP'].includes(to.role)) &&
                    dist <= 24 && oppNearRecv <= 1 && laneBlock === 0 && (dToGoal - dFromGoal <= 14);
                if (isShortDropBack && (isFrontBlocked || frontDefCount >= 1 || fromUnderPressure || dFromGoal > 14)) {
                    score += (dToGoal <= 26 && oppNearRecv === 0 ? 64 : 36);
                } else if (dFromGoal <= 22) {
                    score -= 90; // 박스 안 슛 찬스에서 불필요한 백패스는 감점
                } else {
                    score -= (isLowTempo ? 22 : 36);
                }
            } else if (dFromGoal <= 32 && !isCutbackCandidate) {
                const isRecycleToMid = to.position === 'MF' && dist <= 18 && oppNearRecv <= 1;
                if ((isFrontBlocked || frontDefCount >= 2 || fromUnderPressure) && isRecycleToMid) {
                    score += 6;
                } else {
                    score -= 44;
                }
            } else if ((isFrontBlocked || frontDefCount >= 2 || fromUnderPressure) && oppNearRecv === 0 && laneBlock === 0 && yShift <= 22) {
                // 중원/후방에서 전방이 막혔을 때, 수비수에게 크게 뒤로 빼는 패스는 억제하고 인접 미드필더 연결만 소폭 허용
                const deepBackToDF = phase === 'progressing' && to.position === 'DF' && (dToGoal - dFromGoal > 12);
                score += deepBackToDF ? -18 : 8;
                if (isLowTempo && !deepBackToDF) score += 4;
            } else if (phase === 'building' && yShift <= 22) {
                score += (oppNearRecv === 0 ? 10 : -18);
            } else {
                score -= (isLowTempo ? 20 : 36);
            }
        }

        // [4단계] 전술별 패스 의도 차별화
        const tactic = this.getTeamTactic(tid);
        if (tactic === 'tikitaka' || tactic === 'verticalTikitaka') {
            if (isOneTwoCandidate && !back) score += 28;
            if (isBurstTarget && forward && isSameOrAdjChannel) score += 30;
            if (hasTriangleSupport && dist <= 20 && !back) score += 20;
            if (dist >= 6 && dist <= 18 && oppNearRecv <= 1 && !back) score += 18;
            if (dist > 28) score -= 22;
        } else if (tactic === 'possession') {
            if (later && dist <= 24 && yShift <= 22 && oppNearRecv <= 1 && (isFrontBlocked || fromUnderPressure)) score += 12;
            if (back && oppNearRecv <= 1 && laneBlock === 0 && dist <= 22 && (isFrontBlocked || fromUnderPressure)) score += 8;
            if (hasTriangleSupport && dist <= 22 && !back) score += 18;
            if (forward && oppNearRecv <= 1 && dist <= 26) score += 20;
            if (phase === 'finalThird' && forward && oppNearRecv <= 1) score += 22;
            if (forward && dist > 30) score -= 12;
        } else if (tactic === 'lavolpiana') {
            if (from.position === 'DF' && to.position === 'MF' && forward && yShift <= 26) score += 28;
            if (from.position === 'MF' && to.position === 'DF' && back && yShift <= 22) score += 18;
            if (from.position === 'DF' && ['DM', 'CDM', 'DLP', 'REG'].includes(to.role)) score += 34;
            if (['DM', 'CDM', 'DLP', 'REG'].includes(from.role) && (to.position === 'MF' || to.role.includes('B'))) score += 30;
        } else if (['counter', 'directCounter', 'lowBlockCounter', 'longBall', 'routeOne'].includes(tactic)) {
            if (forward && dist >= 14) score += 22;
            if (isBurstTarget && forward) score += 22;
            if (later && dist < 12) score -= 6;
            if ((tactic === 'longBall' || tactic === 'routeOne') && isFrontBlocked && oppNearRecv <= 1 && dist <= 22) score += 20;
        }

        // [6단계] 상대 전술 상성 판별 및 맞춤 패스 선택
        const oppProfile = this._getOpponentTacticalProfile(tid);

        // 1) 상대 하이라인 공략: 뒷공간 침투 패스, 빠른 전방 전환
        if (oppProfile.isHighLine) {
            const isDirectCounterTac = ['counter', 'directCounter', 'lowBlockCounter', 'longBall', 'routeOne', 'twoLine'].includes(tactic);
            if (forward && (to._fwMode === 'burst' || to.burstTimer > 0)) {
                score += isDirectCounterTac ? 34 : 26;
            } else if (forward && dist >= 16 && (to.position === 'FW' || ['W', 'IW', 'IF'].includes(to.role))) {
                score += isDirectCounterTac ? 24 : 18;
            }
            if (back && !isCutbackCandidate) score -= 10;
        }

        // 2) 상대 로우블록(밀집 수비) 공략: 측면 벌리기, 컷백, 2선 중거리/세컨드볼 연계
        if (oppProfile.isLowBlock) {
            if (isCutbackCandidate) score += 35; // 컷백 최우선
            if (Math.abs(to.y - 50) > 18 && isSameOrAdjChannel) score += 28; // 측면 벌리기
            const isLateSecondWave = to.position === 'MF' && ['AM', 'CM', 'BBM', 'SS'].includes(to.role) && dToGoal >= 18 && dToGoal <= 28;
            if (isLateSecondWave) score += 28; // 2선 쇄도 자원 활용
            if (forward && dist < 18 && oppNearRecv >= 2 && !isBurstTarget) score -= 30; // 좁은 중앙 틈새 억지 투입 방지
            if (later && oppNearRecv <= 1 && dist <= 22) score += 22; // 블록을 흔들기 위한 횡순환
        }

        // 3) 상대 강한 전방 압박(게겐프레싱) 공략: 원터치 연계, 후방 안전 탈출, 반대전환
        if (oppProfile.isAggressivePress) {
            if (isOneTwoCandidate && !back) score += 32; // 원터치 리턴 패스 탈압박
            if (isSwitchPlay) score += 34; // 압박이 쏠린 반대편 약점으로 대각 전환
            if (back && to.position !== 'FW' && oppNearRecv <= 1 && laneBlock === 0) score += 24; // 후방 안전 재순환
        }

        // 4) 상대 중앙 밀집(Narrow Defense) 공략: 측면 공간 활용
        if (oppProfile.isCentralDense && !oppProfile.isLowBlock) {
            if (Math.abs(to.y - 50) > 20) score += 26; // 측면으로 벌리는 패스
            if (isSwitchPlay) score += 28;
            if (Math.abs(from.y - 50) <= 15 && Math.abs(to.y - 50) <= 15 && forward && oppNearRecv >= 2) score -= 25;
        }

        // 5) 경기 상황별(스코어 & 시간) 전술 동적 보정
        const myScore = (tid === 'home' ? this.homeScore : this.awayScore) || 0;
        const oppScore = (tid === 'home' ? this.awayScore : this.homeScore) || 0;
        const scoreDiff = myScore - oppScore;

        if (scoreDiff >= 1) {
            // 앞서고 있을 때: 무리한 전진보다 점유와 안전한 재순환 강화
            if ((later || back) && oppNearRecv <= 1 && laneBlock === 0 && dist <= 24) score += 18;
            if (forward && dist > 32) score -= 14;
        } else if (scoreDiff <= -1) {
            // 뒤지고 있을 때: 과감한 전진 패스와 박스 침투 우선
            if (forward && (to.position === 'FW' || isBurstTarget)) score += 22;
            if (back && !isCutbackCandidate) score -= 16;
        }

        // 수비에 둘러싸인 수신자는 빌드업에서 패스 후보가 되지 않는다.
        // GK never pass target
        if (to.position === 'GK') score -= 120;

        //  BUILDING PHASE SUBDIVISION: early vs late (fixes buildup stagnation!)
        const isHomeFr = from.teamId === 'home';
        const distFromOwnGoal = isHomeFr ? from.x : (100 - from.x);
        const inLateBuild = (phase === 'building' && distFromOwnGoal >= 22);

        // Prefer position based on phase
        if (phase === 'building') {
            if (inLateBuild && from.position !== 'GK') {
                // 늦은 빌드업에서도 먼저 MF/DF를 거쳐 전진한다. FW 직행은
                // 링크업 또는 명시적인 다이렉트 전술일 때만 허용한다.
                if (to.position === 'FW' && (to._fwMode === 'linkup' || tSettings.passLength === 'direct')) {
                    score += (isSameOrAdjChannel ? 22 : 6);
                } else if (to.position === 'MF') score += (isSameOrAdjChannel ? 28 : 8);
                else if (to.position === 'DF') score += from.position === 'DF' ? 8 : -25;
                if (to._fwMode === 'linkup' && isSameOrAdjChannel) score += 28;
            } else {
                // Early build-up (GK/CB area)
                const isDirectBuildup = tSettings.buildUp === 'direct' || tSettings.passLength === 'direct';
                if (isDirectBuildup) {
                    // [다이렉트 빌드업 / 카운터] 같은 사이드 전방 FW 및 측면 윙어에게 연결
                    if (to.position === 'FW' && isSameOrAdjChannel) score += 50;
                    else if (to.position === 'MF' && Math.abs(to.slotY - 50) > 18 && isSameOrAdjChannel) score += 42;
                    else if (to.position === 'MF') score += 12;
                    else if (to.position === 'DF') score += 8;
                } else {
                    // 짧은 빌드업: 밑으로 받으러 온 인접 MF/DF 분배
                    if (to.position === 'DF' && isSameOrAdjChannel) score += 18;
                    else if (to.position === 'MF' && isSameOrAdjChannel) score += 38;
                    else if (to.position === 'FW' && isSameOrAdjChannel) score += (to._fwMode === 'linkup' ? 32 : 12);
                }
            }
        } else if (phase === 'progressing') {
            const isWideTarget = Math.abs(to.slotY - 50) > 18;
            const isWingerTarget = ['W', 'IW', 'IF', 'LM', 'RM'].includes(to.role);
            if (!back) {
                if (to.position === 'FW') score += (isSameOrAdjChannel ? 28 : 8);
                else if (to.position === 'MF') {
                    if (isSameOrAdjChannel) score += (isWingerTarget ? 30 : (isWideTarget ? 22 : 14));
                    else score += 4;
                }
            }
            
            // [오버래핑 윙백/풀백 특급 지원] 같은 사이드에서 오버래핑 중인 풀백에게만 대폭 가산!
            if (to._fbMode === 'overlap' && isSameOrAdjChannel && !back) score += 45;
            else if (to.position === 'DF') score -= 35;

            // Burst / Linkup FW trigger
            if (isBurstTarget && isSameOrAdjChannel && !back) score += 32;
            if (to._fwMode === 'linkup' && isSameOrAdjChannel && !back) score += 26;
        } else {
            // finalThird (스트라이커 단독 집중 완화: 윙어·2선 박스 침투자에게도 균형 배급)
            const isWideTarget = Math.abs(to.slotY - 50) > 18;
            const isWingerTarget = ['W', 'IW', 'IF', 'LM', 'RM'].includes(to.role) || ['LW', 'RW', 'LM', 'RM'].includes(to.detailPosition);
            const isCentralSTTarget = to.position === 'FW' && !isWingerTarget && Math.abs(to.slotY - 50) <= 15;
            if (!back || isCutbackCandidate) {
                if (isCentralSTTarget) score += 22;
                else if (to.position === 'FW') score += 34; // 측면 포워드/인사이드 포워드 우선 배급
                else if (to.position === 'MF') {
                    const isBoxArrivingMF = dToGoal <= 27 && (isWingerTarget || ['AM', 'AP', 'BBM', 'MEZ', 'SS', 'CM'].includes(to.role));
                    if (isSameOrAdjChannel) score += (isBoxArrivingMF ? 42 : (isWingerTarget ? 34 : (isWideTarget ? 28 : 20)));
                    else score += (isBoxArrivingMF ? 24 : 8);
                }
            }
            
            // 파이널 서드 오버래핑 풀백 크로스 연계 가산 (같은 사이드 전방 침투 시에만 가산)
            if (to._fbMode === 'overlap' && isSameOrAdjChannel && (!back || isCutbackCandidate)) score += 48;
            else if (to.position === 'DF') score -= 60;

            if (isBurstTarget && isSameOrAdjChannel && !back) score += (isCentralSTTarget ? 26 : 42);
            
            // [공격 다변화: 측면 크로스 & 컷백 로직 - 2선 쇄도·반대편 윙어·스트라이커 고른 마무리]
            const isWingerOrWB = Math.abs(from.y - 50) > 16 || from._fbMode === 'overlap' || ['W', 'IW', 'IF', 'WB', 'CWB', 'LM', 'RM'].includes(from.role);
            if (isWingerOrWB && dFromGoal <= 34) {
                const isSecondWaveFinisher = (to.position === 'MF' && ['SS', 'BBM', 'AM', 'AP', 'MEZ', 'CM'].includes(to.role)) || isWingerTarget;
                const isTargetFinisher = to.position === 'FW' || isSecondWaveFinisher;
                if (isCutbackCandidate && isTargetFinisher) {
                    score += isSecondWaveFinisher ? 115 : 85; // 컷백은 2선/반대편 윙어 우선!
                } else if (isCrossCandidate && isTargetFinisher) {
                    score += isCentralSTTarget ? 82 : 98; // 크로스도 파포스트 윙어·2선 균형
                }
            } else {
                // 일반적인 골문 앞 전진 패스 보너스
                if (Math.abs(to.y - 50) < 28 && dToGoal < 20 && forward) score += (isCentralSTTarget ? 18 : 30);
            }
        }
        // Lane
        if (laneBlock >= 2) score -= 50;
        else if (laneBlock === 1) score -= 20;
        else score += 10;
        // Space
        if (oppNearRecv === 0) score += (back && !isCutbackCandidate ? 12 : 24);
        else if (oppNearRecv === 1) score += 8;
        else score -= 16;
        // Rating small
        score += (to.rating - 70) * 0.03;
        // [공격 다변화: 2대1 원투 기브앤고] 전진 쇄도 중인 동료에게 주는 리턴 패스는 대폭 가산!
        if (isOneTwoCandidate) {
            if (forward && (to.burstTimer > 0 || dToGoal < dFromGoal - 1)) {
                score += 36; // 2대1 원투 연계 침투!
            } else {
                score -= 90; // 제자리 핑퐁 루프만 감점
            }
        }
        if (this.ball.lastOwner === to) score -= 70;
        // Winger cross target: FW inside box → boost
        if (this.getRoleBehavior(from.role).hugLine && dToGoal < 28) {
            if (to.position === 'FW' && Math.abs(to.y - 50) < 35) score += 40;
        }
        // Escape press: allow calm recycling to free teammates as well as forward outlets
        if (fromUnderPressure) {
            if (forward && laneBlock === 0) score += 16;
            if (back) score += (oppNearRecv === 0 && laneBlock === 0) ? 8 : -10;
            if (later && dist > 6) score += 12;
            if (to.position === 'FW' && isSameOrAdjChannel && oppNearRecv === 0) score += 14;
            else if (to.position === 'MF' && oppNearRecv === 0) score += 14;
            if (oppNearRecv === 0 && laneBlock === 0) score += 12;
            if (dist < 15 && oppNearRecv === 0 && laneBlock === 0) score += 14;
        }
        if (phase !== 'finalThird' && to.position === 'DF' && from.position !== 'DF') score -= 4;

        // 반대 측면 전환(Switch of Play): 마킹이 몰려 있을 때만 감점, 열려 있으면 허용
        const fromFarLeft  = from.y < 28;
        const fromFarRight = from.y > 72;
        const toFarLeft    = to.y < 28;
        const toFarRight   = to.y > 72;
        const isOppositeFlanks = (fromFarLeft && toFarRight) || (fromFarRight && toFarLeft);
        if (isOppositeFlanks) {
            if (oppNearRecv >= 1 || laneBlock >= 1) score -= 28;
            else if (this.getEffectiveStat(from, 'passing') >= 74) score += 10;
        }

        // ─────────────────────────────────────────────────────────────
        // [인과관계 전술 엔진] 6대 전술 & 중원 우회 & 3자 패스 & 롤 시너지
        // ─────────────────────────────────────────────────────────────
        const oppTeamId = from.teamId === 'home' ? 'away' : 'home';

        // 1. 중원 전력 비교 (인과관계 판정)
        const myMidStr = this.getMidfieldStrength(from.teamId);
        const oppMidStr = this.getMidfieldStrength(oppTeamId);
        const isMidOutmatched = oppMidStr > (myMidStr + 2.5);

        // 2. [중원 우회 (Bypass Midfield)]
        // 중앙이 밀리는데 감독이 [다이렉트 빌드업 / 다이렉트 패스 / 넓은 너비]를 지시한 경우:
        // 후방에서 중앙 미드필더를 거치지 않고 같은 사이드의 측면 윙어/풀백이나 타겟맨에게 투입!
        const isBypassTactics = tSettings.buildUp === 'direct' || tSettings.passLength === 'direct' || tSettings.width === 'wide';
        const isWideTarget = Math.abs(to.y - 50) > 22 || ['W', 'IW', 'IF', 'CWB', 'WB', 'FB', 'LM', 'RM'].includes(to.role);
        const isTargetMan = to.role === 'TM' || (to.traits && to.traits.some(t => t.includes('공중의 성벽') || t.includes('강력한 어깨')));

        if (isMidOutmatched && isBypassTactics && !back) {
            if ((isWideTarget && isSameOrAdjChannel) || isTargetMan) {
                score += 48; // 상대 막강 중원을 우회하는 같은 채널 측면/타겟 패스 우대!
                if (isTargetMan) score += 20;
            } else if (to.position === 'MF' && Math.abs(to.y - 50) < 18) {
                score -= 35; // 상대 중원 한가운데로 주는 무모한 패스 자제
            }
        }

        // 3. [측면 3자 패스 (Triangular Combination Play)]
        // 풀백(DF) - 윙어(FW) - 미드필더(MF) 간의 유기적 측면 삼각 연계 (같은 사이드, 백패스 제외)
        const isTriangular = !back && isSameOrAdjChannel && (
                             (from.position === 'DF' && to.position === 'FW' && isWideTarget) ||
                             (from.position === 'FW' && to.position === 'DF' && to._fbMode === 'overlap') ||
                             (from.position === 'FW' && to.position === 'MF' && ['BBM', 'SS', 'MEZ', 'AM'].includes(to.role))
                             );
        if (isTriangular && (tSettings.width === 'wide' || tSettings.tempo === 'fast' || tSettings.buildUp !== 'direct')) {
            score += 24; // 측면 3자 패스 가산점!
        }

        // 4. [롤 특화: 펄스나인(F9) & 타겟맨(TM) 연계 후 윙어/2선 킬패스]
        const fromBhv = this.getRoleBehavior(from.role);
        if (fromBhv.dropDeep || from.role === 'F9' || from.role === 'TM' || from.role === 'DLF') {
            if ((to.position === 'FW' || to.role === 'SS' || to.role === 'BBM') && to !== from && isSameOrAdjChannel && (to._fwMode === 'burst' || dToGoal < dFromGoal)) {
                score += 34; // F9/타겟맨이 수비를 끌어낸 뒤 쇄도하는 윙어에게 찌르는 킬패스!
            }
        }

        // 5. [롤 특화: 딥라잉 플레이메이커(DLP) / 레지스타(REG) / BPD의 반대전환 패스 절제]
        if ((fromBhv.switchPlay || ['DLP', 'REG', 'BPD'].includes(from.role)) && fromUnderPressure && oppNearRecv === 0 && laneBlock === 0) {
            const isSwitch = Math.abs(from.y - to.y) > 36 && forward;
            if (isSwitch && isWideTarget) {
                score += 18; // 압박 시에만 제한적으로 허용 (무분별한 대각선 횡단 패스 방지)
            }
        }

        // 6. [미드필더의 전진 연계 & 전방 킬패스 리듬]
        // 자기 진영/하프라인 부근에서는 미드필더끼리 전진하며 짧게 주고받아 라인을 밀어올리고,
        // 하프라인을 넘어 상대 진영에 진입하면 침투하는 공격수·윙어에게 시원하게 쭉 뿌린다!
        if (from.position === 'MF' && isSameOrAdjChannel && !back) {
            const progressiveX = isHome ? (to.x - from.x) : (from.x - to.x);
            const tdPassState = (this._transitionDrive && this._transitionDrive[tid]) ? this._transitionDrive[tid] : null;
            const isLongBallPass = ['longBall', 'routeOne', 'twoLine'].includes(tactic) || tSettings.passLength === 'direct';

            const isCounterPass = ['counter', 'directCounter', 'lowBlockCounter'].includes(tactic);
            const launchLineX = isCounterPass ? 44 : 50;
            if (!isLongBallPass && distFromOwnGoal < (isCounterPass ? 48 : 54)) {
                // 1단계: 자기 진영~하프라인 — 전진하는 동료 미드필더와 주고받으며 전진!
                if (to.position === 'MF' && progressiveX >= 3.5 && dist <= 22 && oppNearRecv <= 1 && laneBlock === 0) {
                    score += tdPassState ? 38 : 24;
                    if (progressiveX >= 7) score += 10;
                } else if (to.position === 'MF' && progressiveX < 2.5 && !fromUnderPressure && frontDefCount < 2) {
                    // 압박이 없는데 제자리/횡으로만 주고받는 패스는 소폭 감점해 전진 유도
                    score -= 10;
                }
                // 아직 하프라인 전에서 먼 FW에게 성급하게 쭉 뿌리는 패스는 절제 (단, 역습 팀의 침투 burst 패스는 허용)
                if (to.position === 'FW' && !isLinkupTarget && !(isCounterPass && isBurstTarget) && distFromOwnGoal < launchLineX && dist > 18 && (!tdPassState || tdPassState.mfLinks < 2)) {
                    score -= isCounterPass ? 14 : 26;
                }
            } else if (distFromOwnGoal >= launchLineX) {
                // 2단계: 하프라인 돌파 후 상대 진영 진입 — 전방 침투 FW/윙어에게 시원하게 쭉 뿌리기!
                const afterMidCombo = Boolean(tdPassState && tdPassState.mfLinks >= 1);
                if ((to.position === 'FW' || isWideTarget) && progressiveX >= 9 && dist >= 12 && dist <= 42 && oppNearRecv <= 1) {
                    score += afterMidCombo ? 38 : 24;
                    if (isBurstTarget) score += 14;
                }
            }

            if (isWideTarget) score += 14; // 같은 사이드 윙어/와이드MF에게 볼 배급
            if (to.role === 'SS' || to.role === 'BBM') score += 14; // 2선 쇄도 자원에게 연결
            if (to.position === 'DF' && to._fbMode === 'overlap') score += 18; // 오버래핑 풀백 지원
            if (to.position === 'FW') {
                if (to._fwMode === 'linkup') score += 18; // 밑으로 받으러 내려온 공격수 발밑 배급!
                else if (to._fwMode === 'burst') score += 16;
                else score += 8;
            }
        }

        // 7. [전술 설정 반영]
        if (tSettings.offensiveTrans === 'counter' && forward && (phase === 'counter' || phase === 'progressing')) score += 25;
        if (tSettings.passLength === 'short' && dist < 18 && !back) score += 18;
        if (tSettings.passLength === 'direct' && dist > 24 && forward && isSameOrAdjChannel) score += 24;
        if (tSettings.width === 'wide' && isWideTarget && !back && isSameOrAdjChannel) score += 20;
        if (tSettings.width === 'narrow' && !isWideTarget && forward) score += 18;

        return score;
    }

    _calcPassProbV3(player, phase, underPressure, isWinger, distToGoal, nDef) {
        const role = player.role;
        const pos = player.position;
        const isCB_def = pos === 'DF' && ['CD', 'BPD', 'NCB'].includes(role);
        const isFB = pos === 'DF' && ['FB', 'WB', 'CWB', 'IWB'].includes(role);
        const ph = player.teamId === 'home' ? player.x : (100 - player.x);
        const lateBuild = (phase === 'building' && ph >= 22);
        const tSt = (this.tacticSettings && this.tacticSettings[player.teamId]) ? this.tacticSettings[player.teamId] : {};
        let p = 0.4;

        // BUILD-UP
        if (phase === 'building') {
            if (pos === 'GK') p = 0.99;
            else if (isCB_def) {
                p = underPressure ? 0.96 : (lateBuild ? 0.72 : 0.82);
            } else if (isFB) {
                p = underPressure ? 0.92 : (lateBuild ? 0.45 : 0.60);
            } else if (pos === 'MF') {
                p = underPressure ? (lateBuild ? 0.78 : 0.90) : (lateBuild ? 0.45 : 0.65);
            } else {
                p = underPressure ? 0.65 : 0.45;
            }
        } else if (phase === 'progressing') {
            // [자신감 있는 볼 운반 & 드리블 빈도 상향]
            if (isCB_def) p = 0.88;
            else if (isFB) p = underPressure ? 0.72 : 0.35;
            else if (pos === 'MF') {
                p = isWinger ? 0.30 : 0.44;
                if (tSt.tempo === 'fast' || tSt.passLength === 'direct') p += 0.12;
                if (tSt.tempo === 'slow') p -= 0.05;
                if (underPressure) p += 0.15;
                const nearFinal = (player.teamId === 'home' && player.x > 60) || (player.teamId === 'away' && player.x < 40);
                if (nearFinal) p += isWinger ? -0.08 : 0.08; // 윙어는 상대 진영 진입 시 더욱 과감히 돌파!
            } else {
                p = 0.24;
                if (underPressure) p = 0.45;
            }
        } else {
            // finalThird: 깊숙이 파고든 뒤 크로스/컷백, 그 전에는 과감한 돌파!
            if (isWinger && distToGoal < 16) p = 0.76; // 엔드라인 깊숙이 진입 시 크로스/컷백
            else if (isWinger) p = 0.28; // 박스 외곽~측면에서는 자신감 있게 1v1 드리블 돌파!
            else if (pos === 'FW') p = 0.22; // 공격수는 적극적인 돌파 & 피니시
            else if (pos === 'MF') p = 0.42;
            else p = 0.45;
        }

        if (tSt.tempo === 'fast') p = Math.min(0.98, p + 0.06);
        if (tSt.tempo === 'slow') p = Math.max(0.18, p - 0.03);

        const profile = this.getTacticProfile(player.teamId);
        p += (profile.tempo - 0.92) * 0.25;

        if (tSt.offensiveTrans === 'counter' && (phase === 'counter' || phase === 'progressing')) p = Math.min(0.98, p + 0.12);
        if (tSt.buildUp === 'direct' && (phase === 'building' || phase === 'progressing')) p = Math.min(0.98, p + 0.20); // 다이렉트 빌드업은 지체 없이 전방 연결!
        if (tSt.passLength === 'short') p = Math.min(0.98, p + 0.14); // 숏패스 전술은 빠른 패스 순환 우선
        if (underPressure) p = Math.min(0.98, p + 0.06);
        return clamp(p, 0.08, 0.96);
    }

    _scoreCarryChoice(player, phase, underPressure, isWinger, distToGoal, nDef) {
        const isDefender = player.position === 'DF';
        const isHoldingMidfielder = player.position === 'MF' &&
            ['DM', 'CDM', 'ANC', 'DLP', 'BWM', 'REG', 'HB'].includes(player.role);
        const isCentralMidfielder = player.position === 'MF' &&
            ['CM', 'BBM', 'MEZ', 'REG'].includes(player.role);
        const isProgressiveMidfielder = player.position === 'MF' &&
            ['CM', 'BBM', 'MEZ'].includes(player.role);
        const isCreativeAttacker = player.position === 'MF' &&
            ['AM', 'AP', 'SS', 'IW', 'IF', 'W'].includes(player.role);
        const isCarryRole = player.position === 'FW' || isWinger || isCreativeAttacker ||
            isProgressiveMidfielder ||
            ['WB', 'CWB'].includes(player.role);
        const blockedAhead = this._numOpponentsAhead(player, 10, 16);
        if (isDefender && !['BPD', 'LIB'].includes(player.role) && (underPressure || blockedAhead >= 1 || phase === 'finalThird')) return -45;
        if (isHoldingMidfielder && (underPressure || blockedAhead >= 1 || phase === 'finalThird')) return -20;
        const tactic = this.getTeamTactic(player.teamId);
        let score = 28;
        if (isDefender) score -= 14;
        else if (isHoldingMidfielder) score -= 4;
        const speed = this.getEffectiveStat(player, 'speed');
        const decision = this.getEffectiveStat(player, 'decision');
        const dribble = this.getEffectiveStat(player, 'dribble');
        const isFlankWinger = isWinger || ['LW', 'RW', 'LM', 'RM'].includes(player.detailPosition);

        if (phase === 'building') score += player.position === 'MF' ? 8 : 2;
        else if (phase === 'progressing') score += player.position === 'MF' ? 16 : 12;
        else score += player.position === 'FW' ? 18 : 14;

        // 포지션 및 측면 공간 보너스는 1대1 상황을 만들 때만 제한적으로 적용한다.
        if (isFlankWinger) score += 12;
        else if (player.position === 'FW') score += 4;
        else if (player.position === 'MF' && ['AM', 'AP', 'MEZ', 'BBM', 'SS', 'IW', 'IF', 'W'].includes(player.role)) score += 8;
        if (Math.abs(player.y - 50) > 20 && !underPressure) score += 6;

        // 압박 및 수비 밀집도에 따른 합리적 판단 (압박 시 패스 우선)
        if (underPressure) score += (dribble >= 82 ? -14 : -30);
        else if (player.position !== 'DF') score += 5;

        // 역할별 운반 원칙: 중앙 미드필더는 전진로가 명확할 때만,
        // 공격 역할과 윙어는 1대1 또는 열린 채널에서만 운반한다.
        if (!isCarryRole) score -= 24;
        if (isCentralMidfielder) score -= blockedAhead === 0 ? 0 : 14;
        if (isProgressiveMidfielder && !underPressure && blockedAhead === 0) {
            score += phase === 'progressing' ? 12 : 8;
        }
        if (isCreativeAttacker && blockedAhead <= 1 && !underPressure) score += 10;

        if (blockedAhead >= 2) score -= 32;
        else if (blockedAhead === 1) score -= 10;
        else if (blockedAhead === 0 && !underPressure) score += 18;

        if (distToGoal <= 28 && !underPressure && blockedAhead <= 1) {
            score += (player.position === 'FW' || isFlankWinger) ? 6 : 5;
        }
        // 선수 능력치는 유지하되, 전술적 패스 구조를 압도하지 않도록 완만하게 반영한다.
        score += (dribble - 70) * 0.45 + (speed - 70) * 0.30 + (decision - 70) * 0.15;
        if (['possession', 'tikitaka', 'verticalTikitaka', 'lavolpiana'].includes(tactic)) score -= 6;
        if (['possession', 'tikitaka', 'verticalTikitaka'].includes(tactic) && !isCarryRole) score -= 8;
        if (['longBall', 'routeOne', 'twoLine', 'lowBlockCounter', 'catenaccio', 'parkBus'].includes(tactic) && phase === 'building') score -= 12;
        if (['counter', 'directCounter', 'lowBlockCounter'].includes(tactic) && phase === 'building') score -= 8;
        if (['counter', 'directCounter', 'lowBlockCounter'].includes(tactic) && phase === 'counter') score += 5;
        if (nDef && !underPressure && blockedAhead <= 1) {
            const defTackle = this.getEffectiveStat(nDef.player, 'tackle') || this.getEffectiveStat(nDef.player, 'defense');
            const phys = this.getEffectiveStat(player, 'physical');
            const defPhys = this.getEffectiveStat(nDef.player, 'physical');
            if (dribble > defTackle + 4) score += 7;
            if (speed > this.getEffectiveStat(nDef.player, 'speed') + 4) score += 6;
            if (phys > defPhys + 6) score += 4;
        }
        return score;
    }

    _executePassV3(from, to, phase) {
        from._ballHoldTicks = 0;
        from._dribbleCommit = 0;
        from._dribbleDistance = 0;
        from._postPassSupportTicks = 28;
        from._postPassSupportTarget = to;
        this.ball.state = BallState.IN_FLIGHT;
        this.ball._flightOrigin = { x: from.x, y: from.y };
        this.ball.lastOwner = from;
        this.ball.intendedReceiver = to;
        this.ball.owner = null;
        to._receivedFromId = from.id; // 리턴 패스 핑퐁 방지용 식별자 기록
        const dist = Math.hypot(from.x - to.x, from.y - to.y);
        const tid = from.teamId;
        const goalX = tid === 'home' ? 100 : 0;
        const dToGoalTo = Math.abs(to.x - goalX);
        const dToGoalFr = Math.abs(from.x - goalX);
        const isBehind = this._isReceiverBehindDefLine(from, to);

        // V3: record in attack memory! (Date.now() 제거하여 배속 여부와 무관한 순수 결정론적 시간 기록)
        const idx = (this._attackMemIdx[tid]++) % 8;
        this._attackMemories[tid][idx] = { fromId: from.id, toId: to.id, x: to.x, t: this.matchTime * 100 + idx };

        const isHomeAttacking = tid === 'home';
        const offsideLineX = this._calcOffsideLineX(isHomeAttacking);
        const onShoulderOrBurst = (to._fwMode === 'burst' || to.burstTimer > 0) ||
            (isHomeAttacking ? to.x >= offsideLineX - 2.5 : to.x <= offsideLineX + 2.5);
        const isPlaymakerFW = ['F9', 'CF', 'DLF'].includes(from.role);

        let passKind = 'safe';
        const forward = dToGoalTo < dToGoalFr - 1;
        const isCutback = dToGoalFr <= 18 && Math.abs(from.y - 50) > 16 && dToGoalTo <= 21 && Math.abs(to.y - 50) <= 19 && dToGoalTo >= dToGoalFr + 2;
        const isCross = dToGoalFr <= 36 && Math.abs(from.y - 50) > 16 && dToGoalTo <= 19 && Math.abs(to.y - 50) <= 19 && dToGoalTo < dToGoalFr + 2;
        const isThrough = (isBehind || onShoulderOrBurst) &&
            (from.position === 'MF' || from.position === 'DF' || isPlaymakerFW) &&
            (to.position === 'FW' || ['W', 'IW', 'IF', 'SS'].includes(to.role)) &&
            dToGoalFr > dToGoalTo + 6 && dist > 9 && dist < 46 && !isCross && !isCutback;
        const isSwitchPlay = Math.abs(from.y - 50) > 18 && Math.abs(to.y - 50) > 18 && (Math.sign(from.y - 50) !== Math.sign(to.y - 50)) && dist > 28;
        const isOneTwo = from._receivedFromId && to.id === from._receivedFromId && forward;

        if (isCutback) passKind = 'cutback';
        else if (isCross) passKind = 'cross';
        else if (isThrough) passKind = 'risky';
        else if (isSwitchPlay) passKind = 'switch';
        else if (isOneTwo) passKind = 'onetwo';
        else if (dist > 30) passKind = 'lateral_long';
        
        this.ball.isCross = isCross; // 공중볼 경합/헤딩 플래그
        this.ball.isCutback = isCutback; // 컷백 즉시 슈팅 플래그
        this.ball.flightDist = Math.max(1, dist);
        this.ball.maxHeight = isCross ? 3.6 : (isSwitchPlay ? 3.2 : (dist > 30 ? 2.5 : (dist > 18 ? 1.0 : 0.1)));

        // [공격 다변화: 패스 후 쇄도] 전진 패스 또는 미드필더 연계 패스를 준 선수는 앞으로 가속 침투 (전진 주고받기 콤비네이션)
        const isPasserAnchorDM = ['DM', 'CDM', 'ANC', 'HB'].includes(from.role);
        const isMidProgressionLink = from.position === 'MF' && to.position === 'MF' && dist <= 24 && (dToGoalTo <= dToGoalFr + 2);
        if ((forward && dist < 24 && (from.position === 'FW' || from.position === 'MF')) || (isMidProgressionLink && !isPasserAnchorDM)) {
            from.burstTimer = 24;
        }
        if (this._transitionDrive && this._transitionDrive[tid]) {
            if (from.position === 'MF' && to.position === 'MF') {
                this._transitionDrive[tid].mfLinks = (this._transitionDrive[tid].mfLinks || 0) + 1;
            } else if (from.position === 'MF' && to.position === 'FW' && dToGoalTo < dToGoalFr - 8) {
                // 전진 연계 후 전방으로 쭉 뿌리는 데 성공했으면 전환 드라이브 완료
                this._transitionDrive[tid] = null;
            }
        }

        // [FIFA 공식 오프사이드 규칙 정밀 판정 (패스 방출 순간 기준)]
        const inOpponentHalf = isHomeAttacking ? (to.x > 50) : (to.x < 50);
        const isForwardPass = isHomeAttacking ? (to.x > from.x + 0.5) : (to.x < from.x - 0.5);
        const isPastOffsideLine = isHomeAttacking ? (to.x > offsideLineX + 0.35) : (to.x < offsideLineX - 0.35);
        const isPotentialOffside = inOpponentHalf && isForwardPass && isPastOffsideLine && !isCutback;

        if (isPotentialOffside) {
            const opp = tid === 'home' ? 'away' : 'home';
            const oppTSet = (this.tacticSettings && this.tacticSettings[opp]) || {};
            const isOppHighLine = oppTSet.defensiveLine === 'high';
            
            const toDec = this.getEffectiveStat(to, 'decision');
            const toSpd = this.getEffectiveStat(to, 'speed');
            const toTraits = to.traits || [];
            const hasLineBreakTrait = toTraits.some(t => t.includes('라인') || t.includes('침투') || t.includes('스피드') || t.includes('오프더볼'));
            
            let onsideSaveProb = ((toDec + toSpd) * 0.32) + (hasLineBreakTrait ? 20 : 0);
            if (isOppHighLine) onsideSaveProb -= 12; // 상대가 하이라인 오프사이드 트랩 시 트랩에 더 잘 걸림!
            if (this.getTeamTactic(opp) === 'balanced') onsideSaveProb += 22; // 무전술 팀은 라인 통솔 부재로 오프사이드 트랩 실패 급증!
            
            const beatsTrap = (Math.random() * 100 < clamp(onsideSaveProb, 20, 85));
            if (!beatsTrap) {
                this.pendingOffside = {
                    receiver: to,
                    passer: from,
                    x: to.x,
                    y: to.y,
                    teamId: tid
                };
            } else {
                this.pendingOffside = null; // 찰나의 온사이드 인정 (라인 브레이킹 성공!)
            }
        } else {
            this.pendingOffside = null;
        }

        // [패스 타이밍 맞춤 침투 vs 발밑 연계 구분]
        // 스루패스이거나 이미 뒷공간 침투(burst) 중인 선수에게만 가속 침투를 걸어주고, 밑으로 받으러 온 선수(linkup/comingShort)는 발밑으로 연결!
        const isCheckingToBall = to._fwMode === 'linkup' || to._comingShort;
        if (!isCheckingToBall && (isThrough || (forward && to._fwMode === 'burst'))) {
            to.burstTimer = 28;
            to._fwMode = 'burst';
            to._timer = Math.max(to._timer || 0, 28);
        }

        // [FLR 물리 이식] 패스 거리에 따른 실제 물리 탄도 속도 (거리 비례 동적 탄속 - 템포 완화)
        let strikeSpeed = 4.4;
        if (dist > 45) strikeSpeed = 5.6; // 긴 롱패스 / 반대전환 (5.6)
        else if (dist > 28) strikeSpeed = 5.0; // 중거리 패스 / 크로스 (5.0)
        else if (dist > 16) strikeSpeed = 4.5; // 전진/스루패스 (4.5)
        else strikeSpeed = 3.9; // 짧은 숏패스 / 볼 순환 (3.9)
        this.ball.speed = strikeSpeed;

        // accuracy (선수 능력치 반영 강화: 고난도 스루/롱패스·역습은 패싱+판단력이 뒷받침돼야 성공)
        const effPass = this.getEffectiveStat(from, 'passing');
        const effDec = this.getEffectiveStat(from, 'decision');
        let acc = effPass;
        if (passKind === 'safe' && dist <= 22) acc += 12; // 근거리 안전 패스 기본 성공률 현실화
        if (['risky', 'switch', 'lateral_long'].includes(passKind) || phase === 'counter') {
            const playmakingDiff = (effPass * 0.65 + effDec * 0.35) - 76;
            acc += playmakingDiff * (phase === 'counter' ? 0.32 : 0.30);
        }
        if (to._fwMode === 'burst' && to.burstTimer > 0) acc += 6;
        if (isCheckingToBall && dist <= 24) acc += 10; // 밑으로 받으러 온 동료에게 주는 발밑 패스 정확도 보너스
        if (isCross) acc += this.getRoleBehavior(from.role).hugLine ? 15 : -5;
        let distPen = Math.max(0, (dist - 18) * 0.78);
        if (passKind === 'risky') distPen *= 1.45;
        if (passKind === 'safe') distPen *= 0.65;
        if (from.position === 'GK' && dist > 40) distPen += 15;
        // [신규] 체력 고갈 시 치명적 패스 미스 페널티
        if (from.stamina < 40) distPen += 18;

        // 상대가 하이라인일 때 뒷공간 침투 패스 정확도 보정 (패서 능력치가 높을 때만 정교하게 공략)
        const oppTactic = this.getTeamTactic(tid === 'home' ? 'away' : 'home');
        const oppTSetFlight = (this.tacticSettings && this.tacticSettings[tid === 'home' ? 'away' : 'home']) || {};
        if (isThrough && forward && (oppTSetFlight.defensiveLine === 'high' || ['gegenpress', 'totalFootball'].includes(oppTactic))) {
            acc += clamp((effPass - 70) * 0.35, -3, 7);
        }

        // [중원 전력 차이 압박 (원인과 결과 축구)]
        // 상대 중원이 강할 때 무지성 중앙 패스 감점 완화 (일방적 가패/슈팅 0개 방지)
        const oppMid = this.getMidfieldStrength(tid === 'home' ? 'away' : 'home');
        const myMid = this.getMidfieldStrength(tid);
        const isMidOutmatched = oppMid > (myMid + 4.0);
        const tSettings = (this.tacticSettings && this.tacticSettings[tid]) ? this.tacticSettings[tid] : {};
        const isBypass = tSettings.buildUp === 'direct' || tSettings.passLength === 'direct' || tSettings.width === 'wide';
        if (isMidOutmatched && !isBypass && (from.position === 'MF' || to.position === 'MF')) {
            const midDiff = Math.min(8, Math.max(0, oppMid - myMid - 4.0));
            distPen += midDiff * 0.7; // 무한 끊김 방지를 위해 완화
        }

        // [수비 진영 압박 탈출 및 전방 압박에 의한 패스 정확도 간섭]
        const isHome = tid === 'home';
        const ownGoalX = isHome ? 0 : 100;
        const distFromOwnGoal = Math.abs(from.x - ownGoalX);
        const oppId = isHome ? 'away' : 'home';
        const pressersNearFrom = this.players.filter(o =>
            o.teamId === oppId && o.position !== 'GK' && Math.hypot(o.x - from.x, o.y - from.y) < 5.5
        ).length;
        if (pressersNearFrom > 0) {
            const oppPressBonus = (oppTSetFlight.pressIntensity === 'aggressive' || (this._counterpressTicks && this._counterpressTicks[oppId] > 0)) ? 3.5 : 1.5;
            distPen += pressersNearFrom * (3.5 + oppPressBonus);
        }
        const isDefensiveThirdOutlet = distFromOwnGoal <= 38 && forward && dist >= 20 && (to.position === 'FW' || to.position === 'MF');
        if (isDefensiveThirdOutlet && pressersNearFrom <= 1) {
            distPen = Math.max(0, distPen - 8);
            acc += 6;
        }
        const minAcc = from.stamina < 40 ? 10 : 20;
        const success = Math.random() * 100 <= clamp(acc - distPen + (isThrough ? 6 : 0), minAcc, 99);

        if (success) {
            const lead = isCheckingToBall ? -1.0 : (isThrough ? 5.0 : ((forward && (to._fwMode === 'burst' || to.burstTimer > 0)) ? 3.5 : 0));
            const moveDir = to.teamId === 'home' ? 1 : -1;
            this.ball.targetPos = {
                x: clamp(to.x + moveDir * lead, 2, 98),
                y: clamp(isCheckingToBall ? to.y : (to.y + (to.slotY - to.y) * 0.15), 2, 98)
            };
            this.ball._flightOrigin = { x: from.x, y: from.y };
            this.ball.flightDist = Math.max(1, Math.hypot(this.ball.targetPos.x - from.x, this.ball.targetPos.y - from.y));
            // [3D 포물선 탄도학] 롱패스/크로스/역습 롱킥 시 머리 위를 넘기는 포물선 높이(z) 부여
            if (isCross || dist > 26 || (isThrough && dist > 18)) {
                this.ball.maxHeight = Math.min(3.2, 2.1 + dist * 0.025);
            } else {
                this.ball.maxHeight = 0;
            }
            const isF9Link = (from.role === 'F9' || from.role === 'TM') && (to.position === 'FW' || to.role === 'SS');
            const isBypassLong = dist > 32 && (from.position === 'DF' || from.position === 'GK') && (to.position === 'FW' || Math.abs(to.y - 50) > 24);
            const isTriangularPlay = (from.position === 'DF' && to.position === 'FW' && Math.abs(to.y - 50) > 22) || (from.position === 'FW' && to.position === 'DF' && to._fbMode === 'overlap');
            const isFBOverlapThrough = to._fbMode === 'overlap' || (['WB', 'CWB'].includes(to.role) && forward);
            const isWingCutback = (['W', 'IW', 'IF', 'WB', 'CWB'].includes(from.role) || Math.abs(from.y - 50) > 18) && isCutback;
            const isWingCross = (['W', 'IW', 'IF', 'WB', 'CWB'].includes(from.role) || Math.abs(from.y - 50) > 18) && isCross;

            if (isWingCutback) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}, 측면을 완전히 허물고 박스 안으로 완벽한 컷백 배달!` });
            else if (isWingCross) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}, 터치라인을 찢고 문전으로 날카로운 택배 크로스 투입!` });
            else if (isFBOverlapThrough) this.eventsQueue.push({ type: 'throughpass', from: from.name, to: to.name, desc: ` ${from.name}, 폭풍 오버래핑하는 윙백 ${to.name}의 앞 공간으로 킬러패스!` });
            else if (isCutback) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}, 엔드라인을 허물고 감각적인 컷백 배달!` });
            else if (isCross) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}, 문전으로 궤적 날카로운 크로스 올립니다!` });
            else if (isF9Link) this.eventsQueue.push({ type: 'throughpass', from: from.name, to: to.name, desc: ` ${from.name}, 수비수를 유인하고 쇄도하는 ${to.name}에게 킬패스 연결!` });
            else if (isThrough) this.eventsQueue.push({ type: 'throughpass', from: from.name, to: to.name, desc: ` ${from.name}, 수비 뒷공간을 가르는 킬러 스루패스!` });
            else if (isBypassLong) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}, 상대 중원을 우회하여 측면의 ${to.name}에게 다이렉트 롱킥!` });
            else if (isTriangularPlay) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}과 ${to.name}, 물 흐르듯 이어지는 유기적인 측면 3자 패스!` });
            else if (isSwitchPlay) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}, 반대편 빈 공간으로 시원한 사이드 체인지 롱패스!` });
            else if (isOneTwo) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: ` ${from.name}과 ${to.name}, 절묘한 2대1 원투 패스로 수비진 돌파!` });
            else this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, desc: `${from.name}, ${to.name}에게 연결!` });
        } else {
            const err = dist * 0.22;
            const a = Math.random() * Math.PI * 2;
            const ed = Math.random() * err + 4;
            this.ball.targetPos = { x: clamp(to.x + Math.cos(a) * ed, 2, 98), y: clamp(to.y + Math.sin(a) * ed, 2, 98) };
            const ev = isThrough ? 'throughpass' : 'pass';
            const desc = isThrough ? `${from.name}의 스루패스가 차단됩니다.` : `${from.name}, 패스 미스!`;
            this.eventsQueue.push({ type: ev, from: from.name, to: to.name, desc });
        }
    }

    _isReceiverBehindDefLine(from, to) {
        const isHome = from.teamId === 'home';
        const lim = this._calcOffsideLineX(isHome);
        return isHome ? to.x > lim : to.x < lim;
    }

    // ─────────────────────────────────────────────────────────────
    //  DRIBBLE V3 (REALISTIC BALL-CARRY SPEED & CONTROLLED BREAKTHROUGH)
    // ─────────────────────────────────────────────────────────────
    _dribbleV3(player, goalX, moveDir, phase, underPressure, isWinger, distToGoal, nDef, effSpeed) {
        const startX = player.x;
        const startY = player.y;
        const effDribble = this.getEffectiveStat(player, 'dribble');
        const effPhys = this.getEffectiveStat(player, 'physical');
        const sf = (effSpeed * 0.45 + effDribble * 0.55) / 76;
        const isBlockedFront = this._isFrontalBlocked(player, goalX);
        const defTackle = nDef ? (this.getEffectiveStat(nDef.player, 'tackle') || this.getEffectiveStat(nDef.player, 'defense')) : 65;
        const defSpeed = nDef ? this.getEffectiveStat(nDef.player, 'speed') : 65;
        const defPhys = nDef ? this.getEffectiveStat(nDef.player, 'physical') : 65;
        const canBreakThrough = nDef ? ((effDribble * 0.50 + effSpeed * 0.32 + effPhys * 0.18) >= (defTackle * 0.48 + defSpeed * 0.34 + defPhys * 0.18) + 2) : true;
        let targetX, targetY, moveSpd;

        if (player.position === 'FW' && distToGoal < 32) {
            // [공격수/윙어 파이널 서드 드리블] 윙어도 하프스페이스·골문 쪽으로 적극 컷인
            targetX = goalX;
            targetY = clamp(50 + (player.y - 50) * 0.28, 32, 68);
            moveSpd = 0.91 * clamp(sf, 0.82, 1.52);
            if (player.burstTimer > 0) moveSpd *= 1.08;
        } else if (isWinger || ['W', 'IW', 'IF', 'WB', 'CWB', 'IWB', 'LM', 'RM'].includes(player.role) || player._fbMode === 'overlap') {
            const bhv = this.getRoleBehavior(player.role);
            const isInsideCutter = ['IW', 'IF'].includes(player.role) || bhv.cutInside || player._fbMode === 'underlap' || distToGoal < 30;
            if (isInsideCutter) {
                targetX = goalX;
                targetY = clamp(50 + (player.y - 50) * 0.28, 28, 72);
                moveSpd = 0.93 * clamp(sf, 0.84, 1.55);
                if (player.burstTimer <= 0 && !underPressure && Math.random() < 0.24) player.burstTimer = 8;
            } else {
                targetX = player.x + moveDir * 48;
                targetY = player.y < 50 ? 8 : 92;
                moveSpd = 0.94 * clamp(sf, 0.84, 1.56);
                if (player.burstTimer <= 0 && !underPressure && Math.random() < 0.22) player.burstTimer = 8;
            }
        } else if (player.position === 'FW' && !underPressure && distToGoal < 70) {
            targetX = goalX;
            targetY = clamp(50 + (player.y - 50) * 0.45, 18, 82);
            moveSpd = 0.90 * clamp(sf, 0.82, 1.50);
            if (player.burstTimer <= 0 && Math.random() < 0.18) player.burstTimer = 8;
        } else if (underPressure || isBlockedFront) {
            let evadeSign = 1;
            if (nDef) {
                if (Math.abs(nDef.player.y - player.y) < 1.5) {
                    evadeSign = (player.vy !== 0 && Math.abs(player.vy) > 0.1) ? Math.sign(player.vy) : (player.y < 50 ? 1 : -1);
                } else {
                    evadeSign = nDef.player.y > player.y ? -1 : 1;
                }
            } else {
                evadeSign = player.y < 50 ? 1 : -1;
            }

            if (canBreakThrough) {
                targetX = player.x + moveDir * 28;
                targetY = player.y + evadeSign * 10;
                moveSpd = 0.86 * clamp(sf, 0.80, 1.46);
                if (player.burstTimer <= 0) {
                    player.burstTimer = 6;
                }
            } else {
                // 정면 돌파가 불리하면 측면/후방으로 접고 돌아 압박 탈출 & 패스 각 확보
                targetY = player.y + evadeSign * 13;
                targetX = player.x - moveDir * 5;
                moveSpd = 0.72 * clamp(sf, 0.74, 1.30);
            }
        } else if (phase === 'progressing' || phase === 'counter') {
            targetX = player.x + moveDir * 40;
            targetY = clamp(player.y + (50 - player.y) * 0.15, 8, 92);
            moveSpd = (player.position === 'MF' ? 0.90 : 0.84) * clamp(sf, 0.80, 1.48);
        } else if (phase === 'building') {
            targetX = player.x + moveDir * 32;
            targetY = clamp(player.y + (player.y < 50 ? 4 : -4), 10, 90);
            moveSpd = (player.position === 'MF' ? 0.86 : 0.72) * clamp(sf, 0.76, 1.40);
        } else {
            targetX = goalX;
            targetY = clamp(50 + (player.y - 50) * 0.40, 16, 84);
            moveSpd = 0.86 * clamp(sf, 0.80, 1.46);
        }

        // 압박/정면 차단 상황에서는 뒤로 접거나 횡으로 도는 탈압박 드리블 허용
        const inCornerDeadZone = distToGoal < 9 && Math.abs(player.y - 50) > 14;
        const boundX_hi = 97, boundX_lo = 3;
        if (inCornerDeadZone) {
            targetX = clamp(goalX - moveDir * 7.5, boundX_lo, boundX_hi);
            targetY = clamp(50 + Math.sign(player.y - 50) * 6, 36, 64);
        } else if (!underPressure && !isBlockedFront) {
            if (moveDir === 1) {
                targetX = Math.min(boundX_hi, Math.max(targetX, Math.min(player.x + 4, boundX_hi)));
            } else {
                targetX = Math.max(boundX_lo, Math.min(targetX, Math.max(player.x - 4, boundX_lo)));
            }
        }

        // Final MF unstuck! If player near MF band edge and free ahead, let pass through
        const isMF = player.position === 'MF';
        const nearBand = (player.teamId === 'home' && player.x > 82 && targetX > player.x)
            || (player.teamId === 'away' && player.x < 18 && targetX < player.x);
        if (isMF && nearBand && !underPressure && !this._numOpponentsAhead(player, 10, 18)) {
            targetX += moveDir * 12; // let break through
        }

        targetX = clamp(targetX, 3, 97);
        targetY = clamp(targetY, 4, 96);

        this._physicsStep(player, targetX, targetY, moveSpd);
        player._dribbleDistance = (player._dribbleDistance || 0) +
            Math.hypot(player.x - startX, player.y - startY);

        this.ball.x = player.x; this.ball.y = player.y; this.ball.z = 0;
        const dribbleEventProb = (nDef && nDef.dist < 9.0) ? 0.16 : 0.04;
        if (Math.random() < dribbleEventProb) {
            if (nDef && nDef.dist < 6.5 && canBreakThrough && effDribble >= 74 && Math.random() < 0.35) {
                this._emitDribbleSkillEvent(player, nDef.player, goalX);
            } else {
                this.eventsQueue.push({ type: 'dribble', player: player.name });
            }
        }
    }

    _isFrontalBlocked(player, goalX) {
        const isHome = player.teamId === 'home';
        return this.players.some(p => {
            if (p.teamId === player.teamId || p.position === 'GK') return false;
            const ahead = isHome ? (p.x - player.x) : (player.x - p.x);
            const lat = Math.abs(p.y - player.y);
            return ahead > 0.4 && ahead < 9.5 && lat < 4.6;
        });
    }

    _forwardClearSpace(player) {
        const isHome = player.teamId === 'home';
        let nearest = 25;
        for (const p of this.players) {
            if (p.teamId === player.teamId || p.position === 'GK') continue;
            const ahead = isHome ? (p.x - player.x) : (player.x - p.x);
            if (ahead >= 0.3 && ahead < nearest && Math.abs(p.y - player.y) < 5.2) {
                nearest = ahead;
            }
        }
        return nearest;
    }

    _numOpponentsAhead(player, xAhead, yBand) {
        const isHome = player.teamId === 'home';
        const lat = Math.min(yBand, 6.2);
        let n = 0;
        for (const p of this.players) {
            if (p.teamId === player.teamId || p.position === 'GK') continue;
            const ahead = isHome ? (p.x - player.x) : (player.x - p.x);
            if (ahead >= 0.3 && ahead <= xAhead && Math.abs(p.y - player.y) < lat) n++;
        }
        return n;
    }

    // [슈팅 각도 및 슛 코스 정밀 기하학 평가]
    _getShotGeometry(player, goalX) {
        const dX = Math.abs(player.x - goalX);
        const dY = Math.abs(player.y - 50);
        const dist = Math.hypot(dX, dY);
        const shotAngle = Math.atan2(dY, Math.max(0.8, dX));
        // 골포스트 (y=44..56) 기준 실제 골문 개방 각도(deg)
        const a1 = Math.atan2(44 - player.y, goalX - player.x);
        const a2 = Math.atan2(56 - player.y, goalX - player.x);
        let goalOpenDeg = Math.abs(a2 - a1) * (180 / Math.PI);
        if (goalOpenDeg > 180) goalOpenDeg = 360 - goalOpenDeg;

        // 슛 직선 경로(슈터 -> 골대 중앙) 위의 근접 수비수(블로커) 수 계산
        const opp = player.teamId === 'home' ? 'away' : 'home';
        let laneBlockers = 0;
        const vx = goalX - player.x;
        const vy = 50 - player.y;
        const c2 = vx * vx + vy * vy;
        for (const o of this.players) {
            if (o.teamId !== opp || o.position === 'GK') continue;
            const wx = o.x - player.x;
            const wy = o.y - player.y;
            const dFromShooter = Math.hypot(wx, wy);
            if (dFromShooter > 11.5) continue;
            const t = c2 > 0.01 ? clamp((vx * wx + vy * wy) / c2, 0, 1) : 0;
            if (t <= 0.04 || t >= 0.96) continue;
            const px = player.x + vx * t;
            const py = player.y + vy * t;
            const perp = Math.hypot(o.x - px, o.y - py);
            if (perp < 2.2) laneBlockers++;
        }

        // 골문 정면 폭(y=43.5~56.5) 밖에서 각도가 극도로 좁거나 골문 개방각이 너무 작으면 사각(슈팅 금지)
        const isDeadAngle = dY > 6.5 && (
            goalOpenDeg < 16.5 ||
            shotAngle > 0.86 ||
            (dY > 14.5 && shotAngle > 0.66) ||
            (dX < 5.5 && dY > 7.5)
        );
        const isTightAngle = !isDeadAngle && dY > 7.0 && (goalOpenDeg < 23 || shotAngle > 0.60);

        return { dX, dY, dist, shotAngle, goalOpenDeg, laneBlockers, isDeadAngle, isTightAngle };
    }

    // ─────────────────────────────────────────────────────────────
    //  SHOOT / TACKLE
    // ─────────────────────────────────────────────────────────────
    _shootChance(player, goalX, dToGoal) {
        const geom = this._getShotGeometry(player, goalX);
        if (geom.isDeadAngle) return 0;

        // 슛 직선 경로에 수비수가 서 있으면 슈팅 확률 대폭 감소
        if (geom.laneBlockers >= 2 && dToGoal > 8) return 0;
        if (geom.laneBlockers >= 1 && dToGoal > 14 && player.position !== 'FW' && Math.random() < 0.72) return 0;

        // 각도 페널티 (골대와의 각도가 좁을수록 슈팅 억제 -> 컷백/크로스/안쪽 돌파 유도)
        const dY = geom.dY;
        const shotAngle = geom.shotAngle;
        let angleFactor = 1.0;
        if (dY <= 6.5) {
            angleFactor = 1.0; // 골문 정면 폭 안쪽은 각도 페널티 없음
        } else if (shotAngle > 0.85 || geom.goalOpenDeg < 18) {
            angleFactor = 0.04; // 사실상 사각: 슈팅 금지 수준
        } else if (shotAngle > 0.68) {
            angleFactor = 0.24; // 매우 좁은 각도
        } else if (shotAngle > 0.52) {
            angleFactor = 0.52; // 좁은 측면 각도
        } else if (shotAngle > 0.38) {
            angleFactor = 0.78; // 하프스페이스 각도
        } else if (shotAngle > 0.25) {
            angleFactor = 0.93;
        }
        if (geom.laneBlockers >= 1) {
            angleFactor *= (dToGoal <= 9 ? 0.65 : 0.35);
        }

        let b = 0;
        // [배속 동기화 및 사실적 골 통계] 박스 안 결정력 강화 및 중거리 난사 억제
        if (dToGoal < 10) b = 0.78;
        else if (dToGoal < 16) b = 0.58;
        else if (dToGoal < 22) b = clamp(1 / dToGoal * 7.8, 0.14, 0.34);
        else if (dToGoal < 30) b = clamp(1 / dToGoal * 4.0, 0.03, 0.11);
        else if (dToGoal < 38) b = 0.010;
        else b = 0.002;

        const isWideFW = player.position === 'FW' && (['LW', 'RW', 'LM', 'RM'].includes(player.detailPosition) || ['W', 'IW', 'IF'].includes(player.role) || Math.abs(player.slotY - 50) > 15);
        const isCentralST = player.position === 'FW' && !isWideFW;
        if (isCentralST) b *= 1.05;
        else if (isWideFW) b *= 1.15;
        else if (player.position === 'MF') b *= (['AM', 'AP', 'SS', 'BBM', 'MEZ', 'W', 'IW', 'IF', 'LM', 'RM'].includes(player.role) ? 1.18 : 1.05);

        b *= angleFactor;

        // [MatchTuning 연동] 슈팅 시도 빈도 및 중거리 슈팅 조절
        const freqMod = (typeof MatchTuning !== 'undefined' && MatchTuning.shotFrequencyMultiplier !== undefined)
            ? MatchTuning.shotFrequencyMultiplier : 0.88;
        b *= freqMod;

        if (dToGoal >= 20) {
            const longMod = (typeof MatchTuning !== 'undefined' && MatchTuning.longShotSuppression !== undefined)
                ? MatchTuning.longShotSuppression : 0.52;
            b *= longMod;
        }

        return Math.min(b, 0.90);
    }

    _attemptShoot(shooter, goalX) {
        const opp = shooter.teamId === 'home' ? 'away' : 'home';
        const gk = this.players.find(p => p.teamId === opp && p.position === 'GK');
        const gkV = gk ? this.getEffectiveStat(gk, 'defense') : 65;
        const d = Math.abs(shooter.x - goalX);
        const dF = clamp(1.32 - d / 38, 0.82, 1.38);
        const dY = Math.abs(shooter.y - 50);
        let aF = 1.0;
        if (dY > 10) {
            const ang = Math.atan2(dY - 8, Math.max(2, d));
            aF = clamp(1.0 - ang * 0.45, 0.42, 1.0);
        }
        const effSh = this.getEffectiveStat(shooter, 'shooting');
        const sp = effSh * (0.88 + Math.random() * 0.34) * dF * aF;

        // [MatchTuning 연동] 골키퍼 선방 능력 배율
        const gkMod = (typeof MatchTuning !== 'undefined' && MatchTuning.gkSaveMultiplier !== undefined)
            ? MatchTuning.gkSaveMultiplier : 1.00;
        const sv = gkV * 0.875 * (0.85 + Math.random() * 0.30) * gkMod;
        
        // [골 결정력 현실화] 박스 안 결정력과 중앙 ST 피니시 균형 (중거리는 절제)
        const isWideAtt = (shooter.position === 'FW' && (['LW', 'RW'].includes(shooter.detailPosition) || ['W', 'IW', 'IF'].includes(shooter.role) || Math.abs(shooter.slotY - 50) > 15));
        const inBoxBonus = d <= 7 ? 0.125 : (d <= 13 ? 0.080 : (d <= 17 ? 0.040 : (shooter.position === 'MF' && d <= 25 ? 0.015 : -0.032)));
        const fwBonus = isWideAtt ? 0.028 : (shooter.position === 'MF' ? 0.020 : (shooter.position === 'FW' ? 0.034 : 0));
        const statBonus = clamp((sp - sv) * 0.0063, -0.085, 0.13);

        // 슈팅 관련 특성 보유 시 추가 골 결정력 가산
        const traits = shooter.traits || [];
        const hasShootingTrait = traits.some(t => t.includes('감아차기') || t.includes('파워슛') || t.includes('슈팅') || t.includes('피니셔'));
        const traitBonus = hasShootingTrait ? 0.022 : 0;

        // 직전 연계가 컷백이나 크로스 원터치 피니시인 경우 가산
        const isCutbackFinish = this.ball && this.ball.isCutback;
        const isCrossFinish = this.ball && this.ball.isCross;
        const patternBonus = isCutbackFinish ? 0.040 : (isCrossFinish ? 0.028 : 0);

        // 1:1 단독 찬스 보너스
        const nearbyDefs = this.players.filter(p => p.teamId === opp && p.position !== 'GK' && Math.hypot(p.x - shooter.x, p.y - shooter.y) < 7.0);
        const isOneOnOne = nearbyDefs.length === 0 && d <= 16;
        const bigChanceBonus = isOneOnOne ? 0.048 : 0;

        const goalMult = (typeof MatchTuning !== 'undefined' && MatchTuning.goalMultiplier !== undefined)
            ? MatchTuning.goalMultiplier : 1.18;
        const minG = (typeof MatchTuning !== 'undefined' && MatchTuning.minGoalChance !== undefined)
            ? MatchTuning.minGoalChance : 0.03;
        const maxG = (typeof MatchTuning !== 'undefined' && MatchTuning.maxGoalChance !== undefined)
            ? MatchTuning.maxGoalChance : 0.52;

        const wideAngleMult = dY > 12 ? clamp(1.0 - (dY - 12) * 0.015, 0.65, 1.0) : 1.0;
        let goalChance = clamp((0.142 + inBoxBonus + fwBonus + statBonus + traitBonus + patternBonus + bigChanceBonus) * goalMult * wideAngleMult, minG, maxG);

        // [다득점 과열 방지 댐핑: 현실적인 스코어라인 유지]
        const totalMatchGoals = (this.homeScore || 0) + (this.awayScore || 0);
        const myTeamScore = shooter.teamId === 'home' ? (this.homeScore || 0) : (this.awayScore || 0);
        const oppTeamScore = shooter.teamId === 'home' ? (this.awayScore || 0) : (this.homeScore || 0);
        const scoreGap = myTeamScore - oppTeamScore;
        if (scoreGap >= 3) goalChance *= 0.85;
        else if (scoreGap === 2) goalChance *= 0.93;
        else if (scoreGap < 0) goalChance += Math.min(0.018, Math.abs(scoreGap) * 0.007);
        if (totalMatchGoals >= 6) {
            goalChance *= 0.58;
        } else if (totalMatchGoals >= 4) {
            goalChance *= 0.85;
        }
        goalChance = clamp(goalChance, minG, maxG);

        const isGoal = Math.random() < goalChance;
        const targetProb = clamp(0.62 + (effSh - 70) * 0.005 - (d > 18 ? 0.16 : 0), 0.38, 0.85);
        const isTarget = isGoal || (Math.random() < targetProb);
        const shotY = isTarget
            ? (44.5 + Math.random() * 11)
            : (Math.random() < 0.5 ? (35 + Math.random() * 7) : (58 + Math.random() * 7));

        this.ball.state = BallState.IN_FLIGHT;
        this.ball._flightOrigin = { x: shooter.x, y: shooter.y };
        this.ball.owner = null;
        this.ball.targetPos = { x: goalX, y: shotY };
        this.ball.flightDist = Math.max(1, Math.hypot(this.ball.targetPos.x - shooter.x, this.ball.targetPos.y - shooter.y));
        this.ball.maxHeight = isTarget ? (1.4 + Math.random() * 1.0) : (2.2 + Math.random() * 1.4);
        this.ball.speed = 6.4;
        this.pendingShot = { isGoal, isTarget, shooter, goalX };
    }

    _handleShotResult() {
        const { isGoal, isTarget, shooter, goalX, isPenalty, isFreeKick } = this.pendingShot;
        this.pendingShot = null;

        // [신규] 슈터가 오프사이드 위치였거나 오프사이드 패스를 받아 때린 슈팅의 골 취소 처리 (VAR)
        if (!isPenalty && !isFreeKick && isGoal && this.pendingOffside && (this.pendingOffside.receiver === shooter || this.pendingOffside.passer === shooter)) {
            this._handleOffsideGoalDisallowed(this.pendingOffside, shooter);
            return;
        }
        this.pendingOffside = null;

        if (isGoal) {
            if (shooter.teamId === 'home') this.homeScore++;
            else this.awayScore++;
            const isHome = shooter.teamId === 'home';
            const myS = isHome ? this.homeScore : this.awayScore;
            const opS = isHome ? this.awayScore : this.homeScore;
            const ast = (!isPenalty && !isFreeKick && this.ball.lastOwner && this.ball.lastOwner.teamId === shooter.teamId && this.ball.lastOwner.name !== shooter.name)
                ? this.ball.lastOwner.name : null;
            
            this.celebrationActor = shooter;
            if (myS < opS) {
                this.celebrationType = 'quick_restart';
                this.celebrationTarget = { x: 50, y: 50 };
                this.celebrationTimer = 12; // 지고 있을 때 빠른 볼 회수 및 신속 복귀 (~0.7초)
            } else {
                const types = ['corner_slide', 'camera', 'dance', 'manager_hug', 'run_around', 'center_slide', 'inside_goal', 'siu'];
                this.celebrationType = types[Math.floor(Math.random() * types.length)];
                
                // [세리머니 템포 대폭 최적화] 기존 90~150틱(5~9초 딜레이)에서 18~26틱(약 1.0~1.5초)으로 압축하여 군더더기 없는 빠른 템포 유지
                if (this.celebrationType === 'manager_hug') { this.celebrationTarget = { x: isHome ? 35 : 65, y: 5 }; this.celebrationTimer = 26; }
                else if (this.celebrationType === 'center_slide') { this.celebrationTarget = { x: 50, y: 50 }; this.celebrationTimer = 22; }
                else if (this.celebrationType === 'inside_goal') { this.celebrationTarget = { x: isHome ? 98 : 2, y: 50 }; this.celebrationTimer = 18; }
                else if (this.celebrationType === 'camera' || this.celebrationType === 'dance') { this.celebrationTarget = { x: shooter.x, y: shooter.y < 50 ? 5 : 95 }; this.celebrationTimer = 24; }
                else if (this.celebrationType === 'siu') { this.celebrationTarget = { x: isHome ? 100 : 0, y: shooter.y < 50 ? 0 : 100 }; this.celebrationTimer = 26; }
                else if (this.celebrationType === 'run_around') { this.celebrationTarget = { x: 50, y: 50 }; this.celebrationTimer = 26; }
                else { this.celebrationTarget = { x: isHome ? 100 : 0, y: shooter.y < 50 ? 0 : 100 }; this.celebrationTimer = 22; } // corner_slide
                
                this.celebrationState = 0;
            }
            this.eventsQueue.push({
                type: 'goal',
                scorer: shooter.name,
                team: shooter.teamId,
                assister: ast,
                isPenalty: Boolean(isPenalty),
                isFreeKick: Boolean(isFreeKick)
            });
            this.lastScorerTeam = shooter.teamId;
            this.ball.state = BallState.DEAD; this.ball.lastOwner = null;

            // [신규] 실점 후 멘탈 패닉 및 득점팀 모멘텀 발동
            const conceding = shooter.teamId === 'home' ? 'away' : 'home';
            const pDur = (typeof MatchTuning !== 'undefined' && MatchTuning.panicDurationMinutes !== undefined)
                ? MatchTuning.panicDurationMinutes : 6;
            if (this.panicTimer) this.panicTimer[conceding] = pDur;
            if (this.momentumBoost) this.momentumBoost[shooter.teamId] = 0;
            if (this.matchTime >= 80 && Math.abs(this.homeScore - this.awayScore) <= 1) {
                this.eventsQueue.push({
                    type: 'notice',
                    desc: '🔥 [경기 과열] 막판 극적인 골로 관중석이 폭발합니다! 수비진의 집중력이 크게 흔들립니다!'
                });
            }
        } else if (!isTarget) {
            // [사실적 축구 물리] 유효 슈팅 실패: 골문 빗나감 -> 상대 골킥 세트피스 전개
            shooter.forceReturnTimer = 45;
            const opp = shooter.teamId === 'home' ? 'away' : 'home';
            this.eventsQueue.push({ type: 'miss', shooter: shooter.name, desc: ` ${shooter.name}의 슈팅이 골대를 벗어납니다!` });
            const gkSpotX = goalX === 0 ? 5.5 : 94.5;
            this._startSetPiece('goalkick', opp, gkSpotX, 50);
        } else {
            // 유효 슈팅: 수비수 블록 또는 GK 선방
            shooter.forceReturnTimer = 45;
            const opp = shooter.teamId === 'home' ? 'away' : 'home';
            const isHomeAtt = shooter.teamId === 'home';
            const egk = this.players.find(p => p.teamId !== shooter.teamId && p.position === 'GK');
            const blockers = isPenalty ? [] : this.players.filter(p =>
                p.teamId === opp && p.position !== 'GK' &&
                Math.abs(p.x - shooter.x) < 16 && Math.abs(p.y - shooter.y) < 6 &&
                (isHomeAtt ? p.x > shooter.x : p.x < shooter.x)
            );
            const blockChance = (typeof MatchTuning !== 'undefined' && MatchTuning.defenseBlockChance !== undefined)
                ? MatchTuning.defenseBlockChance : 0.30;
            if (blockers.length > 0 && Math.random() < blockChance) {
                const bl = blockers[0];
                this.eventsQueue.push({ type: 'block', shooter: shooter.name, blocker: bl.name, desc: ` ${bl.name}, 몸을 날려 슈팅을 막아냅니다!` });
                if (Math.random() < 0.38) {
                    const cornerX = goalX === 100 ? 98.8 : 1.2;
                    const cornerY = shooter.y < 50 ? 1.2 : 98.8;
                    this._startSetPiece('corner', shooter.teamId, cornerX, cornerY);
                    return;
                }
                // 실제 리바운드 물리: 블록한 위치에서 반사 속도로 튕겨나감
                this.ball.state = BallState.LOOSE; this.ball.owner = null;
                this.ball.lastOwner = bl;
                this.ball.x = bl.x; this.ball.y = bl.y; this.ball.z = 0.8;
                this.ball.vz = 1.1;
                this.ball.velocity.x = (isHomeAtt ? -1 : 1) * (1.8 + Math.random() * 1.4);
                this.ball.velocity.y = (Math.random() - 0.5) * 2.4;
                this._triggerTurnover(opp);
                return;
            }
            if (egk) {
                // GK는 비행 중 이미 _gkOffBall에서 다이빙 이동했으므로 순간이동 대신 부드럽게 보정
                const gkBase = egk.teamId === 'home' ? 3.2 : 96.8;
                egk.x += (gkBase - egk.x) * 0.5;
                egk.y += (clamp(this.ball.targetPos.y, 41, 59) - egk.y) * 0.65;
                this.ball.x = egk.x; this.ball.y = egk.y;
                const saveRoll = Math.random();
                if (saveRoll < 0.22) {
                    this.eventsQueue.push({ type: 'save', shooter: shooter.name, gk: egk.name, desc: ` ${egk.name}, 손끝으로 쳐냅니다! 코너킥 선언!` });
                    const cornerX = goalX === 100 ? 98.8 : 1.2;
                    const cornerY = this.ball.targetPos.y < 50 ? 1.2 : 98.8;
                    this._startSetPiece('corner', shooter.teamId, cornerX, cornerY);
                } else if (saveRoll < 0.36) {
                    this.eventsQueue.push({ type: 'save', shooter: shooter.name, gk: egk.name, desc: ` ${egk.name}, 슈팅을 펀칭!` });
                    // 실제 펀칭 리바운드: 텔레포트 대신 공중 바운드 루즈볼로 튕겨나감
                    this.ball.state = BallState.LOOSE; this.ball.owner = null;
                    this.ball.lastOwner = egk;
                    this.ball.x = egk.x; this.ball.y = egk.y; this.ball.z = 1.4;
                    this.ball.vz = 1.3;
                    this.ball.velocity.x = (isHomeAtt ? -1 : 1) * (2.6 + Math.random() * 1.5);
                    this.ball.velocity.y = (Math.random() - 0.5) * 3.2;
                    this._triggerTurnover(opp);
                } else {
                    this.eventsQueue.push({ type: 'save', shooter: shooter.name, gk: egk.name, desc: ` ${egk.name}, 안정적으로 캐치!` });
                    this.ball.state = BallState.CONTROLLED; this.ball.owner = egk;
                    this.ball.velocity.x = 0; this.ball.velocity.y = 0; this.ball.z = 0; this.ball.vz = 0;
                    egk._holdTicks = 0;
                    this.ball.x = egk.x; this.ball.y = egk.y;
                    this._triggerTurnover(opp);
                }
            } else {
                this.eventsQueue.push({ type: 'miss', shooter: shooter.name, desc: ` ${shooter.name}의 슈팅이 벗어납니다!` });
                this._startSetPiece('goalkick', opp, goalX === 0 ? 5.5 : 94.5, 50);
            }
        }
    }

    _handleOffsideWhistle(offsideData) {
        this.pendingOffside = null;
        this.pendingShot = null;
        const { receiver, x, y, teamId } = offsideData;
        const opp = teamId === 'home' ? 'away' : 'home';

        this.eventsQueue.push({
            type: 'offside',
            player: receiver.name,
            desc: `🚩 삐빅! 부심의 깃발이 올라갑니다. ${receiver.name}의 오프사이드 반칙! 상대팀의 간접 프리킥으로 경기가 재개됩니다.`
        });

        const spotX = clamp(x, 10, 90);
        const spotY = clamp(y, 10, 90);
        this._startSetPiece('freekick', opp, spotX, spotY, { isIndirect: true, quick: true });
    }

    _handleOffsideGoalDisallowed(offsideData, shooter) {
        this.pendingOffside = null;
        this.pendingShot = null;
        const opp = shooter.teamId === 'home' ? 'away' : 'home';
        const oppGK = this.players.find(p => p.teamId === opp && p.position === 'GK');

        this.eventsQueue.push({
            type: 'offside',
            player: shooter.name,
            desc: `🚨 [VAR 판독] ${shooter.name}의 슈팅이 골망을 갈랐으나, 침투 순간 오프사이드 위치로 판명되어 득점이 취소됩니다!`
        });

        this.ball.state = BallState.CONTROLLED;
        this.ball.owner = oppGK;
        this.ball.intendedReceiver = null;
        this.ball.isCross = false;
        this.ball.isCutback = false;
        this.ball.x = oppGK ? oppGK.x : (shooter.teamId === 'home' ? 95 : 5);
        this.ball.y = oppGK ? oppGK.y : 50;
        this.ball.z = 0;
        this._triggerTurnover(opp);
    }

    _triggerTurnover(winningTeamId) {
        this._attackProgressX = { home: 0, away: 0 };
        const losing = winningTeamId === 'home' ? 'away' : 'home';
        const winTactic = this.getTeamTactic(winningTeamId);
        const winTSet = (this.tacticSettings && this.tacticSettings[winningTeamId]) || {};
        const isPureCounterTeam = ['counter', 'directCounter', 'lowBlockCounter', 'longBall', 'routeOne', 'twoLine'].includes(winTactic);
        const isHighPressTrans = ['gegenpress', 'totalFootball'].includes(winTactic);
        const isPossessionTeam = ['possession', 'tikitaka', 'verticalTikitaka', 'lavolpiana'].includes(winTactic);
        const loseTSet = (this.tacticSettings && this.tacticSettings[losing]) || {};
        const oppIsLowBlock = loseTSet.defensiveLine === 'low' || ['catenaccio', 'lowBlockCounter', 'parkBus'].includes(this.getTeamTactic(losing));

        // [볼 탈환 후 보호] 탈환 직후 첫 터치/패스를 위한 짧은 보호 (과도한 무적 상태 방지)
        if (this.ball.owner) {
            this.ball.owner._protectionTicks = 3;
            this.ball.owner._dribbleDistance = 0;
        }

        // 공을 뺏긴 팀(losing): 오버랩/침투 모드 즉시 해제 및 수비 복귀
        this.players.filter(p => p.teamId === losing).forEach(p => {
            p.burstTimer = 0;
            if (p._fwMode === 'burst') p._fwMode = 'normal';
            if (p.position === 'DF') p._fbMode = 'hold';
        });

        // 골키퍼 세이브/골킥 등 최후방 재개 시에는 무지성 역습 대신 정상 빌드업으로 시작
        const isGKRestart = (this.ball.owner && this.ball.owner.position === 'GK') || this.ball.x <= 6 || this.ball.x >= 94;
        const isOwnDeepWin = winningTeamId === 'home' ? this.ball.x < 35 : this.ball.x > 65;
        const triggerCounterPhase = !isGKRestart && (isPureCounterTeam || (isHighPressTrans && !isOwnDeepWin && !oppIsLowBlock));
        this._phase[winningTeamId] = triggerCounterPhase ? 'counter' : (isOwnDeepWin ? 'building' : 'progressing');
        const counterDuration = isPureCounterTeam ? 26 : (isHighPressTrans ? 12 : (isPossessionTeam ? 8 : 16));
        this._phaseTimer[winningTeamId] = triggerCounterPhase ? counterDuration : 0;
        if (!this._transitionDrive) this._transitionDrive = { home: null, away: null };
        this._transitionDrive[losing] = null;
        const winStartProg = winningTeamId === 'home' ? this.ball.x : (100 - this.ball.x);
        const winLive = (this.liveDirectives && this.liveDirectives[winningTeamId]) || {};
        const isLongBallWin = ['longBall', 'routeOne', 'twoLine'].includes(winTactic) || winTSet.passLength === 'direct';
        const isConservativeWin = Boolean(winLive.timeWasting || winLive.mentality === 'veryDefensive' || ['catenaccio', 'parkBus'].includes(winTactic));
        if (!isGKRestart && !isLongBallWin && !isConservativeWin && winStartProg < 62) {
            this._transitionDrive[winningTeamId] = {
                ticks: isPureCounterTeam ? 32 : 52,
                startProg: winStartProg,
                mfLinks: 0
            };
        } else {
            this._transitionDrive[winningTeamId] = null;
        }
        this._attackMemories[winningTeamId] = new Array(8).fill(null);
        this._attackMemIdx[winningTeamId] = 0;

        // 공격 전환 시 최소 1~2명의 전방 침투로 패스 각도를 열어주고, 역습/고라인 대응 시 동시 침투 가동
        // (공미 AM/AP/SS/CAM은 최전방 오프사이드 라인까지 튀어나가지 않고 2선에서 연결/마무리하도록 제외)
        const oppGoalX = winningTeamId === 'home' ? 100 : 0;
        const burstCount = triggerCounterPhase ? 2 : (isPossessionTeam ? 1 : 2);
        const burstDur = 48;
        const toBurst = this.players.filter(p => {
            if (p.teamId !== winningTeamId || p === this.ball.owner || p.role === 'TM') return false;
            if (p.position === 'FW') return true;
            if (p.position === 'MF') {
                const isWideMid = ['W', 'IW', 'IF', 'LM', 'RM'].includes(p.role) || ['LW', 'RW', 'LM', 'RM'].includes(p.detailPosition);
                return isWideMid && this.getRoleBehavior(p.role).runBehind >= 0.6;
            }
            return false;
        }).sort((a, b) => {
            const ra = this.getRoleBehavior(a.role).runBehind || 0;
            const rb = this.getRoleBehavior(b.role).runBehind || 0;
            const scoreA = Math.abs(a.x - oppGoalX) - ra * 14;
            const scoreB = Math.abs(b.x - oppGoalX) - rb * 14;
            return scoreA - scoreB;
        }).slice(0, burstCount);
        for (const p of toBurst) {
            p._fwMode = 'burst';
            p._comingShort = false;
            p.burstTimer = burstDur;
            p._timer = burstDur;
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  BALL FLIGHT STEP + INTERCEPTION
    // ─────────────────────────────────────────────────────────────
    _stepBallFlight() {
        const baseBS = this.ball.speed || 7.0;
        const dx = this.ball.targetPos.x - this.ball.x;
        const dy = this.ball.targetPos.y - this.ball.y;
        const d = Math.hypot(dx, dy);
        const totalD = Math.max(1, this.ball.flightDist || d || 1);
        const curD = Math.hypot(this.ball.x - this.ball._flightOrigin.x, this.ball.y - this.ball._flightOrigin.y);
        const progress = clamp(curD / totalD, 0, 1);
        // 지상 패스는 잔디 마찰로 초반에 빠르고 종반에 감속, 로빙/슈팅은 공기저항 소폭 감속
        const isGroundPass = !this.pendingShot && (this.ball.maxHeight || 0) <= 1.2;
        const speedMult = isGroundPass ? (1.18 - 0.42 * progress) : (1.08 - 0.16 * progress);
        const BS = Math.max(1.4, baseBS * speedMult);

        if (d > 0.001) {
            this.ball._flightDir = { x: dx / d, y: dy / d };
            this.ball.velocity.x = (dx / d) * BS;
            this.ball.velocity.y = (dy / d) * BS;
        }

        if (d <= BS) {
            this.ball.x = this.ball.targetPos.x;
            this.ball.y = this.ball.targetPos.y;
            this.ball.z = 0;
            this.ball.state = BallState.LOOSE;
            if (this.pendingShot) return;
            // Intended receiver pickup: 현실적 리시브 반경(기존 8.5 워프 -> 3.8)
            const r = this.ball.intendedReceiver;
            if (r && Math.hypot(r.x - this.ball.x, r.y - this.ball.y) < 3.8) {
                // [공식 오프사이드 판정] 패스 순간 오프사이드 위치에 있던 선수가 볼을 터치하는 순간 부심 깃발 & 휘슬!
                if (this.pendingOffside && this.pendingOffside.receiver === r) {
                    this._handleOffsideWhistle(this.pendingOffside);
                    return;
                }
                // [공격 다변화: 크로스 공중볼 경합 및 다이렉트 헤더/발리 슈팅]
                if (this.ball.isCross && (r.position === 'FW' || r.position === 'MF')) {
                    this.ball.isCross = false;
                    this.ball.isCutback = false;
                    const nearCB = this.players.find(p =>
                        p.teamId !== r.teamId && p.position !== 'GK' &&
                        Math.hypot(p.x - this.ball.x, p.y - this.ball.y) < 4.5
                    );
                    if (nearCB) {
                        const attAir = (this.getEffectiveStat(r, 'physical') * 0.6 + this.getEffectiveStat(r, 'shooting') * 0.4);
                        const defAir = (this.getEffectiveStat(nearCB, 'physical') * 0.55 + this.getEffectiveStat(nearCB, 'defense') * 0.45);
                        if (Math.random() < clamp(0.46 + (defAir - attAir) * 0.01, 0.25, 0.72)) {
                            // 수비수 공중볼 헤더 클리어링: 바운드되는 루즈볼로 쳐냄
                            const clearDir = nearCB.teamId === 'home' ? 1 : -1;
                            this.ball.state = BallState.LOOSE;
                            this.ball.owner = null;
                            this.ball.lastOwner = nearCB;
                            this.ball.intendedReceiver = null;
                            this.ball.x = nearCB.x; this.ball.y = nearCB.y; this.ball.z = 1.6;
                            this.ball.vz = 1.4;
                            this.ball.velocity.x = clearDir * (2.6 + Math.random() * 1.4);
                            this.ball.velocity.y = (Math.random() - 0.5) * 2.4;
                            nearCB._protectionTicks = 3;
                            this.eventsQueue.push({ type: 'tackle', player: nearCB.name, desc: ` ${nearCB.name}, 높은 타점의 헤더로 위험한 크로스를 걷어냅니다!` });
                            this._triggerTurnover(nearCB.teamId);
                            return;
                        }
                    }
                    const isHome = r.teamId === 'home';
                    const goalX = isHome ? 100 : 0;
                    const crossGeom = this._getShotGeometry(r, goalX);
                    const canOneTouchCross = !crossGeom.isDeadAngle &&
                        crossGeom.dX <= 19 &&
                        crossGeom.dY <= 16 &&
                        crossGeom.laneBlockers <= 1 &&
                        !(crossGeom.isTightAngle && crossGeom.laneBlockers >= 1);
                    const crossShotProb = crossGeom.isTightAngle ? 0.35 : 0.72;
                    if (canOneTouchCross && Math.random() < crossShotProb) {
                        this._attemptShoot(r, goalX);
                        const finishType = Math.random() < 0.5 ? '다이렉트 고공 헤더' : '환상적인 논스톱 발리';
                        this.eventsQueue.push({ type: 'shoot', player: r.name, desc: ` ${r.name}, 크로스를 받아 ${finishType} 슛!!` });
                        return;
                    }
                }
                // [공격 다변화: 컷백 수비 차단 및 논스톱 슈팅]
                if (this.ball.isCutback) {
                    this.ball.isCross = false;
                    this.ball.isCutback = false;
                    const nearDef = this.players.find(p =>
                        p.teamId !== r.teamId && p.position !== 'GK' &&
                        Math.hypot(p.x - this.ball.x, p.y - this.ball.y) < 3.8
                    );
                    if (nearDef && Math.random() < 0.38) {
                        this.ball.state = BallState.CONTROLLED;
                        this.ball.owner = nearDef;
                        this.ball.intendedReceiver = null;
                        this.ball.velocity.x = 0; this.ball.velocity.y = 0;
                        this.ball.x = nearDef.x; this.ball.y = nearDef.y; this.ball.z = 0;
                        nearDef._protectionTicks = 3;
                        nearDef._holdTicks = 0;
                        this.eventsQueue.push({ type: 'tackle', player: nearDef.name, desc: ` ${nearDef.name}, 결정적인 컷백 패스를 끝까지 따라붙어 차단합니다!` });
                        this._triggerTurnover(nearDef.teamId);
                        return;
                    }
                    const isHome = r.teamId === 'home';
                    const goalX = isHome ? 100 : 0;
                    const cutGeom = this._getShotGeometry(r, goalX);
                    const canOneTouchCutback = !cutGeom.isDeadAngle &&
                        cutGeom.dX <= 20 &&
                        cutGeom.dY <= 16.5 &&
                        cutGeom.laneBlockers === 0;
                    if (canOneTouchCutback && (!cutGeom.isTightAngle || Math.random() < 0.55)) {
                        this._attemptShoot(r, goalX);
                        this.eventsQueue.push({ type: 'shoot', player: r.name, desc: ` ${r.name}, 컷백을 받아 지체 없이 논스톱 슈팅!!` });
                        return;
                    }
                }

                this.ball.state = BallState.CONTROLLED;
                this.ball.owner = r;
                this.ball.intendedReceiver = null;
                this.ball.velocity.x = 0; this.ball.velocity.y = 0; this.ball.vz = 0;
                r._dribbleDistance = 0;
                r._holdTicks = 0;
                r._protectionTicks = 2;
                this.ball.isCross = false;
                this.ball.isCutback = false;
                this.ball.x = r.x; this.ball.y = r.y;
                this.ball.z = 0;
            } else {
                // 아무도 바로 잡지 못한 패스: 잔여 관성을 유지하며 잔디 위를 굴러감 (자연스러운 루즈볼 & 실제 아웃오브바운즈 유발)
                this.ball.isCross = false;
                this.ball.isCutback = false;
                const dir = this.ball._flightDir || { x: 0, y: 0 };
                const rollSpeed = Math.min(2.4, BS * 0.42);
                this.ball.velocity.x = dir.x * rollSpeed;
                this.ball.velocity.y = dir.y * rollSpeed;
                if ((this.ball.maxHeight || 0) > 1.8) {
                    this.ball.vz = Math.min(1.6, (this.ball.maxHeight || 0) * 0.28);
                }
            }
        } else {
            const r = BS / d;
            this.ball.x += dx * r;
            this.ball.y += dy * r;
            const nextCurD = Math.hypot(this.ball.x - this.ball._flightOrigin.x, this.ball.y - this.ball._flightOrigin.y);
            const u = clamp(nextCurD / totalD, 0, 1);
            const h = this.ball.maxHeight || 0;
            this.ball.z = Math.max(0, 4 * h * u * (1 - u));
            this._checkInFlightInterception();
        }
    }

    _checkInFlightInterception() {
        if (this.pendingShot) return;
        // [FLR 탄도학] 머리 위로 넘어가는 높은 포물선(z > 2.0) 롱패스/크로스는 지상 가로채기 불가
        if (this.ball.z > 2.0) return;
        const bx = this.ball.x, by = this.ball.y;
        const ox = this.ball._flightOrigin.x, oy = this.ball._flightOrigin.y;
        const tx = this.ball.targetPos.x, ty = this.ball.targetPos.y;
        for (const p of this.players) {
            if (this.ball.lastOwner && p.teamId === this.ball.lastOwner.teamId) continue;
            if (p._stealCooldown > 0) continue;
            const db = Math.hypot(p.x - bx, p.y - by);
            if (db > 2.8) continue;
            const flx = tx - ox, fly = ty - oy;
            const fL2 = flx * flx + fly * fly;
            let traj = 0;
            if (fL2 > 0.001) traj = clamp(((p.x - ox) * flx + (p.y - oy) * fly) / fL2, 0, 1);
            const nx = ox + traj * flx, ny = oy + traj * fly;
            const prox = Math.hypot(p.x - nx, p.y - ny);
            if (prox > 2.4) continue;
            const ts = this.getEffectiveStat(p, 'tackle') || this.getEffectiveStat(p, 'defense');
            const ss = this.getEffectiveStat(p, 'speed');
            const pB = Math.max(0, (2.8 - prox) / 2.8);
            // [패스 길목 차단 인터셉트: 순수 수비 스탯 & 위치 선점 대결]
            const chance = 0.04 + (Math.max(0, ts - 50) * 0.0038) + (Math.max(0, ss - 50) * 0.0024) + (pB * 0.14);
            if (Math.random() < chance) {
                this.ball.state = BallState.CONTROLLED; this.ball.owner = p;
                this.ball.intendedReceiver = null; this.ball.lastOwner = null;
                this.ball.x = p.x; this.ball.y = p.y; this.ball.z = 0;
                p._stealCooldown = 12;
                p._protectionTicks = 6;
                this.eventsQueue.push({ type: 'tackle', player: p.name, desc: `${p.name}, 날카로운 패스 차단!` });
                this._triggerTurnover(p.teamId);
                return;
            }
        }
    }

    _emitDribbleSkillEvent(player, defender, goalX = null) {
        if (!player) return;
        const effGoalX = goalX !== null ? goalX : (player.teamId === 'home' ? 100 : 0);
        const isFlank = Math.abs(player.y - 50) > 20;
        const nearBox = Math.abs(player.x - effGoalX) <= 24;
        const tightPress = Boolean(defender && Math.hypot(defender.x - player.x, defender.y - player.y) < 3.6);

        if (typeof SkillMoveManager !== 'undefined' && typeof SkillMoveManager.pickSkillMove === 'function') {
            const picked = SkillMoveManager.pickSkillMove(player, { defender, isFlank, nearBox, tightPress });
            this.eventsQueue.push({
                type: 'dribble',
                player: player.name,
                defender: defender ? defender.name : null,
                skillId: picked.skillId,
                skillName: picked.skillName,
                desc: picked.desc
            });
            return;
        }

        const fallbackMoves = [
            { id: 'BODY_FEINT', name: '바디 페인트', minStars: 1 },
            { id: 'BALL_ROLL', name: '볼 롤', minStars: 1 },
            { id: 'STEP_OVER', name: '스텝오버', minStars: 2 },
            { id: 'DRAG_BACK', name: '드래그백', minStars: 2 },
            { id: 'HEEL_CHOP', name: '힐 촙', minStars: 2 },
            { id: 'CRUYFF_TURN', name: '크루이프 턴', minStars: 3 },
            { id: 'LA_CROQUETA', name: '라 크로케타', minStars: 3 },
            { id: 'ROULETTE', name: '룰렛', minStars: 3 },
            { id: 'MARSEILLE_TURN', name: '마르세유 턴', minStars: 3 },
            { id: 'RONALDO_CHOP', name: '호날두 촙', minStars: 4 },
            { id: 'BERBATOV_SPIN', name: '베르바토프 스핀', minStars: 4 },
            { id: 'MCGEADY_SPIN', name: '맥기디 스핀', minStars: 4 },
            { id: 'NUTMEG', name: '알까기 (넛멕)', minStars: 4 },
            { id: 'ELASTICO', name: '엘라스티코', minStars: 5 },
            { id: 'REVERSE_ELASTICO', name: '리버스 엘라스티코', minStars: 5 },
            { id: 'RAINBOW_FLICK', name: '사포 (레인보우 플릭)', minStars: 5 },
            { id: 'SOMBRERO_FLICK', name: '솜브레로 플릭', minStars: 5 },
            { id: 'RABONA_FAKE', name: '라보나 페이크', minStars: 5 }
        ];
        const maxStars = clamp(Math.round(player.skillMoves || 3), 1, 5);
        const pool = fallbackMoves.filter(m => m.minStars <= maxStars);
        const move = pool[Math.floor(Math.random() * pool.length)] || fallbackMoves[0];
        const defName = defender ? defender.name : '수비수';
        this.eventsQueue.push({
            type: 'dribble',
            player: player.name,
            defender: defender ? defender.name : null,
            skillId: move.id,
            skillName: move.name,
            desc: `${player.name}, 화려한 ${move.name} 기술로 ${defName}을(를) 완벽히 제쳐냅니다!`
        });
    }

    _attemptTackle(tackler, carrier) {
        if (tackler._stealCooldown > 0) return false;
        if (carrier._protectionTicks && carrier._protectionTicks > 0) return false; // 탈환 직후 보호
        const tackleStat = this.getEffectiveStat(tackler, 'tackle') || this.getEffectiveStat(tackler, 'defense');
        const tacklerPhys = this.getEffectiveStat(tackler, 'physical');
        const dribbleStat = this.getEffectiveStat(carrier, 'dribble');
        const speedStat = this.getEffectiveStat(carrier, 'speed');
        const carrierPhys = this.getEffectiveStat(carrier, 'physical');

        // [태클 vs 드리블+피지컬 밸런스: 지상 몸싸움과 기술 경합 모두 반영]
        const physDiff = tacklerPhys - carrierPhys;
        const statDiff = (tackleStat * 0.78 + tacklerPhys * 0.22) - (dribbleStat * 0.50 + speedStat * 0.28 + carrierPhys * 0.22);
        const carryDistance = carrier._dribbleDistance || 0;
        let chance = 0.37 + (statDiff * 0.016) + Math.max(0, carryDistance - 8) * 0.006;
        
        // 박스 앞 두 줄 수비 및 전방 압박 전술 보정
        const tacklerTactic = this.getTeamTactic(tackler.teamId);
        const tacklerTSet = (this.tacticSettings && this.tacticSettings[tackler.teamId]) || {};
        const inCounterpress = Boolean(this._counterpressTicks && this._counterpressTicks[tackler.teamId] > 0);
        const oppGoalX = tackler.teamId === 'home' ? 0 : 100;
        if (['catenaccio', 'twoLine', 'parkBus'].includes(tacklerTactic) && Math.abs(carrier.x - oppGoalX) < 28) {
            chance += 0.04;
        } else if (Math.abs(carrier.x - oppGoalX) < 18) {
            chance -= 0.02;
        }
        if (tacklerTSet.pressIntensity === 'aggressive' || inCounterpress) {
            chance += inCounterpress ? 0.07 : 0.04;
        } else if (tacklerTSet.pressIntensity === 'cautious' && Math.abs(carrier.x - oppGoalX) > 45) {
            chance -= 0.06;
        }
        // 캐리어가 가속 질주(burst) 중이면 소폭의 관성만 부여
        if (carrier.burstTimer > 0) {
            chance -= 0.03;
        }
        
        if (Math.random() < clamp(chance, 0.18, 0.84)) {
            // 태클 성공
            carrier._ballHoldTicks = 0;
            carrier._dribbleCommit = 0;
            if ((carrier.y <= 22 || carrier.y >= 78) && Math.random() < 0.45) {
                this.eventsQueue.push({ type: 'tackle', player: tackler.name, desc: ` ${tackler.name}, 터치라인 밖으로 공을 걷어냅니다!` });
                this._startSetPiece('throwin', carrier.teamId, clamp(carrier.x, 8, 92), carrier.y < 50 ? 4.5 : 95.5);
                return true;
            }
            this.ball.state = BallState.CONTROLLED;
            this.ball.owner = tackler;
            this.ball.lastOwner = null;
            this.ball.intendedReceiver = null;
            tackler._stealCooldown = 10;
            tackler._protectionTicks = 3; // 탈환 직후 즉시 재탈취 방지
            carrier._stealCooldown = 16;  // 방금 뺏긴 선수가 0초만에 다시 뺏지 못하도록 쿨다운 부여
            const tackleDesc = (physDiff >= 10 && Math.random() < 0.48)
                ? ` ${tackler.name}, 압도적인 피지컬 몸싸움으로 ${carrier.name}을(를) 밀어내고 공을 빼앗습니다!`
                : ` ${tackler.name}, 날카로운 태클로 공을 완벽히 탈취합니다!`;
            this.eventsQueue.push({ type: 'tackle', player: tackler.name, desc: tackleDesc });
            this._triggerTurnover(tackler.teamId);
            return true;
        } else {
            // 태클 실패 -> 반칙(프리킥 / 페널티킥) 판정 체크
            const isInsideOwnBox = (tackler.teamId === 'home' ? carrier.x <= 17 : carrier.x >= 83) && Math.abs(carrier.y - 50) <= 26;
            const tTraits = tackler.traits || [];
            let foulProb = isInsideOwnBox ? 0.15 : 0.28;
            if (tacklerTactic === 'gegenpress' || tacklerTSet.pressIntensity === 'aggressive') foulProb += (isInsideOwnBox ? 0.02 : 0.05);
            if (tackler.stamina < 45) foulProb += (isInsideOwnBox ? 0.015 : 0.04);
            if (tTraits.some(t => t.includes('행동대장') || t.includes('슬라이딩'))) foulProb += (isInsideOwnBox ? 0.015 : 0.04);

            if (Math.random() < foulProb) {
                carrier._ballHoldTicks = 0;
                carrier._dribbleCommit = 0;
                if (isInsideOwnBox) {
                    this.eventsQueue.push({
                        type: 'foul',
                        team: tackler.teamId,
                        player: tackler.name,
                        victim: carrier.name,
                        isPenalty: true,
                        desc: `🚨 페널티 박스 안에서 ${tackler.name}의 반칙! 주심이 페널티 스팟을 가리킵니다! 페널티킥!!`
                    });
                    const spotX = tackler.teamId === 'home' ? 12 : 88;
                    this._startSetPiece('penalty', carrier.teamId, spotX, 50, { foulBy: tackler });
                } else {
                    const spotX = clamp(carrier.x, 8, 92);
                    const spotY = clamp(carrier.y, 6, 94);
                    this.eventsQueue.push({
                        type: 'foul',
                        team: tackler.teamId,
                        player: tackler.name,
                        victim: carrier.name,
                        isPenalty: false,
                        desc: `🟨 삐빅! ${tackler.name}이(가) ${carrier.name}에게 반칙을 범합니다. 프리킥 선언!`
                    });
                    this._startSetPiece('freekick', carrier.teamId, spotX, spotY, { foulBy: tackler });
                }
                return false;
            }

            // 태클 실패 (볼 캐리어가 1차 수비를 제쳐냈으나, 커버 수비수는 곧바로 태클 가능하도록 무적 시간 최소화)
            tackler._stealCooldown = 14;
            carrier.burstTimer = 8;
            carrier._protectionTicks = 2;
            carrier._dribbleCommit = 1;

            // 피지컬 경합 우위로 버텨내거나, 드리블·개인기 능력치에 따라 다양한 개인기 돌파 연출 발생
            const skillTriggerProb = clamp(0.38 + (dribbleStat - 68) * 0.012 + ((carrier.skillMoves || 3) - 3) * 0.06, 0.35, 0.72);
            if ((carrierPhys - tacklerPhys) >= 10 && Math.random() < 0.42) {
                this.eventsQueue.push({
                    type: 'dribble',
                    player: carrier.name,
                    desc: ` ${carrier.name}, 탄탄한 피지컬로 ${tackler.name}의 어깨 싸움을 버텨내고 전진합니다!`
                });
            } else if ((dribbleStat >= 66 || (carrier.skillMoves || 3) >= 4) && Math.random() < skillTriggerProb) {
                this._emitDribbleSkillEvent(carrier, tackler);
            }
            return false;
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  OFF-BALL AI V3 (TEMPLATE + TRIGGER BASED)
    // ─────────────────────────────────────────────────────────────
    _processAllOffBall() {
        let attacking = null;
        if (this.ball.owner) attacking = this.ball.owner.teamId;
        else if (this.ball.state === BallState.IN_FLIGHT && this.ball.lastOwner) attacking = this.ball.lastOwner.teamId;
        const isLoose = !this.ball.owner && this.ball.state === BallState.LOOSE;
        let nearestH = null, nearestA = null, dH = 999, dA = 999;
        if (isLoose) {
            this.players.forEach(p => {
                const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
                if (p.teamId === 'home' && d < dH) { dH = d; nearestH = p; }
                if (p.teamId === 'away' && d < dA) { dA = d; nearestA = p; }
            });
        }
        let presser = null, secondPresser = null;
        let support1 = null, support2 = null;
        if (attacking) {
            let mD = 999, mD2 = 999;
            const defTeam = attacking === 'home' ? 'away' : 'home';
            const defTSet = (this.tacticSettings && this.tacticSettings[defTeam]) || {};
            const defInCP = Boolean(this._counterpressTicks && this._counterpressTicks[defTeam] > 0);
            const refX = (this.ball.state === BallState.IN_FLIGHT && this.ball.targetPos) ? this.ball.targetPos.x : this.ball.x;
            const refY = (this.ball.state === BallState.IN_FLIGHT && this.ball.targetPos) ? this.ball.targetPos.y : this.ball.y;
            const ballInAttOwnHalf = attacking === 'home' ? (refX < 46) : (refX > 54);
            const holdLowBlock = (defTSet.pressIntensity === 'cautious' || defTSet.defensiveLine === 'low') && ballInAttOwnHalf && !defInCP;
            if (!holdLowBlock) {
                this.players.forEach(p => {
                    if (p.teamId === attacking || p.position === 'GK') return;
                    const d = Math.hypot(p.x - refX, p.y - refY);
                    if (d < mD) {
                        mD2 = mD; secondPresser = presser;
                        mD = d; presser = p;
                    } else if (d < mD2) {
                        mD2 = d; secondPresser = p;
                    }
                });
                if (!(defTSet.pressIntensity === 'aggressive' || defInCP)) {
                    secondPresser = null;
                }
            }

            // [4단계] 삼각형 유지: 공 가진 선수 주변에 최소 2개의 지원 선택지(support1, support2) 상시 확보
            const carr = this.ball.owner || (this.ball.state === BallState.IN_FLIGHT ? this.ball.intendedReceiver : null);
            const mates = this.players.filter(p =>
                p.teamId === attacking && p !== carr && p.position !== 'GK' && p.burstTimer <= 0
            );
            mates.sort((a, b) => Math.hypot(a.x - refX, a.y - refY) - Math.hypot(b.x - refX, b.y - refY));
            if (mates.length > 0) support1 = mates[0];
            if (mates.length > 1) {
                support2 = mates.find(m => m !== support1 && (Math.sign(m.y - refY) !== Math.sign(support1.y - refY) || Math.abs(m.y - support1.y) > 12)) || mates[1];
            }
        }
        this.players.forEach(p => {
            if (p === this.ball.owner) return;
            if (p.position === 'GK') { this._gkOffBall(p); return; }

            p._isTriangleSupport = (p === support1 || p === support2);
            p._supportRole = (p === support1 ? 1 : (p === support2 ? 2 : 0));

            const behavior = this.getRoleBehavior(p.role);
            const effSpd = this.getEffectiveStat(p, 'speed');
            const speedFactor = effSpd / 75;
            const isHome = p.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const oppHas = this.ball.owner && this.ball.owner.teamId !== p.teamId;
            const oppInFlight = this.ball.state === BallState.IN_FLIGHT && this.ball.lastOwner && this.ball.lastOwner.teamId !== p.teamId;
            const isDefending = oppHas || oppInFlight;
            const isAttacking = !isDefending && (p.teamId === attacking);

            let tx = p.x, ty = p.y, ms = 0.2 * clamp(speedFactor, 0.7, 1.5);

            if (isLoose) {
                const lines = this._getTeamBlockLines(p.teamId);
                const nr = (p === nearestH || p === nearestA);
                if (nr) {
                    // 루즈볼은 가장 가까운 단 1명만 전력 질주하여 획득
                    tx = this.ball.x; ty = this.ball.y; ms = 0.95 * clamp(speedFactor, 0.85, 1.8);
                } else {
                    // 나머지 선수들은 포메이션 대형 유지 (우르르 몰려가지 않음!)
                    tx = p.position === 'FW' ? lines.fwX : (p.position === 'MF' ? lines.mfX : lines.dfX);
                    ty = p.slotY + clamp((this.ball.y - p.slotY) * 0.15, -6, 6);
                    ms = 0.40;
                }
                this._physicsStep(p, tx, ty, ms);
                return;
            }

            if (this.ball.state === BallState.IN_FLIGHT && p === this.ball.intendedReceiver) {
                tx = this.ball.targetPos.x; ty = this.ball.targetPos.y; ms = 0.95;
                this._physicsStep(p, tx, ty, ms); return;
            }

            // [4단계] 패스 직후 움직임: 패스한 선수가 멈추지 않고 전진 삼각형을 만들며 재지원 위치로 이동
            if (p._postPassSupportTicks > 0 && p._postPassSupportTarget && p.position !== 'GK') {
                const to = p._postPassSupportTarget;
                const isAMRole = p.position === 'MF' && (['AP', 'AM', 'SS'].includes(p.role) || ['CAM', 'AM'].includes(p.detailPosition));
                const isDMRole = p.position === 'MF' && (['DM', 'CDM', 'ANC', 'HB', 'DLP', 'REG', 'BWM'].includes(p.role) || ['CDM', 'DM'].includes(p.detailPosition));
                if (p.burstTimer > 0) {
                    const advancePush = p.position === 'MF' ? (isAMRole ? 4.5 : (isDMRole ? 3.5 : 9.5)) : 7.0;
                    tx = isHome ? clamp(to.x + advancePush, 6, 94) : clamp(to.x - advancePush, 6, 94);
                    ty = clamp(p.slotY * 0.7 + to.y * 0.3, 10, 90);
                    ms = (isAMRole ? 0.80 : 0.90) * clamp(speedFactor, 0.85, 1.82);
                } else {
                    const side = (p.y <= to.y ? -1 : 1);
                    const supportOffsetX = (p.position === 'MF' && !isDMRole) ? (isAMRole ? 1.5 : 3.5) : -4.0;
                    tx = isHome ? (to.x + supportOffsetX) : (to.x - supportOffsetX);
                    ty = clamp(to.y + side * 10, 8, 92);
                    ms = 0.72 * clamp(speedFactor, 0.82, 1.65);
                }
                // 공미(AM/CAM)는 패스 후 전진 시에도 공격수 라인을 넘지 않고 2선·페널티 아크 부근을 유지
                if (isAMRole) {
                    const amPhaseCap = this._phase[p.teamId] === 'finalThird' ? 75 : 67;
                    tx = isHome ? Math.min(tx, amPhaseCap) : Math.max(tx, 100 - amPhaseCap);
                    const teamFWs = this.players.filter(q => q.teamId === p.teamId && q.position === 'FW');
                    if (teamFWs.length) {
                        const frontFW = isHome ? Math.max(...teamFWs.map(q => q.x)) : Math.min(...teamFWs.map(q => q.x));
                        const amLimit = isHome ? frontFW - 8.0 : frontFW + 8.0;
                        tx = isHome ? Math.min(tx, amLimit) : Math.max(tx, amLimit);
                    }
                }
                this._physicsStep(p, tx, ty, ms);
                return;
            }

            if (isAttacking) {
                //  V3: Template based movement!
                if (p.position === 'FW') this._offBallFW_V3(p, isHome, fwd, behavior, speedFactor);
                else if (p.position === 'MF') this._offBallMF_V3(p, isHome, fwd, behavior, speedFactor, attacking);
                else if (p.position === 'DF') this._offBallDF_V3(p, isHome, fwd, behavior, speedFactor, attacking);
                return;
            } else if (isDefending) {
                const effPresser = (p === secondPresser && Math.hypot(p.x - this.ball.x, p.y - this.ball.y) < 15) ? p : presser;
                this._offBallDefend_V3(p, effPresser, isHome, speedFactor, ms, behavior);
                return;
            }
            this._physicsStep(p, tx, ty, ms);
        });
    }

    _gkOffBall(gk) {
        const isHome = gk.teamId === 'home';
        const goalX = isHome ? 0 : 100;
        const goalLineX = isHome ? 3.2 : 96.8;
        const ballDistToGoal = Math.abs(this.ball.x - goalX);
        const oppCarrier = (this.ball.owner && this.ball.owner.teamId !== gk.teamId) ? this.ball.owner : null;
        const ownHasBall = this._possession && this._possession.teamId === gk.teamId;
        const isSweeper = gk.role === 'SK';

        let targetX = goalLineX;
        let targetY = clamp(50 + (this.ball.y - 50) * (ballDistToGoal < 14 ? 0.24 : 0.14), 42, 58);
        let stepRate = 0.20;

        // 1) 상대 슈팅이 날아오는 중: 미리 슈팅 예상 궤적(Y)으로 다이빙/이동 (도착 시 순간이동 제거)
        const shotComingToMe = this.pendingShot && this.ball.state === BallState.IN_FLIGHT &&
            this.pendingShot.shooter && this.pendingShot.shooter.teamId !== gk.teamId;
        if (shotComingToMe && this.ball.targetPos) {
            targetX = isHome ? 3.0 : 97.0;
            targetY = clamp(this.ball.targetPos.y, 41, 59);
            stepRate = 0.42;
        }
        // 2) 박스 안 루즈볼: 키퍼가 충분히 가까우면 직접 뛰어나와 캐치
        else if (this.ball.state === BallState.LOOSE && ballDistToGoal < 13 && Math.abs(this.ball.y - 50) < 20) {
            targetX = clamp(this.ball.x, isHome ? 2.5 : 86, isHome ? 14 : 97.5);
            targetY = clamp(this.ball.y, 32, 68);
            stepRate = 0.32;
        }
        // 3) 1:1 단독 찬스 각도 좁히기
        else if (oppCarrier && ballDistToGoal < 12.5 && ballDistToGoal > 3.5 && Math.abs(this.ball.y - 50) < 18) {
            const hasCoverDefender = this.players.some(p =>
                p.teamId === gk.teamId && p.position !== 'GK' &&
                Math.abs(p.x - goalX) < ballDistToGoal + 1.5 &&
                Math.hypot(p.x - oppCarrier.x, p.y - oppCarrier.y) < 5.5
            );
            if (!hasCoverDefender) {
                const rawOut = goalLineX + (this.ball.x - goalLineX) * 0.28;
                targetX = isHome ? clamp(rawOut, 3.2, 8.5) : clamp(rawOut, 91.5, 96.8);
                targetY = clamp(50 + (this.ball.y - 50) * 0.28, 40, 60);
                stepRate = 0.22;
            }
        }
        // 4) 아군 공격 시 스위퍼 키퍼(SK)는 페널티 박스 끝자락까지 전진 지원
        else if (ownHasBall && ballDistToGoal > 55) {
            const sweepX = isSweeper ? (isHome ? 12.5 : 87.5) : (isHome ? 6.5 : 93.5);
            targetX = sweepX;
            stepRate = 0.14;
        } else if (ballDistToGoal < 18) {
            targetX = isHome ? 3.8 : 96.2;
        }

        gk.vx = (targetX - gk.x) * stepRate;
        gk.vy = (targetY - gk.y) * Math.max(stepRate, 0.24);
        const maxGkSpd = shotComingToMe ? 1.9 : 1.15;
        const gkSpd = Math.hypot(gk.vx, gk.vy);
        if (gkSpd > maxGkSpd) {
            gk.vx = (gk.vx / gkSpd) * maxGkSpd;
            gk.vy = (gk.vy / gkSpd) * maxGkSpd;
        }
        gk.x += gk.vx;
        gk.y += gk.vy;
        gk.facing = Math.atan2(this.ball.y - gk.y, this.ball.x - gk.x);
    }

    // ═══════════════════════════════════════════════════════════════
    //  OFF-BALL FW V3 (trigger-based modes: shadow / burst / linkup)
    // ═══════════════════════════════════════════════════════════════
    _offBallFW_V3(p, isHome, fwd, bhv, sf) {
        const tid = p.teamId;
        const tactic = this.getTeamTactic(tid);
        const phase = this._phase[tid];
        const lines = this._getTeamBlockLines(tid);
        const oppDFs = this.players.filter(q => q.teamId !== tid && q.position === 'DF' && q.position !== 'GK');
        const teamFWs = this.players
            .filter(q => q.teamId === tid && q.position === 'FW' && q !== this.ball.owner)
            .slice()
            .sort((a, b) => {
                const ra = this.getRoleBehavior(a.role);
                const rb = this.getRoleBehavior(b.role);
                const runDiff = (rb.runBehind + rb.attackBias * 0.3) - (ra.runBehind + ra.attackBias * 0.3);
                if (Math.abs(runDiff) > 0.02) return runDiff;
                return Math.abs(a.slotY - this.ball.y) - Math.abs(b.slotY - this.ball.y);
            });
        const fwRank = Math.max(0, teamFWs.indexOf(p));
        const isPrimaryRunner = fwRank === 0;
        // Opponent defensive line x
        let defLineX = isHome ? (oppDFs.length ? Math.min(...oppDFs.map(q => q.x)) : 80) : (oppDFs.length ? Math.max(...oppDFs.map(q => q.x)) : 20);
        const offX = this._calcOffsideLineX(isHome);

        //  PHASE-BASED ABS_MIN: 빌드업/전진 시 공격수가 밑으로 내려와 공을 받아줄 수 있도록 하한선 완화
        let ABS_MIN;
        const isDropDeepRole = bhv.dropDeep || p.role === 'F9' || p.role === 'DLF';
        if (isDropDeepRole && phase !== 'finalThird') {
            ABS_MIN = isHome ? 44 : 56;
        } else if (phase === 'building') {
            ABS_MIN = isHome ? 47 : 53;
        } else if (phase === 'progressing' || phase === 'counter') {
            ABS_MIN = isHome ? 56 : 44;
        } else {
            ABS_MIN = isHome ? 68 : 32;
        }
        const MID_THRESH = isHome ? (isDropDeepRole ? 44 : 48) : (isDropDeepRole ? 56 : 52);
        const OFFSIDE_BOUND = isHome ? (offX - 2.2) : (offX + 2.2);
        ABS_MIN = isHome
            ? Math.max(Math.min(ABS_MIN, OFFSIDE_BOUND), MID_THRESH)
            : Math.min(Math.max(ABS_MIN, OFFSIDE_BOUND), MID_THRESH);

        const carr = (this.ball.owner && this.ball.owner.teamId === tid) ? this.ball.owner : null;
        const distFromBallX = carr ? Math.abs(p.x - carr.x) : Math.abs(p.x - this.ball.x);
        const isCarrierDeep = carr ? (isHome ? carr.x < 54 : carr.x > 46) : (isHome ? this.ball.x < 54 : this.ball.x > 46);
        const isRunnerRole = (!isDropDeepRole || !isCarrierDeep) && (bhv.runBehind >= 0.50 || !isCarrierDeep) && p.role !== 'TM';
        const isPureRunner = !isDropDeepRole && bhv.runBehind >= 0.72 && p.role !== 'TM';
        const burstCooldown = (this._fwBurstCooldown && this._fwBurstCooldown[tid]) || 0;
        const linkupCooldown = (this._fwLinkupCooldown && this._fwLinkupCooldown[tid]) || 0;
        const activeBurstCount = teamFWs.filter(q => q !== p && q._fwMode === 'burst').length;
        const maxSimultaneousBursts = (phase === 'counter' || tactic === 'counter' || tactic === 'gegenpress' || tactic === 'totalFootball') ? 2 : 1;
        const canBreakLinkupToBurst = p._fwMode === 'linkup' && isRunnerRole && (
            phase === 'counter' || (carr && (isHome ? carr.x >= 52 : carr.x <= 48))
        );

        //  BURST TRIGGER (전방 침투 활성: 1차 스트라이커뿐 아니라 윙포워드/세컨드FW도 채널/뒷공간 침투 수행)
        if ((p._fwMode !== 'burst' && (p._fwMode !== 'linkup' || canBreakLinkupToBurst)) &&
            burstCooldown <= 0 &&
            (isPrimaryRunner || (isRunnerRole && activeBurstCount < maxSimultaneousBursts)) &&
            p.role !== 'TM') {
            const rightZone = carr && (
                (isHome && carr.x >= 42 && carr.x < 82) || (!isHome && carr.x <= 58 && carr.x > 18)
            );
            const burstBiasOk = bhv.runBehind >= 0.50 || (!isCarrierDeep && isDropDeepRole);
            const phaseOk = phase === 'progressing' || phase === 'finalThird' || phase === 'counter';
            const highLine = isHome
                ? (defLineX >= 52 && carr && carr.x >= 38)
                : (defLineX <= 48 && carr && carr.x <= 62);
            const laneOpen = this._numOpponentsAhead(p, 8, 12) <= 1 && (isHome ? defLineX < 86 : defLineX > 14);
            const isAggressiveTactic = ['counter', 'gegenpress', 'longBall', 'twoLine', 'totalFootball'].includes(tactic);
            const isPossessionStyle = ['possession', 'tikitaka', 'verticalTikitaka', 'lavolpiana'].includes(tactic);
            const burstProb = isAggressiveTactic ? 0.80 : (isPossessionStyle ? 0.52 : 0.58);
            const highLineRun = highLine && phaseOk && burstBiasOk &&
                (!this._isUnderPressure(carr) || this.getRoleBehavior(carr.role).throughBallBias);
            const counterRun = phase === 'counter' && burstBiasOk && laneOpen;
            if (carr && burstBiasOk && ((rightZone && phaseOk && laneOpen && Math.random() < burstProb) || highLineRun || counterRun)) {
                p._fwMode = 'burst';
                p._comingShort = false;
                p.burstTimer = 30;
                p._timer = 30;
                if (this._fwBurstCooldown) this._fwBurstCooldown[tid] = 10;
            }
        }

        //  LINKUP TRIGGER (연계형 공격수나 빌드업 정체 시에만 제한적으로 하강, 상대 진영 깊숙이 진입 시에는 박스 침투 우선)
        const tSettingsFW = (this.tacticSettings && this.tacticSettings[tid]) ? this.tacticSettings[tid] : {};
        const isClosestFWToBall = teamFWs.length > 0 && teamFWs.slice().sort((a, b) => Math.abs(a.y - this.ball.y) - Math.abs(b.y - this.ball.y))[0] === p;
        const alreadyHasLinkup = teamFWs.some(q => q !== p && q._fwMode === 'linkup');
        if (p._fwMode !== 'linkup' && p._fwMode !== 'burst' && !alreadyHasLinkup && phase !== 'finalThird') {
            const carrUnder = carr ? this._isUnderPressure(carr) : false;
            const shouldCheckShort = (
                (isDropDeepRole && isCarrierDeep) ||
                this._isAttackStuck(tid) ||
                ((phase === 'building') && !isPrimaryRunner && isClosestFWToBall && distFromBallX > 26 && (tactic === 'possession' || tactic === 'tikitaka' || carrUnder)) ||
                ((phase === 'progressing') && !isPureRunner && isClosestFWToBall && carrUnder && distFromBallX > 26)
            );
            if (shouldCheckShort && linkupCooldown <= 0) {
                p._fwMode = 'linkup';
                p._comingShort = true;
                p._timer = 20;
                if (this._fwLinkupCooldown) this._fwLinkupCooldown[tid] = 12;
            }
        }

        // Mode timeout
        if (p._timer <= 0 && p._fwMode !== 'shadow') {
            p._fwMode = 'shadow';
            p._comingShort = false;
        }
        if (p._fwMode !== 'linkup') p._comingShort = false;

        let tx, ty, ms = 0.46 * clamp(sf, 0.82, 1.75);

        // ---- Range normalization helpers: ensure lo <= hi before clamp ----
        const hh = (v, lo, hi) => { const L = Math.min(lo, hi), H = Math.max(lo, hi); return clamp(v, L, H); };
        const aa = (v, lo, hi) => { const L = Math.min(lo, hi), H = Math.max(lo, hi); return clamp(v, L, H); };

        const isBoxAttacking = phase === 'finalThird' || (isHome ? this.ball.x > 66 : this.ball.x < 34);
        const nearSign = this.ball.y < 50 ? -1 : 1;
        const isBallSide = (p.slotY < 50 && nearSign < 0) || (p.slotY >= 50 && nearSign > 0);
        const isTeamWide = tSettingsFW.width === 'wide';
        const isTeamNarrow = tSettingsFW.width === 'narrow';

        if (isBoxAttacking) {
            p._comingShort = false;
            const isBoxBallInFlight = this.ball.state === BallState.IN_FLIGHT;
            const boxMaxX = isBoxBallInFlight
                ? (isHome ? 93.0 : 7.0)
                : (isHome ? Math.max(70.0, offX - 1.1) : Math.min(30.0, offX + 1.1));
            // [파이널 서드 박스 침투 (Box-Wave Pattern): 중앙 스트라이커는 문전 피니시, 측면 공격수는 파 포스트/하프스페이스 분담]
            const isCentralStrikerSlot = Math.abs(p.slotY - 50) <= 15 || (isPrimaryRunner && Math.abs(p.slotY - 50) <= 22);
            if (isCentralStrikerSlot) {
                // 중앙 스트라이커: 수비수를 끌고 다니며 문전/페널티 스팟 점유 (윙어·2선 침투 공간도 개방)
                const desiredX = isHome ? clamp(offX - 1.6, 72.0, 90.0) : clamp(offX + 1.6, 10.0, 28.0);
                tx = isHome ? Math.min(desiredX, boxMaxX) : Math.max(desiredX, boxMaxX);
                ty = clamp(50 - nearSign * 4.5, 40, 60);
                ms = 0.90 * clamp(sf, 0.88, 1.90);
            } else if (!isBallSide) {
                // 반대편(Far-side) 공격수: 파 포스트 박스 안쪽 적극 공략 (득점 분산 핵심)
                const desiredX = isHome ? clamp(offX - 1.0, 74.0, 92.0) : clamp(offX + 1.0, 8.0, 26.0);
                tx = isHome ? Math.min(desiredX, boxMaxX) : Math.max(desiredX, boxMaxX);
                ty = nearSign < 0 ? (isTeamWide ? 60 : 56) : (isTeamWide ? 40 : 44);
                ms = 0.94 * clamp(sf, 0.90, 1.95);
            } else {
                // 볼 사이드 윙어/공격수: 하프스페이스 안쪽으로 컷인 침투 강화
                if (bhv.cutInside || p.role === 'IW' || p.role === 'IF' || Math.abs(p.slotY - 50) > 15) {
                    const desiredX = isHome ? clamp(this.ball.x + 8, 72, 90) : clamp(this.ball.x - 8, 10, 28);
                    tx = isHome ? Math.min(desiredX, boxMaxX) : Math.max(desiredX, boxMaxX);
                    ty = clamp(50 + (p.slotY - 50) * 0.36, 32, 68);
                    ms = 0.92 * clamp(sf, 0.88, 1.92);
                } else {
                    // 페널티 스팟 / 아크 부근 컷백 피니시 트레일러
                    const desiredX = isHome ? clamp(offX - 3.0, 68.0, 85.0) : clamp(offX + 3.0, 15.0, 32.0);
                    tx = isHome ? Math.min(desiredX, boxMaxX) : Math.max(desiredX, boxMaxX);
                    ty = clamp(50 + nearSign * 2.5, 44, 56);
                    ms = 0.88 * clamp(sf, 0.85, 1.88);
                }
            }
        } else if (p._fwMode === 'burst') {
            // [패스 타이밍에 맞춘 라인 브레이킹 침투!]
            const isBallAirborne = this.ball.state === BallState.IN_FLIGHT;
            if (isBallAirborne) {
                // 패스가 공중에 떠서 출발한 순간: 수비 라인 뒷공간으로 폭발적인 가속 질주!
                tx = isHome ? clamp(defLineX + 16, 68, 94) : clamp(defLineX - 16, 6, 32);
            } else {
                // 패스가 발을 떠나기 전: 수비수 어깨선 바로 뒤 온사이드(1.3야드 뒤)에서 타이트하게 스프린트 타이밍 조율!
                tx = isHome ? clamp(offX - 1.3, ABS_MIN, 89) : clamp(offX + 1.3, 11, ABS_MIN);
            }
            const curve = Math.sin(p._timer * 0.35) * (bhv.hugLine ? 3 : 6);
            if (bhv.hugLine) {
                ty = p.slotY < 50 ? 8 : 92;
            } else if (bhv.cutInside || p.role === 'IF' || p.role === 'IW') {
                // 인사이드 포워드/인버티드 윙어는 하프스페이스 뒷공간으로 대각선 침투
                const hsY = p.slotY < 50 ? clamp(p.slotY + 12, 24, 42) : clamp(p.slotY - 12, 58, 76);
                ty = clamp(hsY + curve * 0.6, 16, 84);
            } else {
                ty = clamp(p.slotY + curve + (50 - p.slotY) * 0.20, p.slotY - 14, p.slotY + 14);
            }
            ms = 1.08 * clamp(sf, 0.95, 2.2); // 폭발적인 가속 침투!
        } else if (p._fwMode === 'linkup') {
            // [밑에서 받으러 오는 움직임 (Check-to-Ball)] 볼 보유자 쪽으로 적극적으로 마중 나와 발밑 패스 연결고리 형성!
            const refX = carr ? carr.x : this.ball.x;
            const dropX = isHome ? hh(refX + 13, 40, 66) : aa(refX - 13, 34, 60);
            tx = dropX;
            ty = clamp(p.slotY * 0.65 + this.ball.y * 0.35, 16, 84);
            ms = 0.66 * clamp(sf, 0.85, 1.75);
        } else if (p.role === 'TM') {
            // [타겟맨 전방 앵커] 너무 멀리 도망가지 않고 볼 앞쪽(16~20m)에서 등지고 포스트 플레이 준비
            const refX = carr ? carr.x : this.ball.x;
            tx = isHome ? clamp(Math.min(offX - 2.5, refX + 18), 52, 82) : clamp(Math.max(offX + 2.5, refX - 18), 18, 48);
            ty = clamp(p.slotY, 42, 58);
            ms = 0.42 * clamp(sf, 0.75, 1.5);
        } else {
            // [밸런스 포지셔닝] 침투 성향 공격수는 수비 라인 어깨선 부근을 적극적으로 압박하며 뒷공간 위협 유지
            const refX = carr ? carr.x : this.ball.x;
            const followDist = (isPrimaryRunner || bhv.runBehind >= 0.60) ? 34 : 26;
            const targetFollowX = isHome ? Math.min(offX - 1.0, refX + followDist) : Math.max(offX + 1.0, refX - followDist);
            tx = isHome ? clamp(targetFollowX, ABS_MIN, 88) : clamp(targetFollowX, 12, ABS_MIN);
            const followW = 0.16;
            ty = clamp(p.slotY + (this.ball.y - p.slotY) * followW, p.slotY - 10, p.slotY + 10);
            if (bhv.hugLine) ty = p.slotY < 50 ? 10 : 90;
            ms = 0.62 * clamp(sf, 0.80, 1.65);
        }

        // 빌드업/중원 전진 시 서포트 클램프 (침투형 FW는 끌어내리지 않고 연계형만 보조 위치 유지)
        if (!isBoxAttacking && p._fwMode !== 'linkup' && p._fwMode !== 'burst') {
            if (!isPrimaryRunner && bhv.runBehind < 0.60 && (bhv.linkup >= 0.6 || isDropDeepRole)) {
                const supportX = lines.fwX - fwd * (bhv.linkup >= 0.6 ? 6 : 4);
                tx = isHome ? Math.min(tx, supportX) : Math.max(tx, supportX);
                ty = clamp(ty + (this.ball.y - p.slotY) * 0.12, p.slotY - 12, p.slotY + 12);
            }
            tx = isHome ? Math.max(tx, ABS_MIN) : Math.min(tx, ABS_MIN);
        }

        // [5단계] FW 간격 조정 & 겹침 방지 (단차 배치: 한 명 침투, 한 명 연계 공간 확보)
        const otherFWs = teamFWs.filter(q => q !== p);
        for (const o of otherFWs) {
            const dX = Math.abs(tx - o.x);
            const dY = Math.abs(ty - o.y);
            if (dX < 4.0 && dY < 12.0) {
                if (isPrimaryRunner || bhv.runBehind > this.getRoleBehavior(o.role).runBehind) {
                    tx = isHome ? Math.min(tx + 3.0, offX - 0.8) : Math.max(tx - 3.0, offX + 0.8);
                } else {
                    tx = isHome ? Math.max(tx - 3.5, ABS_MIN) : Math.min(tx + 3.5, ABS_MIN);
                    ty = clamp(ty + (ty >= o.y ? 6 : -6), 12, 88);
                }
            }
        }

        tx = clamp(tx, 4, 96);
        ty = clamp(ty, 4, 96);
        this._physicsStep(p, tx, ty, ms);
    }

    // ═══════════════════════════════════════════════════════════════
    //  OFF-BALL MF V3 (미드필더 최전방 과밀 방지 & 적정 2선/중원 간격 유지 + 마중 나오는 빌드업)
    // ═══════════════════════════════════════════════════════════════
    _offBallMF_V3(p, isHome, fwd, bhv, sf, attackingTeamId) {
        const tid = p.teamId;
        const tactic = this.getTeamTactic(tid);
        const phase = this._phase[tid];
        const lines = this._getTeamBlockLines(tid);
        const centralMFs = this.players
            .filter(q => q.teamId === tid && q.position === 'MF' && Math.abs(q.slotY - 50) <= 22)
            .sort((a, b) => a.slotY - b.slotY);
        const isExplicitDM = ['DM', 'CDM', 'ANC', 'DLP', 'BWM', 'REG', 'HB'].includes(p.role) || ['CDM', 'DM'].includes(p.detailPosition);
        // 명시적 수비형 미드필더가 없더라도 중앙 미드필더 중 최소 1명은 중원 홀딩 역할을 수행해 전원 최전방 돌진을 방지!
        const hasAnyExplicitDM = centralMFs.some(q => ['DM', 'CDM', 'ANC', 'DLP', 'BWM', 'REG', 'HB'].includes(q.role) || ['CDM', 'DM'].includes(q.detailPosition));
        const isDM = isExplicitDM || (!hasAnyExplicitDM && centralMFs[0] === p);
        const isAM = !isDM && (['AP', 'AM', 'SS'].includes(p.role) || ['CAM', 'AM'].includes(p.detailPosition));
        const isWingerRole = ['W', 'IW', 'IF', 'LM', 'RM'].includes(p.role) || ['LW', 'RW', 'LM', 'RM'].includes(p.detailPosition) || bhv.hugLine || bhv.cutInside || Math.abs(p.slotY - 50) > 22;
        const mates = this.players.filter(q => q.teamId === tid && q !== p);
        const offX = this._calcOffsideLineX(isHome);
        const carr = this.ball.owner && this.ball.owner.teamId === tid ? this.ball.owner : null;
        const refX = carr ? carr.x : this.ball.x;
        const refY = carr ? carr.y : this.ball.y;
        const isSameSideAsBall = Math.abs(p.slotY - refY) <= 28;

        // [밑에서 받으러 오는 미드필더/윙어 판정 (Check-to-Ball Support)]
        const nonCarrierCMs = centralMFs.filter(q => q !== carr);
        const isClosestCMToBall = nonCarrierCMs.length > 0 && nonCarrierCMs.slice().sort((a, b) => Math.hypot(a.x - refX, a.y - refY) - Math.hypot(b.x - refX, b.y - refY))[0] === p;
        const carrierInBackOrMid = isHome ? refX < 58 : refX > 42;
        p._comingShort = false;

        let tx = lines.mfX;
        let ms = 0.56 * clamp(sf, 0.8, 1.68);

        // 1. 측면 미드필더 / 윙어 (W, IW, IF, LM, RM): 볼 사이드 돌파 및 반대편 파 포스트/하프스페이스 박스 침투!
        if (isWingerRole) {
            if (phase === 'finalThird') {
                if (isSameSideAsBall) {
                    tx = isHome ? clamp(offX - 1.5, 74, 88) : clamp(offX + 1.5, 12, 26);
                    ms = 0.84 * clamp(sf, 0.85, 1.85);
                } else {
                    // 반대편 측면 미드필더/윙어는 파 포스트 및 박스 외곽(72~84)으로 좁혀 들어와 세컨드볼/크로스 피니시 가담
                    tx = isHome ? clamp(lines.mfX + 12, 70, 84) : clamp(lines.mfX - 12, 16, 30);
                    ms = 0.78 * clamp(sf, 0.82, 1.78);
                }
            } else if (phase === 'building' || (carrierInBackOrMid && carr && carr.position === 'DF' && isSameSideAsBall)) {
                p._comingShort = true;
                tx = isHome ? clamp(refX + 11, 28, 52) : clamp(refX - 11, 48, 72);
                ms = 0.66 * clamp(sf, 0.82, 1.72);
            } else if (phase === 'progressing') {
                const isAttackingWinger = bhv.runBehind >= 0.55 || ['W', 'IW', 'IF'].includes(p.role);
                const farAheadX = isHome ? (p.x > refX + (isAttackingWinger ? 26 : 16)) : (p.x < refX - (isAttackingWinger ? 26 : 16));
                if (isSameSideAsBall && farAheadX && this._numOpponentsAhead(p, 8, 12) >= 2) {
                    p._comingShort = true;
                    tx = isHome ? clamp(refX + 12, 42, 68) : clamp(refX - 12, 32, 58);
                    ms = 0.68 * clamp(sf, 0.82, 1.72);
                } else {
                    const pushMax = isAttackingWinger ? 78 : 70;
                    const leadX = isHome ? Math.min(offX - 1.5, Math.max(this.ball.x + 14, lines.mfX + 12)) : Math.max(offX + 1.5, Math.min(this.ball.x - 14, lines.mfX - 12));
                    tx = isHome ? clamp(leadX, 46, pushMax) : clamp(leadX, 100 - pushMax, 54);
                    ms = 0.78 * clamp(sf, 0.82, 1.80);
                }
            } else {
                // 역습(counter) 전환 시 측면 미드필더/윙어는 즉각 전방 뒷공간으로 가속 침투!
                tx = isHome ? clamp(Math.min(offX - 1.5, Math.max(lines.mfX + 14, this.ball.x + 18)), 52, 82)
                            : clamp(Math.max(offX + 1.5, Math.min(lines.mfX - 14, this.ball.x - 18)), 18, 48);
                ms = 0.88 * clamp(sf, 0.88, 1.90);
            }
        } else {
            // 2. 중앙 미드필더 (DM / CM / AM): DM은 3선 보호, BBM/MEZ/AM은 2선 박스 근처까지 침투 가담!
            const isLateRunnerMF = isAM || bhv.lateRun || ['BBM', 'MEZ', 'AP', 'AM', 'SS'].includes(p.role);
            if (phase === 'building' && (isDM || isClosestCMToBall || (carr && carr.position === 'DF' && isSameSideAsBall))) {
                p._comingShort = true;
                const supportDist = isDM ? 8 : 11;
                tx = isHome ? clamp(refX + supportDist, 22, 52) : clamp(refX - supportDist, 48, 78);
                ms = 0.68 * clamp(sf, 0.85, 1.72);
            } else {
                if (phase === 'building') {
                    tx = lines.mfX + fwd * (isDM ? -5 : (isAM ? 2 : -1));
                    ms = 0.64 * clamp(sf, 0.82, 1.68);
                } else if (phase === 'progressing') {
                    tx = lines.mfX + fwd * (isDM ? -4 : (isAM ? 4.5 : (isLateRunnerMF ? 4 : 2)));
                    ms = (isLateRunnerMF ? 0.80 : 0.74) * clamp(sf, 0.84, 1.80);
                } else if (phase === 'finalThird') {
                    // 파이널 서드에서 DM은 3선(52~62) 보호, 공미(AM)는 공격수 바로 뒤 2선·페널티 아크(72~80) 유지
                    tx = lines.mfX + fwd * (isDM ? -6 : (isAM ? 9.5 : (isLateRunnerMF ? 9.5 : 7.5)));
                    ms = (isLateRunnerMF ? 0.88 : 0.82) * clamp(sf, 0.86, 1.88);
                } else {
                    tx = lines.mfX + fwd * (isDM ? -2 : (isAM ? 4.5 : 5));
                    ms = (isLateRunnerMF ? 0.84 : 0.78) * clamp(sf, 0.85, 1.82);
                }
            }

            // 롤별 절대 전진 상한선 (DM은 레스트 디펜스 유지, 공미는 공격수보다 한 칸 낮은 2선·아크 부근 유지)
            const maxAllowedHome = isDM
                ? (phase === 'finalThird' ? 62 : 53)
                : (isAM ? (phase === 'finalThird' ? 75 : 67) : (isLateRunnerMF ? (phase === 'finalThird' ? 78 : 69) : (phase === 'finalThird' ? 76 : 66)));
            const minAllowedAway = 100 - maxAllowedHome;
            tx = isHome ? Math.min(tx, maxAllowedHome) : Math.max(tx, minAllowedAway);

            const fws = mates.filter(q => q.position === 'FW');
            if (fws.length && !p._comingShort) {
                const frontFW = isHome ? Math.max(...fws.map(q => q.x)) : Math.min(...fws.map(q => q.x));
                const gapFromFW = isDM ? 16 : (isAM ? 8.5 : (isLateRunnerMF ? 6.5 : 8.0));
                const limit = isHome ? frontFW - gapFromFW : frontFW + gapFromFW;
                tx = isHome ? Math.min(tx, limit) : Math.max(tx, limit);
            }
        }

        // 수비형 미드필더: 센터백 앞 보호
        const cbs = mates.filter(q => q.position === 'DF' && ['CD', 'BPD', 'NCB', 'LIB'].includes(q.role));
        if (isDM && cbs.length && phase === 'building') {
            const hiCB = isHome ? Math.max(...cbs.map(q => q.x)) : Math.min(...cbs.map(q => q.x));
            tx = isHome ? Math.min(tx, hiCB + 8) : Math.max(tx, hiCB - 8);
        }

        // 3. Y축 횡방향 동선 (롤별 고유 무브먼트 + 받으러 올 때 볼 쪽으로 각도 열기)
        let ty = p.slotY;
        if (p._comingShort && !isWingerRole) {
            ty = clamp(p.slotY * 0.65 + refY * 0.35, 16, 84);
        } else if (['IW', 'IF'].includes(p.role) || bhv.cutInside) {
            if (phase === 'progressing' || phase === 'finalThird') {
                ty = clamp(50 + (p.slotY - 50) * 0.38, 28, 72);
            } else {
                ty = p.slotY < 50 ? 14 : 86;
            }
        } else if (['W', 'LM', 'RM'].includes(p.role) || bhv.hugLine) {
            ty = p.slotY < 50 ? 8 : 92;
        } else if (p.role === 'MEZ') {
            ty = (phase === 'finalThird') ? (p.slotY < 50 ? 36 : 64) : (p.slotY < 50 ? 24 : 76);
        } else if (phase === 'finalThird' && !isDM && !isWingerRole) {
            // 파이널 서드에서 중앙 미드필더는 페널티 아크/하프스페이스(Y=36~64)로 좁혀 들어가 컷백·중거리 마무리 대기
            ty = clamp(50 + (p.slotY - 50) * 0.45, 34, 66);
        }

        // [4단계] 전술별 중원 움직임
        // 티키타카는 짧은 삼각형을 만들고, 점유는 공 주변의 재순환 거리를 줄인다.
        // 라볼피아나는 빌드업 초기에 수비 라인과 중원을 연결하고, 역습은 2선의 전진을 허용한다.
        if (!p._comingShort) {
            if (tactic === 'tikitaka') {
                tx += fwd * (isAM ? 1.5 : (isDM ? -1 : 1));
                if (carr) ty = clamp(ty + (carr.y - ty) * 0.22, 12, 88);
            } else if (tactic === 'possession') {
                if (phase !== 'finalThird') {
                    tx += fwd * (isDM ? -2 : 0);
                    if (carr) {
                        tx = isHome ? Math.min(tx, refX + 18) : Math.max(tx, refX - 18);
                        ty = clamp(ty + (carr.y - ty) * 0.28, 12, 88);
                    }
                } else {
                    tx += fwd * (isAM ? 1.5 : (isDM ? -1 : 1));
                }
            } else if (tactic === 'lavolpiana' && phase === 'building') {
                if (isDM) {
                    tx = isHome ? clamp(lines.dfX + 2, 22, 44) : clamp(lines.dfX - 2, 56, 78);
                    ty = 50; // 센터백 사이 중앙으로 확실히 하강 (변형 3백 형성)
                } else if (isAM) {
                    tx += fwd * 2;
                }
            } else if ((tactic === 'counter' || tactic === 'longBall') && phase === 'progressing' && !isDM) {
                tx += fwd * (isAM ? 4 : 2.5);
            }
        }

        // [4단계] 삼각형 유지 오프더볼: 서포트 1/2 역할에 따라 공 소유자 기준 전진 패스 각도 확보 (DM은 3선 보호 유지)
        if (p._isTriangleSupport && carr && !isWingerRole) {
            const roleIdx = p._supportRole || 1;
            const side = (roleIdx === 1 ? (p.y <= refY ? -1 : 1) : (p.y <= refY ? 1 : -1));
            const inDrive = Boolean(this._transitionDrive && this._transitionDrive[tid]);
            const fwdPush1 = isDM ? 4.0 : ((inDrive || phase === 'progressing' || phase === 'counter') ? 9.5 : 6.5);
            const fwdPush2 = isDM ? -4.5 : (inDrive ? 5.0 : 2.0);
            const offsetX = (roleIdx === 1 ? fwd * fwdPush1 : fwd * fwdPush2);
            const offsetY = side * (tactic === 'tikitaka' ? 10 : 13);
            tx = (tx * 0.35) + (clamp(refX + offsetX, 6, 94) * 0.65);
            ty = (ty * 0.4) + (clamp(refY + offsetY, 10, 90) * 0.6);
            ms = Math.max(ms, (inDrive && !isDM ? 0.82 : 0.70) * clamp(sf, 0.82, 1.75));
        }

        // 측면 크로스 찬스 시 공미(AM/SS)는 박스 안 최전방이 아닌 페널티 아크·컷백 존(67~74)으로 지원
        const isWingerCrossSituation = carr && Math.abs(carr.y - 50) > 20 && (isHome ? carr.x > 74 : carr.x < 26);
        if (!p._comingShort && isWingerCrossSituation && isAM && (p.role === 'SS' || p.role === 'AM')) {
            const lateRunTx = isHome ? clamp(offX - 10.0, 67, 74) : clamp(offX + 10.0, 26, 33);
            const lateRunTy = clamp(50 + (carr ? (carr.y < 50 ? -4 : 4) : 0), 42, 58);
            tx = (tx * 0.4) + (lateRunTx * 0.6);
            ty = (ty * 0.4) + (lateRunTy * 0.6);
            ms = 0.74 * clamp(sf, 0.85, 1.75);
        }

        // 공미(AM/AP/SS) 최종 2선 상한 클램프: 전술 보정/삼각형 서포트 이후에도 공격수 라인보다 한 칸 낮게 유지
        if (isAM && !isWingerRole && !p._comingShort) {
            const amCapHome = phase === 'finalThird' ? 75 : 67;
            tx = isHome ? Math.min(tx, amCapHome) : Math.max(tx, 100 - amCapHome);
            const fwsFinal = mates.filter(q => q.position === 'FW');
            if (fwsFinal.length) {
                const frontFWFinal = isHome ? Math.max(...fwsFinal.map(q => q.x)) : Math.min(...fwsFinal.map(q => q.x));
                const amLimit = isHome ? frontFWFinal - 8.5 : frontFWFinal + 8.5;
                tx = isHome ? Math.min(tx, amLimit) : Math.max(tx, amLimit);
            }
        }

        // [5단계] 수비형 미드필더와 센터백 간격 제어 (CB-DM 최대 12m 간격 제한 & Zone 14 커버)
        if (isDM && cbs.length) {
            const cbX = isHome ? Math.max(...cbs.map(q => q.x)) : Math.min(...cbs.map(q => q.x));
            const maxDmGap = 12.0;
            tx = isHome ? clamp(tx, cbX + 2.0, cbX + maxDmGap) : clamp(tx, cbX - maxDmGap, cbX - 2.0);
        }
        if (isDM && !p._isTriangleSupport) {
            ty = clamp(ty, 34, 66);
        }

        tx = clamp(tx, 4, 96);
        ty = clamp(ty, 4, 96);
        this._physicsStep(p, tx, ty, ms);
    }

    // ═══════════════════════════════════════════════════════════════
    //  OFF-BALL DF V3 (현대 축구 풀백/윙백 오버래핑 & 언더래핑 전술 시스템)
    // ═══════════════════════════════════════════════════════════════
    _offBallDF_V3(p, isHome, fwd, bhv, sf, attackingId) {
        const tid = p.teamId;
        const tactic = this.getTeamTactic(tid);
        const phase = this._phase[tid];
        const lines = this._getTeamBlockLines(tid);
        const isCB = ['CD', 'BPD', 'NCB', 'LIB'].includes(p.role) || ['CB', 'SW'].includes(p.detailPosition);
        const isFB = ['FB', 'WB', 'CWB', 'IWB'].includes(p.role) || ['LB', 'RB', 'LWB', 'RWB'].includes(p.detailPosition);
        const mates = this.players.filter(q => q.teamId === tid && q !== p);
        const offX = this._calcOffsideLineX(isHome);

        // 풀백/윙백 모드 결정 (오버랩, 언더랩, 홀드)
        if (isFB) {
            const sameSide = (p.slotY < 50 && this.ball.y <= 50) || (p.slotY >= 50 && this.ball.y >= 50);
            const otherFB = mates.find(q => q.position === 'DF' && ['FB', 'WB', 'CWB', 'IWB'].includes(q.role));
            const otherOverlapping = otherFB && (otherFB._fbMode === 'overlap' || otherFB._fbMode === 'underlap');

            if (phase === 'building') {
                p._fbMode = (p.role === 'IWB') ? 'underlap' : 'hold';
            } else if (p.role === 'IWB') {
                p._fbMode = 'underlap';
            } else if (p.role === 'CWB') {
                // 공격형 윙백: 같은 사이드면 무조건 전력 오버래핑, 반대 사이드라도 볼이 전진하면 전진 지원
                p._fbMode = sameSide ? 'overlap' : (otherOverlapping ? 'hold' : 'overlap');
            } else if (p.role === 'WB') {
                // 윙백: 같은 사이드 볼 전개 시 과감한 오버래핑
                p._fbMode = sameSide ? 'overlap' : 'hold';
            } else {
                // 일반 풀백(FB): 윙어가 안쪽으로 컷인하거나 파이널 서드 진입 시 오버래핑
                p._fbMode = (sameSide && (phase === 'finalThird' || (phase === 'progressing' && bhv.attackBias >= 0.4))) ? 'overlap' : 'hold';
            }
        }

        if (isCB && tactic === 'lavolpiana' && lines.haveBall && phase === 'building') {
            // 라볼피아나는 센터백을 넓혀 패스 각도를 만들고, 중앙 혼잡을 줄인다.
            p._fbMode = 'hold';
        }

        let tx, ty;
        if (isCB) {
            // [아군 공격 시에도 상대 최전방 공격수 사전 마킹(Rest Defense Man-Marking)]
            // 볼을 소유 중일 때도 센터백이 상대 공격수(oppFW) 근처 골사이드에 미리 붙어있어 역습/침투 시 즉시 밀착 수비!
            if (lines.haveBall || phase === 'progressing' || phase === 'finalThird') {
                tx = isHome ? clamp(lines.dfX, 38, 49) : clamp(lines.dfX, 51, 62);
            } else {
                tx = lines.dfX + fwd * (phase === 'building' ? -2 : 0);
                const teamMFs = mates.filter(q => q.position === 'MF');
                const mfFront = teamMFs.length
                    ? (isHome ? Math.max(...teamMFs.map(q => q.x)) : Math.min(...teamMFs.map(q => q.x)))
                    : (isHome ? 45 : 55);
                const mfCap = isHome ? mfFront - 5 : mfFront + 5;
                tx = isHome ? Math.min(tx, mfCap) : Math.max(tx, mfCap);
            }

            const isLeftCB = p.slotY < 45;
            const isRightCB = p.slotY > 55;
            ty = isLeftCB ? clamp(p.slotY, 36, 46) : (isRightCB ? clamp(p.slotY, 54, 64) : 50);

            const oppFW = this._findMarkTargetForDF(p, 'FW');
            if (oppFW) {
                const shadowX = isHome ? (oppFW.x - 1.4) : (oppFW.x + 1.4);
                tx = isHome ? clamp(Math.min(tx + 3, shadowX), 26, 49) : clamp(Math.max(tx - 3, shadowX), 51, 74);
                ty = clamp(p.slotY * 0.20 + oppFW.y * 0.80, 20, 80);
            }
            if (tactic === 'lavolpiana' && lines.haveBall && phase === 'building') {
                tx = isHome ? clamp(lines.dfX - 1, 22, 44) : clamp(lines.dfX + 1, 56, 78);
                ty = p.slotY < 50 ? 24 : (p.slotY > 50 ? 76 : 50);
            }
            tx = clamp(tx, isHome ? 8 : 20, isHome ? 80 : 92);

            const otherCBs = mates.filter(q => q.position === 'DF' && (['CD', 'BPD', 'NCB', 'LIB'].includes(q.role) || ['CB', 'SW'].includes(q.detailPosition)));
            for (const o of otherCBs) {
                const dY = ty - o.y; const a = Math.abs(dY); const s = dY >= 0 ? 1 : -1;
                if (a < 8) ty = o.y + s * 8;
            }
            const isRetreating = isHome ? (tx < p.x - 2) : (tx > p.x + 2);
            const cbSpd = isRetreating ? 0.66 : 0.58;
            this._physicsStep(p, tx, ty, cbSpd * clamp(sf, 0.82, 1.7)); return;
        }

        if (isFB) {
            let ms = 0.35 * clamp(sf, 0.75, 1.6);
            if (p._fbMode === 'overlap') {
                // [윙백 폭풍 오버래핑] 윙어의 바깥쪽 터치라인을 타고 볼보다 앞서서 엔드라인까지 질주!
                ty = p.slotY < 50 ? 6 : 94; // 완벽한 터치라인 밀착
                if (phase === 'finalThird') {
                    // 상대 박스 엔드라인 근처 (x=84~92)까지 전력 침투하여 크로스/컷백 노림!
                    tx = isHome ? clamp(offX - 1.2, 82, 92) : clamp(offX + 1.2, 8, 18);
                    ms = 0.85 * clamp(sf, 0.85, 1.95);
                } else if (phase === 'progressing') {
                    // 볼 소유자보다 6~10야드 앞서서 질주하는 오버랩 스프린트!
                    const leadX = isHome ? Math.min(this.ball.x + 8, offX - 2) : Math.max(this.ball.x - 8, offX + 2);
                    tx = isHome ? Math.max(leadX, lines.mfX + 6) : Math.min(leadX, lines.mfX - 6);
                    ms = 0.80 * clamp(sf, 0.82, 1.85);
                } else {
                    tx = lines.dfX + fwd * 8;
                    ms = 0.50 * clamp(sf, 0.75, 1.5);
                }
            } else if (p._fbMode === 'underlap') {
                // [인버티드 윙백(IWB) 언더래핑] 터치라인 대신 중앙 하프스페이스/볼란치 옆으로 들어와 3-2 빌드업 대형 형성
                ty = p.slotY < 50 ? 32 : 68;
                tx = lines.mfX + fwd * (phase === 'building' ? -2 : 4);
                ms = 0.55 * clamp(sf, 0.78, 1.6);
            } else {
                // [홀드 풀백] 반대편 풀백은 3백 변형 레스트 디펜스를 위해 후방 밸런스 유지
                ty = p.slotY < 50 ? 12 : 88;
                tx = lines.dfX + fwd * (phase === 'building' ? 2 : 5);
                ms = 0.32 * clamp(sf, 0.7, 1.4);
            }

            tx = clamp(tx, 6, 94);
            ty = clamp(ty, 4, 96);
            this._physicsStep(p, tx, ty, ms); return;
        }

        // Fallback
        this._physicsStep(p, p.baseX, p.slotY, 0.3);
    }

    // ═══════════════════════════════════════════════════════════════
    //  OFF-BALL DEFEND V3 (침투 공격수 대인 마킹 밀착 & 미드필더 적극적 수비 가담)
    // ═══════════════════════════════════════════════════════════════
    _offBallDefend_V3(p, presser, isHome, sf, ms, bhv) {
        const tid = p.teamId;
        const fwd = isHome ? 1 : -1;
        const lines = this._getTeamBlockLines(tid);
        const ballX = this.ball.x, ballY = this.ball.y;
        const inOwnThird = isHome ? ballX < 36 : ballX > 64;
        const dBall = Math.hypot(p.x - ballX, p.y - ballY);
        const pressIsMe = (presser === p);
        const owner = this.ball.owner;
        p._isTrackingRunner = false;

        // 태클 시도: 전담 압박자이거나, 볼 캐리어가 근접 거리(압박자 3.6, DF/MF 3.2, FW 2.6)에 들어왔을 때 경합!
        // (킥오프 직후 정렬 중이더라도 볼 캐리어가 코앞으로 돌파해 들어오면 반드시 태클/차단)
        const tSetDef = (this.tacticSettings && this.tacticSettings[tid]) || {};
        const liveDef = (this.liveDirectives && this.liveDirectives[tid]) || {};
        const inCounterpress = Boolean(this._counterpressTicks && this._counterpressTicks[tid] > 0) || Boolean(liveDef.pressAll);
        if (owner && owner.teamId !== tid && p._stealCooldown <= 0) {
            const cpBonus = (inCounterpress && dBall < 9) ? 0.35 : 0;
            const tackleRange = (pressIsMe ? 3.6 : (p.position === 'FW' ? 2.6 : 3.2)) + cpBonus;
            if (dBall < tackleRange && this._attemptTackle(p, owner)) return;
        }

        // [5단계] 실점 직후 / 킥오프 수비 안정화: 볼이 아직 중앙선 근처일 때 후방 블록만 정렬
        // 단, 전담 압박자·근접 수비수(12m 이내)이거나 볼이 이미 우리 진영(46/54 안쪽)으로 돌파해 들어온 경우 즉시 정상 압박/수비 수행
        const ballEnteredDefHalf = isHome ? (ballX < 46) : (ballX > 54);
        if (this._postKickoffDefRealignTicks > 0 && !ballEnteredDefHalf && !pressIsMe && dBall > 12) {
            p._isTrackingRunner = false;
            if (p.position === 'DF') {
                const tx = lines.dfX;
                const ty = clamp(p.slotY + clamp((ballY - p.slotY) * 0.22, -6, 6), 8, 92);
                const s = 0.55 * clamp(sf, 0.8, 1.5);
                this._physicsStep(p, clamp(tx, 4, 96), ty, s);
                return;
            } else if (p.position === 'MF') {
                const isDM = ['DM', 'CDM', 'ANC', 'DLP', 'BWM', 'REG', 'HB'].includes(p.role) || ['CDM', 'DM'].includes(p.detailPosition);
                const tx = lines.dfX + fwd * (isDM ? 6.0 : 10.0);
                const ty = clamp(p.slotY + clamp((ballY - p.slotY) * 0.28, -8, 8), 24, 76); // 중앙 복도(Zone 14) 집중 차단
                const s = 0.55 * clamp(sf, 0.8, 1.5);
                this._physicsStep(p, clamp(tx, 4, 96), ty, s);
                return;
            }
        }

        // 1) FW DEFENSE (공격수: 전담 압박자/재압박자는 골사이드 압박, 나머지는 볼사이드 횡적 압축 대형 유지)
        const ballSideShiftY = clamp((ballY - 50) * 0.40, -17, 17);
        if (p.position === 'FW') {
            p.burstTimer = 0; p._fwMode = 'shadow'; p._comingShort = false;
            const isCentralST = ['ST', 'CF', 'AF', 'P', 'TM', 'DLF', 'PF'].includes(p.role);
            const inOurHalf = isHome ? ballX < 50 : ballX > 50;
            const baseFWX = isCentralST ? (lines.fwX + fwd * 2) : lines.fwX;
            let tx = isHome ? clamp(baseFWX, 20, 90) : clamp(baseFWX, 10, 80);
            if (inOurHalf) {
                tx = isHome ? Math.min(tx, 52) : Math.max(tx, 48);
            }
            let ty = clamp(p.slotY + ballSideShiftY * 0.55, 8, 92);

            const pfActive = (p.role === 'PF' && dBall < 15);
            const cpActive = (inCounterpress && dBall < 13 && p.stamina > 35);
            if (pressIsMe || dBall < 3.6 || pfActive || cpActive) {
                tx = clamp(ballX - fwd * 1.1, 2, 98);
                ty = clamp(ballY + clamp((50 - ballY) * 0.06, -1.0, 1.0), 2, 98);
                let s = (cpActive ? 0.94 : 0.88) * clamp(sf, 0.85, 1.78);
                this._physicsStep(p, tx, ty, s);
            } else {
                let s = (tSetDef.defensiveTrans === 'regroup' ? 0.48 : 0.35) * clamp(sf, 0.75, 1.45);
                this._physicsStep(p, tx, ty, s);
            }
            return;
        }

        // 2) MF DEFENSE (미드필더: 골사이드 압박 + 볼사이드 횡적 압축 + 침투자 밀착 마킹)
        if (p.position === 'MF') {
            p._comingShort = false;
            const isDM = ['DM', 'BWM', 'A', 'HB', 'DLP', 'ANC', 'REG'].includes(p.role) || ['CDM', 'DM'].includes(p.detailPosition);
            const isAM = ['AP', 'AM', 'SS'].includes(p.role) || ['CAM', 'AM'].includes(p.detailPosition);
            const inOurHalf = isHome ? ballX < 52 : ballX > 48;

            const teamMFs = this.players.filter(q => q.teamId === tid && q.position === 'MF');
            const closestMFToBall = teamMFs.slice().sort((a, b) => Math.hypot(a.x - ballX, a.y - ballY) - Math.hypot(b.x - ballX, b.y - ballY))[0];
            const isClosestMFToBall = closestMFToBall === p;

            let baseLineX;
            if (inOwnThird) {
                baseLineX = isDM ? (lines.dfX + fwd * 6.0) : (lines.dfX + fwd * (isAM ? 11.5 : 9.0));
            } else if (inOurHalf) {
                baseLineX = isDM ? (lines.dfX + fwd * 8.0) : (lines.dfX + fwd * (isAM ? 13.5 : 10.5));
            } else {
                baseLineX = isDM ? (lines.mfX - fwd * 3.0) : lines.mfX;
            }

            if (pressIsMe || dBall < 3.8 || (isClosestMFToBall && dBall < 7.5)) {
                // 골사이드 쟈키(Jockey) 각도로 압박: 공과 골문 사이를 막으며 측면으로 유도
                let tx = ballX - fwd * 1.3;
                let ty = ballY + clamp((50 - ballY) * 0.08, -1.2, 1.2);
                let ms = 0.88 * clamp(sf, 0.85, 1.82);
                this._physicsStep(p, clamp(tx, 4, 96), clamp(ty, 4, 96), ms);
                return;
            }

            const oppRunner = this.players.filter(o =>
                o.teamId !== tid && o.position !== 'GK' && o !== owner &&
                Math.abs(o.x - baseLineX) < 14 && Math.abs(o.y - (p.slotY + ballSideShiftY * 0.5)) < 16
            ).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];

            if (oppRunner) {
                const tx = isHome ? clamp(oppRunner.x - 2.8, 8, 86) : clamp(oppRunner.x + 2.8, 14, 92);
                const ty = clamp(p.slotY * 0.20 + oppRunner.y * 0.80, 6, 94);
                const isRunnerBursting = oppRunner._fwMode === 'burst' || oppRunner.burstTimer > 0 || oppRunner === this.ball.intendedReceiver;
                const ms = (isRunnerBursting ? 0.90 : 0.70) * clamp(sf, 0.80, 1.75);
                this._physicsStep(p, tx, ty, ms);
                return;
            }

            let tx = baseLineX;
            // 실제 축구 횡적 압축: 볼 쪽으로 팀 전체 미드필드 블록이 최대 ±15유닛 이동
            let ty = clamp(p.slotY + ballSideShiftY * 0.85, 8, 92);
            const caughtBehind = isHome ? (p.x > ballX + 3) : (p.x < ballX - 3);
            let moveSpd = (caughtBehind ? 0.94 : (inOurHalf ? 0.72 : 0.58)) * clamp(sf, 0.78, 1.65);
            this._physicsStep(p, clamp(tx, 4, 96), ty, moveSpd);
            return;
        }

        // 3) DF DEFENSE (버그 수정: dead-code였던 침투 추적/대인 마킹 복구 + 볼사이드 횡적 압축)
        if (p.position === 'DF') {
            const isCB = ['CD', 'BPD', 'NCB', 'LIB'].includes(p.role) || ['CB', 'SW'].includes(p.detailPosition);
            const isFB_role = ['FB', 'WB', 'CWB', 'IWB'].includes(p.role) || ['LB', 'RB', 'LWB', 'RWB'].includes(p.detailPosition);
            const tidDFs = this.players.filter(q => q.teamId === tid && q.position === 'DF');
            const oppTid = tid === 'home' ? 'away' : 'home';
            const isOppCounter = this._phase[oppTid] === 'counter';
            const caughtBehind = isHome ? (p.x > ballX + 2) : (p.x < ballX - 2);
            const emergencyRetreat = isOppCounter && caughtBehind;

            let tx = lines.dfX;
            if (isFB_role) tx += fwd * 1.5;
            let ty = clamp(p.slotY + ballSideShiftY * 0.72, 6, 94);
            let ms = 0.58 * clamp(sf, 0.78, 1.6);

            if (isCB) {
                const isLeftCB = p.slotY < 50;
                // 위험 지역에서 볼 캐리어가 가까우면 골사이드 각도로 즉시 압박/차단
                if ((inOwnThird && dBall < 7.2 && pressIsMe) || dBall < 4.4) {
                    p._isTrackingRunner = true;
                    tx = ballX - fwd * 1.4;
                    ty = ballY + clamp((50 - ballY) * 0.10, -1.2, 1.2);
                    ms = 0.95 * clamp(sf, 0.88, 1.88);
                } else {
                    const oppFW = this._findMarkTargetForDF(p, 'FW');
                    if (oppFW) {
                        const isReceivingFlight = oppFW === this.ball.intendedReceiver && this.ball.state === BallState.IN_FLIGHT && this.ball.targetPos;
                        const isPenetrating = isReceivingFlight || oppFW._fwMode === 'burst' || oppFW.burstTimer > 0 ||
                            (isHome ? oppFW.x < lines.dfX + 10 : oppFW.x > lines.dfX - 10) ||
                            inOwnThird;
                        const refX = isReceivingFlight ? (oppFW.x * 0.35 + this.ball.targetPos.x * 0.65) : oppFW.x;
                        const refY = isReceivingFlight ? (oppFW.y * 0.35 + this.ball.targetPos.y * 0.65) : oppFW.y;
                        const markGap = (inOwnThird || this.ball.state === BallState.IN_FLIGHT) ? 2.4 : 3.6;
                        const markX = isHome ? (refX - markGap) : (refX + markGap);
                        const stepUpCap = isHome ? Math.max(lines.dfX + 14, 52) : Math.min(lines.dfX - 14, 48);
                        const isBallAirborne = this.ball.state === BallState.IN_FLIGHT;
                        const attackerBehindLine = isHome ? (refX < lines.dfX - 1.5) : (refX > lines.dfX + 1.5);

                        if ((isPenetrating && (isBallAirborne || attackerBehindLine || inOwnThird)) && !emergencyRetreat) {
                            // 실제 침투 공격수 밀착 골사이드 추적!
                            p._isTrackingRunner = true;
                            tx = isHome ? clamp(markX, 4.5, stepUpCap) : clamp(markX, stepUpCap, 95.5);
                            ty = clamp(p.slotY * 0.25 + refY * 0.75, 12, 88);
                            ms = 0.88 * clamp(sf, 0.88, 1.82);
                        } else if (isPenetrating && !emergencyRetreat) {
                            // 라인 앞에서 견제하며 오프사이드 라인/공간 컨트롤
                            p._isTrackingRunner = false;
                            const holdX = isHome ? Math.max(lines.dfX - 2.0, markX) : Math.min(lines.dfX + 2.0, markX);
                            tx = isHome ? clamp(holdX, lines.dfX - 3.5, lines.dfX + 5.0) : clamp(holdX, lines.dfX - 5.0, lines.dfX + 3.5);
                            ty = clamp(p.slotY * 0.40 + refY * 0.60, 14, 86);
                            ms = 0.74 * clamp(sf, 0.82, 1.62);
                        } else {
                            // 역습 뒤공간 커버 후퇴
                            p._isTrackingRunner = false;
                            const retreatX = isHome ? Math.min(lines.dfX, ballX - 4.0) : Math.max(lines.dfX, ballX + 4.0);
                            tx = isHome ? clamp(retreatX, 8, 46) : clamp(retreatX, 54, 92);
                            ty = clamp(p.slotY * 0.45 + refY * 0.35 + (50 + ballSideShiftY * 0.6) * 0.20, 16, 84);
                            ms = 0.92 * clamp(sf, 0.85, 1.85);
                        }
                    } else {
                        ty = clamp((isLeftCB ? 40 : 60) + ballSideShiftY * 0.65, 22, 78);
                        if (caughtBehind || isOppCounter) {
                            ms = 0.90 * clamp(sf, 0.85, 1.8);
                        }
                    }
                }

                if (!p._isTrackingRunner) {
                    const otherCB = tidDFs.filter(q => q !== p && (['CD', 'BPD', 'NCB', 'LIB'].includes(q.role) || ['CB', 'SW'].includes(q.detailPosition)));
                    for (const o of otherCB) {
                        const dY = ty - o.y; const a = Math.abs(dY); const s = dY >= 0 ? 1 : -1;
                        if (a < 8.5) ty = o.y + s * 8.5;
                    }
                }
            } else if (isFB_role) {
                const isLeftFB = p.slotY < 50;
                const sameSide = (isLeftFB && ballY < 46) || (!isLeftFB && ballY > 54);
                if ((sameSide && pressIsMe && dBall < 10.0) || dBall < 4.5) {
                    p._isTrackingRunner = true;
                    tx = ballX - fwd * 1.4;
                    ty = clamp(ballY + clamp((50 - ballY) * 0.08, -1.2, 1.2), isLeftFB ? 3 : 54, isLeftFB ? 46 : 97);
                    ms = 0.95 * clamp(sf, 0.86, 1.86);
                } else {
                    const oppW = this._findMarkTargetForDF(p, 'wide');
                    if (oppW && sameSide) {
                        const isReceivingFlight = oppW === this.ball.intendedReceiver && this.ball.state === BallState.IN_FLIGHT && this.ball.targetPos;
                        const refX = isReceivingFlight ? (oppW.x * 0.35 + this.ball.targetPos.x * 0.65) : oppW.x;
                        const refY = isReceivingFlight ? (oppW.y * 0.35 + this.ball.targetPos.y * 0.65) : oppW.y;
                        const markGapW = (inOwnThird || this.ball.state === BallState.IN_FLIGHT) ? 2.4 : 3.6;
                        const markX = isHome ? (refX - markGapW) : (refX + markGapW);
                        const stepUpCap = isHome ? Math.max(lines.dfX + 14, 52) : Math.min(lines.dfX - 14, 48);
                        const isThreat = isReceivingFlight || oppW._fwMode === 'burst' || oppW.burstTimer > 0 ||
                            (isHome ? oppW.x < lines.dfX + 10 : oppW.x > lines.dfX - 10) || inOwnThird;

                        if ((isThreat || caughtBehind) && !emergencyRetreat) {
                            p._isTrackingRunner = true;
                            tx = isHome ? clamp(markX, 4.5, stepUpCap) : clamp(markX, stepUpCap, 95.5);
                            ty = clamp(p.slotY * 0.20 + refY * 0.80, isLeftFB ? 4 : 52, isLeftFB ? 48 : 96);
                            ms = 0.86 * clamp(sf, 0.86, 1.80);
                        } else {
                            p._isTrackingRunner = false;
                            const retreatX = isHome ? Math.min(lines.dfX, ballX - 4.0) : Math.max(lines.dfX, ballX + 4.0);
                            tx = isHome ? clamp(retreatX, 8, 46) : clamp(retreatX, 54, 92);
                            ty = clamp(p.slotY * 0.45 + refY * 0.55, isLeftFB ? 6 : 54, isLeftFB ? 46 : 94);
                            ms = 0.90 * clamp(sf, 0.85, 1.82);
                        }
                    } else {
                        // 반대편(약측) 풀백은 측면 터치라인에 멍하니 서 있지 않고 박스/하프스페이스 안쪽으로 좁혀 들어옴(Tuck-in)
                        const tuckY = isLeftFB ? clamp(16 + Math.max(0, ballSideShiftY) * 1.1, 14, 38) : clamp(84 + Math.min(0, ballSideShiftY) * 1.1, 62, 86);
                        ty = tuckY;
                        if (caughtBehind || isOppCounter) {
                            ms = 0.90 * clamp(sf, 0.85, 1.8);
                        }
                    }
                }
            }

            this._physicsStep(p, clamp(tx, 3.5, 96.5), clamp(ty, 3, 97), ms);
            return;
        }
    }

    _findMarkTargetForDF(p, kind) {
        const isHome = p.teamId === 'home';
        const lines = this._getTeamBlockLines(p.teamId);
        const opps = this.players.filter(q => q.teamId !== p.teamId && q.position !== 'GK');
        const myFBs = this.players.filter(q => q.teamId === p.teamId && q.position === 'DF' && (['FB', 'WB', 'CWB', 'IWB'].includes(q.role) || ['LB', 'RB', 'LWB', 'RWB'].includes(q.detailPosition)));
        if (kind === 'FW') {
            // 중앙/하프스페이스(y: 18~82)의 상대 FW 및 위협적으로 침투 중인 MF를 위험도 순으로 선별!
            const centralCandidates = opps.filter(o =>
                o.y >= 18 && o.y <= 82 && (
                    o.position === 'FW' ||
                    o._fwMode === 'burst' ||
                    o.burstTimer > 0 ||
                    o === this.ball.intendedReceiver ||
                    (isHome ? o.x < lines.dfX + 10 : o.x > lines.dfX - 10)
                )
            );

            if (!centralCandidates.length) return null;

            const myCBs = this.players
                .filter(q => q.teamId === p.teamId && q.position === 'DF' && (['CD', 'BPD', 'NCB', 'LIB'].includes(q.role) || ['CB', 'SW'].includes(q.detailPosition)))
                .sort((a, b) => a.slotY - b.slotY);
            const cbCount = Math.max(1, myCBs.length);
            const myIdx = Math.max(0, myCBs.indexOf(p));

            // 가장 위험한 중앙/침투 타겟 상위 cbCount명을 먼저 추려내어 중앙 스트라이커(ST)가 누락되는 현상 원천 차단!
            const scored = centralCandidates.slice().sort((a, b) => {
                const scoreOf = (o) => {
                    let s = 0;
                    if (o === this.ball.intendedReceiver) s += 45;
                    if (o._fwMode === 'burst' || o.burstTimer > 0) s += 35;
                    if (o.position === 'FW') s += 28;
                    s += Math.max(0, 32 - Math.abs(o.y - 50) * 0.85); // 중앙 스트라이커 최우선
                    s += isHome ? (100 - o.x) * 0.55 : o.x * 0.55;   // 아군 골문에 가까울수록 위험
                    const fbClose = myFBs.some(fb => Math.hypot(fb.x - o.x, fb.y - o.y) < 5.5 && Math.abs(o.y - 50) > 22);
                    if (fbClose) s -= 26;
                    return s;
                };
                return scoreOf(b) - scoreOf(a);
            });

            const topThreats = scored.slice(0, cbCount).sort((a, b) => a.y - b.y);
            if (topThreats.length === 1) {
                return topThreats[0];
            }
            return topThreats[Math.min(myIdx, topThreats.length - 1)];
        } else {
            // 측면 수비수(FB/WB): 측면 및 하프스페이스로 침투하는 상대 윙어/공격수 전담 마킹!
            return opps.filter(o =>
                ((p.slotY < 50 && o.y < 42) || (p.slotY > 50 && o.y > 58)) &&
                (o.position === 'FW' || o.position === 'MF')
            ).sort((a, b) => {
                const aBurst = (a._fwMode === 'burst' || a.burstTimer > 0 || a === this.ball.intendedReceiver) ? -16 : 0;
                const bBurst = (b._fwMode === 'burst' || b.burstTimer > 0 || b === this.ball.intendedReceiver) ? -16 : 0;
                const aFW = a.position === 'FW' ? -8 : 0;
                const bFW = b.position === 'FW' ? -8 : 0;
                return (Math.hypot(a.x - p.x, a.y - p.y) + aBurst + aFW) - (Math.hypot(b.x - p.x, b.y - p.y) + bBurst + bFW);
            })[0] || null;
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  PHYSICS + COLLISION V4 (TURNING INERTIA, FACING, ATHLETIC SPRINT)
    // ─────────────────────────────────────────────────────────────
    _physicsStep(p, desiredX, desiredY, accel) {
        const accelEff = clamp(accel, 0.15, 2.2);
        const dx = desiredX - p.x;
        const dy = desiredY - p.y;
        const dist = Math.hypot(dx, dy);

        // 1) 진행 방향(facing) 부드러운 회전 + 급선회 감속
        if (dist > 0.35) {
            const targetAngle = Math.atan2(dy, dx);
            const curFacing = Number.isFinite(p.facing) ? p.facing : targetAngle;
            let diff = targetAngle - curFacing;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const agility = (this.getEffectiveStat(p, 'dribble') || 70) / 100;
            const maxTurn = 0.36 + agility * 0.24; // 민첩성 높을수록 빠른 턴
            const turnStep = clamp(diff, -maxTurn, maxTurn);
            p.facing = curFacing + turnStep;

            // 방향 전환 각도가 클수록 추진력/최고속도 감속 (180도 즉각 역주행 방지)
            const absDiff = Math.abs(diff);
            const turnFactor = absDiff > 1.2 ? 0.58 : (absDiff > 0.6 ? 0.78 : 1.0);

            // 거리 비례 스프링이 아닌, 일정 가속 + 목표 근접 시 부드러운 감속 브레이킹
            const ux = dx / dist;
            const uy = dy / dist;
            const brakeScale = dist < 2.4 ? (dist / 2.4) : 1.0;
            const thrust = (0.28 + accelEff * 0.24) * brakeScale * turnFactor;
            const inertia = absDiff > 1.3 ? 0.56 : 0.72;
            p.vx = p.vx * inertia + ux * thrust;
            p.vy = p.vy * inertia + uy * thrust;

            const maxSpd = (0.78 + accelEff * 0.62) * (0.78 + 0.22 * turnFactor);
            const spd = Math.hypot(p.vx, p.vy);
            if (spd > maxSpd) {
                const s = maxSpd / (spd || 1);
                p.vx *= s;
                p.vy *= s;
            }
            if (spd > 0.95) {
                p._sprintLoad = (p._sprintLoad || 0) + (spd - 0.95) * 0.045;
            }
        } else {
            // 목표점 도착 시 자연스러운 감속 정지
            p.vx *= 0.55;
            p.vy *= 0.55;
            if (Math.hypot(p.vx, p.vy) < 0.03) { p.vx = 0; p.vy = 0; }
            // 멈춰 있을 때는 공 쪽을 바라봄
            const bdx = this.ball.x - p.x;
            const bdy = this.ball.y - p.y;
            if (Math.hypot(bdx, bdy) > 0.5) {
                const lookAng = Math.atan2(bdy, bdx);
                let ldiff = lookAng - (Number.isFinite(p.facing) ? p.facing : lookAng);
                while (ldiff > Math.PI) ldiff -= Math.PI * 2;
                while (ldiff < -Math.PI) ldiff += Math.PI * 2;
                p.facing = (Number.isFinite(p.facing) ? p.facing : lookAng) + clamp(ldiff, -0.35, 0.35);
            }
        }

        p.x += p.vx;
        p.y += p.vy;
        // 피치 경계 클램핑 (0~100 = 실제 흰색 라인 내부)
        if (p.x < 1.2) { p.x = 1.2; if (p.vx < 0) p.vx *= 0.2; }
        if (p.x > 98.8) { p.x = 98.8; if (p.vx > 0) p.vx *= 0.2; }
        if (p.y < 1.2) { p.y = 1.2; if (p.vy < 0) p.vy *= 0.2; }
        if (p.y > 98.8) { p.y = 98.8; if (p.vy > 0) p.vy *= 0.2; }
    }

    _resolveTeammateCollisions() {
        // 부드러운 간격 유지 (자석 반발 현상 제거: 기존 4.5/0.55 -> 2.8/0.22)
        const MIN_TEAM = 2.8;
        const MIN_OPP = 1.9;
        const owner = this.ball.owner;
        for (let i = 0; i < this.players.length; i++) {
            for (let j = i + 1; j < this.players.length; j++) {
                const a = this.players[i], b = this.players[j];
                if (a.position === 'GK' || b.position === 'GK') continue;
                const sameTeam = a.teamId === b.teamId;
                if (!sameTeam && (a === owner || b === owner)) continue;
                const minDist = sameTeam ? MIN_TEAM : MIN_OPP;
                const dx = b.x - a.x, dy = b.y - a.y;
                const d = Math.hypot(dx, dy);
                if (d < minDist && d > 0.01) {
                    const overlap = minDist - d;
                    const nx = dx / d, ny = dy / d;
                    if (sameTeam) {
                        a.x -= nx * overlap * 0.22;
                        a.y -= ny * overlap * 0.24;
                        b.x += nx * overlap * 0.22;
                        b.y += ny * overlap * 0.24;
                    } else {
                        const pA = Math.max(20, this.getEffectiveStat(a, 'physical'));
                        const pB = Math.max(20, this.getEffectiveStat(b, 'physical'));
                        const pushA = 0.32 * (pB / (pA + pB));
                        const pushB = 0.32 * (pA / (pA + pB));
                        a.x -= nx * overlap * pushA;
                        a.y -= ny * overlap * pushA;
                        b.x += nx * overlap * pushB;
                        b.y += ny * overlap * pushB;
                    }
                }
            }
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  DEFENSIVE LINES + OFFSIDE (SMOOTH)
    // ─────────────────────────────────────────────────────────────
    _adjustDefensiveLines() {
        for (const tid of ['home', 'away']) {
            const cbs = this.players.filter(p => p.teamId === tid && p.position === 'DF' && (['CD', 'BPD', 'NCB', 'LIB'].includes(p.role) || ['CB', 'SW'].includes(p.detailPosition)));
            if (cbs.length < 2) continue;
            const xs = cbs.map(q => q.x);
            const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
            const maxDev = 6.5;
            const lines = this._getTeamBlockLines(tid);
            for (const cb of cbs) {
                if (cb._isTrackingRunner) continue;
                if (Math.abs(cb.x - mean) > maxDev) {
                    cb.x += (mean - cb.x) * 0.04;
                }
                if (!lines.haveBall) {
                    cb.x += (lines.dfX - cb.x) * 0.05;
                }
            }
        }
    }

    _calcOffsideLineX(isHomeFW) {
        const opp = isHomeFW ? 'away' : 'home';
        //  DEFENDERS-ONLY OFFSIDE LINE (realistic + trackback bug immune)
        // FIFA rule = 2nd-to-last player including GK.
        // We use DF + GK pool only: this matches reality because forward players
        // pressing high should NOT artificially flatten the offside trap line.
        // This also removes the offside distortion caused by lazy FWs stuck in midfield.
        const defs = this.players.filter(p =>
            p.teamId === opp && (p.position === 'GK' || p.position === 'DF')
        );
        // If defensive pool too small (e.g. red cards), fall back to all outfield + GK
        let pool;
        if (defs.length >= 2) {
            pool = defs;
        } else {
            pool = this.players.filter(p => p.teamId === opp);
        }
        if (pool.length < 2) return isHomeFW ? 95 : 5;
        // 상대 골문으로부터의 거리 순으로 정렬: 
        // Home FW는 골문(x=100)에 가까운 순(내림차순 b-a), Away FW는 골문(x=0)에 가까운 순(오름차순 a-b)
        const xs = pool.map(p => p.x).slice().sort((a, b) => isHomeFW ? b - a : a - b);
        const secondLastDef = xs[1];
        // [FIFA 규칙 & FLR 이식] 공이 수비수보다 골문에 더 가까울 때는 공의 위치가 오프사이드 기준선이 됨
        // (볼 캐리어가 수비라인을 뚫고 들어갔을 때 뒤따르는 동료가 억울하게 오프사이드로 끌려나오는 현상 방지)
        return isHomeFW ? Math.max(secondLastDef, this.ball.x) : Math.min(secondLastDef, this.ball.x);
    }

    _enforceAllOffside() {
        const isBallInFlight = this.ball.state === BallState.IN_FLIGHT;
        for (const p of this.players) {
            if (p.position !== 'FW' && !['W', 'IW', 'IF'].includes(p.role)) continue;
            const isHomeFW = p.teamId === 'home';
            const lim = this._calcOffsideLineX(isHomeFW);
            const bad = isHomeFW ? p.x > lim : p.x < lim;
            // 패스 직전의 공격 움직임을 매 틱 취소하지 않는다. 명백히 2m 이상
            // 앞선 경우에만 부드럽게 온사이드 라인 뒤로 복귀시킨다.
            const margin = 2.0;
            const clearlyOffside = isHomeFW ? p.x > lim + margin : p.x < lim - margin;
            if (clearlyOffside && (!isBallInFlight || p.burstTimer <= 0)) {
                const t = isHomeFW ? lim - 0.4 : lim + 0.4;
                p.vx += (t - p.x) * 0.08;
            }
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  CELEBRATION + MISC
    // ─────────────────────────────────────────────────────────────
    _processCelebration() {
        if (!this.celebrationActor) return;
        const a = this.celebrationActor, t = this.celebrationTarget;
        const tx = t ? t.x : 50, ty = t ? t.y : 50;
        this.celebrationState = (this.celebrationState || 0) + 1;
        
        this.players.forEach((p, i) => {
            if (p.teamId === a.teamId) {
                if (p === a) {
                    if (this.celebrationType === 'run_around') {
                        const phase = this.celebrationState;
                        let targetX = 50, targetY = 50;
                        if (phase < 8) { targetX = p.teamId === 'home' ? 95 : 5; targetY = 10; }
                        else if (phase < 16) { targetX = 50; targetY = 15; }
                        else { targetX = 50; targetY = 50; }
                        this._physicsStep(p, targetX, targetY, 0.95);
                    } else if (this.celebrationType === 'siu') {
                        if (this.celebrationState < 12) {
                            this._physicsStep(p, tx, ty, 0.95);
                        } else if (this.celebrationState < 20) {
                            const ang = this.celebrationState * 0.75;
                            p.x += Math.cos(ang) * 1.5; p.y += Math.sin(ang) * 1.5;
                        } else {
                            p.vx = 0; p.vy = 0;
                        }
                    } else if (this.celebrationType === 'center_slide' || this.celebrationType === 'corner_slide' || this.celebrationType === 'inside_goal') {
                        if (this.celebrationState < 12) this._physicsStep(p, tx, ty, 1.0);
                        else { p.x += (tx - p.x) * 0.1; p.y += (ty - p.y) * 0.1; }
                    } else {
                        this._physicsStep(p, tx, ty, 0.85);
                    }
                } else if (p.position === 'GK') {
                    // GK stays back and just jumps
                    if (this.celebrationType !== 'quick_restart') {
                        if (this.celebrationState % 8 < 4) p.y -= 0.6; else p.y += 0.6;
                        p.x += (p.baseX - p.x) * 0.15;
                    } else {
                        this._physicsStep(p, p.baseX, p.slotY, 0.5);
                    }
                } else {
                    if (this.celebrationType === 'dance') {
                        if (i % 2 === 0 && i < 10) {
                            const r = 4;
                            const ang = (i * Math.PI) / 3 + this.celebrationState * 0.2;
                            this._physicsStep(p, clamp(tx + Math.cos(ang) * r, 4, 96), clamp(ty + Math.sin(ang) * r, 4, 96), 0.75);
                        } else {
                            const r = 10 + (i % 3) * 4;
                            this._physicsStep(p, clamp(tx + Math.cos(i) * r, 4, 96), clamp(ty + Math.sin(i) * r, 4, 96), 0.4);
                        }
                    } else if (this.celebrationType === 'manager_hug') {
                        if (i % 3 === 0) {
                            const r = 4 + (i % 3) * 2;
                            const ox = Math.cos(i * 1.7 + this.celebrationState * 0.2) * (r * 0.5);
                            const oy = Math.abs(Math.sin(i * 1.3 + this.celebrationState * 0.2)) * r;
                            this._physicsStep(p, clamp(tx + ox, 4, 96), clamp(ty + oy, 4, 96), 0.7);
                        } else {
                            this._physicsStep(p, p.baseX, p.slotY, 0.35);
                        }
                    } else if (this.celebrationType === 'siu') {
                         if (this.celebrationState < 18) {
                            const r = 8 + (i%5)*2;
                            this._physicsStep(p, clamp(a.x + Math.cos(i) * r, 4, 96), clamp(a.y + Math.sin(i) * r, 4, 96), 0.65);
                         } else {
                            if (this.celebrationState % 8 < 4) p.y -= 1; else p.y += 1;
                         }
                    } else if (this.celebrationType === 'quick_restart') {
                         this._physicsStep(p, p.baseX, p.slotY, 0.55);
                    } else {
                        const targetX = (this.celebrationState > 10) ? a.x : tx;
                        const targetY = (this.celebrationState > 10) ? a.y : ty;
                        const r = 6 + (i % 5);
                        const ang = (i * 1.15) + (this.celebrationState * 0.15);
                        this._physicsStep(p, clamp(targetX + Math.cos(ang) * r, 4, 96), clamp(targetY + Math.sin(ang) * r, 4, 96), 0.65);
                    }
                }
            } else {
                this._physicsStep(p, p.baseX, p.slotY, 0.35);
            }
        });
    }

    // [신규] 세리머니 즉시 스킵 (화면 클릭 또는 조작 시 지체없이 경기 속개)
    skipCelebration() {
        if (this.celebrationTimer > 0) {
            this.celebrationTimer = 0;
            this.celebrationActor = null;
            this.celebrationTarget = null;
            this.celebrationType = null;
            const next = this.lastScorerTeam === 'home' ? 'away' : 'home';
            this.resetPositions(next);
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  COMPATIBILITY API (tacticSystem.js hooks)
    // ─────────────────────────────────────────────────────────────
    recalculateStaminaOnSub(player) {
        if (!player) return;
        const targetName = typeof player === 'string' ? player : (player.name || player.id);
        const simP = this.players.find(p => p.id === targetName || p.name === targetName);
        if (simP) {
            simP.stamina = (typeof player === 'object' && player.condition !== undefined) ? player.condition : 100;
        }
    }

    applyTacticBoost(userTeamId, boostPercent) {
        // 전술 상성에 따른 인위적 스탯 가감 제거 (하위 호환용 no-op 유지)
    }

    startExitAnimation(winner) {
        this.setPiece = null;
        this.pendingShot = null;
        this.pendingOffside = null;
        this.exitAnimActive = true;
        this.exitAnimTicks = 0;
        this.exitAnimDone = false;
        this.exitWinner = winner;
        this._recoverPlayersAfterMatch();
        
        this.exitGroups = [];
        let pool = [...this.players];
        pool.sort(() => Math.random() - 0.5);
        while(pool.length > 0) {
            const groupSize = Math.floor(Math.random() * 3) + 3;
            const groupPlayers = pool.splice(0, groupSize);
            let cx = 0, cy = 0;
            groupPlayers.forEach(p => { cx += p.x; cy += p.y; });
            cx /= groupPlayers.length; cy /= groupPlayers.length;
            this.exitGroups.push({ players: groupPlayers, cx, cy, tx: 50 + (Math.random() * 10 - 5) });
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  SET PIECE STATE MACHINE (스로인, 골킥, 코너킥, 프리킥, 페널티킥)
    // ─────────────────────────────────────────────────────────────
    _pickSetPieceTaker(teamId, type, spotX = 50, spotY = 50) {
        const teamOutfield = this.players.filter(p => p.teamId === teamId && p.position !== 'GK');
        const gk = this.players.find(p => p.teamId === teamId && p.position === 'GK');
        if (type === 'goalkick') return gk || teamOutfield[0];
        if (!teamOutfield.length) return gk;

        if (type === 'throwin') {
            return teamOutfield.slice().sort((a, b) => {
                const aLong = (a.traits || []).some(t => t.includes('긴 스로인')) ? -10 : 0;
                const bLong = (b.traits || []).some(t => t.includes('긴 스로인')) ? -10 : 0;
                const aFB = a.position === 'DF' ? -4 : 0;
                const bFB = b.position === 'DF' ? -4 : 0;
                const da = Math.hypot(a.x - spotX, a.y - spotY) + aLong + aFB;
                const db = Math.hypot(b.x - spotX, b.y - spotY) + bLong + bFB;
                return da - db;
            })[0];
        }

        if (type === 'penalty') {
            return teamOutfield.slice().sort((a, b) => {
                const aScore = this.getEffectiveStat(a, 'shooting') * 0.75 + this.getEffectiveStat(a, 'decision') * 0.25 + ((a.traits || []).some(t => t.includes('파워슛') || t.includes('감아차기')) ? 5 : 0);
                const bScore = this.getEffectiveStat(b, 'shooting') * 0.75 + this.getEffectiveStat(b, 'decision') * 0.25 + ((b.traits || []).some(t => t.includes('파워슛') || t.includes('감아차기')) ? 5 : 0);
                return bScore - aScore;
            })[0];
        }

        if (type === 'corner' || type === 'freekick') {
            const goalX = teamId === 'home' ? 100 : 0;
            const isShotRange = type === 'freekick' && Math.hypot(goalX - spotX, 50 - spotY) <= 28;
            return teamOutfield.slice().sort((a, b) => {
                const aTrait = (a.traits || []).some(t => t.includes('데드볼') || t.includes('감아차기') || t.includes('감기는 패스')) ? 10 : 0;
                const bTrait = (b.traits || []).some(t => t.includes('데드볼') || t.includes('감아차기') || t.includes('감기는 패스')) ? 10 : 0;
                const aDistPen = type === 'corner' ? Math.hypot(a.x - spotX, a.y - spotY) * 0.14 : 0;
                const bDistPen = type === 'corner' ? Math.hypot(b.x - spotX, b.y - spotY) * 0.14 : 0;
                const aStat = (isShotRange
                    ? (this.getEffectiveStat(a, 'shooting') * 0.65 + this.getEffectiveStat(a, 'passing') * 0.35 + aTrait)
                    : (this.getEffectiveStat(a, 'passing') * 0.8 + this.getEffectiveStat(a, 'decision') * 0.2 + aTrait)) - aDistPen;
                const bStat = (isShotRange
                    ? (this.getEffectiveStat(b, 'shooting') * 0.65 + this.getEffectiveStat(b, 'passing') * 0.35 + bTrait)
                    : (this.getEffectiveStat(b, 'passing') * 0.8 + this.getEffectiveStat(b, 'decision') * 0.2 + bTrait)) - bDistPen;
                return bStat - aStat;
            })[0];
        }

        return teamOutfield[0];
    }

    _getSetPieceTakerSpot(sp) {
        const { type, teamId, spotX, spotY } = sp;
        const isHome = teamId === 'home';
        const fwd = isHome ? 1 : -1;
        if (type === 'penalty') {
            return { x: clamp(spotX - fwd * 2.5, 2, 98), y: spotY };
        }
        if (type === 'corner') {
            return {
                x: clamp(spotX + (spotX > 50 ? 1.0 : -1.0), 2.5, 97.5),
                y: clamp(spotY + (spotY > 50 ? 1.0 : -1.0), 2.5, 97.5)
            };
        }
        if (type === 'throwin') {
            return {
                x: clamp(spotX, 4, 96),
                y: clamp(spotY < 50 ? spotY - 1.2 : spotY + 1.2, 2.2, 97.8)
            };
        }
        if (type === 'freekick') {
            return { x: clamp(spotX - fwd * 1.4, 2.5, 97.5), y: clamp(spotY, 4, 96) };
        }
        return { x: clamp(spotX, 3, 97), y: clamp(spotY, 4, 96) };
    }

    _startSetPiece(type, teamId, spotX, spotY, meta = {}) {
        this.pendingShot = null;
        this.pendingOffside = null;
        this.ball.intendedReceiver = null;
        this.ball.lastOwner = null;
        this.ball.isCross = false;
        this.ball.isCutback = false;
        this.ball.owner = null;
        this.ball.state = BallState.DEAD;
        this.ball.x = spotX;
        this.ball.y = spotY;
        this.ball.z = 0;

        const goalX = teamId === 'home' ? 100 : 0;
        const isShotRange = (type === 'freekick' && !meta.isIndirect && Math.hypot(goalX - spotX, 50 - spotY) <= 28);
        const taker = this._pickSetPieceTaker(teamId, type, spotX, spotY) || this.players.find(p => p.teamId === teamId) || this.players[0];
        const durationMap = { goalkick: 10, throwin: 9, corner: 14, freekick: isShotRange ? 16 : (meta.quick ? 8 : 12), penalty: 20 };
        const duration = durationMap[type] || 10;

        this.setPiece = {
            type,
            teamId,
            taker,
            spotX,
            spotY,
            timer: duration,
            maxTimer: duration,
            waitTicks: 0,
            meta: { ...meta, isShotRange }
        };

        this._possession = { teamId, duration: 0 };
        if (type === 'corner') {
            this.eventsQueue.push({ type: 'corner', team: teamId, player: taker ? taker.name : '', desc: `🚩 코너킥! ${taker ? taker.name + ' 선수가' : '공격팀이'} 코너 플래그로 향합니다.` });
        } else if (type === 'goalkick') {
            this.eventsQueue.push({ type: 'goalkick', team: teamId, player: taker ? taker.name : '', desc: `🥅 골킥! ${taker ? taker.name + ' 골키퍼가' : '골키퍼가'} 경기를 재개합니다.` });
        } else if (type === 'throwin') {
            this.eventsQueue.push({ type: 'throwin', team: teamId, player: taker ? taker.name : '', desc: `👐 스로인! ${taker ? taker.name + ' 선수가' : '선수가'} 터치라인에서 공을 던질 준비를 합니다.` });
        } else if (type === 'penalty') {
            this.eventsQueue.push({ type: 'penalty', team: teamId, player: taker ? taker.name : '', desc: `🎯 페널티킥! 키커 ${taker ? taker.name : '선수'}가 숨을 고르고 골키퍼와 마주 섭니다!` });
        } else if (type === 'freekick' && !meta.quick) {
            this.eventsQueue.push({
                type: 'freekick',
                team: teamId,
                player: taker ? taker.name : '',
                isShotRange,
                desc: isShotRange
                    ? `🎯 위험 지역 프리킥! ${taker ? taker.name + ' 선수가' : '키커가'} 직접 골문을 겨냥할 준비를 합니다!`
                    : `⚡ 프리킥 선언! ${taker ? taker.name + ' 선수가' : '선수가'} 전방을 살핍니다.`
            });
        }
    }

    _processSetPiece() {
        const sp = this.setPiece;
        if (!sp) return;
        this.ball.state = BallState.DEAD;
        this.ball.owner = null;
        this.ball.x = sp.spotX;
        this.ball.y = sp.spotY;
        this.ball.z = 0;

        this._arrangeSetPiecePlayers(sp);
        sp.waitTicks = (sp.waitTicks || 0) + 1;

        const stand = this._getSetPieceTakerSpot(sp);
        const takerDist = sp.taker ? Math.hypot(sp.taker.x - stand.x, sp.taker.y - stand.y) : 0;
        if (sp.taker && takerDist > 2.4 && sp.waitTicks < 28) {
            // 키커/스로어가 공 위치에 도달할 때까지 킥 실행을 잠시 대기
            sp.timer = Math.max(sp.timer, 4);
            return;
        }
        if (sp.taker && takerDist > 2.4) {
            // 최대 대기 도달 시 공 옆으로 정확히 정렬 후 준비 동작
            sp.taker.x = stand.x;
            sp.taker.y = stand.y;
            sp.taker.vx = 0;
            sp.taker.vy = 0;
        }

        sp.timer--;
        if (sp.timer <= 0) {
            this.setPiece = null;
            this._executeSetPiece(sp);
        }
    }

    _arrangeSetPiecePlayers(sp) {
        const { type, teamId, taker, spotX, spotY, meta } = sp;
        const isHome = teamId === 'home';
        const fwd = isHome ? 1 : -1;
        const opp = isHome ? 'away' : 'home';
        const attGoalX = isHome ? 100 : 0;

        if (taker) {
            const stand = this._getSetPieceTakerSpot(sp);
            const dx = stand.x - taker.x;
            const dy = stand.y - taker.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 2.4) {
                const step = Math.min(dist, 3.6);
                taker.x = clamp(taker.x + (dx / dist) * step, 2, 98);
                taker.y = clamp(taker.y + (dy / dist) * step, 2, 98);
                taker.vx = (dx / dist) * step * 0.4;
                taker.vy = (dy / dist) * step * 0.4;
            } else {
                this._physicsStep(taker, stand.x, stand.y, 1.0);
            }
        }

        if (type === 'penalty') {
            const oppGK = this.players.find(p => p.teamId === opp && p.position === 'GK');
            if (oppGK) this._physicsStep(oppGK, isHome ? 98.8 : 1.2, 50, 1.0);
            const boxEdge = isHome ? 79 : 21;
            this.players.forEach((p, idx) => {
                if (p === taker || p === oppGK) return;
                if (p.position === 'GK') { this._physicsStep(p, p.baseX, 50, 0.5); return; }
                const ty = clamp(18 + ((idx * 13) % 64), 14, 86);
                const tx = isHome ? Math.min(p.x, boxEdge - (idx % 3) * 3) : Math.max(p.x, boxEdge + (idx % 3) * 3);
                this._physicsStep(p, clamp(tx, 10, 90), ty, 0.8);
            });
            return;
        }

        if (type === 'corner') {
            const boxX = isHome ? 91 : 9;
            let attIdx = 0, defIdx = 0;
            this.players.forEach(p => {
                if (p === taker) return;
                if (p.position === 'GK') {
                    this._physicsStep(p, p.teamId === 'home' ? 2.5 : 97.5, 50, 0.7);
                    return;
                }
                if (p.teamId === teamId) {
                    if (p.position === 'FW' || (p.position === 'DF' && (p.traits || []).some(t => t.includes('헤더') || t.includes('공중')))) {
                        const ty = clamp(40 + ((attIdx % 5) * 5), 35, 65);
                        const tx = clamp(boxX + ((attIdx % 2) * fwd * 3), 5, 95);
                        attIdx++;
                        this._physicsStep(p, tx, ty, 0.9);
                    } else if (p.position === 'DF') {
                        this._physicsStep(p, 50 - fwd * 8, p.slotY, 0.7);
                    } else {
                        this._physicsStep(p, isHome ? 80 : 20, clamp(p.slotY, 22, 78), 0.75);
                    }
                } else {
                    const ty = clamp(38 + ((defIdx % 5) * 6), 32, 68);
                    const tx = clamp(isHome ? 93 - (defIdx % 2) * 3 : 7 + (defIdx % 2) * 3, 4, 96);
                    defIdx++;
                    this._physicsStep(p, tx, ty, 0.88);
                }
            });
            return;
        }

        if (type === 'goalkick') {
            const tSet = (this.tacticSettings && this.tacticSettings[teamId]) || {};
            const isShort = tSet.buildUp === 'short';
            this.players.forEach(p => {
                if (p === taker) return;
                if (p.position === 'GK') { this._physicsStep(p, p.baseX, 50, 0.5); return; }
                if (p.teamId === teamId) {
                    if (p.position === 'DF') {
                        const tx = isShort ? (isHome ? 14 : 86) : (isHome ? 24 : 76);
                        this._physicsStep(p, tx, p.slotY, 0.75);
                    } else if (p.position === 'MF') {
                        const tx = isShort ? (isHome ? 28 : 72) : (isHome ? 45 : 55);
                        this._physicsStep(p, tx, p.slotY, 0.7);
                    } else {
                        this._physicsStep(p, isHome ? 56 : 44, p.slotY, 0.65);
                    }
                } else {
                    const tx = isHome ? clamp(p.baseX, 34, 94) : clamp(p.baseX, 6, 66);
                    this._physicsStep(p, tx, p.slotY, 0.6);
                }
            });
            return;
        }

        if (type === 'throwin') {
            const mates = this.players.filter(p => p.teamId === teamId && p !== taker && p.position !== 'GK')
                .sort((a, b) => Math.hypot(a.x - spotX, a.y - spotY) - Math.hypot(b.x - spotX, b.y - spotY));
            mates.forEach((m, idx) => {
                if (idx < 3) {
                    const inY = spotY < 50 ? 12 + idx * 9 : 88 - idx * 9;
                    const inX = clamp(spotX + (idx === 0 ? fwd * 8 : (idx === 1 ? -fwd * 6 : fwd * 14)), 8, 92);
                    this._physicsStep(m, inX, inY, 0.85);
                } else {
                    this._physicsStep(m, clamp(m.baseX, 10, 90), m.slotY, 0.55);
                }
            });
            this.players.filter(p => p.teamId === opp && p.position !== 'GK').forEach(o => {
                const dist = Math.hypot(o.x - spotX, o.y - spotY);
                if (dist < 10) {
                    const pushY = spotY < 50 ? 14 : 86;
                    this._physicsStep(o, clamp(spotX - fwd * 4, 8, 92), pushY, 0.75);
                }
            });
            return;
        }

        if (type === 'freekick') {
            const isShotRange = meta && meta.isShotRange;
            let wallCount = 0;
            this.players.forEach(p => {
                if (p === taker) return;
                if (p.position === 'GK') {
                    this._physicsStep(p, p.teamId === 'home' ? 2.5 : 97.5, isShotRange && p.teamId === opp ? (spotY < 50 ? 48 : 52) : 50, 0.7);
                    return;
                }
                if (isShotRange && p.teamId === opp && wallCount < 3) {
                    const dx = attGoalX - spotX, dy = 50 - spotY;
                    const len = Math.max(1, Math.hypot(dx, dy));
                    const wx = clamp(spotX + (dx / len) * 9.5, 4, 96);
                    const wy = clamp(spotY + (dy / len) * 9.5 + (wallCount - 1) * 2.2, 10, 90);
                    wallCount++;
                    this._physicsStep(p, wx, wy, 0.9);
                } else if (p.teamId === teamId && (p.position === 'FW' || p.position === 'MF')) {
                    const tx = isHome ? clamp(Math.max(spotX + 10, 76), 12, 92) : clamp(Math.min(spotX - 10, 24), 8, 88);
                    this._physicsStep(p, tx, clamp(p.slotY, 22, 78), 0.7);
                }
            });
        }
    }

    _executeSetPiece(sp) {
        const { type, teamId, taker, spotX, spotY, meta } = sp;
        const isHome = teamId === 'home';
        const fwd = isHome ? 1 : -1;
        const opp = isHome ? 'away' : 'home';
        const goalX = isHome ? 100 : 0;

        if (!taker) {
            this.resetPositions(teamId);
            return;
        }

        if (type === 'penalty') {
            const oppGK = this.players.find(p => p.teamId === opp && p.position === 'GK');
            const gkStat = oppGK ? this.getEffectiveStat(oppGK, 'defense') : 68;
            const shStat = this.getEffectiveStat(taker, 'shooting');
            const decStat = this.getEffectiveStat(taker, 'decision');
            const kickerBonus = (shStat * 0.65 + decStat * 0.35 - 70) * 0.004
                + ((taker.weakFoot >= 4) ? 0.02 : 0)
                + ((taker.traits || []).some(t => t.includes('파워슛') || t.includes('감아차기')) ? 0.025 : 0);
            const gkBonus = (gkStat - 70) * 0.003
                + (oppGK && (oppGK.traits || []).some(t => t.includes('일대일') || t.includes('반사')) ? 0.03 : 0);
            const goalProb = clamp(0.76 + kickerBonus - gkBonus, 0.62, 0.87);
            const isGoal = Math.random() < goalProb;
            const isTarget = isGoal || (Math.random() < 0.72);

            this.ball.state = BallState.IN_FLIGHT;
            this.ball._flightOrigin = { x: spotX, y: spotY };
            this.ball.x = spotX; this.ball.y = spotY; this.ball.z = 0;
            this.ball.owner = null;
            this.ball.lastOwner = taker;
            this.ball.targetPos = { x: goalX, y: Math.random() < 0.5 ? 45.2 : 54.8 };
            this.ball.flightDist = Math.max(1, Math.hypot(this.ball.targetPos.x - spotX, this.ball.targetPos.y - spotY));
            this.ball.maxHeight = 1.2;
            this.ball.speed = 6.8;
            this.pendingShot = { isGoal, isTarget, shooter: taker, goalX, isPenalty: true };
            this.eventsQueue.push({ type: 'shoot', player: taker.name, desc: `🎯 ${taker.name}의 페널티킥 슈팅!!` });
            return;
        }

        if (type === 'freekick' && meta && meta.isShotRange) {
            const oppGK = this.players.find(p => p.teamId === opp && p.position === 'GK');
            const gkStat = oppGK ? this.getEffectiveStat(oppGK, 'defense') : 68;
            const shStat = this.getEffectiveStat(taker, 'shooting');
            const psStat = this.getEffectiveStat(taker, 'passing');
            const dToGoal = Math.hypot(goalX - spotX, 50 - spotY);
            const deadballBonus = (taker.traits || []).some(t => t.includes('데드볼') || t.includes('감아차기') || t.includes('파워슛')) ? 0.06 : 0;
            const goalProb = clamp(0.11 + (shStat * 0.6 + psStat * 0.4 - gkStat) * 0.0045 - Math.max(0, dToGoal - 19) * 0.005 + deadballBonus, 0.05, 0.28);
            const isGoal = Math.random() < goalProb;
            const isTarget = isGoal || (Math.random() < 0.48);

            this.ball.state = BallState.IN_FLIGHT;
            this.ball._flightOrigin = { x: spotX, y: spotY };
            this.ball.x = spotX; this.ball.y = spotY; this.ball.z = 0;
            this.ball.owner = null;
            this.ball.lastOwner = taker;
            this.ball.targetPos = { x: goalX, y: 45 + Math.random() * 10 };
            this.ball.flightDist = Math.max(1, Math.hypot(this.ball.targetPos.x - spotX, this.ball.targetPos.y - spotY));
            this.ball.maxHeight = 2.6;
            this.ball.speed = 6.0;
            this.pendingShot = { isGoal, isTarget, shooter: taker, goalX, isFreeKick: true };
            this.eventsQueue.push({ type: 'shoot', player: taker.name, desc: `⚡ ${taker.name}, 환상적인 궤적의 직접 프리킥 슈팅!!` });
            return;
        }

        if (type === 'corner') {
            const boxAttackers = this.players.filter(p => p.teamId === teamId && p !== taker && p.position !== 'GK' && Math.abs(p.x - goalX) <= 22);
            const target = boxAttackers.sort((a, b) => {
                const aHead = this.getEffectiveStat(a, 'physical') + ((a.traits || []).some(t => t.includes('헤더') || t.includes('공중')) ? 15 : 0);
                const bHead = this.getEffectiveStat(b, 'physical') + ((b.traits || []).some(t => t.includes('헤더') || t.includes('공중')) ? 15 : 0);
                return bHead - aHead;
            })[0] || this.players.find(p => p.teamId === teamId && p !== taker && p.position !== 'GK');
            if (!target) { this.resetPositions(teamId); return; }

            this._phase[teamId] = 'finalThird';
            this._phaseTimer[teamId] = 15;
            this.ball.state = BallState.IN_FLIGHT;
            this.ball._flightOrigin = { x: spotX, y: spotY };
            this.ball.x = spotX; this.ball.y = spotY; this.ball.z = 0;
            this.ball.owner = null;
            this.ball.lastOwner = taker;
            this.ball.intendedReceiver = target;
            this.ball.isCross = true;
            this.ball.isCutback = false;
            this.ball.targetPos = { x: clamp(isHome ? 91 : 9, 4, 96), y: clamp(target.y, 38, 62) };
            this.ball.flightDist = Math.max(1, Math.hypot(this.ball.targetPos.x - spotX, this.ball.targetPos.y - spotY));
            this.ball.maxHeight = 3.8;
            this.ball.speed = 5.4;
            return;
        }

        // Goal kick / Throw-in / Deep or Indirect Free Kick -> pass into open teammate
        let candidates = this.players.filter(p => p.teamId === teamId && p !== taker);
        if (type === 'goalkick') {
            const tSet = (this.tacticSettings && this.tacticSettings[teamId]) || {};
            const shortOnly = tSet.buildUp === 'short';
            const pool = candidates.filter(p => shortOnly ? (p.position === 'DF' || p.position === 'MF') : (p.position === 'FW' || p.position === 'MF'));
            if (pool.length) candidates = pool;
        } else if (type === 'throwin') {
            const hasLongThrow = (taker.traits || []).some(t => t.includes('긴 스로인'));
            const maxD = hasLongThrow ? 32 : 24;
            const nearPool = candidates.filter(p => p.position !== 'GK' && Math.hypot(p.x - spotX, p.y - spotY) <= maxD);
            if (nearPool.length) candidates = nearPool;
        } else {
            const forwardPool = candidates.filter(p => p.position !== 'GK' && (isHome ? p.x >= spotX - 8 : p.x <= spotX + 8));
            if (forwardPool.length) candidates = forwardPool;
        }

        const target = candidates.sort((a, b) => {
            const aProg = (a.x - spotX) * fwd;
            const bProg = (b.x - spotX) * fwd;
            return bProg - aProg;
        })[0] || candidates[0];

        if (!target) {
            this.ball.state = BallState.CONTROLLED;
            this.ball.owner = taker;
            this.ball.x = taker.x; this.ball.y = taker.y;
            return;
        }

        const dist = Math.hypot(target.x - spotX, target.y - spotY);
        this.ball.state = BallState.IN_FLIGHT;
        this.ball._flightOrigin = { x: spotX, y: spotY };
        this.ball.x = spotX; this.ball.y = spotY; this.ball.z = 0;
        this.ball.owner = null;
        this.ball.lastOwner = taker;
        this.ball.intendedReceiver = target;
        this.ball.isCross = (type === 'throwin' && (taker.traits || []).some(t => t.includes('긴 스로인')) && Math.abs(spotX - goalX) < 30);
        this.ball.isCutback = false;
        this.ball.targetPos = { x: target.x, y: target.y };
        this.ball.flightDist = Math.max(1, dist);
        this.ball.maxHeight = type === 'goalkick' ? (dist > 25 ? 3.5 : 0.4) : (type === 'throwin' ? 1.5 : (dist > 22 ? 2.2 : 0.4));
        this.ball.speed = type === 'throwin' ? 4.8 : (dist > 24 ? 6.2 : 5.4);
        taker._protectionTicks = 2;
        this._phase[teamId] = 'building';
        this._phaseTimer[teamId] = 10;
    }

    _recoverPlayersAfterMatch() {
        if (this.postMatchRecoveryApplied) return;
        this.postMatchRecoveryApplied = true;

        // 엔진 내부 스태미나만 완만하게 보정 (실제 선수 condition 회복은 tacticSystem.js endMatch에서 1회만 처리해 중복 회복 방지)
        this.players.forEach(p => {
            const stamina = clamp(p.stamina || 0, 0, 100);
            p.stamina = clamp(stamina + 10, 0, 100);
        });
    }

    updatePostMatch() {
        if (!this.exitAnimActive) return this.getSnapshot();
        this.exitAnimTicks++;
        
        this.exitGroups.forEach(g => {
            g.cx += (g.tx - g.cx) * 0.05;
            g.cy += (100 - g.cy) * 0.02;
            g.players.forEach((p, idx) => {
                const ang = (idx * Math.PI * 2) / g.players.length + this.exitAnimTicks * 0.02;
                const r = 4;
                const ptx = g.cx + Math.cos(ang) * r;
                const pty = g.cy + Math.sin(ang) * r;
                p.x += (ptx - p.x) * 0.1;
                p.y += (pty - p.y) * 0.1;
            });
        });
        
        if (this.exitAnimTicks >= 150) this.exitAnimDone = true;
        return this.getSnapshot();
    }

    isExitAnimationDone() {
        return this.exitAnimDone;
    }

}

// =============================================================================
// [SECTION END]  EXPORTS (window globals — required compatibility!)
// =============================================================================

if (typeof window !== 'undefined') {
    window.RealSoccerEngine = RealSoccerEngine;
    window.DeepTacticManager = DeepTacticManager;
    window.BallState = BallState;
    window.SimBall = SimBall;
    window.SimPlayer = SimPlayer;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        RealSoccerEngine,
        DeepTacticManager,
        BallState,
        SimBall,
        SimPlayer
    };
}
