import { useState, useEffect, useRef, useCallback } from "react";

const COLS = 3;
const ROWS = 3;
const TOTAL = COLS * ROWS;

// Grid zone on court (normalized 0–1). Ball must land here to hit a panel.
const GRID_Y_START = 0.18;
const GRID_Y_END   = 0.82;
const GRID_ROW_H   = (GRID_Y_END - GRID_Y_START) / ROWS; // height per row

function initPanels() {
  return Array(TOTAL).fill(true); // true = intact
}

function initState() {
  return {
    panels: [initPanels(), initPanels()], // [p1panels, p2panels]
    ballX: 0.5,
    ballY: 0.5,
    ballDX: 0.038,
    ballDY: 0.025,
    playerX: [0.08, 0.92],
    playerY: [0.5, 0.5],
    phase: "rally", // rally | smashout | gameover
    smashoutPlayer: null, // who triggered smashout (0 or 1)
    winner: null,
    log: ["🎮 SMASHOUT — Game Start! First to knock all panels wins!"],
    tick: 0,
    lastHit: null,
    smashoutHits: 0,
    ballTrail: [],
    flashPanel: null, // { player, idx, type: 'break'|'restore' }
    rallyCount: 0,
    serving: 0,
  };
}

function checkSmashout(panels) {
  const allGone = panels.every((p) => !p);
  if (allGone) return "all";
  for (let r = 0; r < ROWS; r++) {
    const row = panels.slice(r * COLS, r * COLS + COLS);
    if (row.every((p) => !p)) return `row${r}`;
  }
  return false;
}

function PanelGrid({ panels, side, flashPanel, smashout }) {
  const colors = [
    "#ff3864", "#ff6b35", "#ffe347",
    "#3bff8a", "#00d4ff", "#c77dff",
    "#ff3864", "#00d4ff", "#ffe347",
  ];
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: `repeat(${COLS}, 1fr)`,
      gap: "4px",
      padding: "6px",
      background: "rgba(0,0,0,0.5)",
      border: smashout ? "2px solid #ffe347" : "2px solid rgba(255,255,255,0.1)",
      borderRadius: "6px",
      boxShadow: smashout ? "0 0 20px #ffe347, 0 0 40px #ffe34788" : "none",
      transition: "box-shadow 0.3s",
    }}>
      {panels.map((intact, i) => {
        const isFlashing = flashPanel && flashPanel.player === side && flashPanel.idx === i;
        const color = colors[i];
        return (
          <div key={i} style={{
            width: "28px", height: "28px",
            borderRadius: "4px",
            background: intact
              ? `${color}`
              : "rgba(255,255,255,0.05)",
            border: intact
              ? `1px solid ${color}`
              : "1px solid rgba(255,255,255,0.08)",
            boxShadow: intact
              ? `0 0 8px ${color}88`
              : "none",
            transition: "all 0.2s",
            transform: isFlashing ? "scale(1.3)" : "scale(1)",
            opacity: intact ? 1 : 0.15,
            animation: isFlashing
              ? (flashPanel.type === "break" ? "breakFlash 0.4s" : "restoreFlash 0.4s")
              : "none",
          }} />
        );
      })}
    </div>
  );
}

