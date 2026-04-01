import { useState, useEffect, useCallback, useRef } from "react";

// ── Constants ─────────────────────────────────────────────────────────────────
const COLS = 24;
const ROWS = 20;
const BASE_SPEED = 140;
const SPEEDS = { SLOW: 200, NORMAL: 140, FAST: 80 };

const DIR = {
  UP:    { x: 0,  y: -1 },
  DOWN:  { x: 0,  y:  1 },
  LEFT:  { x: -1, y:  0 },
  RIGHT: { x: 1,  y:  0 },
};

const FOOD_TYPES = [
  { emoji: "🍎", pts: 10, color: "#ff4d6d" },
  { emoji: "💎", pts: 30, color: "#38bdf8" },
  { emoji: "⭐", pts: 20, color: "#fbbf24" },
  { emoji: "🍇", pts: 15, color: "#a855f7" },
];

const SKINS = [
  { name: "NEON",    head: "#39ff14", body: "#22c55e",   glow: "#39ff1488" },
  { name: "PLASMA",  head: "#f472b6", body: "#a855f7",   glow: "#f472b688" },
  { name: "INFERNO", head: "#fb923c", body: "#ef4444",   glow: "#fb923c88" },
  { name: "ICE",     head: "#67e8f9", body: "#38bdf8",   glow: "#67e8f988" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
const rnd = (n) => Math.floor(Math.random() * n);
const randFood = (snake) => {
  let pos;
  do { pos = { x: rnd(COLS), y: rnd(ROWS) }; }
  while (snake.some(s => s.x === pos.x && s.y === pos.y));
  return { ...pos, ...FOOD_TYPES[rnd(FOOD_TYPES.length)] };
};

const initState = () => {
  const snake = [
    { x: 12, y: 10 }, { x: 11, y: 10 }, { x: 10, y: 10 },
  ];
  return {
    snake,
    dir: DIR.RIGHT,
    nextDir: DIR.RIGHT,
    food: randFood(snake),
    bonus: null,
    score: 0,
    hi: 0,
    level: 1,
    phase: "idle", // idle | playing | paused | dead
    skin: 0,
    particles: [],
  };
};

// ── Particle Burst ─────────────────────────────────────────────────────────────
function Particles({ items }) {
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {items.map((p) => (
        <div
          key={p.id}
          style={{
            position: "absolute",
            left: p.x + "%",
            top: p.y + "%",
            width: p.size + "px",
            height: p.size + "px",
            borderRadius: "50%",
            background: p.color,
            boxShadow: `0 0 ${p.size * 2}px ${p.color}`,
            transform: `translate(${p.dx}px, ${p.dy}px) scale(${p.scale})`,
            opacity: p.opacity,
            transition: "none",
          }}
        />
      ))}
    </div>
  );
}

// ── D-Pad for mobile ───────────────────────────────────────────────────────────
function DPad({ onDir }) {
  const btn = (label, dir, extra = {}) => (
    <button
      onPointerDown={(e) => { e.preventDefault(); onDir(dir); }}
      style={{
        width: 52, height: 52,
        background: "rgba(255,255,255,0.08)",
        border: "1px solid rgba(255,255,255,0.15)",
        borderRadius: 10, color: "#fff", fontSize: 22,
        cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
        userSelect: "none", WebkitUserSelect: "none",
        transition: "background 0.1s",
        ...extra,
      }}
      onPointerEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.18)"}
      onPointerLeave={e => e.currentTarget.style.background = "rgba(255,255,255,0.08)"}
    >{label}</button>
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,52px)", gridTemplateRows: "repeat(3,52px)", gap: 4, margin: "0 auto" }}>
      <div />{btn("▲", "UP")}<div />
      {btn("◀", "LEFT")}<div style={{ width: 52, height: 52 }} />{btn("▶", "RIGHT")}
      <div />{btn("▼", "DOWN")}<div />
    </div>
  );
}

