"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const BLOCKS = [
  { id: 1, name: "잔디", color: "#66a94f", side: "#4d7d3e" },
  { id: 2, name: "흙", color: "#96613d", side: "#70462d" },
  { id: 3, name: "돌", color: "#87919a", side: "#626a72" },
  { id: 4, name: "나무", color: "#a8753c", side: "#765026" },
  { id: 5, name: "모래", color: "#e7cf7c", side: "#b7a15d" },
];

const TILE = 32;
const WORLD_W = 100;
const WORLD_H = 28;

type Player = { x: number; y: number; vx: number; vy: number; grounded: boolean };

function makeWorld() {
  const world = Array.from({ length: WORLD_H }, () => Array(WORLD_W).fill(0));
  for (let x = 0; x < WORLD_W; x++) {
    const ground = 17 + Math.floor(Math.sin(x * 0.23) * 1.5 + Math.sin(x * 0.08) * 2);
    for (let y = ground; y < WORLD_H; y++) {
      world[y][x] = y === ground ? 1 : y < ground + 4 ? 2 : 3;
    }
    if (x % 17 === 8 && x > 5) {
      for (let y = ground - 1; y > ground - 5; y--) world[y][x] = 4;
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -7; dy <= -4; dy++)
          if (Math.abs(dx) + Math.abs(dy + 5) < 4 && world[ground + dy]?.[x + dx] === 0)
            world[ground + dy][x + dx] = 1;
    }
  }
  return world;
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef(makeWorld());
  const playerRef = useRef<Player>({ x: 7, y: 11, vx: 0, vy: 0, grounded: false });
  const keysRef = useRef(new Set<string>());
  const selectedRef = useRef(2);
  const [selected, setSelected] = useState(2);
  const [started, setStarted] = useState(false);
  const [day, setDay] = useState(true);
  const [toast, setToast] = useState("탐험을 시작해보세요");
  const [coords, setCoords] = useState({ x: 7, y: 11 });

  const choose = (id: number) => {
    selectedRef.current = id;
    setSelected(id);
    setToast(`${BLOCKS[id - 1].name} 블록 선택`);
  };

  const reset = () => {
    worldRef.current = makeWorld();
    playerRef.current = { x: 7, y: 11, vx: 0, vy: 0, grounded: false };
    setToast("새로운 세계를 만들었어요");
  };

  const control = useCallback((key: string, down: boolean) => {
    if (down) keysRef.current.add(key);
    else keysRef.current.delete(key);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", " ", "a", "d", "w"].includes(e.key)) e.preventDefault();
      keysRef.current.add(e.key.toLowerCase());
      if (e.key >= "1" && e.key <= "5") choose(Number(e.key));
      setStarted(true);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let raf = 0;

    const solid = (x: number, y: number) =>
      x < 0 || x >= WORLD_W || y >= WORLD_H || (y >= 0 && worldRef.current[y]?.[x] !== 0);

    const loop = () => {
      frame++;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;
      const p = playerRef.current;
      const keys = keysRef.current;

      const left = keys.has("a") || keys.has("arrowleft");
      const right = keys.has("d") || keys.has("arrowright");
      p.vx += (right ? 0.05 : 0) - (left ? 0.05 : 0);
      p.vx *= 0.82;
      p.vx = Math.max(-0.17, Math.min(0.17, p.vx));
      if ((keys.has("w") || keys.has("arrowup") || keys.has(" ")) && p.grounded) {
        p.vy = -0.36;
        p.grounded = false;
      }
      p.vy = Math.min(p.vy + 0.018, 0.45);

      const nx = p.x + p.vx;
      if (!solid(Math.floor(nx + 0.18), Math.floor(p.y + 0.1)) &&
          !solid(Math.floor(nx + 0.18), Math.floor(p.y + 0.9)) &&
          !solid(Math.floor(nx + 0.82), Math.floor(p.y + 0.1)) &&
          !solid(Math.floor(nx + 0.82), Math.floor(p.y + 0.9))) p.x = nx;
      else p.vx = 0;

      const ny = p.y + p.vy;
      if (!solid(Math.floor(p.x + 0.2), Math.floor(ny + 0.05)) &&
          !solid(Math.floor(p.x + 0.8), Math.floor(ny + 0.95))) {
        p.y = ny;
        p.grounded = false;
      } else {
        if (p.vy > 0) p.y = Math.floor(ny + 0.95) - 0.95;
        else p.y = Math.floor(ny + 0.05) + 1;
        p.grounded = p.vy > 0;
        p.vy = 0;
      }

      const camX = Math.max(0, Math.min(WORLD_W * TILE - w, p.x * TILE - w * 0.45));
      const camY = Math.max(0, Math.min(WORLD_H * TILE - h, p.y * TILE - h * 0.55));
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (day) { grad.addColorStop(0, "#61b8ef"); grad.addColorStop(1, "#cdefff"); }
      else { grad.addColorStop(0, "#071328"); grad.addColorStop(1, "#263d64"); }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.globalAlpha = day ? 0.85 : 0.55;
      ctx.fillStyle = day ? "#fff4b5" : "#e9f2ff";
      ctx.beginPath();
      ctx.arc(w - 105, 85, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      for (let y = Math.max(0, Math.floor(camY / TILE)); y < Math.min(WORLD_H, Math.ceil((camY + h) / TILE)); y++) {
        for (let x = Math.max(0, Math.floor(camX / TILE)); x < Math.min(WORLD_W, Math.ceil((camX + w) / TILE)); x++) {
          const id = worldRef.current[y][x];
          if (!id) continue;
          const block = BLOCKS[id - 1];
          const sx = Math.round(x * TILE - camX);
          const sy = Math.round(y * TILE - camY);
          ctx.fillStyle = block.side;
          ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
          ctx.fillStyle = block.color;
          ctx.fillRect(sx + 2, sy + 2, TILE - 4, id === 1 ? 9 : TILE - 4);
          ctx.fillStyle = "rgba(255,255,255,.1)";
          ctx.fillRect(sx + 4, sy + 14, 7, 3);
          ctx.fillStyle = "rgba(0,0,0,.12)";
          ctx.fillRect(sx + 20, sy + 23, 5, 4);
        }
      }

      const px = p.x * TILE - camX;
      const py = p.y * TILE - camY;
      ctx.fillStyle = "#34251d";
      ctx.fillRect(px + 7, py + 1, 18, 8);
      ctx.fillStyle = "#d99b72";
      ctx.fillRect(px + 7, py + 8, 18, 10);
      ctx.fillStyle = "#3d87ae";
      ctx.fillRect(px + 5, py + 18, 22, 10);
      ctx.fillStyle = "#293f77";
      ctx.fillRect(px + 6, py + 28, 8, 4);
      ctx.fillRect(px + 18, py + 28, 8, 4);
      ctx.fillStyle = "#202020";
      ctx.fillRect(px + 19, py + 10, 3, 3);

      if (frame % 20 === 0) setCoords({ x: Math.floor(p.x), y: Math.floor(p.y) });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [day]);

  const interact = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!started) setStarted(true);
    const canvas = canvasRef.current!;
    const r = canvas.getBoundingClientRect();
    const p = playerRef.current;
    const camX = Math.max(0, Math.min(WORLD_W * TILE - r.width, p.x * TILE - r.width * 0.45));
    const camY = Math.max(0, Math.min(WORLD_H * TILE - r.height, p.y * TILE - r.height * 0.55));
    const x = Math.floor((e.clientX - r.left + camX) / TILE);
    const y = Math.floor((e.clientY - r.top + camY) / TILE);
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 5 || !worldRef.current[y]) {
      setToast("너무 멀어요");
      return;
    }
    if (worldRef.current[y][x]) {
      worldRef.current[y][x] = 0;
      setToast("블록을 캤어요");
    } else if (Math.floor(p.x) !== x || Math.floor(p.y) !== y) {
      worldRef.current[y][x] = selectedRef.current;
      setToast(`${BLOCKS[selectedRef.current - 1].name} 블록 설치`);
    }
  };

  return (
    <main>
      <header className="topbar">
        <div className="brand"><span className="brand-cube" />BLOCK<span>CRAFT</span></div>
        <div className="status">
          <span className="world-dot" /> 평화로운 세계
          <span className="coords">X {coords.x} · Y {coords.y}</span>
        </div>
        <div className="actions">
          <button onClick={() => setDay(!day)} aria-label="낮과 밤 바꾸기">{day ? "☀ 낮" : "☾ 밤"}</button>
          <button onClick={reset}>↻ 새 세계</button>
        </div>
      </header>

      <section className="game-shell">
        <canvas ref={canvasRef} onPointerDown={interact} aria-label="블록크래프트 게임 화면" />
        {!started && (
          <div className="welcome">
            <span className="tiny-label">나만의 세계가 기다려요</span>
            <h1>짓고, 캐고,<br /><em>마음껏 탐험하세요.</em></h1>
            <p>무한한 블록 세계에서 상상하는 모든 것을 만들어보세요.</p>
            <button onClick={() => setStarted(true)}>게임 시작 <b>→</b></button>
            <small>WASD / 방향키로 이동 · 클릭으로 블록 설치 & 파괴</small>
          </div>
        )}
        <div className="toast">{toast}</div>
        <div className="mobile-controls">
          <button onPointerDown={() => control("a", true)} onPointerUp={() => control("a", false)}>←</button>
          <button onPointerDown={() => control("w", true)} onPointerUp={() => control("w", false)}>↑</button>
          <button onPointerDown={() => control("d", true)} onPointerUp={() => control("d", false)}>→</button>
        </div>
      </section>

      <nav className="hotbar" aria-label="블록 선택">
        <div className="tip"><kbd>1—5</kbd><span>블록 선택</span></div>
        {BLOCKS.map((block) => (
          <button key={block.id} className={selected === block.id ? "selected" : ""} onClick={() => choose(block.id)} aria-label={`${block.name} 선택`}>
            <span className="number">{block.id}</span>
            <span className="block" style={{ "--top": block.color, "--side": block.side } as React.CSSProperties} />
            <span className="block-name">{block.name}</span>
          </button>
        ))}
        <div className="tip right"><kbd>클릭</kbd><span>캐기 / 설치</span></div>
      </nav>
    </main>
  );
}