function Court({ state }) {
  const { ballX, ballY, playerX, playerY, ballTrail, phase, lastHit, flashPanel } = state;

  const cw = 520, ch = 280;

  return (
    <svg width={cw} height={ch} style={{ display: "block" }}>
      <defs>
        <linearGradient id="courtGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0a0a1a" />
          <stop offset="100%" stopColor="#0d1a2a" />
        </linearGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="coloredBlur" />
          <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="ballGlow">
          <feGaussianBlur stdDeviation="5" result="coloredBlur" />
          <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Court background */}
      <rect width={cw} height={ch} fill="url(#courtGrad)" rx="8" />

      {/* Court lines */}
      <rect x={30} y={20} width={cw - 60} height={ch - 40} fill="none"
        stroke="#ffffff11" strokeWidth="1" rx="4" />
      {/* Net */}
      <line x1={cw / 2} y1={20} x2={cw / 2} y2={ch - 20}
        stroke="#ffffff33" strokeWidth="2" strokeDasharray="6,4" />
      <rect x={cw / 2 - 4} y={ch / 2 - 20} width={8} height={40}
        fill="#ffffff22" rx="2" />

      {/* Service lines */}
      <line x1={cw * 0.25} y1={20} x2={cw * 0.25} y2={ch - 20}
        stroke="#ffffff0a" strokeWidth="1" />
      <line x1={cw * 0.75} y1={20} x2={cw * 0.75} y2={ch - 20}
        stroke="#ffffff0a" strokeWidth="1" />

      {/* Grid zones on back walls */}
      {[0, 1].map(p => {
        const x = p === 0 ? 0 : cw - 18;
        const y = GRID_Y_START * ch;
        const h = (GRID_Y_END - GRID_Y_START) * ch;
        const rowH = h / ROWS;
        const colors = ["#ff3864", "#3bff8a"];
        return (
          <g key={p}>
            <rect x={x} y={y} width={18} height={h}
              fill={`${colors[p]}08`}
              stroke={`${colors[p]}30`} strokeWidth="1" />
            {[1, 2].map(r => (
              <line key={r}
                x1={x} y1={y + r * rowH}
                x2={x + 18} y2={y + r * rowH}
                stroke={`${colors[p]}25`} strokeWidth="1" strokeDasharray="3,2" />
            ))}
          </g>
        );
      })}


      {ballTrail.map((t, i) => (
        <circle key={i}
          cx={t.x * cw} cy={t.y * ch}
          r={4 * (i / ballTrail.length)}
          fill={phase === "smashout" ? "#ffe347" : "#00d4ff"}
          opacity={(i / ballTrail.length) * 0.4}
        />
      ))}

      {/* Ball */}
      <circle
        cx={ballX * cw} cy={ballY * ch}
        r={8}
        fill={phase === "smashout" ? "#ffe347" : "#00d4ff"}
        filter="url(#ballGlow)"
      />
      <circle
        cx={ballX * cw} cy={ballY * ch}
        r={4}
        fill="white"
      />

      {/* Players */}
      {[0, 1].map((p) => {
        const isHitting = lastHit === p;
        const color = p === 0 ? "#ff3864" : "#3bff8a";
        const x = playerX[p] * cw;
        const y = playerY[p] * ch;
        return (
          <g key={p} filter={isHitting ? "url(#glow)" : "none"}>
            {/* Player body */}
            <ellipse cx={x} cy={y + 10} rx={10} ry={16}
              fill={color} opacity={0.9} />
            {/* Head */}
            <circle cx={x} cy={y - 8} r={9}
              fill={color} opacity={0.95} />
            {/* Racket */}
            <ellipse
              cx={p === 0 ? x + 16 : x - 16}
              cy={y + 4}
              rx={isHitting ? 14 : 10}
              ry={isHitting ? 9 : 7}
              fill="none"
              stroke={color}
              strokeWidth={isHitting ? 3 : 2}
              transform={`rotate(${p === 0 ? -30 : 30}, ${p === 0 ? x + 16 : x - 16}, ${y + 4})`}
            />
            {/* Label */}
            <text x={x} y={y + 36}
              textAnchor="middle"
              fill={color}
              fontSize="11"
              fontFamily="'Courier New', monospace"
              fontWeight="bold"
            >P{p + 1}</text>
          </g>
        );
      })}

      {/* SMASHOUT overlay */}
      {phase === "smashout" && (
        <text x={cw / 2} y={ch / 2}
          textAnchor="middle" dominantBaseline="middle"
          fill="#ffe347"
          fontSize="36"
          fontFamily="'Courier New', monospace"
          fontWeight="900"
          opacity="0.18"
          letterSpacing="6"
        >SMASHOUT</text>
      )}
    </svg>
  );
}

const SPEED = 80; // ms per tick