// ── HUD Badge ─────────────────────────────────────────────────────────────────
function Badge({ icon, label, value, accent }) {
  return (
    <div style={{
      background: "rgba(0,0,0,0.5)",
      border: `1px solid ${accent}44`,
      borderRadius: 14,
      padding: "8px 16px",
      minWidth: 80,
      boxShadow: `0 0 14px ${accent}22`,
      textAlign: "center",
    }}>
      <div style={{ fontSize: 18, marginBottom: 2 }}>{icon}</div>
      <div style={{ fontSize: 11, color: "#64748b", letterSpacing: "0.12em", fontFamily: "monospace" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 900, color: accent, fontFamily: "'Orbitron', monospace", lineHeight: 1.1 }}>{value}</div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function SnakeGame() {
  const [state, setState] = useState(initState);
  const [hiScore, setHiScore] = useState(0);
  const [speedMode, setSpeedMode] = useState("NORMAL");
  const [particles, setParticles] = useState([]);
  const [flashGrid, setFlashGrid] = useState(false);
  const [shake, setShake] = useState(false);
  const [scorePopups, setScorePopups] = useState([]);
  const gameRef = useRef(null);
  const stateRef = useRef(state);
  const loopRef = useRef(null);
  const particleIdRef = useRef(0);

  stateRef.current = state;

  // ── Sound ──────────────────────────────────────────────────────────────────
  const beep = useCallback((freq, dur, type = "sine", vol = 0.08) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.type = type; o.frequency.value = freq;
      g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch {}
  }, []);

  // ── Particle burst ─────────────────────────────────────────────────────────
  const burst = useCallback((cx, cy, color, count = 12) => {
    const id = particleIdRef.current++;
    const ps = Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const r = 40 + rnd(60);
      return {
        id: id + i,
        x: cx, y: cy,
        dx: Math.cos(angle) * r,
        dy: Math.sin(angle) * r,
        size: 4 + rnd(6),
        color,
        opacity: 1,
        scale: 1,
      };
    });
    setParticles(ps);
    setTimeout(() => setParticles([]), 600);
  }, []);

  // ── Score popup ────────────────────────────────────────────────────────────
  const addPopup = useCallback((text, x, y, color) => {
    const id = Date.now() + Math.random();
    setScorePopups(p => [...p, { id, text, x, y, color }]);
    setTimeout(() => setScorePopups(p => p.filter(pp => pp.id !== id)), 900);
  }, []);

  // ── Keyboard ───────────────────────────────────────────────────────────────
  const setDir = useCallback((key) => {
    const s = stateRef.current;
    if (s.phase !== "playing") return;
    const map = {
      ArrowUp: "UP", w: "UP", W: "UP",
      ArrowDown: "DOWN", s: "DOWN", S: "DOWN",
      ArrowLeft: "LEFT", a: "LEFT", A: "LEFT",
      ArrowRight: "RIGHT", d: "RIGHT", D: "RIGHT",
      UP: "UP", DOWN: "DOWN", LEFT: "LEFT", RIGHT: "RIGHT",
    };
    const name = map[key];
    if (!name) return;
    const nd = DIR[name];
    const cur = s.dir;
    if (nd.x + cur.x === 0 && nd.y + cur.y === 0) return; // no reverse
    setState(prev => ({ ...prev, nextDir: nd }));
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)) e.preventDefault();
      if (e.key === " ") {
        setState(prev => {
          if (prev.phase === "playing") return { ...prev, phase: "paused" };
          if (prev.phase === "paused") return { ...prev, phase: "playing" };
          return prev;
        });
      }
      setDir(e.key);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setDir]);

  // ── Game Loop ──────────────────────────────────────────────────────────────
  const tick = useCallback(() => {
    setState(prev => {
      if (prev.phase !== "playing") return prev;
      const dir = prev.nextDir;
      const head = { x: prev.snake[0].x + dir.x, y: prev.snake[0].y + dir.y };

      // Wall collision
      if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
        setShake(true); setTimeout(() => setShake(false), 500);
        beep(120, 0.4, "sawtooth");
        setHiScore(h => Math.max(h, prev.score));
        return { ...prev, phase: "dead" };
      }
      // Self collision
      if (prev.snake.some(s => s.x === head.x && s.y === head.y)) {
        setShake(true); setTimeout(() => setShake(false), 500);
        beep(100, 0.5, "sawtooth");
        setHiScore(h => Math.max(h, prev.score));
        return { ...prev, phase: "dead" };
      }

      let newSnake = [head, ...prev.snake];
      let newFood = prev.food;
      let newScore = prev.score;
      let newLevel = prev.level;
      let newBonus = prev.bonus;

      // Eat food
      if (head.x === prev.food.x && head.y === prev.food.y) {
        const pts = prev.food.pts * newLevel;
        newScore += pts;
        newLevel = Math.floor(newScore / 100) + 1;
        newFood = randFood(newSnake);
        const pct_x = (head.x / COLS) * 100;
        const pct_y = (head.y / ROWS) * 100;
        burst(pct_x, pct_y, prev.food.color, 16);
        addPopup(`+${pts}`, pct_x, pct_y, prev.food.color);
        beep(880, 0.12);
        setFlashGrid(true); setTimeout(() => setFlashGrid(false), 120);
        // Bonus food occasionally
        if (!newBonus && rnd(4) === 0) {
          newBonus = { ...randFood(newSnake), emoji: "👑", pts: 50, color: "#fbbf24", ttl: 5000 };
          setTimeout(() => setState(s => ({ ...s, bonus: null })), 5000);
        }
      } else {
        newSnake.pop();
      }

      // Eat bonus
      if (newBonus && head.x === newBonus.x && head.y === newBonus.y) {
        const pts = newBonus.pts * newLevel;
        newScore += pts;
        addPopup(`👑 +${pts}`, (head.x / COLS) * 100, (head.y / ROWS) * 100, "#fbbf24");
        burst((head.x / COLS) * 100, (head.y / ROWS) * 100, "#fbbf24", 24);
        beep(1200, 0.2); beep(1400, 0.15);
        newBonus = null;
      }

      return { ...prev, snake: newSnake, dir, food: newFood, bonus: newBonus, score: newScore, level: newLevel };
    });
  }, [beep, burst, addPopup]);

  useEffect(() => {
    if (state.phase !== "playing") { clearInterval(loopRef.current); return; }
    const speed = SPEEDS[speedMode];
    loopRef.current = setInterval(tick, speed);
    return () => clearInterval(loopRef.current);
  }, [state.phase, speedMode, tick]);

  const skin = SKINS[state.skin];
  const cellW = 100 / COLS;
  const cellH = 100 / ROWS;

  // ── Snake segment rendering ─────────────────────────────────────────────
  const renderSnake = () => state.snake.map((seg, i) => {
    const isHead = i === 0;
    const size = isHead ? 97 : 90;
    const opacity = isHead ? 1 : Math.max(0.4, 1 - i * 0.015);
    return (
      <div
        key={i}
        style={{
          position: "absolute",
          left: `${seg.x * cellW + cellW * (1 - size / 100) / 2}%`,
          top: `${seg.y * cellH + cellH * (1 - size / 100) / 2}%`,
          width: `${cellW * size / 100}%`,
          height: `${cellH * size / 100}%`,
          background: isHead
            ? `radial-gradient(circle at 35% 35%, ${skin.head}, ${skin.body})`
            : `linear-gradient(135deg, ${skin.body}${Math.round(opacity * 255).toString(16).padStart(2,"0")}, ${skin.head}${Math.round(opacity * 200).toString(16).padStart(2,"0")})`,
          borderRadius: isHead ? "40%" : "30%",
          boxShadow: isHead
            ? `0 0 12px ${skin.glow}, 0 0 24px ${skin.glow}`
            : `0 0 6px ${skin.glow}`,
          transition: "left 0.05s linear, top 0.05s linear",
          zIndex: isHead ? 10 : 10 - i * 0.1,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: isHead ? "clamp(8px,1.5vw,14px)" : 0,
        }}
      >
        {isHead && "😎"}
      </div>
    );
  });

  const startGame = (skinIdx = state.skin) => {
    const s = initState();
    setState({ ...s, skin: skinIdx, phase: "playing" });
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=VT323&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        html, body { background: #050810; overflow-x: hidden; }
        @keyframes fadeUp { from { opacity:1; transform:translateY(0) } to { opacity:0; transform:translateY(-40px) } }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes slideIn { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes pulse-ring {
          0%{box-shadow:0 0 0 0 rgba(57,255,20,0.5)}
          100%{box-shadow:0 0 0 20px rgba(57,255,20,0)}
        }
        @keyframes gridFlash {
          0%,100%{opacity:1} 50%{opacity:0.6}
        }
      `}</style>

      <div
        ref={gameRef}
        style={{
          minHeight: "100vh",
          background: "radial-gradient(ellipse at 50% 0%, #0d1f0d 0%, #050810 60%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "12px",
          gap: "14px",
          animation: shake ? "none" : undefined,
          transform: shake ? `translate(${(Math.random()-0.5)*8}px,${(Math.random()-0.5)*8}px)` : "none",
          transition: "transform 0.05s",
          fontFamily: "'Orbitron', monospace",
        }}
      >
        {/* BG scanlines */}
        <div style={{
          position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0,
          background: "repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.08) 3px, rgba(0,0,0,0.08) 4px)",
        }} />

        {/* Title */}
        <div style={{ position: "relative", zIndex: 1, textAlign: "center" }}>
          <div style={{
            fontSize: "clamp(20px,4vw,38px)", fontWeight: 900, letterSpacing: "0.15em",
            background: `linear-gradient(90deg, ${skin.head}, ${skin.body}, ${skin.head})`,
            backgroundSize: "200%",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            animation: "spin 4s linear infinite",
            WebkitAnimation: "none",
            filter: `drop-shadow(0 0 12px ${skin.head})`,
          }}>
            ◈ SERPENTIX ◈
          </div>
          <div style={{ color: "#1e3a1e", fontSize: 11, letterSpacing: "0.3em", marginTop: 2, fontFamily: "VT323, monospace" }}>
            NEURAL SNAKE ENGINE v3.0
          </div>
        </div>

        {/* HUD */}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", zIndex: 1 }}>
          <Badge icon="⭐" label="SCORE" value={state.score} accent={skin.head} />
          <Badge icon="🏆" label="BEST" value={Math.max(hiScore, state.score)} accent="#fbbf24" />
          <Badge icon="⚡" label="LEVEL" value={state.level} accent="#a855f7" />
          <Badge icon="🐍" label="LENGTH" value={state.snake.length} accent={skin.body} />
        </div>

        {/* Speed selector */}
        <div style={{ display: "flex", gap: 6, zIndex: 1 }}>
          {Object.keys(SPEEDS).map(s => (
            <button key={s} onClick={() => setSpeedMode(s)} style={{
              padding: "5px 14px", borderRadius: 8, fontSize: 11,
              fontFamily: "'Orbitron', monospace", letterSpacing: "0.08em",
              background: speedMode === s ? skin.head : "rgba(255,255,255,0.05)",
              color: speedMode === s ? "#000" : "#475569",
              border: speedMode === s ? "none" : "1px solid rgba(255,255,255,0.1)",
              cursor: "pointer", fontWeight: speedMode === s ? 700 : 400,
              transition: "all 0.15s",
              boxShadow: speedMode === s ? `0 0 12px ${skin.glow}` : "none",
            }}>{s}</button>
          ))}
        </div>

        {/* ── ARENA ── */}
        <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: "min(620px,92vw)" }}>
          {/* Glow border */}
          <div style={{
            position: "absolute", inset: -2,
            borderRadius: 18,
            background: `linear-gradient(135deg, ${skin.head}44, transparent 50%, ${skin.body}44)`,
            zIndex: -1,
            filter: "blur(4px)",
          }} />

          <div
            style={{
              position: "relative",
              width: "100%",
              paddingBottom: `${(ROWS / COLS) * 100}%`,
              background: "#030608",
              borderRadius: 16,
              border: `1.5px solid ${skin.head}33`,
              overflow: "hidden",
              boxShadow: `0 0 40px ${skin.glow}, inset 0 0 60px rgba(0,0,0,0.6)`,
              animation: flashGrid ? "gridFlash 0.1s ease" : "none",
            }}
          >
            <div style={{ position: "absolute", inset: 0 }}>

              {/* Grid dots */}
              <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.08 }}>
                {Array.from({ length: ROWS + 1 }, (_, r) =>
                  Array.from({ length: COLS + 1 }, (_, c) => (
                    <circle key={`${r}-${c}`} cx={`${(c / COLS) * 100}%`} cy={`${(r / ROWS) * 100}%`} r="1" fill={skin.head} />
                  ))
                )}
              </svg>

              {/* Particles */}
              <Particles items={particles} />

              {/* Score popups */}
              {scorePopups.map(p => (
                <div key={p.id} style={{
                  position: "absolute",
                  left: p.x + "%", top: p.y + "%",
                  transform: "translate(-50%, -50%)",
                  color: p.color, fontWeight: 900,
                  fontSize: "clamp(12px,2vw,18px)",
                  fontFamily: "'Orbitron', monospace",
                  textShadow: `0 0 10px ${p.color}`,
                  animation: "fadeUp 0.9s ease forwards",
                  pointerEvents: "none", zIndex: 30, whiteSpace: "nowrap",
                }}>{p.text}</div>
              ))}

              {/* Snake */}
              {renderSnake()}

              {/* Food */}
              <div style={{
                position: "absolute",
                left: `${state.food.x * cellW}%`,
                top: `${state.food.y * cellH}%`,
                width: `${cellW}%`, height: `${cellH}%`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "clamp(10px,2vw,18px)",
                filter: `drop-shadow(0 0 8px ${state.food.color})`,
                animation: "blink 1.4s ease infinite",
                zIndex: 5,
              }}>
                {state.food.emoji}
              </div>

              {/* Bonus food */}
              {state.bonus && (
                <div style={{
                  position: "absolute",
                  left: `${state.bonus.x * cellW}%`,
                  top: `${state.bonus.y * cellH}%`,
                  width: `${cellW}%`, height: `${cellH}%`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "clamp(12px,2.5vw,22px)",
                  filter: "drop-shadow(0 0 12px #fbbf24)",
                  animation: "spin 0.8s linear infinite, blink 0.5s ease infinite",
                  zIndex: 6,
                }}>
                  👑
                </div>
              )}

              {/* ── OVERLAYS ── */}
              {state.phase === "idle" && (
                <div style={{
                  position: "absolute", inset: 0,
                  background: "rgba(0,0,0,0.88)",
                  display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center",
                  gap: 18, borderRadius: 16,
                  animation: "slideIn 0.4s ease",
                  zIndex: 20,
                }}>
                  <div style={{ fontSize: "clamp(40px,7vw,70px)" }}>🐍</div>
                  <div style={{ color: skin.head, fontSize: "clamp(22px,4vw,36px)", fontWeight: 900, letterSpacing: "0.1em", textShadow: `0 0 20px ${skin.head}` }}>
                    SERPENTIX
                  </div>
                  <div style={{ color: "#475569", fontSize: 12, letterSpacing: "0.15em", textAlign: "center", padding: "0 20px" }}>
                    USE WASD / ARROWS TO MOVE · SPACE TO PAUSE
                  </div>

                  {/* Skin selector */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                    {SKINS.map((sk, i) => (
                      <button key={i} onClick={() => setState(p => ({ ...p, skin: i }))} style={{
                        padding: "6px 14px", borderRadius: 10, fontSize: 11,
                        fontFamily: "'Orbitron', monospace",
                        background: state.skin === i ? sk.head : "rgba(255,255,255,0.06)",
                        color: state.skin === i ? "#000" : sk.head,
                        border: `1px solid ${sk.head}66`,
                        cursor: "pointer", fontWeight: 700,
                        boxShadow: state.skin === i ? `0 0 14px ${sk.glow}` : "none",
                        transition: "all 0.15s",
                      }}>{sk.name}</button>
                    ))}
                  </div>

                  <button onClick={() => startGame(state.skin)} style={{
                    padding: "14px 48px", fontSize: 16, fontWeight: 900,
                    fontFamily: "'Orbitron', monospace", letterSpacing: "0.12em",
                    background: `linear-gradient(135deg, ${skin.head}, ${skin.body})`,
                    color: "#000", border: "none", borderRadius: 12, cursor: "pointer",
                    boxShadow: `0 0 24px ${skin.glow}`,
                    transition: "transform 0.15s",
                    animation: "pulse-ring 1.5s ease infinite",
                  }}
                    onMouseEnter={e => e.target.style.transform = "scale(1.06)"}
                    onMouseLeave={e => e.target.style.transform = "scale(1)"}
                  >▶ START GAME</button>
                </div>
              )}

              {state.phase === "paused" && (
                <div style={{
                  position: "absolute", inset: 0,
                  background: "rgba(0,0,0,0.75)",
                  display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center",
                  gap: 16, borderRadius: 16, zIndex: 20,
                  backdropFilter: "blur(4px)",
                }}>
                  <div style={{ fontSize: "clamp(28px,5vw,48px)", color: "#fbbf24", fontWeight: 900, letterSpacing: "0.1em", textShadow: "0 0 20px #fbbf24" }}>
                    ⏸ PAUSED
                  </div>
                  <button onClick={() => setState(p => ({ ...p, phase: "playing" }))} style={{
                    padding: "12px 36px", fontSize: 14, fontWeight: 700,
                    fontFamily: "'Orbitron', monospace",
                    background: "linear-gradient(135deg,#fbbf24,#f59e0b)",
                    color: "#000", border: "none", borderRadius: 10, cursor: "pointer",
                  }}>▶ RESUME</button>
                </div>
              )}

              {state.phase === "dead" && (
                <div style={{
                  position: "absolute", inset: 0,
                  background: "radial-gradient(circle at center, rgba(239,68,68,0.4) 0%, rgba(0,0,0,0.92) 70%)",
                  display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center",
                  gap: 14, borderRadius: 16, zIndex: 20,
                  animation: "slideIn 0.3s ease",
                }}>
                  <div style={{ fontSize: "clamp(36px,6vw,64px)" }}>💀</div>
                  <div style={{ color: "#ef4444", fontSize: "clamp(22px,4vw,40px)", fontWeight: 900, letterSpacing: "0.1em", textShadow: "0 0 20px #ef4444" }}>
                    GAME OVER
                  </div>
                  <div style={{ color: "#94a3b8", fontSize: 13, fontFamily: "VT323, monospace", letterSpacing: "0.1em", fontSize: 20 }}>
                    SCORE: <span style={{ color: skin.head }}>{state.score}</span>
                    &nbsp;|&nbsp; BEST: <span style={{ color: "#fbbf24" }}>{Math.max(hiScore, state.score)}</span>
                  </div>
                  {state.score > hiScore && state.score > 0 && (
                    <div style={{ color: "#fbbf24", fontSize: 13, fontFamily: "'Orbitron', monospace", animation: "blink 0.6s ease infinite" }}>
                      🏆 NEW HIGH SCORE!
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                    <button onClick={() => startGame(state.skin)} style={{
                      padding: "12px 32px", fontSize: 13, fontWeight: 700,
                      fontFamily: "'Orbitron', monospace",
                      background: `linear-gradient(135deg,${skin.head},${skin.body})`,
                      color: "#000", border: "none", borderRadius: 10, cursor: "pointer",
                      boxShadow: `0 0 16px ${skin.glow}`,
                    }}>↺ RETRY</button>
                    <button onClick={() => setState({ ...initState(), phase: "idle" })} style={{
                      padding: "12px 24px", fontSize: 13, fontWeight: 700,
                      fontFamily: "'Orbitron', monospace",
                      background: "rgba(255,255,255,0.08)",
                      color: "#94a3b8", border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: 10, cursor: "pointer",
                    }}>⌂ MENU</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* D-Pad for mobile */}
        <div style={{ zIndex: 1 }}>
          <DPad onDir={(d) => setDir(d)} />
        </div>

        {/* Legend */}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center", zIndex: 1, fontSize: 11, color: "#334155", letterSpacing: "0.1em" }}>
          {FOOD_TYPES.map(f => (
            <span key={f.emoji} style={{ color: f.color }}>
              {f.emoji} +{f.pts}
            </span>
          ))}
          <span style={{ color: "#fbbf24" }}>👑 +50 BONUS</span>
        </div>
      </div>
    </>
  );
}