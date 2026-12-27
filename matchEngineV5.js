// matchEngineV5.js
// =============================================================================
// EasyFMM Match Engine V5 — True Real-Time Meter Physics & 5-Stage Pipeline
// -----------------------------------------------------------------------------
// Architecture inspired by tbleckert/football-simulator:
//   - True pitch dimensions: 105m x 68m (goal 7.32m x 2.44m)
//   - Discrete dt = 0.25s simulation slices (real m/s speeds, 9.81 m/s^2 gravity)
//   - Strict 5-stage deterministic pipeline per slice:
//       1) Update tactical target positions (in/out of possession + fullbacks)
//       2) Decide single clean PlayerIntent per player (sticky hysteresis)
//       3) Resolve ball actions (utility AI: shoot/pass/through/cross/carry)
//       4) Move players and ball with real physics (NO teleportation)
//       5) Detect events (goal, save, block, tackle, foul, offside, restarts)
//   - 100% real teamsData.js player stats wired into every formula.
//   - 100% drop-in compatible with match_tester.html & visibleMatch.js (0..100).
// =============================================================================

(function (global) {
    'use strict';

    const PITCH_L = 105.0;
    const PITCH_W = 68.0;
    const GOAL_HALF_W = 3.66; // 7.32m goal width
    const GOAL_Y_MIN = PITCH_W * 0.5 - GOAL_HALF_W; // 30.34m
    const GOAL_Y_MAX = PITCH_W * 0.5 + GOAL_HALF_W; // 37.66m
    const GOAL_BAR_H = 2.44;
    const GRAVITY = 9.81;
    const SLICE_DT = 0.25; // 0.25s physics slice!

    const BallState = { LOOSE: 0, CONTROLLED: 1, IN_FLIGHT: 2, DEAD: 3 };

    const IntentType = {
        HOLD_SHAPE: 'HOLD_SHAPE',
        CARRY: 'CARRY',
        RECEIVE: 'RECEIVE',
        CONTEST_LOOSE: 'CONTEST_LOOSE',
        INTERCEPT_PASS: 'INTERCEPT_PASS',
        PRESS_PRIMARY: 'PRESS_PRIMARY',
        COVER_SHADOW: 'COVER_SHADOW',
        TRACK_RUNNER: 'TRACK_RUNNER',
        RUN_BEHIND: 'RUN_BEHIND',
        DROP_SHORT: 'DROP_SHORT',
        SUPPORT: 'SUPPORT',
        OVERLAP: 'OVERLAP',
        GK_HOLD: 'GK_HOLD',
        GK_DIVE: 'GK_DIVE'
    };

    const TACTICS_V5 = {
        tikitaka:         { defLine: 0.56, press: 0.78, width: 0.80, tempo: 0.86, directness: 0.32, counterPress: 0.86, shotBias: 1.04 },
        verticalTikitaka: { defLine: 0.55, press: 0.76, width: 0.82, tempo: 0.94, directness: 0.46, counterPress: 0.82, shotBias: 1.06 },
        possession:       { defLine: 0.52, press: 0.64, width: 0.86, tempo: 0.74, directness: 0.36, counterPress: 0.64, shotBias: 1.00 },
        gegenpress:       { defLine: 0.64, press: 0.94, width: 0.84, tempo: 1.00, directness: 0.52, counterPress: 0.94, shotBias: 1.00 },
        totalFootball:    { defLine: 0.62, press: 0.86, width: 0.90, tempo: 0.96, directness: 0.48, counterPress: 0.84, shotBias: 1.02 },
        wingPlay:         { defLine: 0.50, press: 0.58, width: 0.98, tempo: 0.88, directness: 0.56, counterPress: 0.46, shotBias: 1.01 },
        counter:          { defLine: 0.38, press: 0.44, width: 0.84, tempo: 0.94, directness: 0.78, counterPress: 0.28, shotBias: 1.00 },
        directCounter:    { defLine: 0.40, press: 0.46, width: 0.84, tempo: 0.94, directness: 0.80, counterPress: 0.30, shotBias: 1.00 },
        twoLine:          { defLine: 0.36, press: 0.42, width: 0.78, tempo: 0.78, directness: 0.68, counterPress: 0.24, shotBias: 0.96 },
        lowBlockCounter:  { defLine: 0.28, press: 0.34, width: 0.74, tempo: 0.88, directness: 0.82, counterPress: 0.20, shotBias: 0.96 },
        parkBus:          { defLine: 0.24, press: 0.26, width: 0.68, tempo: 0.68, directness: 0.80, counterPress: 0.14, shotBias: 0.86 },
        catenaccio:       { defLine: 0.28, press: 0.36, width: 0.70, tempo: 0.72, directness: 0.72, counterPress: 0.22, shotBias: 0.88 },
        longBall:         { defLine: 0.34, press: 0.42, width: 0.86, tempo: 0.88, directness: 0.92, counterPress: 0.26, shotBias: 0.95 },
        routeOne:         { defLine: 0.32, press: 0.40, width: 0.84, tempo: 0.90, directness: 0.94, counterPress: 0.24, shotBias: 0.96 },
        lavolpiana:       { defLine: 0.54, press: 0.68, width: 0.86, tempo: 0.80, directness: 0.40, counterPress: 0.68, shotBias: 0.98 },
        balanced:         { defLine: 0.48, press: 0.56, width: 0.82, tempo: 0.84, directness: 0.46, counterPress: 0.48, shotBias: 1.00 }
    };

    // Compact FM-style role modifiers (wired to gameData.playerRoles when available!)
    const ROLE_MODS_V5 = {
        F9:  { runBehind: 0.4, dropShort: 2.0, carry: 1.15, pass: 1.15, shoot: 0.90, cutIn: 0.2, tuckIn: 0.0, overlapBoost: 0 },
        DLF: { runBehind: 0.5, dropShort: 1.7, carry: 1.05, pass: 1.15, shoot: 0.95, cutIn: 0.1, tuckIn: 0.0, overlapBoost: 0 },
        AF:  { runBehind: 1.55, dropShort: 0.3, carry: 1.10, pass: 0.92, shoot: 1.06, cutIn: 0.1, tuckIn: 0.0, overlapBoost: 0 },
        P:   { runBehind: 1.60, dropShort: 0.1, carry: 0.95, pass: 0.88, shoot: 1.12, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        TM:  { runBehind: 0.5, dropShort: 1.1, carry: 0.85, pass: 1.05, shoot: 1.10, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        W:   { runBehind: 1.2, dropShort: 0.5, carry: 1.20, pass: 1.05, shoot: 0.92, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        IF:  { runBehind: 1.5, dropShort: 0.5, carry: 1.18, pass: 0.95, shoot: 1.20, cutIn: 0.85, tuckIn: 0.0, overlapBoost: 0 },
        IW:  { runBehind: 1.3, dropShort: 0.6, carry: 1.22, pass: 1.05, shoot: 1.10, cutIn: 0.70, tuckIn: 0.0, overlapBoost: 0 },
        DLP: { runBehind: 0.2, dropShort: 1.2, carry: 0.90, pass: 1.25, shoot: 0.85, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        REG: { runBehind: 0.2, dropShort: 1.2, carry: 0.95, pass: 1.25, shoot: 0.85, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        BBM: { runBehind: 1.3, dropShort: 0.8, carry: 1.15, pass: 1.05, shoot: 1.08, cutIn: 0.1, tuckIn: 0.0, overlapBoost: 0 },
        MEZ: { runBehind: 1.4, dropShort: 0.7, carry: 1.15, pass: 1.05, shoot: 1.10, cutIn: 0.3, tuckIn: 0.0, overlapBoost: 0 },
        BWM: { runBehind: 0.3, dropShort: 0.9, carry: 0.90, pass: 1.00, shoot: 0.82, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        BPD: { runBehind: 0.1, dropShort: 0.8, carry: 1.05, pass: 1.18, shoot: 0.75, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 },
        WB:  { runBehind: 1.2, dropShort: 0.4, carry: 1.15, pass: 1.05, shoot: 0.90, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 5 },
        CWB: { runBehind: 1.3, dropShort: 0.4, carry: 1.22, pass: 1.05, shoot: 0.95, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 8 },
        IWB: { runBehind: 0.7, dropShort: 0.8, carry: 1.05, pass: 1.15, shoot: 0.90, cutIn: 0.3, tuckIn: 1.0, overlapBoost: -6 }
    };
    const DEFAULT_ROLE_MOD = { runBehind: 1.0, dropShort: 1.0, carry: 1.0, pass: 1.0, shoot: 1.0, cutIn: 0.0, tuckIn: 0.0, overlapBoost: 0 };

    // -------------------------------------------------------------------------
    // Math & Helpers
    // -------------------------------------------------------------------------
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function dist2(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
    function wrapAngle(a) {
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return a;
    }
    function randNorm() {
        return ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 3.464;
    }
    function segPointDist(ax, ay, bx, by, px, py) {
        const vx = bx - ax, vy = by - ay;
        const lenSq = vx * vx + vy * vy;
        if (lenSq < 1e-6) return { dist: dist2(ax, ay, px, py), t: 0 };
        const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
        return { dist: dist2(ax + vx * t, ay + vy * t, px, py), t };
    }
    function hasTrait(p, keys) {
        if (!p.traits || !p.traits.length) return false;
        for (let i = 0; i < p.traits.length; i++) {
            for (let j = 0; j < keys.length; j++) {
                if (p.traits[i].indexOf(keys[j]) !== -1) return true;
            }
        }
        return false;
    }

    // -------------------------------------------------------------------------
    // Ball (Real Meters, m/s, Gravity)
    // -------------------------------------------------------------------------
    class V5Ball {
        constructor() {
            this.x = PITCH_L * 0.5;
            this.y = PITCH_W * 0.5;
            this.z = 0;
            this.vx = 0;
            this.vy = 0;
            this.vz = 0;
            this.state = BallState.DEAD;
            this.owner = null;
            this.lastOwner = null;
            this.intendedReceiver = null;
            this.meetX = null;
            this.meetY = null;
            this.isShot = false;
            this.isThrough = false;
            this.isCross = false;
            this.isCutback = false;
            this.shotShooter = null;
            this.shotAssister = null;
            this.shotXG = 0;
            this.offsideReceiver = null;
            this.flightAge = 0;
        }

        kick(vx, vy, vz, kicker, opts) {
            this.lastOwner = kicker;
            this.owner = null;
            this.vx = vx;
            this.vy = vy;
            this.vz = vz;
            this.z = Math.max(this.z, 0.05);
            this.state = BallState.IN_FLIGHT;
            this.flightAge = 0;
            this.intendedReceiver = (opts && opts.receiver) || null;
            this.meetX = (opts && opts.meetX !== undefined) ? opts.meetX : null;
            this.meetY = (opts && opts.meetY !== undefined) ? opts.meetY : null;
            this.isShot = Boolean(opts && opts.isShot);
            this.isThrough = Boolean(opts && opts.isThrough);
            this.isCross = Boolean(opts && opts.isCross);
            this.isCutback = Boolean(opts && opts.isCutback);
            this.shotShooter = (opts && opts.shooter) || null;
            this.shotAssister = (opts && opts.assister) || null;
            this.shotXG = (opts && opts.xg) || 0;
            this.offsideReceiver = (opts && opts.offsideReceiver) || null;
        }

        attach(player) {
            this.owner = player;
            this.state = BallState.CONTROLLED;
            this.intendedReceiver = null;
            this.meetX = null;
            this.meetY = null;
            this.isShot = false;
            this.isThrough = false;
            this.isCross = false;
            this.isCutback = false;
            this.shotShooter = null;
            this.offsideReceiver = null;
            this.flightAge = 0;
            this.z = 0;
            this.vz = 0;
        }
    }

    // -------------------------------------------------------------------------
    // Player (Real Attributes + Clean Single PlayerIntent)
    // -------------------------------------------------------------------------
    class V5Player {
        constructor(data, teamId, slotIdx, lineLen) {
            this.name = data.name;
            this.id = data.name;
            this.position = data.position || 'MF';
            this.detailPosition = data._tacticalSlotPos || data.detailPosition || this.position;
            this.rating = Number(data.rating) || 70;
            this.teamId = teamId;
            this.slotIdx = slotIdx;
            this.lineLen = lineLen;
            this.preferredFoot = data.preferredFoot || 'Right';
            this.weakFoot = clamp(Number(data.weakFoot) || 3, 1, 5);
            this.skillMoves = clamp(Number(data.skillMoves) || 3, 1, 5);
            this.traits = Array.isArray(data.traits) ? data.traits : [];
            this.stamina = data.condition !== undefined ? clamp(Number(data.condition), 0, 100) : 100;

            const a = (data.attributes && typeof data.attributes === 'object') ? data.attributes : null;
            if (a) {
                this.pace = Number(a.pace) || this.rating;
                this.shooting = Number(a.shooting) || this.rating;
                this.passing = Number(a.passing) || this.rating;
                this.dribbling = Number(a.dribbling) || this.rating;
                this.defending = Number(a.defending) || this.rating;
                this.physical = Number(a.physical) || this.rating;
                if (this.position === 'GK') {
                    this.gkDiving = Number(a.pace) || this.rating;
                    this.gkHandling = Number(a.shooting) || this.rating;
                    this.gkReflexes = Number(a.dribbling) || this.rating;
                    this.gkPositioning = Number(a.physical) || this.rating;
                }
            } else {
                const r = this.rating;
                this.pace = this.position === 'FW' ? r + 3 : r;
                this.shooting = this.position === 'FW' ? r + 4 : (this.position === 'MF' ? r - 4 : r - 18);
                this.passing = this.position === 'MF' ? r + 4 : r - 3;
                this.dribbling = this.position === 'FW' ? r + 2 : r - 2;
                this.defending = this.position === 'DF' ? r + 4 : (this.position === 'MF' ? r - 4 : r - 25);
                this.physical = r;
                if (this.position === 'GK') {
                    this.gkDiving = r; this.gkHandling = r; this.gkReflexes = r; this.gkPositioning = r;
                }
            }
            this.vision = this.position === 'MF' ? this.passing * 0.65 + this.rating * 0.35 : this.passing * 0.45 + this.rating * 0.55;
            this.composure = this.position === 'FW' ? this.shooting * 0.4 + this.dribbling * 0.3 + this.rating * 0.3 : this.rating * 0.5 + this.passing * 0.25 + this.defending * 0.25;

            this.role = this._inferRole();
            const customRole = (typeof global !== 'undefined' && global.gameData && global.gameData.playerRoles && global.gameData.playerRoles[this.name])
                ? global.gameData.playerRoles[this.name]
                : (data.fmRole || null);
            this.fmRole = customRole || this._defaultFmRole();
            this.roleMod = ROLE_MODS_V5[this.fmRole] || DEFAULT_ROLE_MOD;
            this.rawPlayer = data;
            this.attributes = a;
            this.otherPositions = data.otherPositions || [];
            this.stats = {
                pace: this.pace, speed: this.pace, shooting: this.shooting,
                passing: this.passing, dribble: this.dribbling,
                defense: this.defending, tackle: this.defending,
                physical: this.physical, decision: Math.round((this.vision + this.composure) * 0.5)
            };
            this.x = PITCH_L * 0.5;
            this.y = PITCH_W * 0.5;
            this.vx = 0;
            this.vy = 0;
            this.facing = teamId === 'home' ? 0 : Math.PI;
            this.slotY = PITCH_W * 0.5;

            // Stage 1: Tactical anchor (meters)
            this.tacticalX = this.x;
            this.tacticalY = this.y;

            // Stage 2: SINGLE clean PlayerIntent
            this.intent = { type: IntentType.HOLD_SHAPE, tx: this.x, ty: this.y, effort: 0.7, urgent: false };

            // Real-second timers (clean seconds, NOT vague tick counts!)
            this.touchTimer = 0;        // seconds before carrier makes next decision
            this.carryCommitTimer = 0;  // seconds committed to a carry direction
            this.carryTargetX = this.x;
            this.carryTargetY = this.y;
            this.tackleCooldown = 0;
            this.kickCooldown = 0;
            this.runBehindTimer = 0;
            this.runCooldown = 0;
            this.dropShortTimer = 0;
            this.dropShortCooldown = 0;
            this.giveAndGoTimer = 0;
            this.kickoffPending = false;
            this.gkReactTimer = 0;
            this.gkDiveTimer = 0;
            this.gkDiveTargetY = PITCH_W * 0.5;
        }

        _inferRole() {
            const dp = (this.detailPosition || '').toUpperCase();
            if (this.position === 'GK') return 'GK';
            if (['CB', 'SW'].includes(dp)) return 'CB';
            if (['LB', 'LWB'].includes(dp)) return 'LB';
            if (['RB', 'RWB'].includes(dp)) return 'RB';
            if (['CDM', 'DM'].includes(dp)) return 'DM';
            if (['CAM', 'AM'].includes(dp)) return 'AM';
            if (['LW', 'LM'].includes(dp)) return 'LW';
            if (['RW', 'RM'].includes(dp)) return 'RW';
            if (['ST', 'CF'].includes(dp)) return 'ST';
            if (this.position === 'DF') {
                if (this.slotIdx === 0) return 'LB';
                if (this.slotIdx === this.lineLen - 1) return 'RB';
                return 'CB';
            }
            if (this.position === 'FW') {
                if (this.lineLen >= 3 && this.slotIdx === 0) return 'LW';
                if (this.lineLen >= 3 && this.slotIdx === this.lineLen - 1) return 'RW';
                return 'ST';
            }
            return 'CM';
        }

        _defaultFmRole() {
            if (this.role === 'ST') return this.physical > 80 && this.pace < 76 ? 'TM' : (this.passing > 76 ? 'F9' : 'AF');
            if (this.role === 'LW') return this.preferredFoot === 'Right' ? 'IF' : 'W';
            if (this.role === 'RW') return this.preferredFoot === 'Left' ? 'IF' : 'W';
            if (this.role === 'DM') return this.passing > this.defending ? 'DLP' : 'BWM';
            if (this.role === 'CM') return this.dribbling > 78 ? 'MEZ' : 'BBM';
            if (this.role === 'CB') return this.passing > 72 ? 'BPD' : 'CD';
            if (this.role === 'LB' || this.role === 'RB') return this.pace > 80 ? 'WB' : 'FB';
            return this.role;
        }

        // Compatibility method called by tacticSystem.js during substitutions
        _buildStats(playerIn, role) {
            const a = (playerIn && playerIn.attributes && typeof playerIn.attributes === 'object') ? playerIn.attributes : null;
            const r = Number((playerIn && playerIn.rating) || this.rating || 70);
            if (a) {
                this.pace = Number(a.pace) || r;
                this.shooting = Number(a.shooting) || r;
                this.passing = Number(a.passing) || r;
                this.dribbling = Number(a.dribbling) || r;
                this.defending = Number(a.defending) || r;
                this.physical = Number(a.physical) || r;
                if (this.position === 'GK') {
                    this.gkDiving = Number(a.pace) || r;
                    this.gkHandling = Number(a.shooting) || r;
                    this.gkReflexes = Number(a.dribbling) || r;
                    this.gkPositioning = Number(a.physical) || r;
                }
            } else {
                this.pace = r; this.shooting = r; this.passing = r; this.dribbling = r; this.defending = r; this.physical = r;
                if (this.position === 'GK') {
                    this.gkDiving = r; this.gkHandling = r; this.gkReflexes = r; this.gkPositioning = r;
                }
            }
            this.vision = this.position === 'MF' ? this.passing * 0.65 + r * 0.35 : this.passing * 0.45 + r * 0.55;
            this.composure = this.position === 'FW' ? this.shooting * 0.4 + this.dribbling * 0.3 + r * 0.3 : r * 0.5 + this.passing * 0.25 + this.defending * 0.25;
            this.fmRole = role || this._defaultFmRole();
            this.roleMod = ROLE_MODS_V5[this.fmRole] || DEFAULT_ROLE_MOD;
            this.stats = {
                pace: this.pace, speed: this.pace, shooting: this.shooting,
                passing: this.passing, dribble: this.dribbling,
                defense: this.defending, tackle: this.defending,
                physical: this.physical, decision: Math.round((this.vision + this.composure) * 0.5)
            };
            return this.stats;
        }

        staminaFactor() {
            if (this.stamina >= 65) return 1.0;
            const bonus = hasTrait(this, ['두 번째 활력']) ? 0.06 : 0;
            return clamp(0.76 + (this.stamina / 65) * 0.24 + bonus, 0.75, 1.0);
        }

        eff(stat) {
            const sf = this.staminaFactor();
            const map = { pace: 0.15, dribbling: 0.10, passing: 0.08, shooting: 0.08, defending: 0.12, physical: 0.14, vision: 0.08, composure: 0.10 };
            const base = this[stat] !== undefined ? this[stat] : this.rating;
            return base * (1 - (map[stat] || 0.10) + (map[stat] || 0.10) * sf);
        }

        // True human sprint speed in m/s (~6.4 - 9.2 m/s)
        maxSpeed() {
            const p = this.eff('pace');
            const rapid = hasTrait(this, ['래피드', '스피드스터']) ? 0.35 : 0;
            return 5.9 + (p / 100) * 3.1 + rapid;
        }

        // Turning angular velocity in rad/s
        turnRate() {
            return 5.0 + (this.eff('dribbling') / 100) * 4.2;
        }

        footQuality(targetAngle) {
            const leftSide = this.y < PITCH_W * 0.45;
            const rightSide = this.y > PITCH_W * 0.55;
            let onPref = true;
            if (leftSide && this.preferredFoot === 'Left' && Math.abs(Math.sin(targetAngle)) < 0.7) onPref = Math.random() < 0.45;
            else if (rightSide && this.preferredFoot === 'Right' && Math.abs(Math.sin(targetAngle)) < 0.7) onPref = Math.random() < 0.45;
            return onPref ? 1.0 : (0.68 + this.weakFoot * 0.06);
        }
    }

    // -------------------------------------------------------------------------
    // MatchEngineV5 — True Real-Time 0.25s Slice Engine
    // -------------------------------------------------------------------------
    class MatchEngineV5 {
        constructor(homeSquad, awaySquad, homeTactic, awayTactic) {
            this.players = [];
            this.ball = new V5Ball();
            this.teamTactics = { home: homeTactic || 'balanced', away: awayTactic || 'balanced' };
            this.homeScore = 0;
            this.awayScore = 0;
            this.matchTime = 0;
            this.eventsQueue = [];
            this.possessionTeam = Math.random() < 0.5 ? 'home' : 'away';
            this.lastPossTeam = this.possessionTeam;
            this.counterPressTimer = { home: 0, away: 0 };
            this.celebrationTimer = 0;
            this.lastScorerTeam = null;
            this.lastScorerName = '';
            this.ballFlank = 'center';
            this.ballFlankTime = 0;
            this.sliceCount = 0;
            this.substepsPerUpdate = 1; // 1 crisp 0.25s slice per visual frame (buttery smooth!)

            // Sticky hysteresis chasers
            this._stickyPresser = null;
            this._stickyLoose = { home: null, away: null };
            this._stickyInterceptor = null;

            this.stats = {
                home: { shots: 0, onTarget: 0, goals: 0, passes: 0, passOk: 0, tackles: 0, interceptions: 0, possSlices: 0, xg: 0 },
                away: { shots: 0, onTarget: 0, goals: 0, passes: 0, passOk: 0, tackles: 0, interceptions: 0, possSlices: 0, xg: 0 }
            };

            this.exitAnimActive = false;
            this.exitAnimTicks = 0;
            this.exitAnimDone = false;

            this._initTeam(homeSquad, 'home');
            this._initTeam(awaySquad, 'away');
            this.resetPositions(this.possessionTeam);
        }

        setMatchContext(ctx) { this.matchContext = ctx || null; }

        _initTeam(squad, teamId) {
            const place = (list) => {
                const valid = (list || []).filter(Boolean);
                const len = valid.length;
                const sorted = valid.slice().sort((a, b) => this._latOrder(a) - this._latOrder(b));
                sorted.forEach((pd, idx) => {
                    const p = new V5Player(pd, teamId, idx, len);
                    if (len === 1) p.slotY = PITCH_W * 0.5;
                    else if (len === 2) p.slotY = PITCH_W * (idx === 0 ? 0.36 : 0.64);
                    else if (len === 3) p.slotY = PITCH_W * [0.20, 0.50, 0.80][idx];
                    else if (len === 4) p.slotY = PITCH_W * [0.13, 0.38, 0.62, 0.87][idx];
                    else p.slotY = PITCH_W * lerp(0.12, 0.88, idx / (len - 1));
                    this.players.push(p);
                });
            };
            if (squad.gk) place([squad.gk]);
            place(squad.df);
            place(squad.mf);
            place(squad.fw);
        }

        _latOrder(p) {
            const dp = (p._tacticalSlotPos || p.detailPosition || '').toUpperCase();
            if (['LB', 'LWB', 'LW', 'LM'].includes(dp)) return 0;
            if (['RB', 'RWB', 'RW', 'RM'].includes(dp)) return 2;
            return 1;
        }

        resetPositions(kickoffTeam) {
            this.possessionTeam = kickoffTeam || 'home';
            this.lastPossTeam = this.possessionTeam;
            const opp = this.possessionTeam === 'home' ? 'away' : 'home';

            for (const p of this.players) {
                const isHome = p.teamId === 'home';
                if (p.position === 'GK') {
                    p.x = isHome ? 4.5 : PITCH_L - 4.5;
                    p.y = PITCH_W * 0.5;
                } else {
                    // Balanced, un-bunched kickoff shape safely across each team's own half
                    let lx = p.position === 'DF' ? 19.5 : (p.position === 'MF' ? 33.5 : 46.5);
                    if (p.role === 'DM') lx -= 2.5;
                    else if (p.role === 'AM') lx += 2.5;
                    p.x = isHome ? lx : PITCH_L - lx;
                    // Ensure wide kickoff spread so players never bunch onto one side!
                    p.y = clamp(p.slotY, 7.0, PITCH_W - 7.0);
                }
                p.vx = 0; p.vy = 0;
                p.facing = isHome ? 0 : Math.PI;
                p.touchTimer = 0; p.carryCommitTimer = 0;
                p.tackleCooldown = 0; p.kickCooldown = 0;
                p.runBehindTimer = 0; p.runCooldown = 0;
                p.dropShortTimer = 0; p.dropShortCooldown = 0;
                p.giveAndGoTimer = 0;
                p.kickoffPending = false;
                p.gkReactTimer = 0; p.gkDiveTimer = 0;
                p.intent = { type: IntentType.HOLD_SHAPE, tx: p.x, ty: p.y, effort: 0.5, urgent: false };
            }

            const takers = this.players.filter(p => p.teamId === this.possessionTeam && (p.position === 'FW' || p.position === 'MF'));
            takers.sort((a, b) => dist2(a.x, a.y, PITCH_L * 0.5, PITCH_W * 0.5) - dist2(b.x, b.y, PITCH_L * 0.5, PITCH_W * 0.5));
            const kicker = takers[0];
            if (kicker) {
                kicker.x = PITCH_L * 0.5 + (this.possessionTeam === 'home' ? -1.0 : 1.0);
                kicker.y = PITCH_W * 0.5;
                kicker.facing = this.possessionTeam === 'home' ? Math.PI : 0;
                kicker.kickoffPending = true;
                kicker.touchTimer = 0.5;
                this.ball.x = PITCH_L * 0.5;
                this.ball.y = PITCH_W * 0.5;
                this.ball.attach(kicker);
            }

            // Opponents outside 9.15m center circle
            for (const p of this.players) {
                if (p.teamId !== opp || p.position === 'GK') continue;
                if (dist2(p.x, p.y, PITCH_L * 0.5, PITCH_W * 0.5) < 10.0) {
                    p.x = PITCH_L * 0.5 + (p.teamId === 'home' ? -11.0 : 11.0);
                }
            }

            this.counterPressTimer = { home: 0, away: 0 };
            this._stickyPresser = null;
            this._stickyLoose = { home: null, away: null };
            this._stickyInterceptor = null;
        }

        // ---------------------------------------------------------------------
        // Public update() — runs real-time 0.25s slices
        // ---------------------------------------------------------------------
        update(minute, isNewMinute) {
            this.eventsQueue = [];
            this.matchTime = minute;

            if (this.exitAnimActive && !this.exitAnimDone) return this.updatePostMatch();
            if (isNewMinute) this._consumeStamina();

            if (this.celebrationTimer > 0) {
                this.celebrationTimer--;
                this._stepCelebration(0.5);
                if (this.celebrationTimer <= 0) {
                    this.resetPositions(this.lastScorerTeam === 'home' ? 'away' : 'home');
                }
                return this.getSnapshot();
            }

            const steps = this.substepsPerUpdate;
            for (let s = 0; s < steps; s++) {
                this._stepSlice(SLICE_DT);
                if (this.celebrationTimer > 0) break;
            }
            return this.getSnapshot();
        }

        // ---------------------------------------------------------------------
        // STRICT 5-STAGE DETERMINISTIC SLICE (dt = 0.25s)
        // ---------------------------------------------------------------------
        _stepSlice(dt) {
            this.sliceCount++;

            // Decrement real-second timers
            if (this.counterPressTimer.home > 0) this.counterPressTimer.home = Math.max(0, this.counterPressTimer.home - dt);
            if (this.counterPressTimer.away > 0) this.counterPressTimer.away = Math.max(0, this.counterPressTimer.away - dt);
            for (const p of this.players) {
                if (p.touchTimer > 0) p.touchTimer = Math.max(0, p.touchTimer - dt);
                if (p.carryCommitTimer > 0) p.carryCommitTimer = Math.max(0, p.carryCommitTimer - dt);
                if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
                if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
                if (p.runBehindTimer > 0) p.runBehindTimer = Math.max(0, p.runBehindTimer - dt);
                if (p.runCooldown > 0) p.runCooldown = Math.max(0, p.runCooldown - dt);
                if (p.dropShortTimer > 0) p.dropShortTimer = Math.max(0, p.dropShortTimer - dt);
                if (p.dropShortCooldown > 0) p.dropShortCooldown = Math.max(0, p.dropShortCooldown - dt);
                if (p.giveAndGoTimer > 0) p.giveAndGoTimer = Math.max(0, p.giveAndGoTimer - dt);
                if (p.gkReactTimer > 0) p.gkReactTimer = Math.max(0, p.gkReactTimer - dt);
                if (p.gkDiveTimer > 0) p.gkDiveTimer = Math.max(0, p.gkDiveTimer - dt);
            }

            // Possession tracking
            if (this.ball.owner) this.possessionTeam = this.ball.owner.teamId;
            else if (this.ball.state === BallState.IN_FLIGHT && this.ball.lastOwner) this.possessionTeam = this.ball.lastOwner.teamId;
            this.stats[this.possessionTeam].possSlices++;

            if (this.possessionTeam !== this.lastPossTeam) {
                const prof = TACTICS_V5[this.teamTactics[this.lastPossTeam]] || TACTICS_V5.balanced;
                if (prof.counterPress >= 0.55) {
                    this.counterPressTimer[this.lastPossTeam] = 4.0 + prof.counterPress * 4.0;
                }
                this._stickyPresser = null;
                this._stickyInterceptor = null;
            }
            this.lastPossTeam = this.possessionTeam;

            // Flank overload timer for switch-of-play
            const fl = this.ball.y < 23 ? 'left' : (this.ball.y > 45 ? 'right' : 'center');
            if (fl !== 'center' && fl === this.ballFlank) this.ballFlankTime += dt;
            else { this.ballFlank = fl; this.ballFlankTime = fl === 'center' ? 0 : dt; }

            // STAGE 1: Update tactical target positions
            this._stage1_updateTacticalTargets();

            // STAGE 2: Decide single clean PlayerIntent for EVERY player
            this._stage2_decidePlayerIntents();

            // STAGE 3: Resolve ball actions (carrier AI)
            this._stage3_resolveBallActions();

            // STAGE 4: Move players and ball with real physics (dt = 0.25s)
            this._stage4_movePlayersAndBall(dt);

            // STAGE 5: Detect events (goal, save, block, interception, tackle, foul, offside, out)
            this._stage5_detectEvents();
        }

        // ---------------------------------------------------------------------
        // STAGE 1: Tactical Target Positions (105m x 68m)
        // ---------------------------------------------------------------------
        _stage1_updateTacticalTargets() {
            const attTeam = this.possessionTeam;
            const bx = this.ball.x, by = this.ball.y;
            const ballLeft = by < 24;
            const ballRight = by > 44;

            for (const p of this.players) {
                const isHome = p.teamId === 'home';
                const isAtt = (p.teamId === attTeam) && this.ball.state !== BallState.LOOSE;
                const prof = TACTICS_V5[this.teamTactics[p.teamId]] || TACTICS_V5.balanced;
                const ballProg = isHome ? (bx / PITCH_L) : ((PITCH_L - bx) / PITCH_L); // 0..1

                if (p.position === 'GK') {
                    const gx = isHome ? 0 : PITCH_L;
                    const dx = bx - gx, dy = by - PITCH_W * 0.5;
                    const d = Math.max(1, Math.hypot(dx, dy));
                    const out = clamp(d * 0.12, 2.5, 8.0);
                    p.tacticalX = clamp(gx + (dx / d) * out, isHome ? 1.8 : PITCH_L - 10, isHome ? 10 : PITCH_L - 1.8);
                    p.tacticalY = clamp(PITCH_W * 0.5 + (dy / d) * (out * 0.72), GOAL_Y_MIN + 0.4, GOAL_Y_MAX - 0.4);
                    continue;
                }

                // Disciplined block lines in meters
                const defBase = 13 + prof.defLine * 19; // 13m .. 32m
                let defProg = clamp(lerp(defBase, isAtt ? 57 : 47, ballProg * (isAtt ? 0.68 : 0.52)), 11, isAtt ? 57 : 47);

                // Emergency recovery: if the ball or an opponent breaks BEHIND our defensive line,
                // drop the ENTIRE back line goal-side immediately & sprint back!
                p.recoverySprint = false;
                if (!isAtt) {
                    let deepestThreatProg = ballProg * PITCH_L;
                    for (const opp of this.players) {
                        if (opp.teamId === p.teamId || opp.position === 'GK') continue;
                        const opProg = isHome ? opp.x : (PITCH_L - opp.x);
                        if (opProg < deepestThreatProg && (opp.runBehindTimer > 0 || opp === this.ball.owner || opp === this.ball.intendedReceiver)) {
                            deepestThreatProg = opProg;
                        }
                    }
                    if (deepestThreatProg < defProg + 3.0) {
                        defProg = clamp(deepestThreatProg - 3.5, 6.0, defProg);
                        if (p.position === 'DF' || p.role === 'DM') {
                            const myProg = isHome ? p.x : (PITCH_L - p.x);
                            if (myProg > defProg + 2.5) p.recoverySprint = true;
                        }
                    }
                }

                const mfProg = clamp(defProg + (isAtt ? 17 : 13), 24, isAtt ? 77 : 63);
                // Keep ST up near halfway line & AM above box edge when defending
                const fwMinProg = (!isAtt && p.role === 'ST') ? 47 : 42;
                const fwProg = clamp(mfProg + (isAtt ? 18 : 19), fwMinProg, 92);

                let prog = p.position === 'DF' ? defProg : (p.position === 'MF' ? mfProg : fwProg);
                if (p.role === 'DM') prog -= 5;
                else if (p.role === 'AM') prog = isAtt ? (prog + 7) : Math.max(prog + 8, 36);

                const widthScale = isAtt ? (0.85 + prof.width * 0.25) : (0.64 + prof.width * 0.16);
                let ty = PITCH_W * 0.5 + (p.slotY - PITCH_W * 0.5) * widthScale;
                ty += (by - PITCH_W * 0.5) * (isAtt ? 0.20 : 0.28);

                // Modern fullback overlap + opposite rest-defense back 3 + IWB/WB/CWB role differences!
                const ballWideFinal = (ballLeft || ballRight) && ballProg > 0.64;
                if (isAtt && (p.role === 'LB' || p.role === 'RB')) {
                    const same = (p.role === 'LB' && ballLeft) || (p.role === 'RB' && ballRight);
                    const opp = (p.role === 'LB' && ballRight) || (p.role === 'RB' && ballLeft);
                    if (ballProg > 0.34) {
                        if (p.roleMod.tuckIn > 0.5) {
                            // Inverted Wingback (IWB): steps into central midfield instead of overlapping wide!
                            prog = clamp(prog + 12, 36, 66);
                            ty = p.role === 'LB' ? 24.0 : PITCH_W - 24.0;
                        } else if (same) {
                            prog = clamp(Math.max(prog + 20 + p.roleMod.overlapBoost, ballProg * PITCH_L + 7), 44, 95);
                            ty = p.role === 'LB' ? 5.0 : PITCH_W - 5.0; // hug touchline!
                        } else if (opp) {
                            prog = Math.min(prog + 2, 58);
                            ty = p.role === 'LB' ? 23.0 : PITCH_W - 23.0; // tuck into back 3!
                        } else {
                            prog += 10 + p.roleMod.overlapBoost * 0.5;
                        }
                    }
                }

                // Wingers pinch inside for overlapping fullback, respect IF/IW vs W role, or crash far post!
                if (isAtt && (p.role === 'LW' || p.role === 'RW')) {
                    const same = (p.role === 'LW' && ballLeft) || (p.role === 'RW' && ballRight);
                    const opp = (p.role === 'LW' && ballRight) || (p.role === 'RW' && ballLeft);
                    if (same && ballProg > 0.48) ty = p.role === 'LW' ? 16.5 : PITCH_W - 16.5;
                    else if (opp && ballWideFinal) { prog = Math.min(93, ballProg * PITCH_L + 4); ty = p.role === 'LW' ? 27 : PITCH_W - 27; }
                    else if (p.roleMod.cutIn > 0.3 && ballProg > 0.55) {
                        ty = lerp(ty, p.role === 'LW' ? 21 : PITCH_W - 21, p.roleMod.cutIn * 0.65);
                    }
                }

                // Box arrival on final-third attacks (lets MFs & wingers share the goals!)
                if (isAtt && ballWideFinal) {
                    if (p.role === 'ST') { prog = clamp(Math.max(prog, 88), 85, 94); ty = lerp(PITCH_W * 0.5, by, 0.16); }
                    else if (p.position === 'MF' && p.role !== 'DM') { prog = clamp(83 + (p.role === 'AM' ? 5 : 0), 79, 91); ty = PITCH_W * 0.5 + (p.slotIdx === 0 ? -5.5 : 5.5); }
                } else if (isAtt && p.position === 'MF' && p.role !== 'DM' && ballProg > 0.68) {
                    prog = clamp(prog + 8, 70, 88);
                    ty = lerp(ty, PITCH_W * 0.5 + (p.slotIdx === 0 ? -7 : 7), 0.35);
                }

                // CBs hold central corridor when ball is on the flank
                if (!isAtt && p.role === 'CB' && (ballLeft || ballRight)) {
                    ty = clamp(lerp(p.slotY, PITCH_W * 0.5 + (ballLeft ? -5 : 5), 0.45), 22, 46);
                }

                p.tacticalX = isHome ? clamp(prog, 6, PITCH_L - 6) : clamp(PITCH_L - prog, 6, PITCH_L - 6);
                p.tacticalY = clamp(ty, 3.5, PITCH_W - 3.5);
            }
        }

        // ---------------------------------------------------------------------
        // STAGE 2: Single Clean PlayerIntent Per Player (NO if/continue chaos!)
        // ---------------------------------------------------------------------
        _stage2_decidePlayerIntents() {
            const b = this.ball;
            const attTeam = this.possessionTeam;
            const defTeam = attTeam === 'home' ? 'away' : 'home';
            const defProf = TACTICS_V5[this.teamTactics[defTeam]] || TACTICS_V5.balanced;
            const inCP = this.counterPressTimer[defTeam] > 0;
            const isLoose = b.state === BallState.LOOSE;
            const isRollPass = b.state === BallState.IN_FLIGHT && !b.isShot && b.z < 2.2;
            const ballOnFlank = b.y < 18 || b.y > 50;

            // Pre-compute ST drop-short timer cleanly
            const attST = this.players.find(q => q.teamId === attTeam && q.role === 'ST');
            if (attST) {
                const stHome = attST.teamId === 'home';
                const bp = stHome ? b.x : (PITCH_L - b.x);
                if (attST.dropShortTimer <= 0 && attST.dropShortCooldown <= 0 && attST.runBehindTimer <= 0 && bp > 36 && bp < 70) {
                    const nCB = this._nearestOpp(attST);
                    if (nCB && nCB.dist < 7.0) {
                        attST.dropShortTimer = 4.5;
                        attST.dropShortCooldown = 10.0;
                    }
                }
            }

            // Pick sticky loose-ball chasers (1 per team)
            let looseH = null, looseA = null, ldh = 999, lda = 999;
            if (isLoose) {
                for (const p of this.players) {
                    if (p.position === 'GK' && dist2(p.x, p.y, b.x, b.y) > 13) continue;
                    const d = dist2(p.x, p.y, b.x, b.y);
                    if (p.teamId === 'home' && d < ldh) { ldh = d; looseH = p; }
                    if (p.teamId === 'away' && d < lda) { lda = d; looseA = p; }
                }
                if (this._stickyLoose.home && looseH && dist2(this._stickyLoose.home.x, this._stickyLoose.home.y, b.x, b.y) <= ldh + 3.5) looseH = this._stickyLoose.home;
                if (this._stickyLoose.away && looseA && dist2(this._stickyLoose.away.x, this._stickyLoose.away.y, b.x, b.y) <= lda + 3.5) looseA = this._stickyLoose.away;
                this._stickyLoose.home = looseH; this._stickyLoose.away = looseA;
            } else {
                this._stickyLoose.home = null; this._stickyLoose.away = null;
            }

            // Pick sticky primary presser (1 normal; ST/AM don't chase deep into own box; DFs step up inside own third!)
            let presser1 = null, presser2 = null, pd1 = 999, pd2 = 999;
            const ballDeepInDef = defTeam === 'home' ? (b.x < 36) : (b.x > PITCH_L - 36);
            const ballInOwnBoxZone = defTeam === 'home' ? (b.x < 24 && Math.abs(b.y - PITCH_W * 0.5) < 22) : (b.x > PITCH_L - 24 && Math.abs(b.y - PITCH_W * 0.5) < 22);
            if (!isLoose && !b.isShot) {
                for (const p of this.players) {
                    if (p.teamId !== defTeam || p.position === 'GK') continue;
                    if (ballDeepInDef && (p.role === 'ST' || p.role === 'AM')) continue;
                    let d = dist2(p.x, p.y, b.x, b.y);
                    // Only avoid pulling CBs to touchline when NOT in the penalty box zone!
                    if (ballOnFlank && !ballInOwnBoxZone && p.role === 'CB') d += 7.5;
                    // Inside the box zone, DFs take crisp priority over recovering midfielders!
                    if (ballInOwnBoxZone && p.position === 'DF') d -= 4.5;
                    if (d < pd1) { pd2 = pd1; presser2 = presser1; pd1 = d; presser1 = p; }
                    else if (d < pd2) { pd2 = d; presser2 = p; }
                }
                if (this._stickyPresser && this._stickyPresser.teamId === defTeam && this._stickyPresser.position !== 'GK' && !(ballDeepInDef && (this._stickyPresser.role === 'ST' || this._stickyPresser.role === 'AM'))) {
                    const prevD = dist2(this._stickyPresser.x, this._stickyPresser.y, b.x, b.y) + (ballOnFlank && !ballInOwnBoxZone && this._stickyPresser.role === 'CB' ? 7.5 : 0) - (ballInOwnBoxZone && this._stickyPresser.position === 'DF' ? 4.5 : 0);
                    if (prevD <= pd1 + 4.0) presser1 = this._stickyPresser;
                }
                if (!(inCP || defProf.press >= 0.55 || pd1 < 18)) presser1 = null;
                this._stickyPresser = presser1;
                // Only allow double-team centrally right after turnover (NEVER double-stack FB+CM onto one winger!)
                const ballInDefThird = defTeam === 'home' ? (b.x < 34) : (b.x > PITCH_L - 34);
                const allowDouble = !ballOnFlank && ((this.counterPressTimer[defTeam] > 3.0) || (ballInDefThird && defProf.press >= 0.85));
                if (!allowDouble) presser2 = null;
            }

            // Pick sticky pass interceptor (1 defender)
            let interceptor = null;
            if (isRollPass) {
                let bestID = 10.0;
                for (const p of this.players) {
                    if (p.teamId !== defTeam || p.position === 'GK') continue;
                    const d = dist2(p.x, p.y, b.x, b.y);
                    if (d < bestID) { bestID = d; interceptor = p; }
                }
                if (this._stickyInterceptor && this._stickyInterceptor.teamId === defTeam && interceptor) {
                    const prevD = dist2(this._stickyInterceptor.x, this._stickyInterceptor.y, b.x, b.y);
                    if (prevD <= bestID + 3.5) interceptor = this._stickyInterceptor;
                }
                this._stickyInterceptor = interceptor;
            } else {
                this._stickyInterceptor = null;
            }

            // Assign EXACTLY ONE intent to every player
            for (const p of this.players) {
                const isHome = p.teamId === 'home';
                const fwd = isHome ? 1 : -1;

                // GK
                if (p.position === 'GK') {
                    if (b.isShot && b.state === BallState.IN_FLIGHT && p.gkDiveTimer > 0) {
                        const gx = isHome ? 1.5 : PITCH_L - 1.5;
                        p.intent = { type: IntentType.GK_DIVE, tx: gx, ty: p.gkDiveTargetY, effort: p.gkReactTimer > 0 ? 0.25 : 1.15, urgent: true };
                    } else {
                        p.intent = { type: IntentType.GK_HOLD, tx: p.tacticalX, ty: p.tacticalY, effort: 0.78, urgent: false };
                    }
                    continue;
                }

                // Current ball carrier (Stage 3 may update carry target / kick)
                if (p === b.owner) {
                    if (p.carryCommitTimer > 0) {
                        p.intent = { type: IntentType.CARRY, tx: p.carryTargetX, ty: p.carryTargetY, effort: 0.92, urgent: false };
                    } else {
                        p.intent = { type: IntentType.CARRY, tx: clamp(p.x + fwd * 4.0, 3, PITCH_L - 3), ty: lerp(p.y, PITCH_W * 0.5, 0.08), effort: 0.55, urgent: false };
                    }
                    continue;
                }

                // Intended pass receiver (smooth blend into meet point — zero mid-run stutter!)
                if ((b.state === BallState.IN_FLIGHT || isLoose) && p === b.intendedReceiver && !b.isShot) {
                    const dNow = dist2(p.x, p.y, b.x, b.y);
                    let mx = b.x + b.vx * 0.25, my = b.y + b.vy * 0.25;
                    if (b.meetX !== null && b.state === BallState.IN_FLIGHT && dNow > 3.0) {
                        const blend = clamp((dNow - 3.0) / 4.5, 0, 1);
                        mx = lerp(mx, b.meetX, blend);
                        my = lerp(my, b.meetY, blend);
                    }
                    p.intent = { type: IntentType.RECEIVE, tx: clamp(mx, 1.5, PITCH_L - 1.5), ty: clamp(my, 1.5, PITCH_W - 1.5), effort: 1.05, urgent: true };
                    continue;
                }

                // Loose ball chase (1 per team)
                if (isLoose && (p === looseH || p === looseA)) {
                    p.intent = { type: IntentType.CONTEST_LOOSE, tx: clamp(b.x + b.vx * 0.2, 1.5, PITCH_L - 1.5), ty: clamp(b.y + b.vy * 0.2, 1.5, PITCH_W - 1.5), effort: 1.05, urgent: true };
                    continue;
                }

                // Active pass interception (1 defender)
                if (p === interceptor) {
                    p.intent = { type: IntentType.INTERCEPT_PASS, tx: clamp(b.x + b.vx * 0.2, 1.5, PITCH_L - 1.5), ty: clamp(b.y + b.vy * 0.2, 1.5, PITCH_W - 1.5), effort: 1.02, urgent: true };
                    continue;
                }

                const isAtt = (p.teamId === attTeam) && !isLoose;
                if (isAtt) {
                    const offsideX = this._offsideLineX(p.teamId);

                    // Give-and-go sprint
                    if (p.giveAndGoTimer > 0) {
                        const gx = isHome ? Math.min(p.tacticalX + 10, offsideX - 0.8) : Math.max(p.tacticalX - 10, offsideX + 0.8);
                        p.intent = { type: IntentType.SUPPORT, tx: clamp(gx, 4, PITCH_L - 4), ty: p.tacticalY, effort: 0.96, urgent: false };
                        continue;
                    }

                    // ST drop short (capped safely near halfway — never drops to CB!)
                    if (p.role === 'ST' && p.dropShortTimer > 0) {
                        const rawDX = isHome ? Math.max(p.tacticalX - 8, b.x + 10) : Math.min(p.tacticalX + 8, b.x - 10);
                        const dx = isHome ? Math.max(48, rawDX) : Math.min(PITCH_L - 48, rawDX);
                        p.intent = { type: IntentType.DROP_SHORT, tx: clamp(dx, 10, PITCH_L - 10), ty: lerp(p.tacticalY, b.y, 0.25), effort: 0.78, urgent: false };
                        continue;
                    }

                    // Trigger diagonal winger run when ST drops short (or timed ST/MF box run) — scaled by FM role!
                    const bp = isHome ? b.x : (PITCH_L - b.x);
                    if ((p.role === 'LW' || p.role === 'RW') && p.runBehindTimer <= 0 && p.runCooldown <= 0) {
                        const stDrop = Boolean(attST && attST.dropShortTimer > 0);
                        if ((stDrop || (bp > 40 && bp < 86)) && Math.random() < (stDrop ? 0.09 : 0.022) * p.roleMod.runBehind * (0.7 + p.pace / 140)) {
                            p.runBehindTimer = 4.2;
                            p.runCooldown = 6.5;
                        }
                    } else if (p.role === 'ST' && p.runBehindTimer <= 0 && p.runCooldown <= 0 && bp > 38 && bp < 86) {
                        if (Math.random() < 0.028 * p.roleMod.runBehind * (0.7 + p.pace / 140)) {
                            p.runBehindTimer = 4.0;
                            p.runCooldown = 7.0;
                        }
                    } else if ((p.role === 'AM' || (p.position === 'MF' && p.role !== 'DM')) && p.runBehindTimer <= 0 && p.runCooldown <= 0 && bp > 48 && bp < 86) {
                        if (Math.random() < 0.015 * p.roleMod.runBehind * (0.7 + p.pace / 140)) {
                            p.runBehindTimer = 3.8;
                            p.runCooldown = 8.5;
                        }
                    }

                    // SMART run-in-behind: abort if ball drops back, moves backward, or moves far away;
                    // check run near the offside line facing the ball instead of blindly sprinting!
                    if (p.runBehindTimer > 0) {
                        const ballFarBack = bp < 38;
                        const ballMovingBack = isHome ? (b.vx < -2.2) : (b.vx > 2.2);
                        const ballDistToRun = dist2(p.x, p.y, b.x, b.y);
                        if (ballFarBack || ballMovingBack || (ballDistToRun > 38 && bp < 64)) {
                            p.runBehindTimer = 0;
                        } else {
                            const rx = isHome ? Math.min(offsideX - 0.9, PITCH_L - 6) : Math.max(offsideX + 0.9, 6);
                            let ry = p.tacticalY;
                            if (p.role === 'LW') ry = lerp(p.tacticalY, PITCH_W * 0.40, 0.45);
                            else if (p.role === 'RW') ry = lerp(p.tacticalY, PITCH_W * 0.60, 0.45);
                            const distToOffside = isHome ? (rx - p.x) : (p.x - rx);
                            // Already on the last shoulder -> check run & wait for the pass!
                            const effort = distToOffside < 2.2 ? 0.25 : 0.94;
                            p.intent = { type: IntentType.RUN_BEHIND, tx: rx, ty: clamp(ry, 5, PITCH_W - 5), effort, urgent: false };
                            continue;
                        }
                    }

                    // Build-up CB split & DM show when GK/CB has the ball
                    if (b.owner && b.owner.teamId === p.teamId && (b.owner.position === 'GK' || b.owner.role === 'CB')) {
                        if (p.role === 'CB') {
                            const sy = p.slotY < PITCH_W * 0.5 ? 18 : PITCH_W - 18;
                            const sx = b.owner.position === 'GK' ? (isHome ? 18 : PITCH_L - 18) : (isHome ? clamp(b.owner.x + 2, 16, 42) : clamp(b.owner.x - 2, PITCH_L - 42, PITCH_L - 16));
                            p.intent = { type: IntentType.SUPPORT, tx: sx, ty: sy, effort: 0.78, urgent: false };
                            continue;
                        }
                        if (p.role === 'DM' || (p.position === 'MF' && p.slotIdx === 1)) {
                            const sx = isHome ? clamp(b.owner.x + 14, 24, 54) : clamp(b.owner.x - 14, PITCH_L - 54, PITCH_L - 24);
                            p.intent = { type: IntentType.SUPPORT, tx: sx, ty: PITCH_W * 0.5 + (b.owner.y < PITCH_W * 0.5 ? 6 : -6), effort: 0.78, urgent: false };
                            continue;
                        }
                    }

                    // Keep forwards naturally onside
                    let tx = p.tacticalX;
                    if (p.position === 'FW') tx = isHome ? Math.min(tx, offsideX - 1.0) : Math.max(tx, offsideX + 1.0);
                    p.intent = { type: IntentType.HOLD_SHAPE, tx: clamp(tx, 4, PITCH_L - 4), ty: p.tacticalY, effort: 0.74, urgent: false };
                } else {
                    // Defending
                    const ownGX = isHome ? 0 : PITCH_L;
                    if (p === presser1 || p === presser2) {
                        const dxG = ownGX - b.x, dyG = PITCH_W * 0.5 - b.y;
                        const len = Math.max(1, Math.hypot(dxG, dyG));
                        const jDist = p === presser1 ? 1.5 : (ballOnFlank ? 6.5 : 4.8);
                        p.intent = {
                            type: p === presser1 ? IntentType.PRESS_PRIMARY : IntentType.COVER_SHADOW,
                            tx: clamp(b.x + (dxG / len) * jDist, 3, PITCH_L - 3),
                            ty: clamp(b.y + (dyG / len) * jDist, 3, PITCH_W - 3),
                            effort: p === presser1 ? 0.98 : 0.84,
                            urgent: p === presser1
                        };
                        continue;
                    }

                    // Zone defenders track OTHER threatening runners while holding a FLAT, disciplined back line!
                    if (p.position === 'DF' || p.role === 'DM') {
                        let danger = null, bestD = 12.0;
                        for (const o of this.players) {
                            if (o.teamId === p.teamId || o.position === 'GK' || o === b.owner) continue;
                            if (b.owner && dist2(o.x, o.y, b.owner.x, b.owner.y) < 7.5) continue;
                            const threat = isHome ? (o.x < PITCH_L * 0.50) : (o.x > PITCH_L * 0.50);
                            const dS = dist2(o.x, o.y, p.tacticalX, p.tacticalY);
                            if (threat && dS < bestD) { bestD = dS; danger = o; }
                        }
                        if (danger) {
                            // Keep back-4 flat: only break line by >3.5m if runner is actively sprinting in behind!
                            let tx = danger.x - fwd * 2.0;
                            if (p.position === 'DF' && danger.runBehindTimer <= 0) {
                                tx = clamp(tx, p.tacticalX - 3.5, p.tacticalX + 3.5);
                            }
                            p.intent = { type: IntentType.TRACK_RUNNER, tx: clamp(tx, 3, PITCH_L - 3), ty: lerp(danger.y, p.tacticalY, 0.35), effort: 0.88, urgent: false };
                            continue;
                        }
                    }

                    // Keep defending CBs & FBs glued to the flat back line when ball is not right on them
                    let hx = p.tacticalX, hy = p.tacticalY;
                    // Anti-swarm guard: outside own box zone, non-pressers keep crisp spacing!
                    // Inside the box zone, defenders close down tightly instead of backing off.
                    if (presser1 && b.owner && !ballInOwnBoxZone) {
                        const dxB = hx - b.owner.x, dyB = hy - b.owner.y;
                        const dB = Math.hypot(dxB, dyB);
                        const minKeep = ballOnFlank ? 9.0 : 7.5;
                        if (dB < minKeep) {
                            const nx = dB > 0.1 ? dxB / dB : -fwd;
                            const ny = dB > 0.1 ? dyB / dB : (p.y < PITCH_W * 0.5 ? 1 : -1);
                            hx = p.position === 'DF' ? p.tacticalX : clamp(b.owner.x + nx * (minKeep + 0.8), 3, PITCH_L - 3);
                            hy = clamp(b.owner.y + ny * (minKeep + 0.8), 4, PITCH_W - 4);
                        }
                    }
                    const holdEffort = p.recoverySprint ? 1.05 : (p.position === 'DF' ? 0.84 : 0.72);
                    p.intent = { type: IntentType.HOLD_SHAPE, tx: hx, ty: hy, effort: holdEffort, urgent: Boolean(p.recoverySprint) };
                }
            }
        }

        // ---------------------------------------------------------------------
        // STAGE 3: Resolve Ball Actions (Utility AI)
        // ---------------------------------------------------------------------
        _stage3_resolveBallActions() {
            const p = this.ball.owner;
            if (!p || this.ball.state !== BallState.CONTROLLED) return;

            const isHome = p.teamId === 'home';
            const opp = isHome ? 'away' : 'home';
            const goalX = isHome ? PITCH_L : 0;
            const prof = TACTICS_V5[this.teamTactics[p.teamId]] || TACTICS_V5.balanced;
            const nearOpp = this._nearestOpp(p);
            const oppDist = nearOpp ? nearOpp.dist : 99;
            const tightPress = oppDist < 3.8;
            const dGoal = dist2(p.x, p.y, goalX, PITCH_W * 0.5);

            // Safe kickoff recycle pass
            if (p.kickoffPending) {
                if (p.touchTimer > 0) return;
                p.kickoffPending = false;
                const mfs = this.players.filter(q => q.teamId === p.teamId && q.position === 'MF');
                const t = mfs.length ? mfs[Math.floor(Math.random() * mfs.length)] : null;
                if (t) { this._executePass(p, t, 'short'); return; }
            }

            // GK distribution
            if (p.position === 'GK') {
                if (p.touchTimer > 0) return;
                const best = this._findBestPass(p, opp, prof, true);
                if (best) this._executePass(p, best.player, best.type);
                else {
                    const df = this.players.find(q => q.teamId === p.teamId && q.position === 'DF');
                    if (df) this._executePass(p, df, 'short');
                }
                return;
            }

            // Human rhythm: calm possession window unless tightly pressed
            if (p.touchTimer > 0 && !tightPress) return;
            if (p.carryCommitTimer > 0 && !tightPress && dGoal > 18) return;

            // Danger-zone CLEARANCE ('boot' action from footballSimulationEngine):
            // Inside own penalty box under tight press with no safe pass -> clear decisively upfield/wide!
            const ownBoxDist = isHome ? p.x : (PITCH_L - p.x);
            if (ownBoxDist < 17.5 && Math.abs(p.y - PITCH_W * 0.5) < 20 && tightPress && p.position !== 'FW') {
                const safeOut = this._findBestPass(p, opp, prof, false);
                if (!safeOut || safeOut.score < 30) {
                    this._executeClearance(p);
                    return;
                }
            }

            // Utility evaluation
            const shotEval = this._evalShot(p, opp, prof, oppDist, dGoal);
            const passEval = this._findBestPass(p, opp, prof, false);
            const carryEval = this._evalCarry(p, opp, prof, oppDist, dGoal);

            const iq = (p.eff('vision') + p.eff('composure')) * 0.5;
            const noise = clamp((100 - iq) * 0.18 + 2.5, 2.0, 9.0);
            const sScore = shotEval.score + (shotEval.score > -50 ? randNorm() * noise * 0.5 : 0);
            const pScore = passEval ? passEval.score + randNorm() * noise : -999;
            const cScore = carryEval.score + randNorm() * noise * 0.7;

            if (sScore >= Math.max(pScore, cScore) * 0.50 && shotEval.score > 0) {
                this._executeShot(p, opp, shotEval.xg);
                return;
            }
            if (passEval && pScore >= cScore) {
                this._executePass(p, passEval.player, passEval.type);
                return;
            }

            // Commit to carry/dribble (~0.7 - 0.95 seconds) so players keep the ball moving crisply
            p.carryTargetX = carryEval.tx;
            p.carryTargetY = carryEval.ty;
            p.carryCommitTimer = 0.45 + (p.eff('dribbling') / 100) * 0.50;
            p.intent = { type: IntentType.CARRY, tx: carryEval.tx, ty: carryEval.ty, effort: tightPress ? 0.96 : 0.84, urgent: false };
        }

        _evalShot(p, opp, prof, oppDist, dGoal) {
            const isHome = p.teamId === 'home';
            const goalX = isHome ? PITCH_L : 0;
            if (dGoal > 30) return { score: -999, xg: 0 };

            const a1 = Math.atan2(GOAL_Y_MIN - p.y, goalX - p.x);
            const a2 = Math.atan2(GOAL_Y_MAX - p.y, goalX - p.x);
            const openAngle = Math.abs(wrapAngle(a1 - a2));
            if (openAngle < 0.08 && dGoal > 10) return { score: -999, xg: 0 };

            let blockers = 0;
            for (const q of this.players) {
                if (q.teamId !== opp || q.position === 'GK') continue;
                const sp = segPointDist(p.x, p.y, goalX, PITCH_W * 0.5, q.x, q.y);
                if (sp.t > 0.06 && sp.t < 0.92 && sp.dist < 1.8) blockers++;
            }

            const centerAng = Math.atan2(PITCH_W * 0.5 - p.y, goalX - p.x);
            const footQ = p.footQuality(centerAng);
            const sh = p.eff('shooting');
            const xg = clamp(Math.exp(-dGoal / 13.0) * clamp(openAngle / 0.55, 0.12, 1.0) * clamp(0.68 + oppDist * 0.06, 0.68, 1.05) * (blockers === 0 ? 1.0 : (blockers === 1 ? 0.58 : 0.25)) * (0.78 + sh * 0.005) * 0.60, 0.01, 0.78);

            // Slight boost for crisp cutbacks, crosses, through balls & open edge-of-box shots
            let score = (xg * 235 * prof.shotBias + (sh - 56) * 0.62 - (1 - footQ) * 10 - blockers * 7.5) * p.roleMod.shoot;
            if (dGoal < 16) score += 46;
            else if (dGoal < 24 && blockers === 0) score += 30; // open edge-of-box look!
            else if (dGoal < 24) score += 20;
            if (p.position === 'DF' && dGoal > 18) score -= 24;
            if (hasTrait(p, ['파워슛', '예리한 감아차기', '빨랫줄 슈팅'])) score += 4;
            return { score, xg };
        }

        _findBestPass(p, opp, prof, isGK) {
            const isHome = p.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const goalX = isHome ? PITCH_L : 0;
            const pPass = p.eff('passing');
            const pVis = p.eff('vision');
            const offX = this._offsideLineX(p.teamId);
            const hasLong = hasTrait(p, ['긴 패스', '핑 패스']);

            let best = null;
            for (const tm of this.players) {
                if (tm.teamId !== p.teamId || tm === p) continue;
                const d = dist2(p.x, p.y, tm.x, tm.y);
                if (d < 4.5 || d > (isGK ? 60 : 50)) continue;
                if (tm.position === 'GK' && d > 28) continue;

                const offside = isHome ? (tm.x > offX + 1.0) : (tm.x < offX - 1.0);
                if (offside && Math.random() < clamp(pVis / 110, 0.4, 0.9)) continue;

                const cornerZ = Math.abs(p.x - goalX) < 22 && Math.abs(p.y - PITCH_W * 0.5) > 16;
                const tmBox = Math.abs(tm.x - goalX) < 18 && Math.abs(tm.y - PITCH_W * 0.5) < 19;
                const runningFwd = (tm.runBehindTimer > 0) || (tm.giveAndGoTimer > 0) || ((tm.vx * fwd) > 3.2 && (tm.x - p.x) * fwd > 5);
                let type = 'short';
                if (cornerZ && tmBox && d > 9) type = Math.abs(p.x - goalX) < Math.abs(tm.x - goalX) ? 'cutback' : 'cross';
                else if (d > 26) type = 'long';
                else if (runningFwd && tm.position !== 'DF' && (tm.x - p.x) * fwd > 4 && d < 35) type = 'through';

                // Check lane blockage along PREDICTED meeting spot
                const estT = clamp(d / 18.0, 0.25, 2.0);
                const px = clamp(tm.x + tm.vx * estT * (type === 'through' ? 0.9 : 0.6), 2, PITCH_L - 2);
                const py = clamp(tm.y + tm.vy * estT * (type === 'through' ? 0.9 : 0.6), 2, PITCH_W - 2);
                let laneRisk = 0;
                for (const q of this.players) {
                    if (q.teamId !== opp || q.position === 'GK') continue;
                    const sp = segPointDist(p.x, p.y, px, py, q.x, q.y);
                    if (sp.t > 0.08 && sp.t < 0.92 && sp.dist < 3.2) {
                        laneRisk += (3.2 - sp.dist) * (type === 'long' || type === 'cross' ? 3.5 : 15.0);
                    }
                }

                const tmNear = this._nearestOpp(tm);
                const tmSpace = tmNear ? tmNear.dist : 20;
                const carrierNear = this._nearestOpp(p);
                const carrierPressed = carrierNear && carrierNear.dist < 4.5;
                const progX = (tm.x - p.x) * fwd;
                const ang = Math.atan2(tm.y - p.y, tm.x - p.x);
                const faceCost = Math.abs(wrapAngle(ang - p.facing)) * (6.5 - pVis * 0.03);

                let score = 30 + clamp(progX, -10, 26) * (1.15 + prof.directness * 0.75);
                score += clamp(tmSpace, 0, 12) * 1.6 - laneRisk * (0.95 - pPass * 0.003) - faceCost * 0.45;
                if (tmBox && tmSpace > 2.5) score += 16; // reward finding open attackers in the box!
                if (carrierPressed && tmSpace > 4.5 && laneRisk < 6) score += 12;
                if (progX >= -8 && progX <= 4 && tmSpace > 5 && laneRisk < 8) score += (1 - prof.directness) * 5 + 1;

                if (type === 'short') {
                    score += (1 - prof.directness) * 10 + 8;
                    if (d >= 6 && d <= 22) score += 8;
                } else if (type === 'long') {
                    const isSwitch = this.ballFlankTime >= 4.0 && ((this.ballFlank === 'left' && tm.y > 42) || (this.ballFlank === 'right' && tm.y < 26)) && tmSpace > 7.5;
                    const wideOpen = tmSpace > 10.5 && laneRisk < 4;
                    if (!wideOpen && !isSwitch && prof.directness < 0.78 && !hasLong) continue;
                    score += (isSwitch ? 24 : 0) + (prof.directness < 0.78 && !isSwitch ? -18 : 0) + (hasLong ? 7 : 0);
                } else if (type === 'through') {
                    score += 38 + (pVis - 65) * 0.45 + (tm.pace - 70) * 0.28;
                } else if (type === 'cross' || type === 'cutback') {
                    score += 46 + (type === 'cutback' ? 18 : 10);
                }

                if (tm.giveAndGoTimer > 0) score += 12;
                if (tm.position === 'GK') score -= ((this._nearestOpp(p)?.dist || 99) < 5.5 ? 2 : 24);
                if (isGK && tm.position === 'DF' && tmSpace > 5) score += 20;

                if (!best || score > best.score) best = { player: tm, type, score };
            }
            return best;
        }

        _evalCarry(p, opp, prof, oppDist, dGoal) {
            const isHome = p.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const baseAng = isHome ? 0 : Math.PI;
            const offs = [-0.8, -0.4, 0, 0.4, 0.8];
            let bx = p.x + fwd * 8, by = p.y, bestSp = -999;

            for (const o of offs) {
                const ang = baseAng + o;
                const tx = clamp(p.x + Math.cos(ang) * 9, 4, PITCH_L - 4);
                const ty = clamp(p.y + Math.sin(ang) * 9, 4, PITCH_W - 4);
                let blk = 0;
                for (const q of this.players) {
                    if (q.teamId === p.teamId || q.position === 'GK') continue;
                    const qd = dist2(p.x, p.y, q.x, q.y);
                    if (qd > 9.5 || qd < 0.2) continue;
                    const dot = ((q.x - p.x) * Math.cos(ang) + (q.y - p.y) * Math.sin(ang)) / qd;
                    if (dot > 0.72) blk++;
                }
                const gain = (tx - p.x) * fwd;
                const sp = gain * 1.4 - blk * 11;
                if (sp > bestSp) { bestSp = sp; bx = tx; by = ty; }
            }

            let score = (26 + bestSp * 0.90 + (p.eff('dribbling') - 68) * 0.45 + (p.eff('pace') - 68) * 0.25 + (p.skillMoves - 3) * 2.5) * p.roleMod.carry;
            if (p.role === 'LW' || p.role === 'RW') score += 13;
            else if (p.role === 'AM' || p.role === 'ST') score += 7;
            else if (p.position === 'DF') score -= 8;
            if (oppDist > 7) score += 12;
            else if (oppDist < 3.0) score -= 24;
            else if (oppDist < 4.8) score -= 12;
            const nearDef = this.players.filter(q => q.teamId !== p.teamId && q.position !== 'GK' && dist2(p.x, p.y, q.x, q.y) < 6.5).length;
            if (nearDef >= 2) score -= 24 + (nearDef - 2) * 14;
            return { score, tx: bx, ty: by };
        }

        _executePass(from, to, type) {
            const isHome = from.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const pPass = from.eff('passing');
            const pVis = from.eff('vision');
            const d0 = dist2(from.x, from.y, to.x, to.y);

            // Exact kinematic pass speed matching grass rolling resistance (slightly firmer turf: 1.95 m/s^2)
            // v0 = sqrt(v_arrive^2 + 2 * a_grass * dist), with crisp arrival pace so NO weak crawling passes!
            const GRASS_DECEL = 1.95;
            const calcSpeed = (dist) => {
                if (type === 'long' || type === 'cross') {
                    return clamp(Math.sqrt(9.5 * 9.5 + 2 * 1.15 * dist) + (from.physical - 65) * 0.04, 14.0, 24.5);
                }
                if (type === 'through') {
                    // Weighted through ball arrives crisp into runner's stride (v_arrive ≈ 9.0 m/s)
                    return clamp(Math.sqrt(9.0 * 9.0 + 2 * GRASS_DECEL * dist), 12.0, 22.5);
                }
                if (type === 'cutback') {
                    return clamp(Math.sqrt(10.0 * 10.0 + 2 * GRASS_DECEL * dist), 12.0, 20.5);
                }
                // Ground pass: crisp & firm right to receiver's feet (v_arrive ≈ 10.2 m/s)
                const vArrive = 10.2 + (pPass - 65) * 0.05;
                return clamp(Math.sqrt(vArrive * vArrive + 2 * GRASS_DECEL * dist), 12.5, 23.5);
            };

            let tx = to.x, ty = to.y, speed = calcSpeed(d0);
            const leadSkill = clamp(0.60 + (pVis / 100) * 0.40, 0.60, 1.0);
            for (let it = 0; it < 2; it++) {
                const ed = dist2(from.x, from.y, tx, ty);
                speed = calcSpeed(ed);
                const tArr = clamp((ed / Math.max(6.0, speed)) * 1.18, 0.2, 2.5);
                const ls = (type === 'through' ? 1.05 : (type === 'cross' || type === 'cutback' ? 0.65 : 0.85)) * leadSkill;
                tx = to.x + to.vx * tArr * ls;
                ty = to.y + to.vy * tArr * ls;
                if (type === 'through') tx += fwd * clamp(1.2 + (pVis - 60) * 0.04, 1.0, 2.6);
            }
            if (type === 'cross') { tx = lerp(to.x, isHome ? 94 : 11, 0.35); ty = clamp(PITCH_W * 0.5 + (Math.random() - 0.5) * 9, 26, 42); }
            tx = clamp(tx, 2, PITCH_L - 2);
            ty = clamp(ty, 2, PITCH_W - 2);

            const nOpp = this._nearestOpp(from);
            const pressErr = nOpp && nOpp.dist < 3.5 ? (3.5 - nOpp.dist) * 0.012 : 0;
            const footQ = from.footQuality(Math.atan2(ty - from.y, tx - from.x));
            const passProf = TACTICS_V5[this.teamTactics[from.teamId]] || TACTICS_V5.balanced;
            const possPrecision = passProf.directness < 0.40 ? 0.82 : 1.0;
            const baseErr = clamp(0.045 - (pPass / 100) * 0.036, 0.006, 0.045) * possPrecision;
            const angErr = randNorm() * (baseErr + pressErr) * (1.4 - footQ * 0.4) * (type === 'long' || type === 'cross' ? 1.15 : (type === 'through' ? 0.62 : 0.45));
            const ang = Math.atan2(ty - from.y, tx - from.x) + angErr;
            const finalD = dist2(from.x, from.y, tx, ty);
            speed = calcSpeed(finalD);

            const vz = (type === 'long' || type === 'cross') ? clamp(4.2 + finalD * 0.10, 4.8, 9.2) : (type === 'through' ? 0.6 : 0.0);
            const offX = this._offsideLineX(from.teamId);
            const passFwd = isHome ? (to.x > from.x + 1.5) : (to.x < from.x - 1.5);
            const offRec = (passFwd && (isHome ? to.x > offX + 1.0 : to.x < offX - 1.0)) ? to : null;

            this.ball.kick(Math.cos(ang) * speed, Math.sin(ang) * speed, vz, from, {
                receiver: to, meetX: tx, meetY: ty, isThrough: type === 'through', isCross: type === 'cross', isCutback: type === 'cutback', offsideReceiver: offRec
            });
            from.facing = ang;
            from.kickCooldown = 0.6;
            from.carryCommitTimer = 0;

            if ((from.position === 'FW' || (from.position === 'MF' && from.role !== 'DM')) && passFwd && (isHome ? from.x > 48 : from.x < 57) && type !== 'long') {
                from.giveAndGoTimer = 3.5;
            }

            this.stats[from.teamId].passes++;
            if (type === 'through') this.eventsQueue.push({ type: 'throughpass', from: from.name, to: to.name, team: from.teamId });
            else if (type === 'cross' || type === 'cutback') this.eventsQueue.push({ type: 'cross', player: from.name, target: to.name, team: from.teamId });
            else if (d0 > 26) this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, team: from.teamId, desc: `${from.name} → ${to.name} 전환 패스` });
        }

        _executeClearance(p) {
            const isHome = p.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            // Clear diagonally toward the nearer touchline & upfield safely
            const sideDir = p.y < PITCH_W * 0.5 ? -1 : 1;
            const tx = clamp(p.x + fwd * (28 + Math.random() * 14), 5, PITCH_L - 5);
            const ty = clamp(p.y + sideDir * (12 + Math.random() * 10), 2, PITCH_W - 2);
            const ang = Math.atan2(ty - p.y, tx - p.x);
            const speed = clamp(21.0 + p.eff('physical') * 0.06, 21.0, 27.5);
            this.ball.kick(Math.cos(ang) * speed, Math.sin(ang) * speed, 7.5 + Math.random() * 2.5, p, {});
            p.facing = ang;
            p.kickCooldown = 0.7;
            p.carryCommitTimer = 0;
            this.eventsQueue.push({ type: 'tackle', player: p.name, team: p.teamId, desc: `${p.name}, 위험 지역에서 강하게 걷어냅니다!` });
        }

        _executeShot(shooter, opp, xg) {
            const isHome = shooter.teamId === 'home';
            const goalX = isHome ? PITCH_L : 0;
            const gk = this.players.find(q => q.teamId === opp && q.position === 'GK');
            const sh = shooter.eff('shooting'), ph = shooter.eff('physical'), comp = shooter.eff('composure');
            const dGoal = dist2(shooter.x, shooter.y, goalX, PITCH_W * 0.5);

            const aimLeft = (gk ? gk.y : PITCH_W * 0.5) >= PITCH_W * 0.5;
            const targetY = aimLeft ? GOAL_Y_MIN + 0.35 + Math.random() * 1.3 : GOAL_Y_MAX - 0.35 - Math.random() * 1.3;
            const centerAng = Math.atan2(targetY - shooter.y, goalX - shooter.x);

            const nOpp = this._nearestOpp(shooter);
            const pressErr = nOpp && nOpp.dist < 4.0 ? (4.0 - nOpp.dist) * 0.018 : 0;
            const footQ = shooter.footQuality(centerAng);
            const inBoxMult = dGoal < 16 ? 0.64 : (dGoal > 22 ? 1.15 : 0.92);
            // Pure shooting stat drives finishing more strongly than traits (no 80 OVR trait cheat!)
            const baseErr = clamp(0.132 - (sh * 0.00115 + comp * 0.00042), 0.015, 0.118);
            const shotAng = centerAng + randNorm() * (baseErr + pressErr) * (1.7 - footQ * 0.7) * inBoxMult * (hasTrait(shooter, ['예리한 감아차기', '파워슛']) ? 0.90 : 1.0);

            // Real shot speed: 23 - 32 m/s (trait gives a subtle +4% edge, not +8%!)
            const speed = clamp(22.5 + sh * 0.065 + ph * 0.04, 23.0, 32.5) * (hasTrait(shooter, ['파워슛', '빨랫줄 슈팅']) ? 1.04 : 1.0);
            const vx = Math.cos(shotAng) * speed, vy = Math.sin(shotAng) * speed;
            const vz = clamp(2.2 + (dGoal / 40) * 3.0 + Math.max(0, randNorm() * (2.6 - sh * 0.018)), 1.4, 7.2);

            const tGoal = Math.abs((goalX - shooter.x) / (Math.abs(vx) > 0.5 ? vx : 0.5));
            const predY = clamp(shooter.y + vy * tGoal, GOAL_Y_MIN - 2, GOAL_Y_MAX + 2);
            const assister = (this.ball.lastOwner && this.ball.lastOwner.teamId === shooter.teamId && this.ball.lastOwner !== shooter) ? this.ball.lastOwner.name : null;

            this.ball.kick(vx, vy, vz, shooter, { isShot: true, shooter, assister, xg });
            shooter.facing = shotAng;
            shooter.kickCooldown = 0.8;
            shooter.carryCommitTimer = 0;

            if (gk) {
                const gkRef = gk.gkReflexes || gk.rating;
                gk.gkReactTimer = clamp(0.28 - (gkRef - 60) * 0.004, 0.08, 0.30);
                gk.gkDiveTargetY = clamp(predY, GOAL_Y_MIN - 0.4, GOAL_Y_MAX + 0.4);
                gk.gkDiveTimer = tGoal + 0.5;
            }

            this.stats[shooter.teamId].shots++;
            this.stats[shooter.teamId].xg += xg;
            this.eventsQueue.push({ type: 'shoot', player: shooter.name, team: shooter.teamId, xg: Number(xg.toFixed(2)), desc: `${shooter.name}의 슛! (xG ${xg.toFixed(2)})` });
        }

        // ---------------------------------------------------------------------
        // STAGE 4: True Newtonian Motion (m/s, m/s^2, Gravity, Zero Teleport)
        // ---------------------------------------------------------------------
        _stage4_movePlayersAndBall(dt) {
            const b = this.ball;
            const contesting = b.state === BallState.LOOSE || (b.state === BallState.IN_FLIGHT && !b.isShot);

            // Compute steering acceleration per player
            const ax = new Array(this.players.length).fill(0);
            const ay = new Array(this.players.length).fill(0);

            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                const it = p.intent;
                const dx = it.tx - p.x, dy = it.ty - p.y;
                const d = Math.hypot(dx, dy);
                if (d > 0.25) {
                    const desiredAng = Math.atan2(dy, dx);
                    const diff = wrapAngle(desiredAng - p.facing);
                    const maxTurn = p.turnRate() * (it.urgent ? 1.5 : 1.0) * dt;
                    p.facing = wrapAngle(p.facing + clamp(diff, -maxTurn, maxTurn));

                    const turnPen = it.urgent ? (1 - Math.min(0.18, Math.abs(diff) / Math.PI * 0.22)) : (1 - Math.min(0.45, Math.abs(diff) / Math.PI * 0.55));
                    const brake = it.urgent ? 1.0 : (d < 2.2 ? d / 2.2 : 1.0);
                    const targetSpd = p.maxSpeed() * clamp(it.effort, 0.2, 1.15) * (p === b.owner ? 0.88 + (p.eff('dribbling') / 100) * 0.08 : 1.0) * turnPen * brake;
                    const tvx = (dx / d) * targetSpd, tvy = (dy / d) * targetSpd;
                    const accelRate = (4.8 + (p.eff('pace') / 100) * 3.0);
                    ax[i] += clamp((tvx - p.vx) / dt, -accelRate, accelRate);
                    ay[i] += clamp((tvy - p.vy) / dt, -accelRate, accelRate);
                } else {
                    const bAng = Math.atan2(b.y - p.y, b.x - p.x);
                    p.facing = wrapAngle(p.facing + clamp(wrapAngle(bAng - p.facing), -3.5 * dt, 3.5 * dt));
                    ax[i] -= p.vx * 4.0;
                    ay[i] -= p.vy * 4.0;
                }
            }

            // Soft separation (NEVER pushes opponents apart during 50/50 ball contests!)
            for (let i = 0; i < this.players.length; i++) {
                const a = this.players[i];
                for (let j = i + 1; j < this.players.length; j++) {
                    const bp = this.players[j];
                    const same = a.teamId === bp.teamId;
                    if (!same && contesting && (dist2(a.x, a.y, b.x, b.y) < 3.0 || dist2(bp.x, bp.y, b.x, b.y) < 3.0)) continue;
                    const minD = same ? 3.2 : 1.6;
                    const dx = bp.x - a.x, dy = bp.y - a.y;
                    const d = Math.hypot(dx, dy);
                    if (d < minD && d > 0.01) {
                        const nx = dx / d, ny = dy / d;
                        const force = ((minD - d) / minD) * (same ? 4.5 : 5.5);
                        ax[i] -= nx * force; ay[i] -= ny * force;
                        ax[j] += nx * force; ay[j] += ny * force;
                    }
                }
            }

            // Integrate player positions
            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                p.vx += ax[i] * dt;
                p.vy += ay[i] * dt;
                const spd = Math.hypot(p.vx, p.vy);
                const cap = p.maxSpeed() * 1.15;
                if (spd > cap) { p.vx = (p.vx / spd) * cap; p.vy = (p.vy / spd) * cap; }
                p.x = clamp(p.x + p.vx * dt, 0.8, PITCH_L - 0.8);
                p.y = clamp(p.y + p.vy * dt, 0.8, PITCH_W - 0.8);
            }

            // Ball physics
            if (b.state === BallState.CONTROLLED && b.owner) {
                b.x = clamp(b.owner.x + Math.cos(b.owner.facing) * 0.75, 0.4, PITCH_L - 0.4);
                b.y = clamp(b.owner.y + Math.sin(b.owner.facing) * 0.75, 0.4, PITCH_W - 0.4);
                b.vx = b.owner.vx; b.vy = b.owner.vy; b.z = 0;
            } else if (b.state === BallState.IN_FLIGHT || b.state === BallState.LOOSE) {
                b.flightAge += dt;
                // Save previous ball coordinates so swept-segment checks prevent pass tunneling!
                this._prevBallX = b.x;
                this._prevBallY = b.y;
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                if (b.z > 0 || b.vz > 0) {
                    const prevVz = b.vz;
                    b.vz -= GRAVITY * dt;
                    b.z += 0.5 * (prevVz + b.vz) * dt; // exact parabolic kinematics (no Euler apex inflation)
                    if (b.z <= 0) {
                        b.z = 0;
                        b.vz = Math.abs(b.vz) > 1.35 ? -b.vz * 0.42 : 0;
                    }
                }
                // Slightly firmer grass rolling friction: a = mu_r * g ≈ 1.95 m/s^2 (linear deceleration)
                // Airborne ball uses light air drag.
                const spdBefore = Math.hypot(b.vx, b.vy);
                if (b.z > 0.08) {
                    const airDrag = Math.pow(0.86, dt);
                    b.vx *= airDrag;
                    b.vy *= airDrag;
                } else if (spdBefore > 0.001) {
                    const newSpd = Math.max(0, spdBefore - 1.95 * dt);
                    const ratio = newSpd / spdBefore;
                    b.vx *= ratio;
                    b.vy *= ratio;
                }
                const spd = Math.hypot(b.vx, b.vy);
                if (b.z <= 0.05 && spd < 0.25) {
                    b.vx = 0; b.vy = 0;
                    if (b.state === BallState.IN_FLIGHT) { b.state = BallState.LOOSE; b.isShot = false; }
                } else if (b.state === BallState.IN_FLIGHT && b.z <= 0.1 && spd < 1.6) {
                    b.state = BallState.LOOSE;
                    b.isShot = false;
                }
            }
        }

        // ---------------------------------------------------------------------
        // STAGE 5: Detect Match Events
        // ---------------------------------------------------------------------
        _stage5_detectEvents() {
            const b = this.ball;
            const prevX = this._prevBallX !== undefined ? this._prevBallX : b.x;

            // 1. Goal line / crossbar / GK reach check
            if ((b.state === BallState.IN_FLIGHT || b.state === BallState.LOOSE) && ((prevX < PITCH_L && b.x >= PITCH_L) || (prevX > 0 && b.x <= 0))) {
                const scoringTeam = b.x >= PITCH_L ? 'home' : 'away';
                const inPosts = b.y >= GOAL_Y_MIN && b.y <= GOAL_Y_MAX && b.z <= GOAL_BAR_H;
                if (inPosts && b.isShot) {
                    const defTeam = scoringTeam === 'home' ? 'away' : 'home';
                    const gk = this.players.find(q => q.teamId === defTeam && q.position === 'GK');
                    if (gk && gk.gkReactTimer <= 0) {
                        const reach = 1.35 + ((gk.gkDiving || gk.rating) - 60) * 0.018 + ((gk.gkReflexes || gk.rating) - 60) * 0.015;
                        if (Math.abs(gk.y - b.y) <= reach) {
                            this._handleSave(gk, b);
                            return;
                        }
                    }
                    this._handleGoal(scoringTeam, b);
                    return;
                }
                if (b.isShot) this.eventsQueue.push({ type: 'miss', shooter: b.shotShooter ? b.shotShooter.name : '선수', team: b.shotShooter ? b.shotShooter.teamId : this.possessionTeam });
                const defTeam = b.x >= PITCH_L ? 'away' : 'home';
                const attTeam = b.x >= PITCH_L ? 'home' : 'away';
                if (b.lastOwner && b.lastOwner.teamId === defTeam) this._restartCorner(attTeam, b.x >= PITCH_L ? PITCH_L - 1.0 : 1.0, b.y < PITCH_W * 0.5 ? 1.0 : PITCH_W - 1.0);
                else this._restartGoalKick(defTeam);
                return;
            }

            // 2. Touchline throw-in
            if (b.y <= 0.1 || b.y >= PITCH_W - 0.1) {
                const opp = (b.lastOwner && b.lastOwner.teamId === 'home') ? 'away' : 'home';
                this._restartThrowIn(opp, clamp(b.x, 3, PITCH_L - 3), b.y < PITCH_W * 0.5 ? 1.5 : PITCH_W - 1.5);
                return;
            }

            // 3. Shot block by defender
            if (b.state === BallState.IN_FLIGHT && b.isShot && b.flightAge >= 0.15) {
                for (const p of this.players) {
                    if (p.position === 'GK' || p === b.lastOwner || p.teamId === (b.lastOwner ? b.lastOwner.teamId : null)) continue;
                    const reach = 1.05 + (p.eff('defending') / 100) * 0.35 + (hasTrait(p, ['가로막기']) ? 0.25 : 0);
                    if (dist2(p.x, p.y, b.x, b.y) <= reach && b.z <= 2.1) {
                        b.state = BallState.LOOSE; b.isShot = false;
                        b.vx = -b.vx * 0.22 + (Math.random() - 0.5) * 3.5;
                        b.vy = -b.vy * 0.22 + (Math.random() - 0.5) * 3.5;
                        b.vz = 1.5; b.lastOwner = p;
                        this.eventsQueue.push({ type: 'block', blocker: p.name, shooter: b.shotShooter ? b.shotShooter.name : '선수', team: p.teamId });
                        return;
                    }
                }
            }

            // 4. Reception / Interception / Loose-ball pickup (swept-segment test — ZERO tunneling!)
            if (b.state === BallState.IN_FLIGHT || b.state === BallState.LOOSE) {
                const prevBY = this._prevBallY !== undefined ? this._prevBallY : b.y;
                const cands = [];
                for (const p of this.players) {
                    if (p === b.lastOwner && b.flightAge < 0.45) continue;
                    if (b.isShot && p.position !== 'GK') continue;
                    // Physical-scaled jump reach (1.75m - 2.45m; GK 2.65m)
                    const airTrait = hasTrait(p, ['정교한 헤더', '공중의 성벽']) ? 0.28 : 0;
                    const maxZ = p.position === 'GK' ? 2.65 : clamp(1.55 + (p.eff('physical') / 100) * 0.62 + airTrait, 1.75, 2.45);
                    if (b.z > maxZ) continue;
                    const reach = p.position === 'GK' ? 1.95 : (b.state === BallState.LOOSE ? 1.65 : (p === b.intendedReceiver ? 2.10 : 0.52 + (p.eff('defending') / 100) * 0.22));
                    // Don't let a defender standing next to the kicker teleport-block a fresh pass on frame 1
                    if (p !== b.intendedReceiver && b.state === BallState.IN_FLIGHT && b.flightAge < 0.30) continue;
                    // Swept segment distance from previous ball position to current ball position!
                    const seg = segPointDist(prevX, prevBY, b.x, b.y, p.x, p.y);
                    if (seg.dist <= reach) cands.push({ p, d: seg.dist, t: seg.t });
                }
                if (cands.length > 0) {
                    // Pick the player earliest along the ball path (then closest distance), so the ball never snaps backward!
                    cands.sort((a, c) => (a.t - c.t) || ((a.d - a.p.eff('physical') * 0.005) - (c.d - c.p.eff('physical') * 0.005)));
                    const w = cands[0].p;
                    b.x = clamp(w.x + Math.cos(w.facing) * 0.6, 0.4, PITCH_L - 0.4);
                    b.y = clamp(w.y + Math.sin(w.facing) * 0.6, 0.4, PITCH_W - 0.4);
                    if (b.offsideReceiver && w === b.offsideReceiver) {
                        const defT = w.teamId === 'home' ? 'away' : 'home';
                        const taker = this.players.find(q => q.teamId === defT && q.position === 'DF') || this.players.find(q => q.teamId === defT);
                        this.eventsQueue.push({ type: 'foul', player: w.name, team: w.teamId, desc: `🚩 오프사이드! ${w.name}` });
                        if (taker) { b.attach(taker); taker.touchTimer = 0.8; this.possessionTeam = defT; }
                        return;
                    }
                    const ok = b.lastOwner && w.teamId === b.lastOwner.teamId;
                    if (ok) this.stats[w.teamId].passOk++;
                    else if (b.lastOwner) { this.stats[w.teamId].interceptions++; this.eventsQueue.push({ type: 'tackle', player: w.name, team: w.teamId, desc: `${w.name}, 패스 차단!` }); }

                    const wasThrough = b.isThrough;
                    const wasCross = b.isCross;
                    const wasCutback = b.isCutback;
                    const ballZAtTouch = b.z;
                    const fwdSpd = w.teamId === 'home' ? w.vx : -w.vx;
                    const inStride = wasThrough || (ok && fwdSpd > 3.5);
                    b.attach(w);
                    this.possessionTeam = w.teamId;

                    // Instant one-touch header / volley / side-foot finish on crosses & cutbacks!
                    if (ok && (wasCross || wasCutback) && w.position !== 'GK') {
                        const gX = w.teamId === 'home' ? PITCH_L : 0;
                        const dG = dist2(w.x, w.y, gX, PITCH_W * 0.5);
                        if (dG < 19.5 && Math.random() < (wasCutback ? 0.78 : 0.65)) {
                            const finishName = wasCross ? (ballZAtTouch > 0.7 ? '다이렉트 헤더' : '논스톱 발리') : '컷백 논스톱';
                            const oppT = w.teamId === 'home' ? 'away' : 'home';
                            const evShot = this._evalShot(w, oppT, TACTICS_V5[this.teamTactics[w.teamId]] || TACTICS_V5.balanced, 5.0, dG);
                            this._executeShot(w, oppT, Math.max(0.14, evShot.xg));
                            this.eventsQueue.push({ type: 'shoot', player: w.name, team: w.teamId, desc: `${w.name}, ${finishName} 슈팅!!` });
                            return;
                        }
                    }

                    if (inStride) {
                        w.touchTimer = 0.18;
                        w.carryCommitTimer = 0.55;
                        w.carryTargetX = clamp(w.x + (w.teamId === 'home' ? 12 : -12), 4, PITCH_L - 4);
                        w.carryTargetY = clamp(w.y + w.vy * 0.8, 4, PITCH_W - 4);
                    } else {
                        const nOpp = this._nearestOpp(w);
                        const pressed = nOpp && nOpp.dist < 4.0;
                        const prof = TACTICS_V5[this.teamTactics[w.teamId]] || TACTICS_V5.balanced;
                        w.touchTimer = pressed ? 0.22 : clamp(0.72 - (prof.tempo - 0.7) * 0.45 - (w.eff('dribbling') / 100) * 0.22, 0.28, 0.82);
                        w.carryCommitTimer = 0;
                    }
                    this.possessionTeam = w.teamId;
                    return;
                }
            }

            // 5. Standing tackles & fouls
            if (b.state === BallState.CONTROLLED && b.owner && b.owner.kickCooldown <= 0) {
                const car = b.owner;
                for (const def of this.players) {
                    if (def.teamId === car.teamId || def.position === 'GK' || def.tackleCooldown > 0) continue;
                    const range = 1.55 + (def.eff('defending') / 100) * 0.45;
                    if (dist2(def.x, def.y, car.x, car.y) > range) continue;
                    const defPow = def.eff('defending') * 0.58 + def.eff('physical') * 0.28 + def.eff('pace') * 0.14;
                    const attPow = car.eff('dribbling') * 0.50 + car.eff('physical') * 0.26 + car.eff('pace') * 0.24;
                    const winP = clamp(0.46 + (defPow - attPow) * 0.013, 0.20, 0.82);
                    def.tackleCooldown = 1.4;
                    if (Math.random() < winP) {
                        this.stats[def.teamId].tackles++;
                        if ((car.y < 10 || car.y > PITCH_W - 10) && Math.random() < 0.40) {
                            this.eventsQueue.push({ type: 'tackle', player: def.name, team: def.teamId, desc: `${def.name}, 터치라인 밖으로 걷어냅니다!` });
                            this._restartThrowIn(car.teamId, clamp(car.x, 4, PITCH_L - 4), car.y < PITCH_W * 0.5 ? 1.5 : PITCH_W - 1.5);
                            return;
                        }
                        b.attach(def); def.touchTimer = 0.45; def.kickCooldown = 0.4; car.tackleCooldown = 2.0;
                        this.possessionTeam = def.teamId;
                        this.eventsQueue.push({ type: 'tackle', player: def.name, team: def.teamId, desc: `${def.name}, 깔끔한 태클!` });
                        return;
                    } else if (Math.random() < clamp(0.24 + (76 - def.eff('defending')) * 0.003, 0.14, 0.42)) {
                        const inBox = (def.teamId === 'home' ? car.x < 16.5 : car.x > PITCH_L - 16.5) && Math.abs(car.y - PITCH_W * 0.5) < 18;
                        this.eventsQueue.push({ type: 'foul', fouler: def.name, fouled: car.name, team: def.teamId });
                        if (Math.random() < 0.20) this.eventsQueue.push({ type: 'yellowcard', player: def.name, team: def.teamId });
                        if (inBox) {
                            const pkTaker = this._pickPenaltyTaker(car.teamId) || car;
                            this.ball.x = def.teamId === 'home' ? 11.0 : PITCH_L - 11.0;
                            this.ball.y = PITCH_W * 0.5;
                            this.ball.attach(pkTaker);
                            this.eventsQueue.push({ type: 'freekick', team: car.teamId, player: pkTaker.name, desc: `⚠️ 페널티킥 선언! (${pkTaker.name})` });
                            this._executeShot(pkTaker, def.teamId, 0.76);
                            return;
                        }
                        this.eventsQueue.push({ type: 'freekick', team: car.teamId, player: car.name });
                        b.attach(car); car.touchTimer = 0.9; def.tackleCooldown = 2.5;
                        return;
                    } else if (Math.random() < 0.24) {
                        this.eventsQueue.push({ type: 'dribble', player: car.name, defender: def.name, team: car.teamId, desc: `${car.name}, 드리블로 ${def.name}을(를) 제칩니다!` });
                    }
                }
            }
        }

        _handleSave(gk, b) {
            if (b.shotShooter) this.stats[b.shotShooter.teamId].onTarget++;
            this.eventsQueue.push({ type: 'save', gk: gk.name, shooter: b.shotShooter ? b.shotShooter.name : '선수', team: gk.teamId });
            const catchP = clamp(0.34 + ((gk.gkHandling || gk.rating) - 60) * 0.011, 0.25, 0.75);
            if (Math.random() < catchP) {
                b.attach(gk); gk.touchTimer = 1.1; this.possessionTeam = gk.teamId;
            } else {
                const dir = gk.teamId === 'home' ? 1 : -1;
                b.state = BallState.LOOSE; b.isShot = false; b.x = gk.x + dir * 1.2; b.y = gk.y; b.z = 0.5;
                b.vx = dir * (4.0 + Math.random() * 3.0); b.vy = (Math.random() - 0.5) * 6.0; b.vz = 1.6; b.lastOwner = gk;
            }
        }

        _handleGoal(team, b) {
            if (team === 'home') this.homeScore++; else this.awayScore++;
            this.stats[team].goals++; this.stats[team].onTarget++;
            this.lastScorerTeam = team; this.lastScorerName = b.shotShooter ? b.shotShooter.name : '선수';
            this.celebrationTimer = 10; b.state = BallState.DEAD; b.isShot = false; b.vx = 0; b.vy = 0; b.vz = 0;
            this.eventsQueue.push({ type: 'goal', scorer: this.lastScorerName, assister: b.shotAssister || null, team, xg: Number((b.shotXG || 0).toFixed(2)) });
        }

        _restartGoalKick(tid) {
            const gk = this.players.find(q => q.teamId === tid && q.position === 'GK');
            if (!gk) return;
            this.ball.x = clamp(gk.x + (tid === 'home' ? 0.6 : -0.6), 0.4, PITCH_L - 0.4);
            this.ball.y = gk.y;
            this.ball.attach(gk); gk.touchTimer = 0.9; this.possessionTeam = tid;
            this.eventsQueue.push({ type: 'goalkick', team: tid, player: gk.name, desc: `골킥 (${gk.name})` });
        }
        _restartThrowIn(tid, x, y) {
            const t = this.players.filter(q => q.teamId === tid && q.position !== 'GK').sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y))[0];
            if (!t) return;
            t.x = x; t.y = y; t.vx = 0; t.vy = 0;
            this.ball.x = x; this.ball.y = y; this.ball.attach(t); t.touchTimer = 0.6; this.possessionTeam = tid;
            this.eventsQueue.push({ type: 'throwin', team: tid, player: t.name, desc: `스로인 (${t.name})` });
        }
        _pickPenaltyTaker(tid) {
            const list = this.players.filter(q => q.teamId === tid && q.position !== 'GK');
            list.sort((a, b) => (b.eff('shooting') * 0.65 + b.eff('composure') * 0.35) - (a.eff('shooting') * 0.65 + a.eff('composure') * 0.35));
            return list[0] || null;
        }
        _pickCornerTaker(tid) {
            const list = this.players.filter(q => q.teamId === tid && q.position !== 'GK');
            list.sort((a, b) => (b.eff('passing') + (hasTrait(b, ['데드볼 스페셜리스트']) ? 14 : 0)) - (a.eff('passing') + (hasTrait(a, ['데드볼 스페셜리스트']) ? 14 : 0)));
            return list[0] || null;
        }
        _restartCorner(tid, x, y) {
            const t = this._pickCornerTaker(tid);
            if (!t) return;
            t.x = x; t.y = y; t.vx = 0; t.vy = 0;
            this.ball.x = x; this.ball.y = y; this.ball.attach(t); t.touchTimer = 0.6; this.possessionTeam = tid;
            this.eventsQueue.push({ type: 'corner', team: tid, player: t.name, desc: `코너킥 (${t.name})` });
        }

        _offsideLineX(attTeam) {
            const opp = attTeam === 'home' ? 'away' : 'home';
            const isHome = attTeam === 'home';
            const xs = this.players.filter(p => p.teamId === opp).map(p => p.x).sort((a, b) => isHome ? b - a : a - b);
            const second = xs.length >= 2 ? xs[1] : (isHome ? PITCH_L - 5 : 5);
            return isHome ? Math.max(second, this.ball.x) : Math.min(second, this.ball.x);
        }

        _nearestOpp(p) {
            let best = null, bd = 999;
            for (const q of this.players) {
                if (q.teamId === p.teamId || q.position === 'GK') continue;
                const d = dist2(p.x, p.y, q.x, q.y);
                if (d < bd) { bd = d; best = q; }
            }
            return best ? { player: best, dist: bd } : null;
        }

        _consumeStamina() {
            for (const p of this.players) {
                const prof = TACTICS_V5[this.teamTactics[p.teamId]] || TACTICS_V5.balanced;
                const base = p.position === 'GK' ? 0.08 : (p.position === 'MF' ? 0.44 : (p.position === 'FW' ? 0.38 : 0.30));
                const physR = 1.18 - (p.physical / 100) * 0.38;
                p.stamina = clamp(p.stamina - base * (0.72 + prof.press * 0.42 + prof.tempo * 0.24) * physR * (hasTrait(p, ['두 번째 활력']) ? 0.8 : 1.0), 5, 100);
            }
        }

        _stepCelebration(dt) {
            const tx = this.lastScorerTeam === 'home' ? PITCH_L - 16 : 16, ty = PITCH_W * 0.5;
            for (const p of this.players) {
                if (p.teamId === this.lastScorerTeam && p.position !== 'GK') {
                    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
                    if (d > 2) { p.x += (dx / d) * 4.5 * dt; p.y += (dy / d) * 4.5 * dt; }
                }
            }
        }

        // Convert 105x68m -> 0..100 compatible snapshot!
        getSnapshot() {
            const tot = Math.max(1, this.stats.home.possSlices + this.stats.away.possSlices);
            return {
                ball: { x: (this.ball.x / PITCH_L) * 100, y: (this.ball.y / PITCH_W) * 100, z: this.ball.z, state: this.ball.state },
                players: this.players.map(p => ({
                    id: p.id, name: p.name, x: (p.x / PITCH_L) * 100, y: (p.y / PITCH_W) * 100,
                    teamId: p.teamId, hasBall: this.ball.owner === p, stamina: p.stamina,
                    position: p.position, role: p.role, facing: p.facing
                })),
                events: this.eventsQueue.slice(),
                isCelebration: this.celebrationTimer > 0,
                isSuspense: false,
                phase: this.ball.isShot ? 'shot' : 'open_play',
                possessionTeam: this.possessionTeam,
                stats: {
                    home: Object.assign({}, this.stats.home, { possPct: Math.round((this.stats.home.possSlices / tot) * 100) }),
                    away: Object.assign({}, this.stats.away, { possPct: Math.round((this.stats.away.possSlices / tot) * 100) })
                }
            };
        }

        recalculateStaminaOnSub(playerOut) {
            if (!playerOut) return;
            const p = this.players.find(q => q.name === playerOut.name || (q.position === playerOut.position && q.stamina < 95));
            if (p) p.stamina = 100;
        }
        getTeamTactic(teamId) {
            return (this.teamTactics && this.teamTactics[teamId]) || 'balanced';
        }
        _bestRoleForTactic(tactic, position, idx, lineLen, detailPos) {
            const dp = (detailPos || position || '').toUpperCase();
            if (position === 'GK') return 'GK';
            if (['CB', 'SW'].includes(dp)) return tactic === 'tikitaka' || tactic === 'possession' ? 'BPD' : 'CD';
            if (['LB', 'RB', 'LWB', 'RWB'].includes(dp)) return tactic === 'tikitaka' ? 'IWB' : 'WB';
            if (['CDM', 'DM'].includes(dp)) return tactic === 'tikitaka' || tactic === 'possession' ? 'DLP' : 'BWM';
            if (['LW', 'RW', 'LM', 'RM'].includes(dp)) return tactic === 'wingPlay' ? 'W' : 'IF';
            if (['ST', 'CF'].includes(dp)) return tactic === 'tikitaka' ? 'F9' : 'AF';
            return tactic === 'gegenpress' ? 'BBM' : 'MEZ';
        }
        halfTimeReset() {
            this.celebrationTimer = 0;
            this.resetPositions(this.lastScorerTeam === 'home' ? 'home' : 'away');
            for (const p of this.players) {
                p.stamina = clamp(p.stamina + 8, 0, 100);
            }
        }
        skipCelebration() {
            if (this.celebrationTimer > 0) {
                this.celebrationTimer = 0;
                this.resetPositions(this.lastScorerTeam === 'home' ? 'away' : 'home');
            }
        }
        setUserLiveDirectives(teamId, directives) {
            if (!this.liveDirectives) this.liveDirectives = { home: {}, away: {} };
            this.liveDirectives[teamId] = Object.assign({}, directives || {});
        }
        applyLiveTacticChange(teamId, presetKey, newSettings, directives) {
            if (presetKey && TACTICS_V5[presetKey]) this.teamTactics[teamId] = presetKey;
            if (directives) this.setUserLiveDirectives(teamId, directives);
        }
        applyTacticBoost() { /* handled organically by V5 tactic profiles */ }
        getHalftimeTalkOptions(teamId, matchData) {
            const isHome = teamId === 'home';
            const myScore = matchData ? (isHome ? matchData.homeScore : matchData.awayScore) : 0;
            const oppScore = matchData ? (isHome ? matchData.awayScore : matchData.homeScore) : 0;
            const diff = myScore - oppScore;
            const situationLabel = diff > 0 ? '리드 중' : (diff < 0 ? '추격 필요' : '동점 상황');
            return [
                { id: 'positive', tone: '긍정적', situationLabel, speech: '서로를 믿고 자신 있게 플레이하자.', effectSummary: '후반 체력 소폭 회복(+6), 팀 사기 +1', moraleDelta: 1 },
                { id: 'neutral', tone: '중립', situationLabel, speech: '전술 원칙과 패스 간격을 유지하며 집중하자.', effectSummary: '후반 체력 회복(+3), 집중력 유지', moraleDelta: 0 },
                { id: 'negative', tone: '부정적', situationLabel, speech: '지금보다 훨씬 강하게 압박하고 투지를 보여줘.', effectSummary: '후반 체력 회복(+3), 투지 강화, 팀 사기 -1', moraleDelta: -1 }
            ];
        }
        applyHalftimeTalk(teamId, talkType) {
            const recover = talkType === 'positive' || talkType === 'encourage' ? 6 : 3;
            const moraleDelta = talkType === 'positive' ? 1 : (talkType === 'negative' ? -1 : 0);
            for (const p of this.players) {
                if (p.teamId === teamId) p.stamina = clamp(p.stamina + recover, 0, 100);
            }
            return { ok: true, moraleDelta, message: '하프타임 팀토크가 반영되었습니다.' };
        }
        startExitAnimation() { this.exitAnimActive = true; this.exitAnimTicks = 0; this.exitAnimDone = false; }
        updatePostMatch() { if (++this.exitAnimTicks >= 60) this.exitAnimDone = true; return this.getSnapshot(); }
        isExitAnimationDone() { return this.exitAnimDone; }
    }

    global.MatchEngineV5 = MatchEngineV5;
    if (typeof module !== 'undefined' && module.exports) module.exports = { MatchEngineV5, BallState, IntentType };
})(typeof window !== 'undefined' ? window : globalThis);
