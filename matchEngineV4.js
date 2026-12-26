// matchEngineV4.js
// =============================================================================
// EasyFMM Match Engine V4 — Physics + Utility AI + Real Player Stats
// -----------------------------------------------------------------------------
// Design Goals:
//   1. ZERO teleportation: all player & ball motion uses acceleration,
//      turning inertia, velocity, drag, gravity, and soft steering forces.
//   2. Real player stats drive every mechanic (pace, shooting, passing,
//      dribbling, defending, physical, preferredFoot, weakFoot, skillMoves,
//      traits, stamina, and GK diving/handling/reflexes/positioning).
//   3. Human rhythm: first-touch / scan window, intent commitment timers,
//      facing-angle vision, and utility scoring instead of rigid if-trees.
//   4. Physics-based shooting & goalkeeping: NO pre-rolled isGoal lottery
//      and NO artificial score-gap dampening.
//
// Compatible with match_tester.html & visibleMatch.js contract:
//   new MatchEngineV4(homeSquad, awaySquad, homeTactic, awayTactic)
//   .setMatchContext(ctx)
//   .update(minute, isNewMinute) -> snapshot
//   .getSnapshot()
//   .recalculateStaminaOnSub(playerOut)
//   .startExitAnimation(winner), .updatePostMatch(), .isExitAnimationDone()
// =============================================================================