export default function Smashout() {
  const [state, setState] = useState(initState());
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(SPEED);
  const stateRef = useRef(state);
  stateRef.current = state;

  const step = useCallback(() => {
    setState(prev => {
      if (prev.phase === "gameover") return prev;

      let {
        panels, ballX, ballY, ballDX, ballDY,
        playerX, playerY, phase, smashoutPlayer,
        log, tick, lastHit, smashoutHits, ballTrail,
        flashPanel, rallyCount, serving, winner
      } = prev;

      panels = [panels[0].slice(), panels[1].slice()];
      log = log.slice();
      tick = tick + 1;
      lastHit = null;
      flashPanel = null;

      // Move ball
      let newX = ballX + ballDX;
      let newY = ballY + ballDY;

      // Trail
      ballTrail = [...ballTrail.slice(-10), { x: ballX, y: ballY }];

      // Bounce top/bottom
      if (newY < 0.06 || newY > 0.94) {
        ballDY = -ballDY;
        newY = Math.max(0.06, Math.min(0.94, newY));
      }

      // Player hit detection
      for (let p = 0; p < 2; p++) {
        const px = playerX[p];
        const py = playerY[p];
        const dist = Math.sqrt((newX - px) ** 2 + (newY - py) ** 2);
        if (dist < 0.09) {
          ballDX = -ballDX * (0.98 + Math.random() * 0.08);
          ballDY = ballDY * (0.9 + Math.random() * 0.2) + (Math.random() - 0.5) * 0.005;
          ballDY = Math.max(-0.045, Math.min(0.045, ballDY));
          newX = px + (p === 0 ? 0.09 : -0.09);
          lastHit = p;
          rallyCount++;
          // Move player toward ball
          playerY = playerY.slice();
          playerY[p] = py + (newY - py) * 0.6;
        }
      }

      // Move AI players toward ball
      playerY = playerY ? playerY.slice() : [0.5, 0.5];
      for (let p = 0; p < 2; p++) {
        const targetY = ballY + (Math.random() - 0.5) * 0.1;
        playerY[p] = playerY[p] + (targetY - playerY[p]) * 0.08;
        playerY[p] = Math.max(0.15, Math.min(0.85, playerY[p]));
      }

      // Back wall hit — left wall (P1's wall, P2 scores)
      if (newX < 0.04) {
        const attacker = 1;
        const defender = 0;
        newX = 0.08;
        ballDX = Math.abs(ballDX);

        if (phase === "smashout") {
          winner = attacker;
          phase = "gameover";
          log.push(`💥 SMASHOUT FINISHER! P${attacker + 1} destroys P${defender + 1}'s wall! P${attacker + 1} WINS!`);
        } else {
          const inGrid = newY >= GRID_Y_START && newY <= GRID_Y_END;
          if (inGrid) {
            const hitRow = Math.min(ROWS - 1, Math.floor((newY - GRID_Y_START) / GRID_ROW_H));
            const rowStart = hitRow * COLS;
            const intactInRow = panels[defender]
              .map((v, i) => (v && i >= rowStart && i < rowStart + COLS) ? i : -1)
              .filter(i => i >= 0);
            if (intactInRow.length > 0) {
              const idx = intactInRow[Math.floor(Math.random() * intactInRow.length)];
              panels[defender][idx] = false;
              flashPanel = { player: defender, idx, type: "break" };
              log.push(`🔴 P${attacker + 1} hits row ${hitRow + 1} — P${defender + 1}'s panel #${idx + 1} smashed!`);
              if (!panels[attacker][idx]) {
                panels[attacker][idx] = true;
                flashPanel = { player: attacker, idx, type: "restore" };
                log.push(`✨ P${attacker + 1}'s panel #${idx + 1} restored (match bonus)!`);
              }
              const trigger = checkSmashout(panels[defender]);
              if (trigger) {
                phase = "smashout";
                smashoutPlayer = attacker;
                log.push(trigger === "all"
                  ? `⚡ ALL PANELS DOWN — SMASHOUT ROUND! P${attacker + 1} one hit away!`
                  : `⚡ ROW ${hitRow + 1} CLEARED — SMASHOUT ROUND! P${attacker + 1} surges!`);
              }
            } else {
              log.push(`↩ P${attacker + 1} hits row ${hitRow + 1} — all panels already gone there!`);
            }
          } else {
            log.push(`⬜ Ball clips P${defender + 1}'s wall — missed the grid (${newY < GRID_Y_START ? "too high" : "too low"})!`);
          }
        }
        lastHit = null;
      }

      // Back wall hit — right wall (P2's wall, P1 scores)
      if (newX > 0.96) {
        const attacker = 0;
        const defender = 1;
        newX = 0.92;
        ballDX = -Math.abs(ballDX);

        if (phase === "smashout") {
          winner = attacker;
          phase = "gameover";
          log.push(`💥 SMASHOUT FINISHER! P${attacker + 1} destroys P${defender + 1}'s wall! P${attacker + 1} WINS!`);
        } else {
          const inGrid = newY >= GRID_Y_START && newY <= GRID_Y_END;
          if (inGrid) {
            const hitRow = Math.min(ROWS - 1, Math.floor((newY - GRID_Y_START) / GRID_ROW_H));
            const rowStart = hitRow * COLS;
            const intactInRow = panels[defender]
              .map((v, i) => (v && i >= rowStart && i < rowStart + COLS) ? i : -1)
              .filter(i => i >= 0);
            if (intactInRow.length > 0) {
              const idx = intactInRow[Math.floor(Math.random() * intactInRow.length)];
              panels[defender][idx] = false;
              flashPanel = { player: defender, idx, type: "break" };
              log.push(`🔵 P${attacker + 1} hits row ${hitRow + 1} — P${defender + 1}'s panel #${idx + 1} smashed!`);
              if (!panels[attacker][idx]) {
                panels[attacker][idx] = true;
                flashPanel = { player: attacker, idx, type: "restore" };
                log.push(`✨ P${attacker + 1}'s panel #${idx + 1} restored (match bonus)!`);
              }
              const trigger = checkSmashout(panels[defender]);
              if (trigger) {
                phase = "smashout";
                smashoutPlayer = attacker;
                log.push(trigger === "all"
                  ? `⚡ ALL PANELS DOWN — SMASHOUT ROUND! P${attacker + 1} one hit away!`
                  : `⚡ ROW ${hitRow + 1} CLEARED — SMASHOUT ROUND! P${attacker + 1} surges!`);
              }
            } else {
              log.push(`↩ P${attacker + 1} hits row ${hitRow + 1} — all panels already gone there!`);
            }
          } else {
            log.push(`⬜ Ball clips P${defender + 1}'s wall — missed the grid (${newY < GRID_Y_START ? "too high" : "too low"})!`);
          }
        }
        lastHit = null;
      }

      return {
        panels, ballX: newX, ballY: newY, ballDX, ballDY,
        playerX, playerY, phase, smashoutPlayer, log,
        tick, lastHit, smashoutHits, ballTrail, flashPanel, rallyCount, serving, winner
      };
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    if (state.phase === "gameover") { setRunning(false); return; }
    const t = setInterval(step, speed);
    return () => clearInterval(t);
  }, [running, step, speed, state.phase]);

  const logRef = useRef(null);
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [state.log]);

  const p1intact = state.panels[0].filter(Boolean).length;
  const p2intact = state.panels[1].filter(Boolean).length;

  return (
    <div style={{
      minHeight: "100vh",
      background: "#07070f",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      fontFamily: "'Courier New', Courier, monospace",
      color: "#e0e0ff",
    }}>
      <style>{`
        @keyframes breakFlash {
          0% { transform: scale(1); background: white; }
          50% { transform: scale(1.5); background: #ff3864; }
          100% { transform: scale(1); }
        }
        @keyframes restoreFlash {
          0% { transform: scale(0); opacity: 0; }
          60% { transform: scale(1.4); opacity: 1; }
          100% { transform: scale(1); }
        }
        @keyframes smashPulse {
          0%, 100% { text-shadow: 0 0 20px #ffe347, 0 0 40px #ffe347; }
          50% { text-shadow: 0 0 40px #ffe347, 0 0 80px #ffe347, 0 0 120px #ff6b35; }
        }
        @keyframes titleGlow {
          0%, 100% { text-shadow: 0 0 10px #00d4ff, 0 0 30px #00d4ff88; }
          50% { text-shadow: 0 0 20px #00d4ff, 0 0 60px #00d4ffaa, 0 0 100px #00d4ff44; }
        }
        .log-entry { 
          padding: 3px 0;
          border-bottom: 1px solid rgba(255,255,255,0.04);
          font-size: 12px;
          line-height: 1.6;
        }
        .log-entry:last-child { color: #ffe347; font-weight: bold; }
        .btn {
          background: transparent;
          border: 1px solid currentColor;
          color: inherit;
          padding: 8px 20px;
          font-family: 'Courier New', monospace;
          font-size: 13px;
          cursor: pointer;
          border-radius: 3px;
          letter-spacing: 2px;
          text-transform: uppercase;
          transition: all 0.15s;
        }
        .btn:hover { background: rgba(255,255,255,0.08); }
      `}</style>

      {/* Title */}
      <div style={{ textAlign: "center", marginBottom: "16px" }}>
        <h1 style={{
          fontSize: "42px",
          fontWeight: 900,
          letterSpacing: "10px",
          color: "#00d4ff",
          margin: 0,
          animation: "titleGlow 2s infinite",
        }}>SMASHOUT</h1>
        <p style={{ color: "#ffffff44", fontSize: "11px", letterSpacing: "4px", margin: "4px 0 0" }}>
          PANEL DESTRUCTION TENNIS
        </p>
      </div>

      {/* Phase indicator */}
      <div style={{
        padding: "6px 24px",
        marginBottom: "12px",
        borderRadius: "2px",
        fontSize: "12px",
        letterSpacing: "3px",
        textTransform: "uppercase",
        fontWeight: "bold",
        background: state.phase === "gameover"
          ? "rgba(255,56,100,0.15)"
          : state.phase === "smashout"
          ? "rgba(255,227,71,0.12)"
          : "rgba(0,212,255,0.08)",
        color: state.phase === "gameover"
          ? "#ff3864"
          : state.phase === "smashout"
          ? "#ffe347"
          : "#00d4ff88",
        border: `1px solid ${state.phase === "gameover" ? "#ff386444" : state.phase === "smashout" ? "#ffe34744" : "#00d4ff22"}`,
        animation: state.phase === "smashout" ? "smashPulse 0.8s infinite" : "none",
      }}>
        {state.phase === "gameover"
          ? `⚡ GAME OVER — Player ${state.winner + 1} WINS!`
          : state.phase === "smashout"
          ? `🔥 SMASHOUT ROUND — ONE HIT LEFT!`
          : `● RALLY — ${state.rallyCount} hits`}
      </div>

      {/* Main arena */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        {/* P1 Panels */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
          <div style={{ fontSize: "11px", color: "#ff3864", letterSpacing: "2px" }}>P1</div>
          <PanelGrid
            panels={state.panels[0]}
            side={0}
            flashPanel={state.flashPanel}
            smashout={state.phase === "smashout" && state.smashoutPlayer === 1}
          />
          <div style={{ fontSize: "10px", color: "#ff386488" }}>{p1intact}/9</div>
        </div>

        {/* Court */}
        <div style={{
          border: "1px solid rgba(0,212,255,0.15)",
          borderRadius: "8px",
          overflow: "hidden",
          boxShadow: state.phase === "smashout"
            ? "0 0 30px #ffe34722, inset 0 0 40px #ffe34708"
            : "0 0 20px #00d4ff11",
        }}>
          <Court state={state} />
        </div>

        {/* P2 Panels */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
          <div style={{ fontSize: "11px", color: "#3bff8a", letterSpacing: "2px" }}>P2</div>
          <PanelGrid
            panels={state.panels[1]}
            side={1}
            flashPanel={state.flashPanel}
            smashout={state.phase === "smashout" && state.smashoutPlayer === 0}
          />
          <div style={{ fontSize: "10px", color: "#3bff8a88" }}>{p2intact}/9</div>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: "flex", gap: "10px", marginTop: "16px", alignItems: "center" }}>
        {state.phase !== "gameover" ? (
          <button className="btn"
            style={{ color: running ? "#ff3864" : "#3bff8a" }}
            onClick={() => setRunning(r => !r)}>
            {running ? "⏸ Pause" : "▶ Play"}
          </button>
        ) : null}
        <button className="btn"
          style={{ color: "#00d4ff" }}
          onClick={() => { setState(initState()); setRunning(false); }}>
          ↺ Reset
        </button>
        {!running && state.phase !== "gameover" && (
          <button className="btn" style={{ color: "#c77dff" }} onClick={step}>
            ▷ Step
          </button>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", color: "#ffffff44" }}>
          <span>SPD</span>
          <input type="range" min={40} max={300} value={speed}
            onChange={e => setSpeed(Number(e.target.value))}
            style={{ width: "70px", accentColor: "#00d4ff" }} />
        </div>
      </div>

      {/* Game Log */}
      <div ref={logRef} style={{
        marginTop: "14px",
        width: "580px",
        maxHeight: "110px",
        overflowY: "auto",
        background: "rgba(0,0,0,0.4)",
        border: "1px solid rgba(255,255,255,0.06)",
        borderRadius: "4px",
        padding: "8px 12px",
      }}>
        {state.log.slice(-20).map((entry, i) => (
          <div key={i} className="log-entry">{entry}</div>
        ))}
      </div>

      {/* Rules */}
      <div style={{
        marginTop: "12px",
        fontSize: "10px",
        color: "#ffffff22",
        letterSpacing: "1px",
        textAlign: "center",
        lineHeight: "1.8",
      }}>
        HIT OPPONENT'S BACK WALL → KNOCK OUT PANEL  •  MATCHING PANEL RESTORES YOURS  •  CLEAR A ROW OR ALL → SMASHOUT  •  NEXT HIT = GAME OVER
      </div>
    </div>
  );
}