(function (global) {
    'use strict';

    const V4BallState = {
        LOOSE: 0,
        CONTROLLED: 1,
        IN_FLIGHT: 2,
        DEAD: 3
    };

    const GOAL_HALF_WIDTH = 6.8; // Goal mouth: y in [43.2, 56.8]
    const GOAL_Y_MIN = 50 - GOAL_HALF_WIDTH;
    const GOAL_Y_MAX = 50 + GOAL_HALF_WIDTH;
    const GOAL_CROSSBAR_Z = 2.6;

    // -------------------------------------------------------------------------
    // Math & Geometry Utilities
    // -------------------------------------------------------------------------
    function clamp(v, lo, hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function hypot2(dx, dy) {
        return Math.sqrt(dx * dx + dy * dy);
    }

    function wrapAngle(a) {
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return a;
    }

    function randNormal() {
        // Approximate Gaussian mean 0, std ~1
        return ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 3.464;
    }

    function segmentPointDist(ax, ay, bx, by, px, py) {
        const vx = bx - ax;
        const vy = by - ay;
        const lenSq = vx * vx + vy * vy;
        if (lenSq < 1e-6) return { dist: hypot2(px - ax, py - ay), t: 0, qx: ax, qy: ay };
        const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
        const qx = ax + vx * t;
        const qy = ay + vy * t;
        return { dist: hypot2(px - qx, py - qy), t, qx, qy };
    }

    function hasTrait(player, keywords) {
        if (!player.traits || !player.traits.length) return false;
        for (let i = 0; i < player.traits.length; i++) {
            const tr = player.traits[i];
            for (let j = 0; j < keywords.length; j++) {
                if (tr.indexOf(keywords[j]) !== -1) return true;
            }
        }
        return false;
    }

    // -------------------------------------------------------------------------
    // Tactic Profiles (Clean Continuous Parameters)
    // -------------------------------------------------------------------------
    const V4_TACTICS = {
        tikitaka:         { defLine: 0.62, press: 0.80, width: 0.72, tempo: 0.82, directness: 0.25, counterPress: 0.90, risk: 0.62, shotBias: 0.78 },
        verticalTikitaka: { defLine: 0.60, press: 0.78, width: 0.74, tempo: 0.95, directness: 0.45, counterPress: 0.85, risk: 0.68, shotBias: 0.85 },
        possession:       { defLine: 0.52, press: 0.62, width: 0.82, tempo: 0.68, directness: 0.30, counterPress: 0.60, risk: 0.52, shotBias: 0.76 },
        gegenpress:       { defLine: 0.68, press: 0.96, width: 0.84, tempo: 1.00, directness: 0.58, counterPress: 0.98, risk: 0.78, shotBias: 0.92 },
        totalFootball:    { defLine: 0.66, press: 0.88, width: 0.90, tempo: 0.96, directness: 0.52, counterPress: 0.88, risk: 0.76, shotBias: 0.90 },
        wingPlay:         { defLine: 0.50, press: 0.58, width: 0.98, tempo: 0.88, directness: 0.62, counterPress: 0.45, risk: 0.62, shotBias: 0.86 },
        counter:          { defLine: 0.38, press: 0.45, width: 0.88, tempo: 0.98, directness: 0.82, counterPress: 0.30, risk: 0.66, shotBias: 0.92 },
        directCounter:    { defLine: 0.40, press: 0.48, width: 0.86, tempo: 0.98, directness: 0.84, counterPress: 0.32, risk: 0.66, shotBias: 0.92 },
        twoLine:          { defLine: 0.36, press: 0.40, width: 0.78, tempo: 0.78, directness: 0.74, counterPress: 0.25, risk: 0.48, shotBias: 0.80 },
        lowBlockCounter:  { defLine: 0.28, press: 0.32, width: 0.74, tempo: 0.92, directness: 0.88, counterPress: 0.20, risk: 0.45, shotBias: 0.84 },
        parkBus:          { defLine: 0.24, press: 0.26, width: 0.68, tempo: 0.68, directness: 0.86, counterPress: 0.15, risk: 0.32, shotBias: 0.72 },
        catenaccio:       { defLine: 0.28, press: 0.35, width: 0.70, tempo: 0.72, directness: 0.76, counterPress: 0.22, risk: 0.38, shotBias: 0.74 },
        longBall:         { defLine: 0.34, press: 0.42, width: 0.86, tempo: 0.88, directness: 0.95, counterPress: 0.28, risk: 0.56, shotBias: 0.84 },
        routeOne:         { defLine: 0.32, press: 0.40, width: 0.84, tempo: 0.92, directness: 0.96, counterPress: 0.24, risk: 0.54, shotBias: 0.86 },
        lavolpiana:       { defLine: 0.56, press: 0.68, width: 0.86, tempo: 0.78, directness: 0.42, counterPress: 0.70, risk: 0.58, shotBias: 0.80 },
        balanced:         { defLine: 0.48, press: 0.56, width: 0.80, tempo: 0.82, directness: 0.52, counterPress: 0.50, risk: 0.56, shotBias: 0.84 }
    };

    function getTacticProfileV4(name) {
        return V4_TACTICS[name] || V4_TACTICS.balanced;
    }

    // -------------------------------------------------------------------------
    // Ball (Pure Newtonian Projectile + Grass Friction + Bounce)
    // -------------------------------------------------------------------------
    class V4Ball {
        constructor() {
            this.x = 50;
            this.y = 50;
            this.z = 0;
            this.vx = 0;
            this.vy = 0;
            this.vz = 0;
            this.state = V4BallState.DEAD;
            this.owner = null;
            this.lastOwner = null;
            this.intendedReceiver = null;
            this.isShot = false;
            this.shotShooter = null;
            this.shotAssister = null;
            this.shotXG = 0;
            this.shotTargetY = 50;
            this.isCross = false;
            this.isCutback = false;
            this.prevOwnerBeforeLast = null;
            this.ageInFlight = 0;
        }

        kick(vx, vy, vz, kicker, opts) {
            this.prevOwnerBeforeLast = this.lastOwner;
            this.lastOwner = kicker;
            this.owner = null;
            this.vx = vx;
            this.vy = vy;
            this.vz = vz;
            this.z = Math.max(this.z, 0.05);
            this.state = V4BallState.IN_FLIGHT;
            this.ageInFlight = 0;
            this.intendedReceiver = (opts && opts.receiver) || null;
            this.isShot = Boolean(opts && opts.isShot);
            this.shotShooter = (opts && opts.shooter) || null;
            this.shotAssister = (opts && opts.assister) || null;
            this.shotXG = (opts && opts.xg) || 0;
            this.shotTargetY = (opts && opts.targetY !== undefined) ? opts.targetY : 50;
            this.isCross = Boolean(opts && opts.isCross);
            this.isCutback = Boolean(opts && opts.isCutback);
            this.isThrough = Boolean(opts && opts.isThrough);
            this.meetX = (opts && opts.meetX !== undefined) ? opts.meetX : null;
            this.meetY = (opts && opts.meetY !== undefined) ? opts.meetY : null;
        }

        attach(player) {
            this.owner = player;
            this.state = V4BallState.CONTROLLED;
            this.isShot = false;
            this.shotShooter = null;
            this.intendedReceiver = null;
            this.isCross = false;
            this.isCutback = false;
            this.isThrough = false;
            this.meetX = null;
            this.meetY = null;
            this.ageInFlight = 0;
            this.z = 0;
            this.vz = 0;
        }
    }

    // -------------------------------------------------------------------------
    // Player (Real Attributes + Physics + Human Decision State)
    // -------------------------------------------------------------------------
    class V4Player {
        constructor(data, teamId, slotIdx, lineLen) {
            this.raw = data;
            this.id = data.name;
            this.name = data.name;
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

            // Core 6 attributes mapped cleanly from teamsData.js
            const a = (data.attributes && typeof data.attributes === 'object') ? data.attributes : null;
            if (a) {
                this.pace = Number(a.pace) || this.rating;
                this.shooting = Number(a.shooting) || this.rating;
                this.passing = Number(a.passing) || this.rating;
                this.dribbling = Number(a.dribbling) || this.rating;
                this.defending = Number(a.defending) || this.rating;
                this.physical = Number(a.physical) || this.rating;
                // FC data format: for GK, pace/shooting/dribbling/physical = diving/handling/reflexes/positioning
                if (this.position === 'GK') {
                    this.gkDiving = Number(a.pace) || this.rating;
                    this.gkHandling = Number(a.shooting) || this.rating;
                    this.gkReflexes = Number(a.dribbling) || this.rating;
                    this.gkPositioning = Number(a.physical) || this.rating;
                    this.gkRating = (this.gkDiving + this.gkHandling + this.gkReflexes + this.gkPositioning) / 4;
                }
            } else {
                const r = this.rating;
                this.pace = this.position === 'FW' ? r + 3 : r;
                this.shooting = this.position === 'FW' ? r + 4 : (this.position === 'MF' ? r - 4 : r - 20);
                this.passing = this.position === 'MF' ? r + 4 : r - 3;
                this.dribbling = this.position === 'FW' ? r + 2 : r - 2;
                this.defending = this.position === 'DF' ? r + 4 : (this.position === 'MF' ? r - 5 : r - 28);
                this.physical = r;
                if (this.position === 'GK') {
                    this.gkDiving = r;
                    this.gkHandling = r;
                    this.gkReflexes = r;
                    this.gkPositioning = r;
                    this.gkRating = r;
                }
            }

            // Decision IQ / Composure derived from rating + passing + defending
            this.vision = this.position === 'MF'
                ? this.passing * 0.65 + this.rating * 0.35
                : this.passing * 0.45 + this.rating * 0.55;
            this.composure = this.position === 'FW'
                ? this.shooting * 0.40 + this.dribbling * 0.30 + this.rating * 0.30
                : this.rating * 0.50 + this.passing * 0.25 + this.defending * 0.25;

            // Spatial & Physics State
            this.x = 50;
            this.y = 50;
            this.vx = 0;
            this.vy = 0;
            this.ax = 0;
            this.ay = 0;
            this.facing = teamId === 'home' ? 0 : Math.PI;
            this.homeSlotX = 50;
            this.homeSlotY = 50;
            this.role = this._inferRole();

            // Human Decision & Rhythm State
            this.touchCooldown = 0;    // first-touch / scan pause on receiving
            this.intent = 'idle';      // idle | carry | shield | runBehind | support | press | cover
            this.intentTimer = 0;
            this.intentTargetX = 50;
            this.intentTargetY = 50;
            this.tackleCooldown = 0;
            this.kickCooldown = 0;
            this.giveAndGoTimer = 0;   // active sprint after passing
            this.runBehindTimer = 0;   // active burst behind defensive line
            this.runCooldown = 0;
            this.gkDiveTimer = 0;
            this.gkDiveTargetY = 50;
            this.gkReactDelay = 0;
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

        // Stamina penalty factor: fresh > 70% = ~1.0, drops smoothly down to ~0.78 when exhausted
        staminaFactor() {
            if (this.stamina >= 65) return 1.0;
            const bonus = hasTrait(this, ['두 번째 활력']) ? 0.06 : 0;
            return clamp(0.76 + (this.stamina / 65) * 0.24 + bonus, 0.75, 1.0);
        }

        eff(stat) {
            const sf = this.staminaFactor();
            if (stat === 'pace') return this.pace * (0.85 + 0.15 * sf);
            if (stat === 'dribbling') return this.dribbling * (0.90 + 0.10 * sf);
            if (stat === 'passing') return this.passing * (0.92 + 0.08 * sf);
            if (stat === 'shooting') return this.shooting * (0.92 + 0.08 * sf);
            if (stat === 'defending') return this.defending * (0.88 + 0.12 * sf);
            if (stat === 'physical') return this.physical * (0.86 + 0.14 * sf);
            if (stat === 'vision') return this.vision * (0.92 + 0.08 * sf);
            if (stat === 'composure') return this.composure * (0.90 + 0.10 * sf);
            return this.rating * (0.90 + 0.10 * sf);
        }

        maxSpeed() {
            // Pitch is 0..100 (~105m x 68m). With 15 ticks/min (4s/tick scaled for visual clarity),
            // a brisk sprint is ~1.15 - 1.55 pitch units/tick.
            const p = this.eff('pace');
            const rapidBonus = hasTrait(this, ['래피드', '스피드스터']) ? 0.06 : 0;
            return 0.88 + (p / 100) * 0.62 + rapidBonus;
        }

        turnRate() {
            // Higher dribbling -> quicker agility & sharper turns
            return 0.20 + (this.eff('dribbling') / 100) * 0.22;
        }

        // Weak foot factor when forced to shoot/pass with non-preferred side
        footQuality(targetAngle) {
            // Heuristic: cutting from left side (y < 50) favors Right foot, right side favors Left foot
            const isLeftChannel = this.y < 46;
            const isRightChannel = this.y > 54;
            let onPreferred = true;
            if (isLeftChannel && this.preferredFoot === 'Left' && Math.abs(Math.sin(targetAngle)) < 0.7) {
                onPreferred = Math.random() < 0.45;
            } else if (isRightChannel && this.preferredFoot === 'Right' && Math.abs(Math.sin(targetAngle)) < 0.7) {
                onPreferred = Math.random() < 0.45;
            }
            if (onPreferred) return 1.0;
            // weakFoot 1..5 -> 0.72 .. 0.98
            return 0.66 + this.weakFoot * 0.064;
        }
    }

    // -------------------------------------------------------------------------
    // Main Engine Class (MatchEngineV4)
    // -------------------------------------------------------------------------
    class MatchEngineV4 {
        constructor(homeSquad, awaySquad, homeTactic, awayTactic) {
            this.players = [];
            this.ball = new V4Ball();
            this.teamTactics = {
                home: homeTactic || 'balanced',
                away: awayTactic || 'balanced'
            };
            this.homeScore = 0;
            this.awayScore = 0;
            this.matchTime = 0;
            this.tickCount = 0;
            this.eventsQueue = [];
            this.possessionTeam = Math.random() < 0.5 ? 'home' : 'away';
            this.lastPossessionTeam = this.possessionTeam;
            this.counterPressTimer = { home: 0, away: 0 };
            // Track flank overload for realistic switch-of-play decisions
            this.ballFlank = 'center'; // left | center | right
            this.ballFlankTicks = 0;
            // Sticky chasers (hysteresis) so players NEVER abruptly turn away from the ball
            this._stickyPresser = null;
            this._stickyLoose = { home: null, away: null };
            this.celebrationTimer = 0;
            this.lastScorerTeam = null;
            this.lastScorerName = '';
            this.matchContext = null;

            // Detailed match stats for validation & UI
            this.stats = {
                home: { shots: 0, onTarget: 0, goals: 0, passes: 0, passOk: 0, tackles: 0, interceptions: 0, possTicks: 0, xg: 0 },
                away: { shots: 0, onTarget: 0, goals: 0, passes: 0, passOk: 0, tackles: 0, interceptions: 0, possTicks: 0, xg: 0 }
            };

            // Exit animation compatibility
            this.exitAnimActive = false;
            this.exitAnimTicks = 0;
            this.exitAnimDone = false;

            // Init squads
            this._initTeam(homeSquad, 'home');
            this._initTeam(awaySquad, 'away');
            this.resetPositions(this.possessionTeam);
        }

        setMatchContext(ctx) {
            this.matchContext = ctx || null;
        }

        _initTeam(squad, teamId) {
            const isHome = teamId === 'home';
            const placeLine = (list, baseX) => {
                const valid = (list || []).filter(Boolean);
                const len = valid.length;
                // Sort left-to-right based on preferred lateral role so LW/LB stay on one side, RW/RB on the other
                const sorted = valid.slice().sort((a, b) => this._lateralOrder(a) - this._lateralOrder(b));
                sorted.forEach((pData, idx) => {
                    const p = new V4Player(pData, teamId, idx, len);
                    p.homeSlotX = isHome ? baseX : (100 - baseX);
                    if (len === 1) {
                        p.homeSlotY = 50;
                    } else if (len === 2) {
                        p.homeSlotY = idx === 0 ? 36 : 64;
                    } else if (len === 3) {
                        p.homeSlotY = [22, 50, 78][idx];
                    } else if (len === 4) {
                        p.homeSlotY = [14, 38, 62, 86][idx];
                    } else {
                        p.homeSlotY = lerp(12, 88, idx / (len - 1));
                    }
                    // For away side mirror Y slightly only if needed; keeping same top/bottom convention
                    p.x = p.homeSlotX;
                    p.y = p.homeSlotY;
                    this.players.push(p);
                });
            };

            if (squad.gk) placeLine([squad.gk], 4.5);
            placeLine(squad.df, 21);
            placeLine(squad.mf, 44);
            placeLine(squad.fw, 66);
        }

        _lateralOrder(p) {
            const dp = (p.detailPosition || '').toUpperCase();
            if (['LB', 'LWB', 'LW', 'LM'].includes(dp)) return 0;
            if (['CDM', 'DM', 'CB', 'SW', 'CM', 'CAM', 'AM', 'ST', 'CF'].includes(dp)) return 1;
            if (['RB', 'RWB', 'RW', 'RM'].includes(dp)) return 2;
            return 1;
        }

        resetPositions(kickoffTeam) {
            this.possessionTeam = kickoffTeam || 'home';
            this.lastPossessionTeam = this.possessionTeam;
            const opp = this.possessionTeam === 'home' ? 'away' : 'home';

            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                const isHome = p.teamId === 'home';
                if (p.position === 'GK') {
                    p.x = isHome ? 4.2 : 95.8;
                    p.y = 50;
                } else {
                    // Real kickoff depth: compact lines safely inside own half
                    let lineX;
                    if (p.position === 'DF') lineX = isHome ? 21 : 79;
                    else if (p.position === 'MF') lineX = isHome ? 34 : 66;
                    else lineX = isHome ? 46.5 : 53.5;

                    // Keep central DF/MF slightly deeper than wide players for natural shape
                    if (p.role === 'DM') lineX += isHome ? -3 : 3;
                    else if (p.role === 'AM') lineX += isHome ? 3 : -3;

                    p.x = lineX;
                    p.y = p.homeSlotY;
                }
                p.vx = 0;
                p.vy = 0;
                p.ax = 0;
                p.ay = 0;
                p.facing = isHome ? 0 : Math.PI;
                p.intent = 'idle';
                p.intentTimer = 0;
                p.touchCooldown = 0;
                p.tackleCooldown = 0;
                p.kickCooldown = 0;
                p.giveAndGoTimer = 0;
                p.runBehindTimer = 0;
                p.runCooldown = 0;
                p.gkDiveTimer = 0;
            }

            // Kickoff taker near center circle (will play a safe first pass back)
            const takers = this.players.filter(p => p.teamId === this.possessionTeam && (p.position === 'FW' || p.position === 'MF'));
            takers.sort((a, b) => hypot2(a.x - 50, a.y - 50) - hypot2(b.x - 50, b.y - 50));
            const kicker = takers[0] || this.players.find(p => p.teamId === this.possessionTeam && p.position !== 'GK');
            if (kicker) {
                kicker.x = this.possessionTeam === 'home' ? 49.0 : 51.0;
                kicker.y = 50;
                kicker.facing = this.possessionTeam === 'home' ? Math.PI : 0; // face own half for kickoff recycle
                this.ball.x = 50;
                this.ball.y = 50;
                this.ball.z = 0;
                this.ball.attach(kicker);
                kicker.touchCooldown = 2;
                kicker.intent = 'kickoff';
            }

            // Keep opposing players outside center circle on kickoff
            this.players.filter(p => p.teamId === opp && p.position !== 'GK').forEach(p => {
                const d = hypot2(p.x - 50, p.y - 50);
                if (d < 11.5) {
                    const dir = p.teamId === 'home' ? -1 : 1;
                    p.x = 50 + dir * 12.0;
                }
            });

            this.counterPressTimer = { home: 0, away: 0 };
            this._stickyPresser = null;
            this._stickyLoose = { home: null, away: null };
        }

        // ---------------------------------------------------------------------
        // Main Simulation Tick
        // ---------------------------------------------------------------------
        update(minute, isNewMinute) {
            this.eventsQueue = [];
            this.matchTime = minute;
            this.tickCount++;

            if (this.exitAnimActive && !this.exitAnimDone) {
                return this.updatePostMatch();
            }

            if (this.celebrationTimer > 0) {
                this.celebrationTimer--;
                this._stepCelebration();
                if (this.celebrationTimer <= 0) {
                    const nextKickoff = this.lastScorerTeam === 'home' ? 'away' : 'home';
                    this.resetPositions(nextKickoff);
                }
                return this.getSnapshot();
            }

            if (isNewMinute) {
                this._consumeStamina();
            }

            // Decrement per-tick timers
            if (this.counterPressTimer.home > 0) this.counterPressTimer.home--;
            if (this.counterPressTimer.away > 0) this.counterPressTimer.away--;
            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                p.ax = 0;
                p.ay = 0;
                if (p.touchCooldown > 0) p.touchCooldown--;
                if (p.intentTimer > 0) p.intentTimer--;
                if (p.tackleCooldown > 0) p.tackleCooldown--;
                if (p.kickCooldown > 0) p.kickCooldown--;
                if (p.giveAndGoTimer > 0) p.giveAndGoTimer--;
                if (p.runBehindTimer > 0) p.runBehindTimer--;
                if (p.runCooldown > 0) p.runCooldown--;
                if (p.gkDiveTimer > 0) p.gkDiveTimer--;
                if (p.gkReactDelay > 0) p.gkReactDelay--;
            }

            // Determine current possession team
            if (this.ball.owner) {
                this.possessionTeam = this.ball.owner.teamId;
            } else if (this.ball.state === V4BallState.IN_FLIGHT && this.ball.lastOwner) {
                this.possessionTeam = this.ball.lastOwner.teamId;
            }
            if (this.possessionTeam === 'home' || this.possessionTeam === 'away') {
                this.stats[this.possessionTeam].possTicks++;
            }
            if (this.lastPossessionTeam && this.possessionTeam !== this.lastPossessionTeam) {
                // Trigger counter-press window for the team that just lost the ball
                const lostTeam = this.lastPossessionTeam;
                const prof = getTacticProfileV4(this.teamTactics[lostTeam]);
                if (prof.counterPress >= 0.55) {
                    this.counterPressTimer[lostTeam] = Math.round(25 + prof.counterPress * 35);
                }
            }
            this.lastPossessionTeam = this.possessionTeam;

            // Track how long the ball has stayed on one flank (triggers switch-of-play!)
            const curFlank = this.ball.y < 34 ? 'left' : (this.ball.y > 66 ? 'right' : 'center');
            if (curFlank !== 'center' && curFlank === this.ballFlank) {
                this.ballFlankTicks++;
            } else {
                this.ballFlank = curFlank;
                this.ballFlankTicks = curFlank === 'center' ? 0 : 1;
            }

            // 1. On-ball AI decision (with human touch/scan rhythm)
            if (this.ball.state === V4BallState.CONTROLLED && this.ball.owner) {
                this._updateCarrier(this.ball.owner);
            }

            // 2. Off-ball AI steering forces (for every player without the ball)
            this._updateOffBallAll();

            // 3. Soft separation forces (NO position teleporting!)
            this._applySeparationForces();

            // 4. Integrate player physics (turning inertia, velocity, drag, pitch bounds)
            for (let i = 0; i < this.players.length; i++) {
                this._integratePlayer(this.players[i]);
            }

            // 5. Update ball physics (carry / flight / loose / goal-line check)
            this._updateBall();

            // 6. Contest loose ball / tackle / interception
            this._resolveContests();

            return this.getSnapshot();
        }

        // ---------------------------------------------------------------------
        // Stamina Consumption (Physical stat + Tactic intensity)
        // ---------------------------------------------------------------------
        _consumeStamina() {
            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                const prof = getTacticProfileV4(this.teamTactics[p.teamId]);
                const base = p.position === 'GK' ? 0.08 : (p.position === 'MF' ? 0.44 : (p.position === 'FW' ? 0.38 : 0.30));
                const intensity = 0.78 + (prof.press * 0.28 + prof.tempo * 0.16);
                const physResist = 1.18 - (p.physical / 100) * 0.38;
                const traitMod = hasTrait(p, ['두 번째 활력']) ? 0.80 : 1.0;
                p.stamina = clamp(p.stamina - base * intensity * physResist * traitMod, 5, 100);
            }
        }

        // ---------------------------------------------------------------------
        // Dynamic Team Block Reference (Smooth, No Slot Magnets)
        // ---------------------------------------------------------------------
        _teamShapeTarget(p, isAttacking) {
            const isHome = p.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const prof = getTacticProfileV4(this.teamTactics[p.teamId]);
            const bx = this.ball.x;
            const by = this.ball.y;

            // Ball progress from this team's own goal (0..1)
            const ballProg = isHome ? (bx / 100) : ((100 - bx) / 100);

            // Base line positions slide smoothly with the ball (disciplined block heights!)
            const defBase = (0.12 + prof.defLine * 0.18) * 100;
            const defLineProg = clamp(lerp(defBase, isAttacking ? 54 : 44, ballProg * (isAttacking ? 0.68 : 0.50)), 12, isAttacking ? 54 : 44);
            const mfLineProg = clamp(defLineProg + (isAttacking ? 17 : 13), 24, isAttacking ? 74 : 60);
            const fwLineProg = clamp(mfLineProg + (isAttacking ? 17 : 18), 40, 88);

            let prog = p.position === 'DF' ? defLineProg : (p.position === 'MF' ? mfLineProg : fwLineProg);

            // --- Real Tactical Shape & Attacking Patterns ---
            const ballLeft = by < 36;
            const ballRight = by > 64;
            const ballWideFinal = (ballLeft || ballRight) && ballProg > 0.66;

            // Role-specific depth offsets + modern fullback asymmetry (Overlap + Rest-Defense Back 3!)
            if (p.role === 'DM') {
                prog -= 6;
            } else if (p.role === 'AM') {
                prog += 7;
            } else if (p.role === 'LB' || p.role === 'RB') {
                const isSameSide = (p.role === 'LB' && ballLeft) || (p.role === 'RB' && ballRight);
                const isOppSide = (p.role === 'LB' && ballRight) || (p.role === 'RB' && ballLeft);
                if (isAttacking && ballProg > 0.34) {
                    if (isSameSide) {
                        // ACTIVE OVERLAP: push aggressively up the touchline past the winger!
                        const overlapDrive = 18 + (p.pace - 65) * 0.22;
                        prog = clamp(Math.max(prog + overlapDrive, ballProg * 100 + 8), 42, 91);
                    } else if (isOppSide) {
                        // REST-DEFENSE BACK 3: opposite fullback tucks inside with CBs!
                        prog = Math.min(prog + 1, 56);
                    } else {
                        // Central build-up: fullbacks hold high & wide to stretch opponent!
                        prog += 10 + (p.pace - 65) * 0.14;
                    }
                }
            } else if ((p.role === 'LW' || p.role === 'RW') && isAttacking) {
                prog += 6;
            }

            // Defending compactness & ball-side shift (gentle so teammates don't collapse onto one winger!)
            const widthScale = isAttacking ? (0.86 + prof.width * 0.28) : (0.64 + prof.width * 0.18);
            let targetY = 50 + (p.homeSlotY - 50) * widthScale;
            const ballShift = (by - 50) * (isAttacking ? 0.22 : 0.30);
            targetY += ballShift;

            // Fullback touchline hugging when overlapping vs tucking in for rest-defense
            if (isAttacking && (p.role === 'LB' || p.role === 'RB')) {
                const isSameSide = (p.role === 'LB' && ballLeft) || (p.role === 'RB' && ballRight);
                const isOppSide = (p.role === 'LB' && ballRight) || (p.role === 'RB' && ballLeft);
                if (isSameSide && ballProg > 0.34) {
                    targetY = p.role === 'LB' ? 7 : 93; // hug touchline outside winger!
                } else if (isOppSide && ballProg > 0.42) {
                    targetY = p.role === 'LB' ? 34 : 66; // tuck inside as 3rd CB!
                }
            }

            // Wingers cutting into half-space when fullback overlaps OR attacking final third
            if (isAttacking && (p.role === 'LW' || p.role === 'RW')) {
                const sameFlankW = (p.role === 'LW' && ballLeft) || (p.role === 'RW' && ballRight);
                const oppFlankW = (p.role === 'LW' && ballRight) || (p.role === 'RW' && ballLeft);
                if (sameFlankW && ballProg > 0.48) {
                    // Pinch into half-space to make room for the overlapping fullback!
                    targetY = p.role === 'LW' ? 24 : 76;
                } else if (oppFlankW && ballWideFinal) {
                    // Opposite winger crashes the FAR POST for crosses/cutbacks!
                    prog = Math.min(89, ballProg * 100 + 4);
                    targetY = p.role === 'LW' ? 39 : 61;
                } else if (ballProg > 0.65) {
                    const isInverted = (p.role === 'LW' && p.preferredFoot === 'Right') || (p.role === 'RW' && p.preferredFoot === 'Left');
                    if (isInverted) {
                        targetY = lerp(targetY, 50 + (p.role === 'LW' ? -13 : 13), 0.50);
                    }
                }
            }

            // Box-arrival pattern when ball is wide in the final third!
            if (isAttacking && ballWideFinal) {
                if (p.role === 'ST') {
                    // Attack near/central penalty spot
                    prog = Math.min(91, Math.max(prog, 84));
                    targetY = lerp(50, by, 0.18);
                } else if (p.position === 'MF' && p.role !== 'DM') {
                    // Late arriving midfielder attacks top of the box (D-arc for cutbacks!)
                    prog = clamp(76 + (p.role === 'AM' ? 6 : 0), 72, 85);
                    targetY = 50 + (p.slotIdx === 0 ? -8 : 8);
                }
            } else if (isAttacking && p.position === 'MF' && p.role !== 'DM' && ballProg > 0.72) {
                prog = Math.min(86, prog + 8);
                targetY = lerp(targetY, 50 + (p.slotIdx === 0 ? -10 : 10), 0.35);
            }

            const targetX = isHome ? clamp(prog, 8, 94) : clamp(100 - prog, 6, 92);
            return { x: targetX, y: clamp(targetY, 6, 94) };
        }

        // ---------------------------------------------------------------------
        // Offside Line Calculation (2nd-to-last defender including GK, or ball)
        // ---------------------------------------------------------------------
        _offsideLineX(attTeam) {
            const opp = attTeam === 'home' ? 'away' : 'home';
            const isHome = attTeam === 'home';
            const oppPlayers = this.players.filter(p => p.teamId === opp);
            const xs = oppPlayers.map(p => p.x).sort((a, b) => isHome ? b - a : a - b);
            const secondLast = xs.length >= 2 ? xs[1] : (isHome ? 94 : 6);
            return isHome ? Math.max(secondLast, this.ball.x) : Math.min(secondLast, this.ball.x);
        }

        // ---------------------------------------------------------------------
        // Carrier AI: First-Touch Rhythm + Utility Scoring
        // ---------------------------------------------------------------------
        _updateCarrier(p) {
            const isHome = p.teamId === 'home';
            const goalX = isHome ? 100 : 0;
            const opp = isHome ? 'away' : 'home';
            const prof = getTacticProfileV4(this.teamTactics[p.teamId]);
            const dGoal = hypot2(goalX - p.x, 50 - p.y);
            const nearestOpp = this._nearestOpponent(p);
            const oppDist = nearestOpp ? nearestOpp.dist : 99;
            const underTightPressure = oppDist < 4.2;

            // GK distribution — smart press escape!
            if (p.position === 'GK') {
                if (p.touchCooldown > 0) {
                    this._steerToward(p, isHome ? 5.5 : 94.5, clamp(p.y, 44, 56), 0.35);
                    return;
                }
                const gkUnderPress = oppDist < 11;
                if (gkUnderPress) {
                    // Prefer a calm short/medium pass to the most open defender or midfielder first
                    const safeBuildUp = this.players.filter(q => q.teamId === p.teamId && (q.position === 'DF' || q.role === 'DM'));
                    safeBuildUp.sort((a, b) => {
                        const sa = this._nearestOpponent(a);
                        const sb = this._nearestOpponent(b);
                        return (sb ? sb.dist : 20) - (sa ? sa.dist : 20);
                    });
                    if (safeBuildUp.length && (!this._nearestOpponent(safeBuildUp[0]) || this._nearestOpponent(safeBuildUp[0]).dist > 5.0)) {
                        this._executePass(p, safeBuildUp[0], 'short');
                        return;
                    }
                }
                const target = this._findBestPass(p, opp, prof, true);
                if (target) {
                    this._executePass(p, target.player, target.type);
                } else {
                    const cb = this.players.find(q => q.teamId === p.teamId && q.position === 'DF');
                    if (cb) this._executePass(p, cb, 'short');
                }
                return;
            }

            // Safe kickoff recycle pass back to a midfielder
            if (p.intent === 'kickoff') {
                const mfs = this.players.filter(q => q.teamId === p.teamId && q.position === 'MF');
                const target = mfs.length ? mfs[Math.floor(Math.random() * mfs.length)] : null;
                p.intent = 'idle';
                if (target) {
                    this._executePass(p, target, 'short');
                    return;
                }
            }

            // First-touch / scan / calm possession window!
            // Slow buildup when unpressured (lets overlaps & runs develop!), fast 1-touch escape under press!
            const urgentEscape = underTightPressure && p.touchCooldown <= 1;
            if (p.touchCooldown > 0 && !urgentEscape) {
                if (p.intent === 'carry') {
                    this._steerToward(p, p.intentTargetX, p.intentTargetY, 0.92, true);
                } else {
                    // Calmly control, orient forward, and take a couple of steps into open space
                    const scanX = p.x + (isHome ? 3.0 : -3.0);
                    const scanY = lerp(p.y, 50, 0.14);
                    this._steerToward(p, scanX, scanY, 0.56);
                }
                return;
            }

            // If still committed to a dribble carry and not blocked, continue carrying briefly
            if (p.intent === 'carry' && p.intentTimer > 0 && !underTightPressure) {
                const blockedAhead = this._countOpponentsInCone(p, p.intentTargetX, p.intentTargetY, 12.0, 0.72);
                const nearbyOpp = this._countOpponentsNear(p, 7.5);
                if (blockedAhead === 0 && nearbyOpp <= 1 && dGoal > 18) {
                    this._steerToward(p, p.intentTargetX, p.intentTargetY, 0.78);
                    return;
                }
            }

            // --- Utility Evaluation ---
            // Option A: Shoot
            const shotEval = this._evaluateShot(p, opp, prof, oppDist, dGoal);

            // Option B: Best Pass (short / through / cross / long)
            const passEval = this._findBestPass(p, opp, prof, false);

            // Option C: Carry / Dribble forward into best open vector
            const carryEval = this._evaluateCarry(p, opp, prof, oppDist, dGoal);

            // Human-like noise scaled inversely by composure/vision
            const iq = (p.eff('vision') + p.eff('composure')) * 0.5;
            const noiseAmp = clamp((100 - iq) * 0.22 + 3.0, 2.5, 11.0);

            const sScore = shotEval.score + (shotEval.score > -50 ? randNormal() * noiseAmp * 0.6 : 0);
            const pScore = passEval ? (passEval.score + randNormal() * noiseAmp) : -999;
            const cScore = carryEval.score + randNormal() * noiseAmp * 0.8;

            // Choose highest utility action — pull the trigger cleanly inside shooting range!
            if (sScore >= Math.max(pScore, cScore) * 0.56 && shotEval.score > 2) {
                this._executeShot(p, opp, shotEval.xg);
                return;
            }

            if (passEval && pScore >= cScore) {
                this._executePass(p, passEval.player, passEval.type);
                return;
            }

            // Commit to carry/dribble
            p.intent = 'carry';
            p.intentTargetX = carryEval.tx;
            p.intentTargetY = carryEval.ty;
            p.intentTimer = Math.round(4 + (p.eff('dribbling') / 100) * 5);
            this._steerToward(p, carryEval.tx, carryEval.ty, underTightPressure ? 0.98 : 0.82);
        }

        _evaluateShot(p, opp, prof, oppDist, dGoal) {
            const isHome = p.teamId === 'home';
            const goalX = isHome ? 100 : 0;
            if (dGoal > 34) return { score: -999, xg: 0 };

            const angleToPost1 = Math.atan2(GOAL_Y_MIN - p.y, goalX - p.x);
            const angleToPost2 = Math.atan2(GOAL_Y_MAX - p.y, goalX - p.x);
            const openAngle = Math.abs(wrapAngle(angleToPost1 - angleToPost2));
            if (openAngle < 0.08 && dGoal > 10) return { score: -999, xg: 0 };

            // Count defenders inside the shot lane
            let blockers = 0;
            for (let i = 0; i < this.players.length; i++) {
                const q = this.players[i];
                if (q.teamId !== opp || q.position === 'GK') continue;
                const sp = segmentPointDist(p.x, p.y, goalX, 50, q.x, q.y);
                if (sp.t > 0.05 && sp.t < 0.92 && sp.dist < 2.6) blockers++;
            }

            const centerAngle = Math.atan2(50 - p.y, goalX - p.x);
            const facingDiff = Math.abs(wrapAngle(centerAngle - p.facing));
            const footQ = p.footQuality(centerAngle);
            const sh = p.eff('shooting');

            // Estimate honest xG purely from geometry + pressure + blocker
            const distFactor = Math.exp(-dGoal / 13.5);
            const angleFactor = clamp(openAngle / 0.85, 0.10, 1.0);
            const pressFactor = clamp(0.65 + oppDist * 0.06, 0.65, 1.05);
            const blockFactor = blockers === 0 ? 1.0 : (blockers === 1 ? 0.58 : 0.25);
            const xg = clamp(distFactor * angleFactor * pressFactor * blockFactor * (0.75 + sh * 0.005) * 0.62, 0.01, 0.78);

            let score = xg * 210 * prof.shotBias;
            score += (sh - 60) * 0.60;
            score -= facingDiff * 5.0;
            score -= (1 - footQ) * 16.0;
            score -= blockers * 8.5;
            if (p.position === 'DF' && dGoal > 18) score -= 22;
            if (hasTrait(p, ['파워슛', '예리한 감아차기', '빨랫줄 슈팅'])) score += 8;
            if (dGoal < 16) score += 34;
            else if (dGoal < 23) score += 18;
            if (dGoal > 27) score -= (dGoal - 27) * 2.8;

            return { score, xg };
        }

        _findBestPass(p, opp, prof, isGK) {
            const isHome = p.teamId === 'home';
            const goalX = isHome ? 100 : 0;
            const fwd = isHome ? 1 : -1;
            const pPass = p.eff('passing');
            const pVis = p.eff('vision');
            const offsideX = this._offsideLineX(p.teamId);
            const hasLongTrait = hasTrait(p, ['긴 패스', '핑 패스']);

            let best = null;
            for (let i = 0; i < this.players.length; i++) {
                const tm = this.players[i];
                if (tm.teamId !== p.teamId || tm === p) continue;
                if (tm.position === 'GK' && hypot2(p.x - tm.x, p.y - tm.y) > 28) continue;

                const d = hypot2(tm.x - p.x, tm.y - p.y);
                if (d < 4.5 || d > (isGK ? 62 : 52)) continue;

                // Soft offside avoidance: smart players avoid passing to clearly offside mates
                const clearlyOffside = isHome ? (tm.x > offsideX + 1.2) : (tm.x < offsideX - 1.2);
                if (clearlyOffside && Math.random() < clamp(pVis / 110, 0.35, 0.88)) continue;

                // Determine pass type — ONLY play a 'through' ball when the receiver is ACTUALLY running!
                const inCornerZone = Math.abs(p.x - goalX) < 22 && Math.abs(p.y - 50) > 19;
                const tmInBox = Math.abs(tm.x - goalX) < 18 && Math.abs(tm.y - 50) < 21;
                const tmRunningFwd = (tm.runBehindTimer > 0) || (tm.giveAndGoTimer > 0) || ((tm.vx * fwd) > 0.45 && (tm.x - p.x) * fwd > 6);
                let type = 'short';
                if (inCornerZone && tmInBox && d > 10) {
                    type = (Math.abs(p.x - goalX) < Math.abs(tm.x - goalX)) ? 'cutback' : 'cross';
                } else if (d > 26) {
                    type = 'long';
                } else if (tmRunningFwd && tm.position !== 'DF' && (tm.x - p.x) * fwd > 4 && d < 36) {
                    type = 'through';
                }

                // Predict approximate receiving spot so laneRisk checks the ACTUAL pass path!
                const estT = clamp(d / 3.0, 1.0, 10.0);
                const predX = clamp(tm.x + tm.vx * estT * (type === 'through' ? 0.95 : 0.65), 3, 97);
                const predY = clamp(tm.y + tm.vy * estT * (type === 'through' ? 0.95 : 0.65), 3, 97);

                // Lane blockage along actual predicted trajectory
                let laneRisk = 0;
                for (let j = 0; j < this.players.length; j++) {
                    const q = this.players[j];
                    if (q.teamId !== opp || q.position === 'GK') continue;
                    const sp = segmentPointDist(p.x, p.y, predX, predY, q.x, q.y);
                    if (sp.t > 0.08 && sp.t < 0.92 && sp.dist < 3.4) {
                        const interceptBonus = hasTrait(q, ['가로채기', '예측']) ? 1.2 : 1.0;
                        laneRisk += (3.4 - sp.dist) * (type === 'long' || type === 'cross' ? 3.5 : 10.5) * interceptBonus;
                    }
                }

                // Space around receiver
                const tmNearest = this._nearestOpponent(tm);
                const tmSpace = tmNearest ? tmNearest.dist : 20;

                // Progression value toward goal
                const progressX = (tm.x - p.x) * fwd;

                // Facing angle vision cost (human players prefer passes in front of them)
                const angToTm = Math.atan2(tm.y - p.y, tm.x - p.x);
                const facingCost = Math.abs(wrapAngle(angToTm - p.facing)) * (7.5 - pVis * 0.035);

                // Tactic synergy — crisp ground build-up WITH real forward progression!
                let score = 30;
                const ballProg = isHome ? (p.x / 100) : ((100 - p.x) / 100);
                // Stronger reward for advancing the ball cleanly forward (especially into the final third!)
                score += clamp(progressX, -10, 26) * (0.95 + prof.directness * 0.85 + ballProg * 0.35);
                // Modest recycling bonus only when pressured or nothing forward is open
                if (progressX >= -8 && progressX <= 4 && tmSpace > 5.5 && laneRisk < 8) {
                    score += (1 - prof.directness) * 5 + 3;
                }
                score += clamp(tmSpace, 0, 14) * 1.45;
                score -= laneRisk * (0.82 - pPass * 0.003);
                score -= facingCost * 0.45;

                if (type === 'short') {
                    score += (1 - prof.directness) * 12 + 8;
                    if (d >= 5 && d <= 22) score += 8;
                } else if (type === 'long') {
                    // Tactical Switch-of-Play: when one flank is overloaded, rewarding a diagonal switch to the open opposite side!
                    const isSwitchPlay = this.ballFlankTicks >= 16 && (
                        (this.ballFlank === 'left' && tm.y > 62) ||
                        (this.ballFlank === 'right' && tm.y < 38)
                    ) && tmSpace > 8.0;
                    const isWideOpen = tmSpace > 11.0 && laneRisk < 4;
                    if (!isWideOpen && !isSwitchPlay && prof.directness < 0.78 && !hasLongTrait) {
                        continue;
                    }
                    const longPenalty = (prof.directness < 0.78 && !isSwitchPlay) ? -22 : 0;
                    const switchBonus = isSwitchPlay ? 24 : 0;
                    score += prof.directness * 10 + longPenalty + switchBonus + (hasLongTrait ? 6 : 0);
                    score -= Math.max(0, d - 26) * (isSwitchPlay ? 0.30 : 0.70);
                } else if (type === 'through') {
                    score += 28 + (pVis - 65) * 0.42 + (tm.pace - 70) * 0.30;
                } else if (type === 'cross' || type === 'cutback') {
                    score += 34 + (type === 'cutback' ? 12 : 0);
                    score += prof.width * 6;
                }

                // Give-and-go bonus (teammate just passed and is making a run)
                if (tm.giveAndGoTimer > 0) score += 14;

                // Avoid passing back to GK unless genuinely pressured
                if (tm.position === 'GK') {
                    const carrierNear = this._nearestOpponent(p);
                    score -= (carrierNear && carrierNear.dist < 5.5 ? 2 : 24);
                }

                // Defenders circulate safely; midfielders look forward; forwards combine in the box
                if (p.position === 'DF') score += 8;
                else if (p.position === 'MF') score += 4;

                // Smart distance preference for GK distribution
                if (isGK) {
                    score = (tm.position === 'DF' && tmSpace > 5) ? score + 22 : score;
                }

                if (!best || score > best.score) {
                    best = { player: tm, type, score };
                }
            }
            return best;
        }

        _evaluateCarry(p, opp, prof, oppDist, dGoal) {
            const isHome = p.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const pDrib = p.eff('dribbling');
            const pPace = p.eff('pace');
            const pPhys = p.eff('physical');

            // Sample 5 forward/diagonal/lateral directions and pick the most open one
            const baseAngle = isHome ? 0 : Math.PI;
            const offsets = [-0.85, -0.42, 0, 0.42, 0.85];
            let bestX = p.x + fwd * 8;
            let bestY = p.y;
            let bestSpace = -999;

            for (let k = 0; k < offsets.length; k++) {
                const ang = baseAngle + offsets[k];
                const tx = clamp(p.x + Math.cos(ang) * 10, 4, 96);
                const ty = clamp(p.y + Math.sin(ang) * 10, 5, 95);
                const blocked = this._countOpponentsInCone(p, tx, ty, 10, 0.72);
                const goalGain = (tx - p.x) * fwd;
                // Wingers slightly prefer keeping wide until final third
                const wideBonus = (p.role === 'LW' || p.role === 'RW') && dGoal > 24 ? (Math.abs(ty - 50) * 0.14) : 0;
                const centerBonus = dGoal <= 24 ? (14 - Math.abs(ty - 50) * 0.25) : 0;
                const sp = goalGain * 1.4 - blocked * 11.0 + wideBonus + centerBonus;
                if (sp > bestSpace) {
                    bestSpace = sp;
                    bestX = tx;
                    bestY = ty;
                }
            }

            // Balanced carry utility: players DO drive into open space & take on 1v1s,
            // while still discouraging blind hero-runs into 2+ defenders!
            let score = 26 + bestSpace * 0.95;
            score += (pDrib - 68) * 0.45 + (pPace - 68) * 0.25 + (pPhys - 70) * 0.10;
            score += (p.skillMoves - 3) * 3.0;

            // Role-based dribbling personality (wingers & AMs love to carry!)
            if (p.role === 'LW' || p.role === 'RW') score += 14;
            else if (p.role === 'AM' || p.role === 'ST') score += 8;
            else if (p.position === 'DF') score -= 8;

            const nearDefCount = this._countOpponentsNear(p, 7.0);
            if (nearDefCount >= 2) score -= 20 + (nearDefCount - 2) * 12;
            else if (nearDefCount === 1 && oppDist < 3.6 && pDrib < 80) score -= 6;

            // Reward carrying into genuinely open grass ahead
            if (oppDist > 7.5 && nearDefCount <= 1) score += 14;
            if (hasTrait(p, ['테크니션', '래피드', '압박 면제', '스피드스터'])) score += 7;
            // Lower tempo/possession prefers passing slightly more than carrying
            score += (prof.tempo - 0.85) * 9;

            return { score, tx: bestX, ty: bestY };
        }

        _executePass(from, to, type) {
            if (!from || !to) return;
            const d = hypot2(to.x - from.x, to.y - from.y);
            const pPass = from.eff('passing');

            // Real intercept-point lead prediction (2-iteration solve for ball travel time!)
            // Considers BOTH teammate velocity AND their active run intent (give-and-go / run-in-behind).
            const pVis = from.eff('vision');
            const isHome = from.teamId === 'home';
            const fwd = isHome ? 1 : -1;
            const leadSkill = clamp(0.55 + (pVis / 100) * 0.45, 0.55, 1.0);

            // Estimate teammate's true movement vector (even if still accelerating)
            let expVx = to.vx;
            let expVy = to.vy;
            if ((to.runBehindTimer > 0 || to.giveAndGoTimer > 0) && Math.abs(expVx) < 0.7) {
                expVx = fwd * Math.max(Math.abs(expVx), to.maxSpeed() * 0.78);
            }

            // Smooth, realistic pass speeds (crisp off the boot, NEVER cannon-blasted!)
            // Geometric drag series with upper caps so 20-35m balls stay visually readable.
            const calcPassSpeed = (dist) => {
                if (type === 'long' || type === 'cross') {
                    return clamp(1.60 + 0.044 * dist + (from.physical - 65) * 0.004, 2.05, 3.25);
                }
                if (type === 'through') {
                    return clamp(1.25 + 0.095 * dist, 1.85, 3.20);
                }
                if (type === 'cutback') {
                    return clamp(1.35 + 0.095 * dist, 1.90, 3.10);
                }
                // Ground pass: firm & clean, capped at 3.35 so it never looks like hoofing!
                return clamp(1.35 + 0.098 * dist + (pPass - 65) * 0.004, 1.85, 3.35);
            };

            let tx = to.x;
            let ty = to.y;
            let speed = calcPassSpeed(d);

            // 2 iterations to find where the teammate will BE when the ball arrives
            for (let it = 0; it < 2; it++) {
                const estDist = hypot2(tx - from.x, ty - from.y);
                speed = calcPassSpeed(estDist);
                const dragMult = (type === 'long' || type === 'cross') ? 1.12 : 1.28;
                const tArrive = clamp((estDist / Math.max(0.8, speed)) * dragMult, 1.0, 14.0);
                const leadScale = (type === 'through' ? 1.08 : (type === 'cross' || type === 'cutback' ? 0.65 : 0.88)) * leadSkill;
                tx = to.x + expVx * tArrive * leadScale;
                ty = to.y + expVy * tArrive * leadScale;
                if (type === 'through') {
                    // Add extra forward space so receiver takes it in full stride
                    const stride = clamp(1.2 + (pVis - 60) * 0.04, 1.0, 2.8);
                    tx += fwd * stride;
                }
            }

            if (type === 'cross') {
                tx = lerp(to.x, isHome ? 90 : 10, 0.32);
                ty = clamp(50 + (Math.random() - 0.5) * 10, 40, 60);
            }
            tx = clamp(tx, 3, 97);
            ty = clamp(ty, 3, 97);

            // Passing error scales directly with player passing stat & pressure!
            // Forward & through passes are crisp and tightly targeted when vision/passing are high.
            const nearOpp = this._nearestOpponent(from);
            const pressErr = nearOpp && nearOpp.dist < 3.6 ? (3.6 - nearOpp.dist) * 0.008 : 0;
            const footQ = from.footQuality(Math.atan2(ty - from.y, tx - from.x));
            const baseErrRad = clamp(0.038 - (pPass / 100) * 0.032, 0.005, 0.038);
            const typeMult = type === 'long' || type === 'cross' ? 1.15 : (type === 'through' ? 0.62 : 0.48);
            const angleErr = randNormal() * (baseErrRad + pressErr) * (1.4 - footQ * 0.4) * typeMult;

            const baseAngle = Math.atan2(ty - from.y, tx - from.x) + angleErr;
            const actualDist = hypot2(tx - from.x, ty - from.y);
            speed = calcPassSpeed(actualDist);
            let vz = 0;
            if (type === 'long' || type === 'cross') {
                vz = clamp(0.55 + actualDist * 0.020, 0.65, 1.65);
            } else if (type === 'through') {
                vz = 0.04;
            } else if (type === 'cutback') {
                vz = 0.02;
            }

            const vx = Math.cos(baseAngle) * speed;
            const vy = Math.sin(baseAngle) * speed;

            this.ball.kick(vx, vy, vz, from, {
                receiver: to,
                isCross: type === 'cross',
                isCutback: type === 'cutback',
                isThrough: type === 'through',
                meetX: tx,
                meetY: ty
            });
            // Record whether intended receiver was offside at the moment of the pass
            const offsideX = this._offsideLineX(from.teamId);
            const toIsHome = from.teamId === 'home';
            const passIsForward = toIsHome ? (to.x > from.x + 1.5) : (to.x < from.x - 1.5);
            const recOffside = passIsForward && (toIsHome ? (to.x > offsideX + 1.0) : (to.x < offsideX - 1.0));
            this.ball.offsideReceiver = recOffside ? to : null;
            from.facing = baseAngle;
            from.kickCooldown = 6;
            from.intent = 'idle';
            from.intentTimer = 0;

            // Give-and-go ONLY on intentional forward/attacking passes (NOT backward/lateral recycling!)
            const passIsFwd = (to.x - from.x) * fwd > 2.5;
            const inAttHalf = isHome ? (from.x > 46) : (from.x < 54);
            if ((from.position === 'FW' || (from.position === 'MF' && from.role !== 'DM')) && passIsFwd && inAttHalf && type !== 'long') {
                from.giveAndGoTimer = 14;
            }

            this.stats[from.teamId].passes++;
            if (type === 'through') {
                this.eventsQueue.push({ type: 'throughpass', from: from.name, to: to.name, team: from.teamId });
            } else if (type === 'cross' || type === 'cutback') {
                this.eventsQueue.push({ type: 'cross', player: from.name, target: to.name, team: from.teamId });
            } else if (d > 24) {
                this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, team: from.teamId, desc: `${from.name} → ${to.name} 전환 롱패스` });
            } else if (Math.random() < 0.25) {
                this.eventsQueue.push({ type: 'pass', from: from.name, to: to.name, team: from.teamId });
            }
        }

        _executeShot(shooter, opp, xg) {
            const isHome = shooter.teamId === 'home';
            const goalX = isHome ? 100 : 0;
            const gk = this.players.find(q => q.teamId === opp && q.position === 'GK');
            const sh = shooter.eff('shooting');
            const ph = shooter.eff('physical');
            const comp = shooter.eff('composure');

            // Shooter picks a realistic corner away from the GK's current position
            const gkY = gk ? gk.y : 50;
            const aimLeft = gkY >= 50;
            const idealY = aimLeft
                ? GOAL_Y_MIN + 1.0 + Math.random() * 2.2
                : GOAL_Y_MAX - 1.0 - Math.random() * 2.2;
            const centerAngle = Math.atan2(idealY - shooter.y, goalX - shooter.x);

            // Calculate ACTUAL angular error from stats (no pre-rolled isGoal!)
            const nearOpp = this._nearestOpponent(shooter);
            const pressureErr = nearOpp && nearOpp.dist < 4.5 ? (4.5 - nearOpp.dist) * 0.024 : 0;
            const footQ = shooter.footQuality(centerAngle);
            const dGoal = hypot2(goalX - shooter.x, 50 - shooter.y);
            const traitBonus = hasTrait(shooter, ['예리한 감아차기', '피니셔', '파워슛']) ? 0.80 : 1.0;

            // In-box finishing sharpness so real chances actually turn into goals!
            const inBoxErrMult = dGoal < 16 ? 0.78 : (dGoal > 21 ? 1.2 : 1.0);
            const baseErr = clamp(0.145 - (sh * 0.00105 + comp * 0.00045), 0.022, 0.130);
            const totalErr = randNormal() * (baseErr + pressureErr) * (1.75 - footQ * 0.75) * traitBonus * inBoxErrMult;
            const shotAngle = centerAngle + totalErr;

            // Shot velocity from shooting + physical stats (readable, not cannon-blasting!)
            const shotSpeed = clamp(2.75 + (sh * 0.008 + ph * 0.005) * (hasTrait(shooter, ['파워슛', '빨랫줄 슈팅']) ? 1.08 : 1.0), 2.75, 3.85);
            const vx = Math.cos(shotAngle) * shotSpeed;
            const vy = Math.sin(shotAngle) * shotSpeed;

            // Shot height: higher skill keeps shots down under crossbar
            const highErr = Math.max(0, randNormal() * (0.42 - sh * 0.0028));
            const vz = clamp(0.20 + (dGoal / 65) * 0.24 + highErr, 0.14, 1.05);

            // Credit assister if previous owner was same team
            const assister = (this.ball.lastOwner && this.ball.lastOwner.teamId === shooter.teamId && this.ball.lastOwner !== shooter)
                ? this.ball.lastOwner.name
                : null;

            // Predict Y at goal line so GK reacts physically
            const tGoal = Math.abs((goalX - shooter.x) / (Math.abs(vx) > 0.1 ? vx : 0.1));
            const predictedY = clamp(shooter.y + vy * tGoal, GOAL_Y_MIN - 3, GOAL_Y_MAX + 3);

            this.ball.kick(vx, vy, vz, shooter, {
                isShot: true,
                shooter,
                assister,
                xg,
                targetY: predictedY
            });
            shooter.facing = shotAngle;
            shooter.kickCooldown = 8;
            shooter.intent = 'idle';

            if (gk) {
                const gkSkill = gk.gkReflexes || gk.rating;
                gk.gkReactDelay = clamp(Math.round(3 - (gkSkill - 60) * 0.05), 1, 3);
                gk.gkDiveTargetY = clamp(predictedY, GOAL_Y_MIN - 0.5, GOAL_Y_MAX + 0.5);
                gk.gkDiveTimer = Math.ceil(tGoal) + 5;
            }

            this.stats[shooter.teamId].shots++;
            this.stats[shooter.teamId].xg += xg;
            this.eventsQueue.push({
                type: 'shoot',
                player: shooter.name,
                team: shooter.teamId,
                xg: Number(xg.toFixed(2)),
                desc: `${shooter.name}의 슛! (xG ${xg.toFixed(2)})`
            });
        }

        // ---------------------------------------------------------------------
        // Off-Ball AI Steering (Pressing, Cover Shadow, Runs, Triangles)
        // ---------------------------------------------------------------------
        _updateOffBallAll() {
            const attTeam = this.possessionTeam;
            const defTeam = attTeam === 'home' ? 'away' : 'home';
            const defProf = getTacticProfileV4(this.teamTactics[defTeam]);
            const inCounterPress = this.counterPressTimer[defTeam] > 0;
            const isLoose = this.ball.state === V4BallState.LOOSE;

            // Identify closest 2 defending outfielders to press the ball (HARD CAP: max 1 normal, 2 only on high press/counterpress)
            let presser1 = null;
            let presser2 = null;
            let d1 = 999, d2 = 999;
            const ballOnFlank = this.ball.y < 24 || this.ball.y > 76;

            if (!isLoose && !this.ball.isShot) {
                const refX = this.ball.x + this.ball.vx * 1.2;
                const refY = this.ball.y + this.ball.vy * 1.2;
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p.teamId !== defTeam || p.position === 'GK') continue;
                    // On flanks, avoid pulling central CBs out to the touchline when FB/CM can handle it!
                    let effD = hypot2(p.x - refX, p.y - refY);
                    if (ballOnFlank && p.role === 'CB') effD += 7.0;
                    if (effD < d1) {
                        d2 = d1; presser2 = presser1;
                        d1 = effD; presser1 = p;
                    } else if (effD < d2) {
                        d2 = effD; presser2 = p;
                    }
                }
                const pressActive = inCounterPress || defProf.press >= 0.65 || d1 < 18 || this.ball.state === V4BallState.IN_FLIGHT;
                if (!pressActive) {
                    presser1 = null;
                    this._stickyPresser = null;
                } else {
                    // Hysteresis: keep previous presser unless new candidate is clearly (>3.5) closer!
                    const prev = this._stickyPresser;
                    if (prev && prev.teamId === defTeam && prev.position !== 'GK' && prev !== presser1) {
                        const prevD = hypot2(prev.x - refX, prev.y - refY) + (ballOnFlank && prev.role === 'CB' ? 7.0 : 0);
                        if (prevD <= d1 + 3.5) {
                            presser1 = prev;
                        }
                    }
                    this._stickyPresser = presser1;
                }
                // Only allow a 2nd presser when NOT leaving the center empty during counterpress/high press
                if (!(inCounterPress || defProf.press >= 0.85) || (ballOnFlank && presser2 && presser2.role === 'CB')) {
                    presser2 = null;
                }
            }

            // Identify SINGLE closest defender/DM to step up (only when presser1 isn't already on the ball!)
            let stepUpDefender = null;
            if (!isLoose && !presser1 && this.ball.state === V4BallState.CONTROLLED) {
                let bestSD = 8.5;
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p.teamId !== defTeam || (p.position !== 'DF' && p.role !== 'DM')) continue;
                    if (ballOnFlank && p.role === 'CB') continue;
                    const d = hypot2(p.x - this.ball.x, p.y - this.ball.y);
                    if (d < bestSD) {
                        bestSD = d;
                        stepUpDefender = p;
                    }
                }
            }

            // Pre-compute ST drop-short state cleanly BEFORE looping so LW/RW react in the same tick!
            const attST = this.players.find(q => q.teamId === attTeam && q.role === 'ST');
            if (attST) {
                if (!attST.dropShortTimer) attST.dropShortTimer = 0;
                if (!attST.dropShortCooldown) attST.dropShortCooldown = 0;
                if (attST.dropShortTimer > 0) attST.dropShortTimer--;
                if (attST.dropShortCooldown > 0) attST.dropShortCooldown--;

                const stHome = attST.teamId === 'home';
                const ballProgAttST = stHome ? this.ball.x : (100 - this.ball.x);
                if (attST.dropShortTimer <= 0 && attST.dropShortCooldown <= 0 && attST.runBehindTimer <= 0 && ballProgAttST > 36 && ballProgAttST < 66) {
                    const nearCB = this._nearestOpponent(attST);
                    if (nearCB && nearCB.dist < 6.5) {
                        attST.dropShortTimer = 18;
                        attST.dropShortCooldown = 40;
                    }
                }
                attST._isDroppingShort = attST.dropShortTimer > 0;
            }

            // Single closest attacking teammate to a rolling pass (if intendedReceiver gets beaten or is far)
            let attBackupReceiver = null;
            if (this.ball.state === V4BallState.IN_FLIGHT && !this.ball.isShot && this.ball.z < 1.8) {
                const rec = this.ball.intendedReceiver;
                const recDist = rec ? hypot2(rec.x - this.ball.x, rec.y - this.ball.y) : 999;
                let bestAD = Math.min(4.5, recDist - 1.5);
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p.teamId !== attTeam || p.position === 'GK' || p === rec) continue;
                    const d = hypot2(p.x - this.ball.x, p.y - this.ball.y);
                    if (d < bestAD) {
                        bestAD = d;
                        attBackupReceiver = p;
                    }
                }
            }

            // Also identify the single closest DEFENDING player to any rolling IN_FLIGHT pass
            // so defenders actively attack the ball instead of staring at it roll past!
            let passInterceptor = null;
            if (this.ball.state === V4BallState.IN_FLIGHT && !this.ball.isShot && this.ball.z < 1.8) {
                let bestID = 8.0;
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p.teamId !== defTeam || p.position === 'GK') continue;
                    const d = hypot2(p.x - this.ball.x, p.y - this.ball.y);
                    if (d < bestID) {
                        bestID = d;
                        passInterceptor = p;
                    }
                }
            }

            // Identify nearest loose-ball chaser per team (with sticky hysteresis!)
            let looseH = null, looseA = null, ldh = 999, lda = 999;
            if (isLoose) {
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p.position === 'GK' && hypot2(p.x - this.ball.x, p.y - this.ball.y) > 12) continue;
                    const d = hypot2(p.x - this.ball.x, p.y - this.ball.y);
                    if (p.teamId === 'home' && d < ldh) { ldh = d; looseH = p; }
                    if (p.teamId === 'away' && d < lda) { lda = d; looseA = p; }
                }
                if (this._stickyLoose.home && looseH && this._stickyLoose.home !== looseH) {
                    const prevHD = hypot2(this._stickyLoose.home.x - this.ball.x, this._stickyLoose.home.y - this.ball.y);
                    if (prevHD <= ldh + 3.0) looseH = this._stickyLoose.home;
                }
                if (this._stickyLoose.away && looseA && this._stickyLoose.away !== looseA) {
                    const prevAD = hypot2(this._stickyLoose.away.x - this.ball.x, this._stickyLoose.away.y - this.ball.y);
                    if (prevAD <= lda + 3.0) looseA = this._stickyLoose.away;
                }
                this._stickyLoose.home = looseH;
                this._stickyLoose.away = looseA;
            } else {
                this._stickyLoose.home = null;
                this._stickyLoose.away = null;
            }

            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                if (p === this.ball.owner) continue;

                if (p.position === 'GK') {
                    this._updateGKOffBall(p);
                    continue;
                }

                // Intended receiver sprints smoothly straight through to claim the pass (even if it slowed to LOOSE!)
                if ((this.ball.state === V4BallState.IN_FLIGHT || this.ball.state === V4BallState.LOOSE) && p === this.ball.intendedReceiver && !this.ball.isShot) {
                    const dBallNow = hypot2(this.ball.x - p.x, this.ball.y - p.y);
                    const hasMeet = this.ball.meetX !== null && this.ball.meetY !== null && this.ball.state === V4BallState.IN_FLIGHT;
                    let meetX, meetY;
                    if (hasMeet && dBallNow > 2.8) {
                        // Blend smoothly as ball gets close instead of jumping suddenly!
                        const blend = clamp((dBallNow - 2.8) / 4.0, 0, 1);
                        meetX = lerp(this.ball.x + this.ball.vx * 0.6, this.ball.meetX, blend);
                        meetY = lerp(this.ball.y + this.ball.vy * 0.6, this.ball.meetY, blend);
                    } else {
                        meetX = clamp(this.ball.x + this.ball.vx * 0.5, 2, 98);
                        meetY = clamp(this.ball.y + this.ball.vy * 0.5, 2, 98);
                    }
                    this._steerToward(p, meetX, meetY, 1.05, true);
                    continue;
                }

                // Loose ball chase (1 sticky player per team + NEVER ignore a ball right at your feet!)
                const dLooseNow = isLoose ? hypot2(p.x - this.ball.x, p.y - this.ball.y) : 999;
                if (isLoose && (p === looseH || p === looseA || dLooseNow < 4.5)) {
                    const chaseX = clamp(this.ball.x + this.ball.vx * 0.6, 2, 98);
                    const chaseY = clamp(this.ball.y + this.ball.vy * 0.6, 2, 98);
                    this._steerToward(p, chaseX, chaseY, 1.05, true);
                    continue;
                }

                // Single backup attacking teammate grabs a rolling pass right at their feet (no ignoring!)
                if (p === attBackupReceiver) {
                    this._steerToward(p, clamp(this.ball.x + this.ball.vx * 0.5, 2, 98), clamp(this.ball.y + this.ball.vy * 0.5, 2, 98), 1.02, true);
                    continue;
                }

                // Single closest defending interceptor (NO 3-defender swarm during IN_FLIGHT!)
                if (p === passInterceptor) {
                    this._steerToward(p, clamp(this.ball.x + this.ball.vx * 0.6, 2, 98), clamp(this.ball.y + this.ball.vy * 0.6, 2, 98), 1.02, true);
                    continue;
                }

                const isAttacking = (p.teamId === attTeam) && !isLoose;
                const base = this._teamShapeTarget(p, isAttacking);

                if (isAttacking) {
                    const isHome = p.teamId === 'home';
                    const fwd = isHome ? 1 : -1;
                    const offsideX = this._offsideLineX(p.teamId);

                    // Give-and-go sprint after passing
                    if (p.giveAndGoTimer > 0) {
                        const gx = isHome ? Math.min(base.x + 12, offsideX - 0.8) : Math.max(base.x - 12, offsideX + 0.8);
                        this._steerToward(p, clamp(gx, 6, 94), base.y, 0.96);
                        continue;
                    }

                    // Modern Attacking Patterns (timer-backed so ST NEVER flickers!):
                    // 1) ST drops deep (False 9 / Link-up) while dropShortTimer > 0
                    // 2) Simultaneously, LW/RW slices diagonally IN BEHIND the vacated space!
                    const ballProgAtt = isHome ? this.ball.x : (100 - this.ball.x);
                    if (p.role === 'ST' && p.dropShortTimer > 0) {
                        const dropX = isHome ? Math.max(base.x - 10, this.ball.x + 8) : Math.min(base.x + 10, this.ball.x - 8);
                        const dropY = lerp(base.y, this.ball.y, 0.28);
                        this._steerToward(p, clamp(dropX, 12, 88), clamp(dropY, 16, 84), 0.78);
                        continue;
                    }

                    // Trigger diagonal run in behind for wingers when ST is dropping short!
                    if ((p.role === 'LW' || p.role === 'RW') && p.runBehindTimer <= 0 && p.runCooldown <= 0) {
                        const st = this.players.find(q => q.teamId === p.teamId && q.role === 'ST');
                        const stDropped = Boolean(st && st._isDroppingShort);
                        if ((stDropped || (ballProgAtt > 40 && ballProgAtt < 80)) && Math.random() < (stDropped ? 0.08 : 0.015) * (0.7 + p.pace / 140)) {
                            p.runBehindTimer = 30;
                            p.runCooldown = 50;
                        }
                    }

                    // Timed run in behind for central strikers
                    if (p.role === 'ST' && p.runBehindTimer <= 0 && p.runCooldown <= 0) {
                        if (ballProgAtt > 36 && ballProgAtt < 82 && Math.random() < 0.018 * (0.7 + p.pace / 140)) {
                            p.runBehindTimer = 26;
                            p.runCooldown = 55;
                        }
                    }

                    if (p.runBehindTimer > 0) {
                        const runX = isHome ? Math.min(offsideX - 0.6, 93) : Math.max(offsideX + 0.6, 7);
                        // Wingers cut diagonally toward the central channel vacated by the dropping ST!
                        let runY = base.y;
                        if (p.role === 'LW') runY = lerp(base.y, 40, 0.55);
                        else if (p.role === 'RW') runY = lerp(base.y, 60, 0.55);
                        else if (p.role === 'ST') runY = clamp(50 + Math.sin(this.tickCount * 0.05) * 7, 36, 64);
                        this._steerToward(p, runX, clamp(runY, 10, 90), 1.0);
                        continue;
                    }

                    // Build-up passing lane support: when GK or another CB has the ball,
                    // split wider & open a clean passing angle instead of standing on top of them!
                    const carrier = this.ball.owner;
                    if (carrier && carrier.teamId === p.teamId && (carrier.position === 'GK' || carrier.role === 'CB')) {
                        if (p.role === 'CB') {
                            const splitY = p.homeSlotY < 50 ? 28 : 72;
                            const splitX = carrier.position === 'GK' ? (isHome ? 18 : 82) : (isHome ? clamp(carrier.x + 2, 16, 40) : clamp(carrier.x - 2, 60, 84));
                            this._steerToward(p, splitX, splitY, 0.72);
                            continue;
                        }
                        if (p.role === 'DM' || (p.position === 'MF' && p.slotIdx === 1)) {
                            const showX = isHome ? clamp(carrier.x + 14, 24, 52) : clamp(carrier.x - 14, 48, 76);
                            const showY = clamp(50 + (carrier.y < 50 ? 8 : -8), 34, 66);
                            this._steerToward(p, showX, showY, 0.74);
                            continue;
                        }
                    }

                    // Keep attackers naturally onside
                    let tx = base.x;
                    if (p.position === 'FW') {
                        tx = isHome ? Math.min(tx, offsideX - 1.0) : Math.max(tx, offsideX + 1.0);
                    }
                    this._steerToward(p, clamp(tx, 5, 95), base.y, 0.68);
                } else {
                    // Defending: press, cover shadow, or hold compact block
                    const isHome = p.teamId === 'home';
                    const ownGoalX = isHome ? 0 : 100;
                    const fwd = isHome ? 1 : -1;

                    // Active pass interception: sprint straight into the rolling ball's path!
                    if (p === passInterceptor) {
                        const ix = clamp(this.ball.x + this.ball.vx * 0.8, 2, 98);
                        const iy = clamp(this.ball.y + this.ball.vy * 0.8, 2, 98);
                        this._steerToward(p, ix, iy, 1.02, true);
                        continue;
                    }

                    if (p === presser1 || p === presser2) {
                        // Goal-side jockey angle between ball and own goal
                        // On flanks, presser2 covers the inside lane instead of swarming the touchline!
                        const toGoalX = ownGoalX - this.ball.x;
                        const toGoalY = 50 - this.ball.y;
                        const len = Math.max(1, hypot2(toGoalX, toGoalY));
                        const jockeyDist = p === presser1 ? 1.4 : (ballOnFlank ? 6.2 : 4.5);
                        const tx = this.ball.x + (toGoalX / len) * jockeyDist;
                        const ty = this.ball.y + (toGoalY / len) * jockeyDist;
                        this._steerToward(p, clamp(tx, 4, 96), clamp(ty, 4, 96), p === presser1 ? 0.98 : 0.84, p === presser1);
                        continue;
                    }

                    // Keep CBs anchored inside the central corridor when ball is on the flank
                    if (ballOnFlank && p.role === 'CB') {
                        const guardY = clamp(lerp(p.homeSlotY, 50 + (this.ball.y < 50 ? -8 : 8), 0.45), 32, 68);
                        this._steerToward(p, base.x, guardY, 0.72);
                        continue;
                    }

                    // ONLY the single designated stepUpDefender steps up to delay/confront the ball carrier!
                    // The partner CB drops slightly to cover the channel behind them (real CB partnership).
                    if (p === stepUpDefender && !presser1) {
                        const toGoalX = ownGoalX - this.ball.x;
                        const toGoalY = 50 - this.ball.y;
                        const len = Math.max(1, hypot2(toGoalX, toGoalY));
                        const tx = this.ball.x + (toGoalX / len) * 1.4;
                        const ty = this.ball.y + (toGoalY / len) * 1.4;
                        this._steerToward(p, clamp(tx, 3, 97), clamp(ty, 4, 96), 0.92);
                        continue;
                    }
                    if (p.role === 'CB' && stepUpDefender && stepUpDefender.role === 'CB' && p !== stepUpDefender) {
                        // Partner CB covers the space behind the stepping-up CB
                        const coverX = isHome ? Math.max(8, Math.min(base.x, stepUpDefender.x - 3.5)) : Math.min(92, Math.max(base.x, stepUpDefender.x + 3.5));
                        const coverY = lerp(50, base.y, 0.45);
                        this._steerToward(p, coverX, coverY, 0.78);
                        continue;
                    }

                    // Defenders track OTHER dangerous runners near their zone (NEVER pile onto the ball carrier!)
                    if (p.position === 'DF' || p.role === 'DM') {
                        let danger = null;
                        let bestD = 14;
                        for (let j = 0; j < this.players.length; j++) {
                            const o = this.players[j];
                            if (o.teamId === p.teamId || o.position === 'GK') continue;
                            // Crucial: do NOT pick the ball carrier or someone standing right on top of them!
                            if (o === this.ball.owner) continue;
                            if (this.ball.owner && hypot2(o.x - this.ball.owner.x, o.y - this.ball.owner.y) < 6.0) continue;
                            const distToSlot = hypot2(o.x - base.x, o.y - base.y);
                            const threatening = isHome ? (o.x < 52) : (o.x > 48);
                            if (threatening && distToSlot < bestD) {
                                bestD = distToSlot;
                                danger = o;
                            }
                        }
                        if (danger) {
                            // Stay slightly goal-side of the runner
                            const tx = danger.x - fwd * 2.2;
                            const ty = lerp(danger.y, 50, 0.08);
                            this._steerToward(p, clamp(tx, 4, 96), clamp(ty, 5, 95), 0.84);
                            continue;
                        }
                    }

                    // Anti-swarm guard: non-pressers hold cover space at least ~6.5 units away from the ball carrier
                    let holdX = base.x;
                    let holdY = base.y;
                    if (presser1 && this.ball.owner) {
                        const dxB = holdX - this.ball.owner.x;
                        const dyB = holdY - this.ball.owner.y;
                        const dB = hypot2(dxB, dyB);
                        if (dB < 6.5) {
                            const nx = dB > 0.1 ? dxB / dB : -fwd;
                            const ny = dB > 0.1 ? dyB / dB : (p.y < 50 ? 1 : -1);
                            holdX = clamp(this.ball.owner.x + nx * 7.0, 4, 96);
                            holdY = clamp(this.ball.owner.y + ny * 7.0, 6, 94);
                        }
                    }
                    this._steerToward(p, holdX, holdY, 0.65);
                }
            }
        }

        _updateGKOffBall(gk) {
            const isHome = gk.teamId === 'home';
            const goalX = isHome ? 0 : 100;
            const lineX = isHome ? 3.5 : 96.5;

            // Active dive toward incoming shot
            if (this.ball.isShot && this.ball.state === V4BallState.IN_FLIGHT && gk.gkDiveTimer > 0) {
                if (gk.gkReactDelay > 0) {
                    this._steerToward(gk, lineX, gk.y, 0.25);
                } else {
                    const diveUrgency = 1.0 + ((gk.gkDiving || gk.rating) - 65) * 0.008;
                    this._steerToward(gk, lineX, gk.gkDiveTargetY, clamp(diveUrgency, 0.9, 1.35));
                }
                return;
            }

            // Smart angle-narrowing positioning on the arc between ball and goal center
            const dx = this.ball.x - goalX;
            const dy = this.ball.y - 50;
            const dist = Math.max(1, hypot2(dx, dy));
            const outDist = clamp(dist * 0.14, 3.0, 7.8);
            const tx = clamp(goalX + (dx / dist) * outDist, isHome ? 2.6 : 90.0, isHome ? 10.0 : 97.4);
            const ty = clamp(50 + (dy / dist) * (outDist * 0.85), GOAL_Y_MIN + 0.5, GOAL_Y_MAX - 0.5);
            this._steerToward(gk, tx, ty, 0.72);
        }

        // ---------------------------------------------------------------------
        // Physics Integration (NO Teleporting!)
        // ---------------------------------------------------------------------
        _steerToward(p, tx, ty, effort, urgentChase) {
            const dx = tx - p.x;
            const dy = ty - p.y;
            const d = hypot2(dx, dy);
            if (d < 0.25) {
                // Gently face ball when holding position
                const bAngle = Math.atan2(this.ball.y - p.y, this.ball.x - p.x);
                p.facing += clamp(wrapAngle(bAngle - p.facing), -0.22, 0.22);
                return;
            }

            const desiredAngle = Math.atan2(dy, dx);
            const diff = wrapAngle(desiredAngle - p.facing);
            const tr = p.turnRate() * (urgentChase ? 1.5 : 1.0);
            p.facing = wrapAngle(p.facing + clamp(diff, -tr, tr));

            // Urgent ball chasing NEVER brakes or hesitates/spins in place!
            const turnPenalty = urgentChase
                ? 1.0 - Math.min(0.20, Math.abs(diff) / Math.PI * 0.25)
                : 1.0 - Math.min(0.45, Math.abs(diff) / Math.PI * 0.55);
            const arriveScale = urgentChase ? 1.0 : (d < 2.5 ? (d / 2.5) : 1.0);
            const accel = (0.30 + (p.eff('pace') / 100) * 0.24) * clamp(effort, 0.15, 1.35) * turnPenalty * arriveScale;

            p.ax += (dx / d) * accel;
            p.ay += (dy / d) * accel;
        }

        _applySeparationForces() {
            const minTeam = 3.4;
            const minOpp = 1.85;
            const b = this.ball;
            const contestingBall = b.state === V4BallState.LOOSE || (b.state === V4BallState.IN_FLIGHT && !b.isShot);
            for (let i = 0; i < this.players.length; i++) {
                const a = this.players[i];
                for (let j = i + 1; j < this.players.length; j++) {
                    const bP = this.players[j];
                    const same = a.teamId === bP.teamId;
                    // Real 50/50 duels: NEVER push opponents apart when contesting the ball!
                    if (!same && contestingBall) {
                        const aNear = hypot2(a.x - b.x, a.y - b.y) < 3.5;
                        const bNear = hypot2(bP.x - b.x, bP.y - b.y) < 3.5;
                        if (aNear || bNear) continue;
                    }
                    const minD = same ? minTeam : minOpp;
                    const dx = bP.x - a.x;
                    const dy = bP.y - a.y;
                    const d = hypot2(dx, dy);
                    if (d < minD && d > 0.01) {
                        const nx = dx / d;
                        const ny = dy / d;
                        const overlap = (minD - d) / minD;
                        if (same) {
                            const f = overlap * 0.22;
                            a.ax -= nx * f;
                            a.ay -= ny * f;
                            bP.ax += nx * f;
                            bP.ay += ny * f;
                        } else {
                            // Physical strength decides who holds their ground!
                            const pa = Math.max(20, a.eff('physical'));
                            const pb = Math.max(20, bP.eff('physical'));
                            const ratioA = pb / (pa + pb);
                            const ratioB = pa / (pa + pb);
                            const f = overlap * 0.28;
                            a.ax -= nx * f * ratioA;
                            a.ay -= ny * f * ratioA;
                            bP.ax += nx * f * ratioB;
                            bP.ay += ny * f * ratioB;
                        }
                    }
                }
            }
        }

        _integratePlayer(p) {
            // Drag/inertia
            p.vx = p.vx * 0.72 + p.ax;
            p.vy = p.vy * 0.72 + p.ay;

            const maxS = p.maxSpeed() * (p === this.ball.owner ? 0.90 + (p.eff('dribbling') / 100) * 0.08 : 1.0);
            const spd = hypot2(p.vx, p.vy);
            if (spd > maxS) {
                const s = maxS / spd;
                p.vx *= s;
                p.vy *= s;
            } else if (spd < 0.015) {
                p.vx = 0;
                p.vy = 0;
            }

            p.x = clamp(p.x + p.vx, 1.5, 98.5);
            p.y = clamp(p.y + p.vy, 1.5, 98.5);
        }

        // ---------------------------------------------------------------------
        // Ball Physics, Out-of-Bounds, Goal Detection
        // ---------------------------------------------------------------------
        _updateBall() {
            const b = this.ball;
            if (b.state === V4BallState.CONTROLLED && b.owner) {
                // Ball sits naturally just ahead of the carrier's feet in facing direction
                const lead = 0.85;
                b.x = clamp(b.owner.x + Math.cos(b.owner.facing) * lead, 0.8, 99.2);
                b.y = clamp(b.owner.y + Math.sin(b.owner.facing) * lead, 0.8, 99.2);
                b.vx = b.owner.vx;
                b.vy = b.owner.vy;
                b.z = 0;
                return;
            }

            if (b.state !== V4BallState.IN_FLIGHT && b.state !== V4BallState.LOOSE) return;

            b.ageInFlight++;
            const prevX = b.x;
            b.x += b.vx;
            b.y += b.vy;
            b.z += b.vz;

            // Gravity & grass bounce
            if (b.z > 0 || b.vz > 0) {
                b.vz -= 0.14;
                if (b.z <= 0) {
                    b.z = 0;
                    b.vz = Math.abs(b.vz) > 0.25 ? -b.vz * 0.45 : 0;
                }
            }

            // Realistic grass friction (stops ice-skating & cuts awkward loose-ball rolling!)
            const drag = b.z > 0.08 ? 0.972 : 0.885;
            b.vx *= drag;
            b.vy *= drag;

            const spd = hypot2(b.vx, b.vy);
            if (b.z <= 0.05 && spd < 0.14) {
                b.vx = 0;
                b.vy = 0;
                if (b.state === V4BallState.IN_FLIGHT && !b.isShot) {
                    b.state = V4BallState.LOOSE;
                }
            } else if (b.state === V4BallState.IN_FLIGHT && b.z <= 0.1 && spd < 0.55 && !b.isShot) {
                b.state = V4BallState.LOOSE;
            }

            // Goal check (crossing x = 0 or x = 100 inside posts & under crossbar)
            const crossedRight = prevX < 100 && b.x >= 100;
            const crossedLeft = prevX > 0 && b.x <= 0;

            if (crossedRight || crossedLeft) {
                const scoringTeam = crossedRight ? 'home' : 'away';
                const inPosts = b.y >= GOAL_Y_MIN && b.y <= GOAL_Y_MAX;
                const underBar = b.z <= GOAL_CROSSBAR_Z;

                if (inPosts && underBar && b.isShot) {
                    // Check physical GK reach at the goal line!
                    const defTeam = scoringTeam === 'home' ? 'away' : 'home';
                    const gk = this.players.find(q => q.teamId === defTeam && q.position === 'GK');
                    if (gk && gk.gkReactDelay <= 0) {
                        const gkReach = 1.65 + ((gk.gkDiving || gk.rating) - 60) * 0.025 + ((gk.gkReflexes || gk.rating) - 60) * 0.020;
                        const dGK = Math.abs(gk.y - b.y);
                        if (dGK <= gkReach) {
                            this._handleGKSave(gk, b);
                            return;
                        }
                    }

                    // GOAL!
                    this._handleGoal(scoringTeam, b);
                    return;
                }

                // Missed shot or out over goal line -> goal kick / corner kick
                if (b.isShot) {
                    this.eventsQueue.push({
                        type: 'miss',
                        shooter: b.shotShooter ? b.shotShooter.name : '선수',
                        team: b.shotShooter ? b.shotShooter.teamId : this.possessionTeam
                    });
                }
                const defTeam = crossedRight ? 'away' : 'home';
                const attTeam = crossedRight ? 'home' : 'away';
                if (b.lastOwner && b.lastOwner.teamId === defTeam) {
                    this._restartCorner(attTeam, crossedRight ? 98.5 : 1.5, b.y < 50 ? 1.5 : 98.5);
                } else {
                    this._restartGoalKick(defTeam);
                }
                return;
            }

            // Touchline out-of-bounds -> quick throw-in restart
            if (b.y <= 0.2 || b.y >= 99.8) {
                const opp = (b.lastOwner && b.lastOwner.teamId === 'home') ? 'away' : 'home';
                this._restartThrowIn(opp, clamp(b.x, 4, 96), b.y < 50 ? 2.0 : 98.0);
            }
        }

        _handleGKSave(gk, b) {
            const shooter = b.shotShooter;
            if (shooter) this.stats[shooter.teamId].onTarget++;

            // Clean catch vs parry rebound based on GK handling stat
            const handling = gk.gkHandling || gk.rating;
            const catchChance = clamp(0.32 + (handling - 60) * 0.011, 0.25, 0.72);

            this.eventsQueue.push({
                type: 'save',
                gk: gk.name,
                shooter: shooter ? shooter.name : '선수',
                team: gk.teamId
            });

            if (Math.random() < catchChance) {
                b.attach(gk);
                gk.touchCooldown = 7;
                this.possessionTeam = gk.teamId;
            } else {
                // Realistic parry rebound into the box
                const outDir = gk.teamId === 'home' ? 1 : -1;
                b.state = V4BallState.LOOSE;
                b.isShot = false;
                b.x = gk.x + outDir * 1.4;
                b.y = gk.y;
                b.z = 0.45;
                b.vx = outDir * (0.85 + Math.random() * 0.65);
                b.vy = (Math.random() - 0.5) * 1.4;
                b.vz = 0.25;
                b.lastOwner = gk;
            }
        }

        _handleGoal(scoringTeam, b) {
            if (scoringTeam === 'home') this.homeScore++;
            else this.awayScore++;
            this.stats[scoringTeam].goals++;
            this.stats[scoringTeam].onTarget++;

            const scorerName = b.shotShooter ? b.shotShooter.name : '선수';
            this.lastScorerTeam = scoringTeam;
            this.lastScorerName = scorerName;
            this.celebrationTimer = 14;
            b.state = V4BallState.DEAD;
            b.isShot = false;
            b.vx = 0; b.vy = 0; b.vz = 0;

            this.eventsQueue.push({
                type: 'goal',
                scorer: scorerName,
                assister: b.shotAssister || null,
                team: scoringTeam,
                xg: Number((b.shotXG || 0).toFixed(2))
            });
        }

        // Quick, non-teleporting restarts for MVP open-play flow
        _restartGoalKick(teamId) {
            const gk = this.players.find(q => q.teamId === teamId && q.position === 'GK');
            if (!gk) return;
            this.ball.attach(gk);
            gk.touchCooldown = 6;
            this.possessionTeam = teamId;
        }

        _restartThrowIn(teamId, x, y) {
            const mates = this.players.filter(q => q.teamId === teamId && q.position !== 'GK');
            mates.sort((a, b) => hypot2(a.x - x, a.y - y) - hypot2(b.x - x, b.y - y));
            const taker = mates[0];
            if (!taker) return;
            // Award ball cleanly to nearest teammate of the entitled team (no opponent steal!)
            this.ball.x = x;
            this.ball.y = y;
            this.ball.attach(taker);
            this.ball.offsideReceiver = null;
            taker.touchCooldown = 3;
            this.possessionTeam = teamId;
            this.eventsQueue.push({
                type: 'throwin',
                team: teamId,
                player: taker.name,
                desc: `스로인 (${taker.name})`
            });
        }

        _restartCorner(teamId, x, y) {
            const mates = this.players.filter(q => q.teamId === teamId && q.position !== 'GK');
            mates.sort((a, b) => hypot2(a.x - x, a.y - y) - hypot2(b.x - x, b.y - y));
            const taker = mates[0];
            if (!taker) return;
            // Award corner cleanly & nudge teammates/defenders smoothly toward box targets
            const isHome = teamId === 'home';
            const boxX = isHome ? 89 : 11;
            mates.slice(1).forEach(m => {
                if (m.position === 'FW' || m.role === 'CB' || m.role === 'AM') {
                    m.intent = 'runBehind';
                    m.runBehindTimer = 18;
                    m.vx += (boxX - m.x) * 0.04;
                    m.vy += ((46 + Math.random() * 8) - m.y) * 0.04;
                }
            });
            this.ball.x = x;
            this.ball.y = y;
            this.ball.attach(taker);
            this.ball.offsideReceiver = null;
            taker.touchCooldown = 3;
            this.possessionTeam = teamId;
            this.eventsQueue.push({ type: 'corner', team: teamId, player: taker.name });
        }

        // ---------------------------------------------------------------------
        // Physical Contests: Interception, First-Touch Control, Tackles, Blocks
        // ---------------------------------------------------------------------
        _resolveContests() {
            const b = this.ball;

            // 1. In-flight shot block by defenders
            if (b.state === V4BallState.IN_FLIGHT && b.isShot && b.ageInFlight >= 1) {
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p === b.lastOwner || p.teamId === (b.lastOwner ? b.lastOwner.teamId : null)) continue;
                    if (p.position === 'GK') continue;
                    const d = hypot2(p.x - b.x, p.y - b.y);
                    const blockReach = 1.45 + (p.eff('defending') / 100) * 0.45 + (hasTrait(p, ['가로막기']) ? 0.35 : 0);
                    if (d <= blockReach && b.z <= 2.1) {
                        b.state = V4BallState.LOOSE;
                        b.isShot = false;
                        b.vx = -b.vx * 0.24 + (Math.random() - 0.5) * 0.9;
                        b.vy = -b.vy * 0.24 + (Math.random() - 0.5) * 0.9;
                        b.vz = 0.32;
                        b.lastOwner = p;
                        this.eventsQueue.push({ type: 'block', blocker: p.name, shooter: b.shotShooter ? b.shotShooter.name : '선수', team: p.teamId });
                        return;
                    }
                }
            }

            // 2. Ball reception & interception (NO magnetic teleport snap!)
            if (b.state === V4BallState.IN_FLIGHT || b.state === V4BallState.LOOSE) {
                const contenders = [];
                for (let i = 0; i < this.players.length; i++) {
                    const p = this.players[i];
                    if (p === b.lastOwner && b.ageInFlight < 4) continue;
                    if (b.isShot && p.position !== 'GK') continue;
                    const d = hypot2(p.x - b.x, p.y - b.y);
                    const maxZ = p.position === 'GK' ? 2.6 : (hasTrait(p, ['정교한 헤더', '공중의 성벽']) ? 2.2 : 1.85);
                    if (b.z > maxZ) continue;
                    const isLooseBall = b.state === V4BallState.LOOSE;
                    const reach = p.position === 'GK'
                        ? 2.40
                        : (isLooseBall
                            ? (2.25 + (p.eff('physical') / 100) * 0.45)
                            : (p === b.intendedReceiver
                                ? (2.35 + (p.eff('dribbling') / 100) * 0.55)
                                : (1.28 + (p.eff('defending') / 100) * 0.42 + (hasTrait(p, ['가로채기', '예측']) ? 0.35 : 0))));
                    if (d <= reach) {
                        contenders.push({ p, d });
                    }
                }

                if (contenders.length > 0) {
                    // Aerial duel or foot race decided by distance + physical + defending/dribbling
                    contenders.sort((a, b2) => {
                        const scoreA = -a.d + (a.p.eff('physical') * 0.012) + (a.p.eff('defending') * 0.008) + (hasTrait(a.p, ['정교한 헤더', '공중의 성벽', '가로채기']) ? 0.45 : 0);
                        const scoreB = -b2.d + (b2.p.eff('physical') * 0.012) + (b2.p.eff('defending') * 0.008) + (hasTrait(b2.p, ['정교한 헤더', '공중의 성벽', '가로채기']) ? 0.45 : 0);
                        return scoreB - scoreA;
                    });

                    const winner = contenders[0].p;
                    const isPassSuccess = b.lastOwner && winner.teamId === b.lastOwner.teamId;
                    if (isPassSuccess) {
                        this.stats[winner.teamId].passOk++;
                    } else if (b.lastOwner) {
                        this.stats[winner.teamId].interceptions++;
                        this.eventsQueue.push({ type: 'tackle', player: winner.name, team: winner.teamId, desc: `${winner.name}, 패스 차단!` });
                    }

                    // Human rhythm: calm possession when unpressured (gives overlaps & runs time!),
                    // fast 1-2 touch tempo when tightly pressed or attacking in transition!
                    const nearOpp = this._nearestOpponent(winner);
                    const highPress = nearOpp && nearOpp.dist < 4.2;
                    const winProf = getTacticProfileV4(this.teamTactics[winner.teamId]);
                    const tempoHold = winProf.tempo < 0.80 ? 2 : (winProf.tempo < 0.92 ? 1 : 0);
                    const touchBase = hasTrait(winner, ['퍼스트 터치', '압박 면제']) ? 2 : 3;
                    const touchTime = highPress
                        ? clamp(Math.round(2.0 - (winner.eff('dribbling') >= 82 ? 1 : 0)), 1, 2)
                        : clamp(touchBase + tempoHold + Math.round(1.5 - (winner.eff('dribbling') / 100) * 1.2), 3, 7);

                    // Check real offside whistle when receiver actually touches the ball
                    if (b.offsideReceiver && winner === b.offsideReceiver) {
                        const defTeam = winner.teamId === 'home' ? 'away' : 'home';
                        const defLine = this.players.filter(q => q.teamId === defTeam && q.position === 'DF');
                        const fkTaker = defLine[0] || this.players.find(q => q.teamId === defTeam && q.position === 'GK');
                        b.offsideReceiver = null;
                        this.eventsQueue.push({
                            type: 'foul',
                            player: winner.name,
                            team: winner.teamId,
                            desc: `🚩 오프사이드! ${winner.name}`
                        });
                        if (fkTaker) {
                            b.attach(fkTaker);
                            fkTaker.touchCooldown = 5;
                            this.possessionTeam = defTeam;
                        }
                        return;
                    }
                    b.offsideReceiver = null;

                    // Preserve sprint momentum when receiving a through ball or running in stride!
                    const wasThrough = Boolean(b.isThrough);
                    const recHome = winner.teamId === 'home';
                    const recFwdSpd = recHome ? winner.vx : -winner.vx;
                    const inStride = wasThrough || (isPassSuccess && recFwdSpd > 0.55);

                    b.attach(winner);
                    if (inStride) {
                        winner.touchCooldown = 1;
                        winner.intent = 'carry';
                        winner.intentTimer = 5;
                        winner.intentTargetX = clamp(winner.x + (recHome ? 12 : -12), 4, 96);
                        winner.intentTargetY = clamp(winner.y + winner.vy * 4, 6, 94);
                    } else {
                        winner.touchCooldown = touchTime;
                        winner.intent = 'idle';
                        winner.intentTimer = 0;
                    }
                    this.possessionTeam = winner.teamId;
                    return;
                }
            }

            // 3. Standing tackle on the current ball carrier
            if (b.state === V4BallState.CONTROLLED && b.owner) {
                const carrier = b.owner;
                if (carrier.kickCooldown > 0) return;

                for (let i = 0; i < this.players.length; i++) {
                    const def = this.players[i];
                    if (def.teamId === carrier.teamId || def.position === 'GK') continue;
                    if (def.tackleCooldown > 0) continue;

                    const d = hypot2(def.x - carrier.x, def.y - carrier.y);
                    const tackleRange = 2.25 + (def.eff('defending') / 100) * 0.65;
                    if (d > tackleRange) continue;

                    // Duel formula directly using defending+physical vs dribbling+physical+pace
                    const defPower = def.eff('defending') * 0.58 + def.eff('physical') * 0.28 + def.eff('pace') * 0.14 + (hasTrait(def, ['견제', '예측', '슬라이딩 태클']) ? 6 : 0);
                    const attPower = carrier.eff('dribbling') * 0.50 + carrier.eff('physical') * 0.26 + carrier.eff('pace') * 0.24 + (hasTrait(carrier, ['압박 면제', '테크니션']) ? 5 : 0);
                    // Carrying into multiple defenders makes losing the ball far more likely
                    const crowdBonus = Math.max(0, this._countOpponentsNear(carrier, 6.5) - 1) * 0.12;
                    const winProb = clamp(0.50 + (defPower - attPower) * 0.014 + crowdBonus, 0.22, 0.86);

                    def.tackleCooldown = 9;
                    if (Math.random() < winProb) {
                        this.stats[def.teamId].tackles++;
                        // Near touchlines, defenders often knock the ball out for a throw-in!
                        if ((carrier.y < 15 || carrier.y > 85) && Math.random() < 0.42) {
                            this.eventsQueue.push({
                                type: 'tackle',
                                player: def.name,
                                team: def.teamId,
                                desc: `${def.name}, 터치라인 밖으로 걷어냅니다!`
                            });
                            this._restartThrowIn(carrier.teamId, clamp(carrier.x, 5, 95), carrier.y < 50 ? 2.0 : 98.0);
                            return;
                        }
                        b.attach(def);
                        def.touchCooldown = 2;
                        def.kickCooldown = 3;
                        carrier.tackleCooldown = 18; // brief recovery so carrier doesn't instantly re-steal
                        this.possessionTeam = def.teamId;
                        this.eventsQueue.push({
                            type: 'tackle',
                            player: def.name,
                            team: def.teamId,
                            desc: `${def.name}, ${carrier.name}의 공을 깔끔하게 빼앗습니다!`
                        });
                        return;
                    } else {
                        // Failed tackle: realistic foul frequency (yellow card / free kick / penalty!)
                        const defStaminaPenalty = (100 - def.stamina) * 0.0012;
                        const foulProb = clamp(0.26 + (76 - def.eff('defending')) * 0.003 + (def.eff('physical') - 74) * 0.0015 + defStaminaPenalty, 0.16, 0.46);
                        if (Math.random() < foulProb) {
                            const defHome = def.teamId === 'home';
                            const inOwnBox = (defHome ? carrier.x < 17 : carrier.x > 83) && Math.abs(carrier.y - 50) < 22;
                            this.eventsQueue.push({ type: 'foul', fouler: def.name, fouled: carrier.name, team: def.teamId });
                            if (Math.random() < 0.20) {
                                this.eventsQueue.push({ type: 'yellowcard', player: def.name, team: def.teamId });
                            }
                            if (inOwnBox) {
                                // Real physical penalty shot from the spot!
                                const oppTeam = def.teamId === 'home' ? 'away' : 'home';
                                const pkX = oppTeam === 'home' ? 88.5 : 11.5;
                                this.ball.x = pkX;
                                this.ball.y = 50;
                                this.ball.attach(carrier);
                                this.eventsQueue.push({ type: 'freekick', team: oppTeam, player: carrier.name, desc: `⚠️ 페널티킥 선언! ${carrier.name} 준비!` });
                                this._executeShot(carrier, def.teamId, 0.76);
                                return;
                            }
                            this.eventsQueue.push({ type: 'freekick', team: carrier.teamId, player: carrier.name });
                            b.attach(carrier);
                            carrier.touchCooldown = 5;
                            def.tackleCooldown = 22;
                            return;
                        }
                        if (Math.random() < 0.22) {
                            // Carrier beats defender with a dribble move
                            this.eventsQueue.push({
                                type: 'dribble',
                                player: carrier.name,
                                defender: def.name,
                                team: carrier.teamId,
                                desc: `${carrier.name}, 드리블로 ${def.name}을(를) 제칩니다!`
                            });
                        }
                    }
                }
            }
        }

        // ---------------------------------------------------------------------
        // Helpers
        // ---------------------------------------------------------------------
        _nearestOpponent(p) {
            let best = null;
            let bestD = 999;
            for (let i = 0; i < this.players.length; i++) {
                const q = this.players[i];
                if (q.teamId === p.teamId || q.position === 'GK') continue;
                const d = hypot2(q.x - p.x, q.y - p.y);
                if (d < bestD) {
                    bestD = d;
                    best = q;
                }
            }
            return best ? { player: best, dist: bestD } : null;
        }

        _countOpponentsNear(p, radius) {
            let count = 0;
            for (let i = 0; i < this.players.length; i++) {
                const q = this.players[i];
                if (q.teamId === p.teamId || q.position === 'GK') continue;
                if (hypot2(q.x - p.x, q.y - p.y) <= radius) count++;
            }
            return count;
        }

        _countOpponentsInCone(p, tx, ty, maxDist, cosHalfAngle) {
            const dx = tx - p.x;
            const dy = ty - p.y;
            const len = Math.max(0.01, hypot2(dx, dy));
            const ux = dx / len;
            const uy = dy / len;
            let count = 0;
            for (let i = 0; i < this.players.length; i++) {
                const q = this.players[i];
                if (q.teamId === p.teamId || q.position === 'GK') continue;
                const ox = q.x - p.x;
                const oy = q.y - p.y;
                const d = hypot2(ox, oy);
                if (d > maxDist || d < 0.1) continue;
                const dot = (ox / d) * ux + (oy / d) * uy;
                if (dot >= cosHalfAngle) count++;
            }
            return count;
        }

        _stepCelebration() {
            const targetX = this.lastScorerTeam === 'home' ? 84 : 16;
            const targetY = 50;
            for (let i = 0; i < this.players.length; i++) {
                const p = this.players[i];
                if (p.teamId === this.lastScorerTeam && p.name === this.lastScorerName) {
                    this._steerToward(p, targetX, targetY, 0.85);
                } else if (p.teamId === this.lastScorerTeam && p.position !== 'GK') {
                    this._steerToward(p, lerp(p.x, targetX, 0.35), lerp(p.y, targetY, 0.35), 0.55);
                } else {
                    p.vx *= 0.82;
                    p.vy *= 0.82;
                    p.ax = 0;
                    p.ay = 0;
                }
                this._integratePlayer(p);
            }
        }

        // ---------------------------------------------------------------------
        // Snapshot & Compatibility API
        // ---------------------------------------------------------------------
        getSnapshot() {
            const homeTotal = Math.max(1, this.stats.home.possTicks + this.stats.away.possTicks);
            return {
                ball: {
                    x: this.ball.x,
                    y: this.ball.y,
                    z: this.ball.z,
                    state: this.ball.state
                },
                players: this.players.map(p => ({
                    id: p.id,
                    name: p.name,
                    x: p.x,
                    y: p.y,
                    teamId: p.teamId,
                    hasBall: this.ball.owner === p,
                    stamina: p.stamina,
                    position: p.position,
                    role: p.role,
                    facing: p.facing
                })),
                events: this.eventsQueue.slice(),
                isCelebration: this.celebrationTimer > 0,
                isSuspense: false,
                phase: this.ball.isShot ? 'shot' : 'open_play',
                possessionTeam: this.possessionTeam,
                stats: {
                    home: Object.assign({}, this.stats.home, { possPct: Math.round((this.stats.home.possTicks / homeTotal) * 100) }),
                    away: Object.assign({}, this.stats.away, { possPct: Math.round((this.stats.away.possTicks / homeTotal) * 100) })
                }
            };
        }

        recalculateStaminaOnSub(playerOut) {
            if (!playerOut) return;
            const p = this.players.find(q => q.name === playerOut.name || (q.position === playerOut.position && q.stamina < 95));
            if (p) p.stamina = 100;
        }

        startExitAnimation() {
            this.exitAnimActive = true;
            this.exitAnimTicks = 0;
            this.exitAnimDone = false;
        }

        updatePostMatch() {
            this.exitAnimTicks++;
            if (this.exitAnimTicks >= 60) this.exitAnimDone = true;
            return this.getSnapshot();
        }

        isExitAnimationDone() {
            return this.exitAnimDone;
        }
    }

    // Export for browser & Node.js
    global.MatchEngineV4 = MatchEngineV4;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { MatchEngineV4, V4BallState };
    }
})(typeof window !== 'undefined' ? window : globalThis);
