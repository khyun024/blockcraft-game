"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const BLOCKS = [
  { id: 1, name: "잔디", color: "#66a94f", side: "#4d7d3e" },
  { id: 2, name: "흙", color: "#96613d", side: "#70462d" },
  { id: 3, name: "돌", color: "#87919a", side: "#626a72" },
  { id: 4, name: "나무", color: "#a8753c", side: "#765026" },
  { id: 5, name: "모래", color: "#e7cf7c", side: "#b7a15d" },
  { id: 6, name: "석탄", color: "#454b50", side: "#24282b" },
  { id: 7, name: "철광석", color: "#ba8a6b", side: "#6f7477" },
  { id: 8, name: "TNT", color: "#df3f35", side: "#8d2924" },
  { id: 9, name: "포탄", color: "#59605e", side: "#242927" },
  { id: 10, name: "다이아", color: "#56e2e8", side: "#238b9b" },
  { id: 11, name: "물", color: "#3b9fea", side: "#2270bd" },
  { id: 12, name: "라바", color: "#ff7a19", side: "#d23810" },
];

const TILE = 32;
const WORLD_W = 100;
const WORLD_H = 42;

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
  // 깊은 지층에 동굴과 광맥을 만든다.
  for (let y = 20; y < WORLD_H - 1; y++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      const cave = Math.sin(x * 0.41 + y * 0.72) + Math.sin(x * 0.13 - y * 0.37);
      if (cave > 1.32) world[y][x] = 0;
      else if (world[y][x] === 3 && (x * 17 + y * 31) % 29 < 3) world[y][x] = 6;
      else if (world[y][x] === 3 && y > 23 && (x * 23 + y * 11) % 41 < 2) world[y][x] = 7;
      else if (world[y][x] === 3 && y > 32 && (x * 29 + y * 17) % 97 < 2) world[y][x] = 10;
    }
  }
  for (let x = 13; x < WORLD_W - 3; x += 19) {
    const surface = world.findIndex((row) => row[x] !== 0);
    if (surface > 1) world[surface - 1][x] = 8;
  }
  for (let x = 19; x < WORLD_W - 2; x += 23) {
    const y = 20 + ((x * 7) % 6);
    if (world[y][x] !== 0) world[y][x] = 9;
  }
  for (let y = 25; y < WORLD_H - 1; y++) {
    for (let x = 4; x < WORLD_W - 4; x++) {
      if (world[y][x] !== 0 || world[y + 1][x] === 0 || (x * 31 + y * 19) % 83 !== 0) continue;
      const liquid = y >= 34 ? 12 : 11;
      for (let dx = -2; dx <= 2; dx++) {
        if (world[y][x + dx] === 0 && world[y + 1][x + dx] !== 0) world[y][x + dx] = liquid;
      }
    }
  }
  const makePool = (centerX: number, y: number, liquid: 11 | 12) => {
    for (let dx = -3; dx <= 3; dx++) {
      const x = centerX + dx;
      world[y - 1][x] = 0;
      world[y][x] = liquid;
      if (world[y + 1][x] === 0) world[y + 1][x] = 3;
    }
  };
  makePool(24, 27, 11);
  makePool(52, 30, 11);
  makePool(38, 36, 12);
  makePool(76, 38, 12);
  return world;
}

function makeBucketPickups(world: number[][]) {
  return [12, 47, 83].map((x) => {
    let ground = 17;
    for (let y = 2; y < WORLD_H; y++) {
      if (world[y][x] !== 0) { ground = y; break; }
    }
    return { x, y: ground - 1 };
  });
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef(makeWorld());
  const bucketPickupsRef = useRef(makeBucketPickups(worldRef.current));
  const playerRef = useRef<Player>({ x: 7, y: 11, vx: 0, vy: 0, grounded: false });
  const cameraRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef(new Set<string>());
  const selectedRef = useRef(2);
  const placedBlocksRef = useRef(new Set<string>());
  const [selected, setSelected] = useState(2);
  const [started, setStarted] = useState(false);
  const [day, setDay] = useState(true);
  const [toast, setToast] = useState("탐험을 시작해보세요");
  const [coords, setCoords] = useState({ x: 7, y: 11 });
  const inventoryRef = useRef<Record<number, number>>({ 1: 8, 2: 12, 3: 0, 4: 4, 5: 4, 6: 0, 7: 0, 8: 0, 10: 0 });
  const [inventory, setInventory] = useState({ ...inventoryRef.current });
  const [health, setHealth] = useState(10);
  const [damageFlash, setDamageFlash] = useState(0);
  const [hunger, setHunger] = useState(10);
  const [tool, setTool] = useState(0);
  const [weapon, setWeapon] = useState<"hand" | "axe" | "sword" | "diamondAxe" | "cross">("hand");
  const [ownedWeapons, setOwnedWeapons] = useState({ axe: false, sword: false, diamondAxe: false });
  const [secretCross, setSecretCross] = useState(false);
  const secretCrossPendingRef = useRef(false);
  const secretCrossRevealRef = useRef<{ x: number; y: number } | null>(null);
  const [cannon, setCannon] = useState(false);
  const [aimingCannon, setAimingCannon] = useState(false);
  const [crafting, setCrafting] = useState(false);
  const [days, setDays] = useState(1);
  const [coins, setCoins] = useState(0);
  const housesRef = useRef<Array<{ x: number; y: number }>>([]);
  const zombiesRef = useRef<Array<{ id: number; x: number; y: number; hp: number; kind?: "zombie" | "red" }>>([]);
  const zombieIdRef = useRef(1);
  const redMonsterImageRef = useRef<HTMLImageElement | null>(null);
  const redMonsterSpawnedRef = useRef(false);
  const lastZombieHitRef = useRef(0);
  const lastLavaHitRef = useRef(0);
  const [zombieCount, setZombieCount] = useState(0);
  const [insideHouse, setInsideHouse] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [gameOverReason, setGameOverReason] = useState<"zombie" | "lava">("zombie");
  const [houseTutorial, setHouseTutorial] = useState(false);
  const [placingHouse, setPlacingHouse] = useState(false);
  const houseGhostRef = useRef<{ x: number; y: number } | null>(null);
  const [placingRepeller, setPlacingRepeller] = useState(false);
  const repellersRef = useRef<Array<{ x: number; y: number }>>([]);
  const [bucketOwned, setBucketOwned] = useState(false);
  const [bucketMode, setBucketMode] = useState(false);
  const [bucketContent, setBucketContent] = useState<"empty" | "water" | "lava">("empty");
  const miningRef = useRef(false);
  const [mining, setMining] = useState<{ name: string; ms: number } | null>(null);
  const fusesRef = useRef(new Set<string>());
  const explosionsRef = useRef<Array<{ x: number; y: number; start: number }>>([]);
  const introOneRef = useRef<HTMLAudioElement>(null);
  const introTwoRef = useRef<HTMLAudioElement>(null);
  const introPlayedRef = useRef(false);
  const musicContextRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const activeMusicRef = useRef(new Set<OscillatorNode>());
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [introCaption, setIntroCaption] = useState("");

  const ensureMusicContext = () => {
    if (!musicContextRef.current) musicContextRef.current = new AudioContext();
    musicContextRef.current.resume().catch(() => {});
    return musicContextRef.current;
  };

  const stopActiveMusic = () => {
    activeMusicRef.current.forEach((oscillator) => {
      try { oscillator.stop(); } catch {}
    });
    activeMusicRef.current.clear();
  };

  const startGame = () => {
    ensureMusicContext();
    setStarted(true);
    if (introPlayedRef.current) return;
    introPlayedRef.current = true;
    setIntroCaption("모험가여, 블록크래프트의 세계에 온 걸 환영해!");
    introOneRef.current?.play().catch(() => {
      introPlayedRef.current = false;
      setIntroCaption("");
    });
  };

  const choose = (id: number) => {
    selectedRef.current = id;
    setSelected(id);
    setToast(`${BLOCKS[id - 1].name} 블록 선택`);
  };

  const reset = () => {
    worldRef.current = makeWorld();
    bucketPickupsRef.current = makeBucketPickups(worldRef.current);
    playerRef.current = { x: 7, y: 11, vx: 0, vy: 0, grounded: false };
    cameraRef.current = { x: 0, y: 0 };
    placedBlocksRef.current.clear();
    inventoryRef.current = { 1: 8, 2: 12, 3: 0, 4: 4, 5: 4, 6: 0, 7: 0, 8: 0, 10: 0 };
    setInventory({ ...inventoryRef.current });
    setHealth(10);
    setSleeping(false);
    setDamageFlash(0);
    setHunger(10);
    setTool(0);
    setWeapon("hand");
    setOwnedWeapons({ axe: false, sword: false, diamondAxe: false });
    setSecretCross(false);
    secretCrossPendingRef.current = false;
    secretCrossRevealRef.current = null;
    setCannon(false);
    setAimingCannon(false);
    setDay(true);
    setDays(1);
    setCoins(0);
    housesRef.current = [];
    zombiesRef.current = [];
    redMonsterSpawnedRef.current = false;
    lastZombieHitRef.current = 0;
    lastLavaHitRef.current = 0;
    setZombieCount(0);
    setInsideHouse(false);
    setGameOver(false);
    setGameOverReason("zombie");
    setHouseTutorial(false);
    setPlacingHouse(false);
    houseGhostRef.current = null;
    setPlacingRepeller(false);
    repellersRef.current = [];
    setBucketOwned(false);
    setBucketMode(false);
    setBucketContent("empty");
    setToast("새로운 세계를 만들었어요");
  };

  const craft = (kind: "pick" | "meal" | "cannon" | "axe" | "sword" | "diamondAxe" | "repeller") => {
    const inv = inventoryRef.current;
    if (kind === "repeller" && (inv[3] || 0) >= 6 && (inv[7] || 0) >= 2) {
      inv[3] -= 6;
      inv[7] -= 2;
      setPlacingRepeller(true);
      setCrafting(false);
      setToast("좀비 퇴치기를 놓을 평평한 땅을 선택하세요");
    } else if (kind === "diamondAxe" && (inv[10] || 0) >= 5 && (inv[4] || 0) >= 2 && !ownedWeapons.diamondAxe) {
      inv[10] -= 5;
      inv[4] -= 2;
      setOwnedWeapons((value) => ({ ...value, diamondAxe: true }));
      setWeapon("diamondAxe");
      setToast("다이아 도끼 완성! TNT를 안전하게 캘 수 있어요");
    } else if (kind === "axe" && coins >= 8 && !ownedWeapons.axe) {
      setCoins((v) => v - 8);
      setOwnedWeapons((v) => ({ ...v, axe: true }));
      setWeapon("axe");
      setToast("도끼 구매 완료! 손에 장착했어요");
    } else if (kind === "sword" && inv[7] >= 3 && !ownedWeapons.sword) {
      inv[7] -= 3;
      setOwnedWeapons((v) => ({ ...v, sword: true }));
      setWeapon("sword");
      setToast("철검 제작 완료! 좀비에게 강력해요");
    } else if (kind === "cannon" && inv[3] >= 10 && !cannon) {
      inv[3] -= 10;
      setCannon(true);
      setToast("대포 제작 완료! 포탄을 장전하세요");
    } else if (kind === "pick" && inv[4] >= 3 && inv[3] >= 4) {
      inv[4] -= 3; inv[3] -= 4;
      setTool(1);
      setToast("돌 곡괭이를 제작했어요!");
    } else if (kind === "meal" && inv[1] >= 3) {
      inv[1] -= 3;
      setHunger(10);
      setHealth((v) => Math.min(10, v + 2));
      setToast("따뜻한 식사를 먹었어요");
    } else setToast("재료가 부족해요");
    setInventory({ ...inv });
  };

  const igniteTnt = (x: number, y: number, delay = 900) => {
    const key = `${x},${y}`;
    if (fusesRef.current.has(key) || worldRef.current[y]?.[x] !== 8) return;
    fusesRef.current.add(key);
    setToast("TNT 점화! 물러나세요!");
    window.setTimeout(() => {
      if (worldRef.current[y]?.[x] !== 8) return;
      const chained: Array<{ x: number; y: number }> = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy) > 2.4 || worldRef.current[y + dy]?.[x + dx] === undefined) continue;
        if (worldRef.current[y + dy][x + dx] === 8 && (dx || dy)) chained.push({ x: x + dx, y: y + dy });
        worldRef.current[y + dy][x + dx] = 0;
      }
      fusesRef.current.delete(key);
      explosionsRef.current.push({ x, y, start: Date.now() });
      if (Math.hypot(playerRef.current.x - x, playerRef.current.y - y) < 4)
        setHealth((v) => Math.max(0, v - 4));
      setToast(chained.length ? "쾅! TNT 연쇄 폭발!" : "쾅! TNT가 폭발했어요");
      chained.forEach((next) => {
        worldRef.current[next.y][next.x] = 8;
        igniteTnt(next.x, next.y, 180);
      });
    }, delay);
  };

  useEffect(() => {
    const image = new Image();
    image.src = "/red-block-monster.png";
    redMonsterImageRef.current = image;
    return () => { redMonsterImageRef.current = null; };
  }, []);

  useEffect(() => {
    if (!started || !musicEnabled) return;
    const context = ensureMusicContext();
    let noteIndex = 0;
    const peacefulNotes = [261.63, 329.63, 392, 523.25, 392, 329.63];
    const scaryNotes = [110, 116.54, 82.41, 123.47, 77.78, 103.83];

    const playNote = () => {
      context.resume().catch(() => {});
      const notes = day ? peacefulNotes : scaryNotes;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = day ? "sine" : noteIndex % 2 ? "sawtooth" : "triangle";
      oscillator.frequency.setValueAtTime(notes[noteIndex % notes.length], now);
      if (!day) oscillator.detune.setValueAtTime(noteIndex % 2 ? -14 : 11, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(day ? 0.13 : 0.105, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (day ? 0.72 : 0.58));
      oscillator.connect(gain);
      gain.connect(context.destination);
      activeMusicRef.current.add(oscillator);
      oscillator.onended = () => activeMusicRef.current.delete(oscillator);
      oscillator.start(now);
      oscillator.stop(now + (day ? 0.76 : 0.62));
      noteIndex++;
    };

    playNote();
    musicTimerRef.current = window.setInterval(playNote, day ? 820 : 650);
    return () => {
      if (musicTimerRef.current !== null) window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
      stopActiveMusic();
    };
  }, [started, day, musicEnabled]);

  useEffect(() => () => {
    if (musicTimerRef.current !== null) window.clearInterval(musicTimerRef.current);
    stopActiveMusic();
    musicContextRef.current?.close().catch(() => {});
  }, []);

  useEffect(() => {
    if (!started) return;
    const clock = window.setInterval(() => {
      setDay((current) => {
        const next = !current;
        if (next) setDays((value) => value + 1);
        return next;
      });
      setHunger((v) => {
        const next = Math.max(0, v - 1);
        if (next === 0) setHealth((hp) => Math.max(0, hp - 1));
        return next;
      });
    }, 45000);
    return () => window.clearInterval(clock);
  }, [started]);

  useEffect(() => {
    if (!insideHouse || !sleeping || gameOver) return;
    const healing = window.setInterval(() => {
      setHealth((value) => Math.min(10, value + 1));
      setHunger((value) => Math.min(10, value + 1));
    }, 5000);
    return () => window.clearInterval(healing);
  }, [insideHouse, sleeping, gameOver]);

  useEffect(() => {
    if (!started || day) {
      zombiesRef.current = [];
      setZombieCount(0);
      return;
    }
    const spawn = () => {
      if (insideHouse || gameOver || zombiesRef.current.length >= 7) return;
      const p = playerRef.current;
      const zx = Math.max(2, Math.min(WORLD_W - 3, Math.floor(p.x + (Math.random() > 0.5 ? 8 : -8))));
      let ground = 17;
      for (let y = 2; y < WORLD_H; y++) if (worldRef.current[y][zx]) { ground = y; break; }
      zombiesRef.current.push({ id: zombieIdRef.current++, x: zx, y: ground - 1, hp: 3 });
      setZombieCount(zombiesRef.current.length);
      setToast("어둠 속에서 좀비가 나타났어요!");
    };
    if (days === 3 && !redMonsterSpawnedRef.current) {
      redMonsterSpawnedRef.current = true;
      const player = playerRef.current;
      for (const offset of [-10, 10]) {
        const monsterX = Math.max(2, Math.min(WORLD_W - 3, Math.floor(player.x + offset)));
        let monsterGround = 17;
        for (let y = 2; y < WORLD_H; y++) {
          if (worldRef.current[y][monsterX]) { monsterGround = y; break; }
        }
        zombiesRef.current.push({
          id: zombieIdRef.current++,
          x: monsterX,
          y: monsterGround - 1,
          hp: 16,
          kind: "red",
        });
      }
      setZombieCount(zombiesRef.current.length);
      setToast("3일차 밤! 붉은 블록 몬스터 두 명이 나타났어요!");
    }
    spawn();
    const spawner = window.setInterval(spawn, 6500);
    return () => window.clearInterval(spawner);
  }, [started, day, days, insideHouse, gameOver]);

  const control = useCallback((key: string, down: boolean) => {
    if (down) keysRef.current.add(key);
    else keysRef.current.delete(key);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!started) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", " ", "a", "d", "w"].includes(e.key)) e.preventDefault();
      keysRef.current.add(e.key.toLowerCase());
      if (e.key >= "1" && e.key <= "7") choose(Number(e.key));
      if (e.key.toLowerCase() === "e") setCrafting((v) => !v);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [started]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let raf = 0;

    const solid = (x: number, y: number) =>
      x < 0 || x >= WORLD_W || y >= WORLD_H ||
      (y >= 0 && worldRef.current[y]?.[x] !== 0 && worldRef.current[y]?.[x] !== 11 && worldRef.current[y]?.[x] !== 12);

    const flowLiquid = (liquid: 11 | 12) => {
      const world = worldRef.current;
      const moved = new Set<string>();
      const horizontalDirection = frame % 40 < 20 ? 1 : -1;
      for (let y = WORLD_H - 2; y >= 1; y--) {
        for (let step = 0; step < WORLD_W; step++) {
          const x = horizontalDirection > 0 ? step : WORLD_W - 1 - step;
          if (world[y][x] !== liquid || moved.has(`${x},${y}`)) continue;
          if (world[y + 1]?.[x] === 0) {
            world[y][x] = 0;
            world[y + 1][x] = liquid;
            moved.add(`${x},${y + 1}`);
            continue;
          }
          const preferredDirection = (x + y + Math.floor(frame / 20)) % 2 === 0
            ? horizontalDirection
            : -horizontalDirection;
          const directions = [preferredDirection, -preferredDirection];
          for (const dx of directions) {
            if (world[y]?.[x + dx] !== 0 || world[y + 1]?.[x + dx] !== 0) continue;
            world[y][x] = 0;
            world[y][x + dx] = liquid;
            moved.add(`${x + dx},${y}`);
            break;
          }
        }
      }
    };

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

      if (started && !gameOver) {
        if (frame % 10 === 0) flowLiquid(11);
        if (frame % 32 === 0) flowLiquid(12);

        const left = keys.has("a") || keys.has("arrowleft");
      const right = keys.has("d") || keys.has("arrowright");
      p.vx += (right ? 0.05 : 0) - (left ? 0.05 : 0);
      p.vx *= 0.82;
      if (!left && !right && Math.abs(p.vx) < 0.035) p.vx = 0;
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

      const touchingLava = [
        worldRef.current[Math.floor(p.y + 0.15)]?.[Math.floor(p.x + 0.2)],
        worldRef.current[Math.floor(p.y + 0.15)]?.[Math.floor(p.x + 0.8)],
        worldRef.current[Math.floor(p.y + 0.9)]?.[Math.floor(p.x + 0.2)],
        worldRef.current[Math.floor(p.y + 0.9)]?.[Math.floor(p.x + 0.8)],
      ].some((block) => block === 12);
      if (touchingLava && !gameOver && Date.now() - lastLavaHitRef.current >= 900) {
        lastLavaHitRef.current = Date.now();
        setDamageFlash(Date.now());
        setHealth((current) => {
          const next = Math.max(0, current - 1);
          if (next === 0) {
            setGameOverReason("lava");
            setGameOver(true);
            keysRef.current.clear();
            p.vx = 0;
            p.vy = 0;
            setToast("라바에 빠져 쓰러졌어요!");
          } else {
            setToast(`라바가 뜨거워요! 하트가 ${next}개 남았어요`);
          }
          return next;
        });
      }

      const nearbyBucket = bucketPickupsRef.current.findIndex((bucket) =>
        Math.hypot(bucket.x - p.x, bucket.y - p.y) < 1.25
      );
      if (nearbyBucket >= 0) {
        bucketPickupsRef.current.splice(nearbyBucket, 1);
        setBucketOwned(true);
        setBucketMode(true);
        setToast("양동이를 주웠어요! 물이나 라바를 클릭해 담으세요");
      }
      } else {
        p.vx = 0;
        p.vy = 0;
        keys.clear();
      }

      const maxCamX = Math.max(0, WORLD_W * TILE - w);
      const maxCamY = Math.max(0, WORLD_H * TILE - h);
      const targetCamX = Math.max(0, Math.min(maxCamX, p.x * TILE - w * 0.45));
      const targetCamY = Math.max(0, Math.min(maxCamY, p.y * TILE - h * 0.55));
      const camera = cameraRef.current;
      camera.x = targetCamX === 0 || targetCamX === maxCamX
        ? targetCamX
        : camera.x + (targetCamX - camera.x) * 0.18;
      camera.y = targetCamY === 0 || targetCamY === maxCamY
        ? targetCamY
        : camera.y + (targetCamY - camera.y) * 0.18;
      const camX = Math.round(camera.x);
      const camY = Math.round(camera.y);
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
          if (id === 11 || id === 12) {
            ctx.globalAlpha = id === 11 ? 0.72 : 0.92;
            ctx.fillStyle = id === 11 ? "#54bfff" : frame % 24 < 12 ? "#ffb21c" : "#ff6815";
            ctx.fillRect(sx, sy + 5, TILE + 1, TILE - 4);
            ctx.fillStyle = id === 11 ? "#b9ecff" : "#ffe66b";
            ctx.fillRect(sx + (frame % 12), sy + 7, 12, 3);
            ctx.globalAlpha = 1;
          }
          if (id === 8) {
            if (fusesRef.current.has(`${x},${y}`) && frame % 10 < 5) {
              ctx.fillStyle = "#fff5cf";
              ctx.fillRect(sx, sy, TILE, TILE);
            }
            ctx.fillStyle = "#f5e7cb";
            ctx.fillRect(sx + 2, sy + 10, TILE - 4, 12);
            ctx.fillStyle = "#a72521";
            ctx.font = "bold 9px monospace";
            ctx.fillText("TNT", sx + 7, sy + 19);
          }
          if (id === 9) {
            ctx.fillStyle = "#171c1a";
            ctx.beginPath();
            ctx.arc(sx + 16, sy + 17, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#89918d";
            ctx.beginPath();
            ctx.arc(sx + 12, sy + 13, 3, 0, Math.PI * 2);
            ctx.fill();
          }
          if (id === 10) {
            ctx.fillStyle = "#d5ffff";
            ctx.fillRect(sx + 7, sy + 6, 6, 6);
            ctx.fillRect(sx + 18, sy + 17, 8, 8);
          }
        }
      }

      if (!day && !insideHouse && !gameOver) {
        let crossKills = 0;
        for (const zombie of zombiesRef.current) {
          if (weapon === "cross" && zombie.kind !== "red" && Math.hypot(zombie.x - p.x, zombie.y - p.y) < 3) {
            zombie.hp = 0;
            crossKills++;
            continue;
          }
          const nearbyRepeller = repellersRef.current.find((machine) =>
            Math.hypot(machine.x - zombie.x, machine.y - zombie.y) < 9
          );
          const direction = nearbyRepeller
            ? Math.sign(zombie.x - nearbyRepeller.x)
            : Math.sign(p.x - zombie.x);
          zombie.x += direction * (nearbyRepeller ? 0.055 : 0.018);
          zombie.x = Math.max(1, Math.min(WORLD_W - 2, zombie.x));
          let zombieGround = WORLD_H - 1;
          const column = Math.max(0, Math.min(WORLD_W - 1, Math.floor(zombie.x)));
          for (let gy = Math.max(2, Math.floor(zombie.y)); gy < WORLD_H; gy++) {
            if (worldRef.current[gy][column]) { zombieGround = gy; break; }
          }
          zombie.y += (zombieGround - 1 - zombie.y) * 0.18;
          const touchingPlayer =
            Math.abs(zombie.x - p.x) < 1.15 &&
            Math.abs(zombie.y - p.y) < 1.55;
          if (touchingPlayer && !gameOver && Date.now() - lastZombieHitRef.current >= 900) {
            lastZombieHitRef.current = Date.now();
            setDamageFlash(Date.now());
            setHealth((current) => {
              const damage = zombie.kind === "red" ? 2 : 1;
              const next = Math.max(0, current - damage);
              if (next === 0) {
                setGameOverReason("zombie");
                setGameOver(true);
                keysRef.current.clear();
                p.vx = 0;
                p.vy = 0;
                setToast("좀비에게 당했어요!");
              } else {
                setToast(`${zombie.kind === "red" ? "붉은 몬스터 강공격!" : "좀비 공격!"} 하트가 ${next}개 남았어요`);
              }
              return next;
            });
          }
          const zx = zombie.x * TILE - camX;
          const zy = zombie.y * TILE - camY;
          if (zombie.kind === "red" && redMonsterImageRef.current?.complete) {
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(redMonsterImageRef.current, zx - 5, zy - 32, 43, 64);
            ctx.restore();
          } else {
            ctx.fillStyle = zombie.kind === "red" ? "#b51f22" : "#43693c";
            ctx.fillRect(zx + 6, zy + 3, 20, 15);
            ctx.fillStyle = "#283b26";
            ctx.fillRect(zx + 9, zy + 8, 4, 4);
            ctx.fillRect(zx + 20, zy + 8, 4, 4);
            ctx.fillStyle = zombie.kind === "red" ? "#741317" : "#526d77";
            ctx.fillRect(zx + 5, zy + 18, 22, 9);
            ctx.fillStyle = "#37424d";
            ctx.fillRect(zx + 7, zy + 27, 7, 5);
            ctx.fillRect(zx + 19, zy + 27, 7, 5);
          }
          ctx.fillStyle = "#b9433d";
          ctx.fillRect(
            zx + 4,
            zombie.kind === "red" ? zy - 36 : zy - 4,
            Math.max(0, zombie.hp) * (zombie.kind === "red" ? 1.5 : 8),
            3,
          );
        }
        if (crossKills > 0) {
          zombiesRef.current = zombiesRef.current.filter((zombie) => zombie.hp > 0);
          setZombieCount(zombiesRef.current.length);
          setCoins((value) => value + crossKills * 3);
          setToast(`십자가의 빛! 좀비 ${crossKills}마리 소멸`);
        }
      }

      for (const house of housesRef.current) {
        const hx = house.x * TILE - camX;
        const hy = house.y * TILE - camY;
        ctx.fillStyle = "#76502d";
        ctx.fillRect(hx, hy - 58, 96, 86);
        ctx.fillStyle = "#ad7b43";
        for (let row = 0; row < 4; row++) ctx.fillRect(hx + 3, hy - 54 + row * 18, 90, 13);
        ctx.fillStyle = "#4b3023";
        ctx.beginPath();
        ctx.moveTo(hx - 10, hy - 55);
        ctx.lineTo(hx + 48, hy - 96);
        ctx.lineTo(hx + 106, hy - 55);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#2c1f19";
        ctx.fillRect(hx + 37, hy - 20, 24, 48);
        ctx.fillStyle = "#93d6dc";
        ctx.fillRect(hx + 9, hy - 34, 18, 16);
        ctx.fillRect(hx + 70, hy - 34, 18, 16);
        ctx.strokeStyle = "#e8d59a";
        ctx.lineWidth = 3;
        ctx.strokeRect(hx + 9, hy - 34, 18, 16);
        ctx.strokeRect(hx + 70, hy - 34, 18, 16);
      }

      if (placingHouse && houseGhostRef.current) {
        const ghost = houseGhostRef.current;
        const ghostX = ghost.x * TILE - camX;
        const ghostY = ghost.y * TILE - camY;
        const validGround = [0, 1, 2].every((dx) => {
          const ground = worldRef.current[ghost.y + 1]?.[ghost.x + dx];
          return ground !== undefined && ground !== 0 && ground !== 11 && ground !== 12 &&
            !placedBlocksRef.current.has(`${ghost.x + dx},${ghost.y + 1}`);
        });
        ctx.save();
        ctx.globalAlpha = 0.48;
        ctx.fillStyle = validGround ? "#bfe9c8" : "#ef7770";
        ctx.fillRect(ghostX, ghostY - 58, 96, 86);
        ctx.strokeStyle = validGround ? "#e9ffd9" : "#ffb0aa";
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ghostX - 10, ghostY - 55);
        ctx.lineTo(ghostX + 48, ghostY - 96);
        ctx.lineTo(ghostX + 106, ghostY - 55);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeRect(ghostX, ghostY - 58, 96, 86);
        ctx.restore();
      }

      for (const machine of repellersRef.current) {
        const machineX = machine.x * TILE - camX;
        const machineY = machine.y * TILE - camY;
        ctx.fillStyle = "#202b30";
        ctx.fillRect(machineX + 3, machineY - 31, 26, 31);
        ctx.fillStyle = "#718188";
        ctx.fillRect(machineX + 6, machineY - 28, 20, 23);
        ctx.fillStyle = "#34434a";
        ctx.fillRect(machineX + 9, machineY - 25, 14, 16);
        ctx.fillStyle = frame % 24 < 12 ? "#6df6a5" : "#e7ff89";
        ctx.fillRect(machineX + 12, machineY - 22, 8, 8);
        ctx.fillStyle = "#b9c7ca";
        ctx.fillRect(machineX + 14, machineY - 43, 4, 12);
        ctx.fillRect(machineX + 8, machineY - 46, 16, 4);
        ctx.fillStyle = "#67f49e";
        ctx.fillRect(machineX + 5, machineY - 7, 4, 4);
        ctx.fillStyle = "#ffcf5a";
        ctx.fillRect(machineX + 23, machineY - 7, 4, 4);
        ctx.strokeStyle = "rgba(109,246,165,.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(machineX + 16, machineY - 14, 20 + (frame % 30), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#202d29";
        ctx.fillRect(machineX + 2, machineY, 28, 6);
      }

      for (const bucket of bucketPickupsRef.current) {
        const bucketX = bucket.x * TILE - camX;
        const bucketY = bucket.y * TILE - camY;
        ctx.fillStyle = "#cbd0cd";
        ctx.fillRect(bucketX + 8, bucketY + 10, 18, 18);
        ctx.fillStyle = "#58615d";
        ctx.fillRect(bucketX + 11, bucketY + 13, 12, 12);
        ctx.strokeStyle = "#e5e9e6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bucketX + 17, bucketY + 11, 10, Math.PI, Math.PI * 2);
        ctx.stroke();
      }

      const revealedCross = secretCrossRevealRef.current;
      if (revealedCross) {
        const crossX = revealedCross.x * TILE - camX + TILE / 2;
        const crossY = revealedCross.y * TILE - camY + TILE / 2;
        const glow = 10 + Math.abs(Math.sin(frame * 0.12)) * 10;
        ctx.save();
        ctx.shadowColor = "#fff3a0";
        ctx.shadowBlur = glow;
        ctx.fillStyle = "#ffe477";
        ctx.fillRect(crossX - 6, crossY - 44, 12, 76);
        ctx.fillRect(crossX - 28, crossY - 24, 56, 12);
        ctx.fillStyle = "#fff8c7";
        ctx.fillRect(crossX - 3, crossY - 40, 5, 68);
        ctx.restore();
      }

      const now = Date.now();
      explosionsRef.current = explosionsRef.current.filter((boom) => now - boom.start < 720);
      for (const boom of explosionsRef.current) {
        const age = (now - boom.start) / 720;
        const bx = (boom.x + 0.5) * TILE - camX;
        const by = (boom.y + 0.5) * TILE - camY;
        ctx.globalAlpha = 1 - age;
        ctx.fillStyle = age < 0.25 ? "#fff7c7" : "#ff8a2b";
        ctx.beginPath();
        ctx.arc(bx, by, 12 + age * 76, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffe36d";
        ctx.lineWidth = 8 * (1 - age);
        ctx.beginPath();
        ctx.arc(bx, by, 25 + age * 95, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#3b342f";
        for (let n = 0; n < 7; n++) {
          const angle = n * 0.9;
          ctx.fillRect(bx + Math.cos(angle) * age * 85 - 5, by + Math.sin(angle) * age * 65 - 5, 10, 10);
        }
        ctx.globalAlpha = 1;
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
      if (weapon !== "hand") {
        ctx.save();
        ctx.translate(px + 27, py + 20);
        ctx.rotate(-0.55);
        ctx.fillStyle = "#7a4e27";
        ctx.fillRect(-2, -2, 4, 20);
        ctx.fillStyle = weapon === "diamondAxe" ? "#55e7ed" : weapon === "axe" ? "#8d999f" : weapon === "cross" ? "#ffe88c" : "#d5dde0";
        if (weapon === "axe" || weapon === "diamondAxe") ctx.fillRect(-3, -8, 13, 8);
        else if (weapon === "cross") {
          ctx.fillRect(-2, -20, 5, 22);
          ctx.fillRect(-8, -13, 17, 5);
        } else ctx.fillRect(-2, -19, 4, 20);
        ctx.restore();
      }

      if (frame % 20 === 0) setCoords({ x: Math.floor(p.x), y: Math.floor(p.y) });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [started, day, weapon, insideHouse, gameOver, placingHouse]);

  const previewHouse = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!placingHouse || e.pointerType === "touch") {
      houseGhostRef.current = null;
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    houseGhostRef.current = {
      x: Math.floor((e.clientX - rect.left + cameraRef.current.x) / TILE),
      y: Math.floor((e.clientY - rect.top + cameraRef.current.y) / TILE),
    };
  };

  const interact = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameOver) return;
    if (!started) startGame();
    const canvas = canvasRef.current!;
    const r = canvas.getBoundingClientRect();
    const p = playerRef.current;
    const camX = Math.round(cameraRef.current.x);
    const camY = Math.round(cameraRef.current.y);
    const x = Math.floor((e.clientX - r.left + camX) / TILE);
    const y = Math.floor((e.clientY - r.top + camY) / TILE);
    if (bucketOwned && bucketMode) {
      if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 5 || !worldRef.current[y]) {
        setToast("양동이를 쓰기에는 너무 멀어요");
        return;
      }
      const target = worldRef.current[y][x];
      if (bucketContent === "empty" && (target === 11 || target === 12)) {
        worldRef.current[y][x] = 0;
        setBucketContent(target === 11 ? "water" : "lava");
        setToast(target === 11 ? "양동이에 물을 담았어요" : "양동이에 라바를 담았어요");
        return;
      }
      if (bucketContent !== "empty" && target === 0) {
        worldRef.current[y][x] = bucketContent === "water" ? 11 : 12;
        setToast(bucketContent === "water" ? "물을 부었어요" : "라바를 부었어요");
        setBucketContent("empty");
        return;
      }
      setToast(bucketContent === "empty" ? "물이나 라바를 클릭하세요" : "비어 있는 곳에 부어야 해요");
      return;
    }
    if (aimingCannon && worldRef.current[y]) {
      if ((inventoryRef.current[9] || 0) < 1) {
        setAimingCannon(false);
        setToast("발사할 포탄이 없어요");
        return;
      }
      inventoryRef.current[9]--;
      setInventory({ ...inventoryRef.current });
      setAimingCannon(false);
      setToast("발사!");
      window.setTimeout(() => {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (Math.hypot(dx, dy) <= 1.8 && worldRef.current[y + dy]?.[x + dx] !== undefined)
            worldRef.current[y + dy][x + dx] = 0;
        }
        explosionsRef.current.push({ x, y, start: Date.now() });
        setToast("포탄 명중! 주변 블록이 파괴됐어요");
      }, 380);
      return;
    }
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 5 || !worldRef.current[y]) {
      setToast("너무 멀어요");
      return;
    }
    const zombieTarget = zombiesRef.current.find((z) => Math.hypot(z.x - x, z.y - y) < 1.4);
    if (zombieTarget) {
      if (weapon === "hand") {
        setToast("맨손은 위험해요. 도끼나 검을 장착하세요");
        return;
      }
      if (weapon === "cross" && zombieTarget.kind === "red") {
        setToast("붉은 몬스터에게는 십자가가 통하지 않아요!");
        return;
      }
      zombieTarget.hp -= weapon === "cross" ? 999 : weapon === "sword" ? 3 : 2;
      if (zombieTarget.hp <= 0) {
        zombiesRef.current = zombiesRef.current.filter((z) => z.id !== zombieTarget.id);
        setZombieCount(zombiesRef.current.length);
        setCoins((v) => v + 3);
        setToast("좀비 처치! 코인 +3");
      } else setToast(`${weapon === "sword" ? "철검" : weapon === "cross" ? "십자가" : "도끼"} 공격!`);
      return;
    }
    const nearbyHouse = housesRef.current.find((h) => x >= h.x && x <= h.x + 2 && y >= h.y - 3 && y <= h.y + 1);
    if (nearbyHouse) {
      setHealth(10);
      setHunger(10);
      setInsideHouse(true);
      setToast("집 안은 안전해요");
      return;
    }
    const mined = worldRef.current[y][x];
    if (mined) {
      if (mined === 11 || mined === 12) {
        setToast(mined === 11 ? "물이 고여 있어요" : "라바는 너무 뜨거워요!");
        return;
      }
      if (mined === 8) {
        if (weapon === "diamondAxe") {
          worldRef.current[y][x] = 0;
          inventoryRef.current[8] = (inventoryRef.current[8] || 0) + 1;
          setInventory({ ...inventoryRef.current });
          setToast("TNT를 안전하게 채굴했어요");
          return;
        }
        igniteTnt(x, y);
        return;
        setToast("TNT 점화! 물러나세요!");
        window.setTimeout(() => {
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            if (Math.hypot(dx, dy) <= 2.4 && worldRef.current[y + dy]?.[x + dx] !== undefined)
              worldRef.current[y + dy][x + dx] = 0;
          }
          if (Math.hypot(playerRef.current.x - x, playerRef.current.y - y) < 4) setHealth((v) => Math.max(0, v - 4));
          setToast("쾅! TNT가 주변을 날려버렸어요");
        }, 900);
        return;
      }
      if (mined === 9) {
        worldRef.current[y][x] = 0;
        inventoryRef.current[9] = (inventoryRef.current[9] || 0) + 1;
        setInventory({ ...inventoryRef.current });
        setCoins((v) => v + 4);
        setToast("포탄 획득 · 코인 +4");
        return;
      }
      if (mined === 7 && tool === 0) {
        setToast("철광석은 곡괭이가 필요해요");
        return;
      }
      if (mined === 10 && tool === 0) {
        setToast("다이아는 곡괭이가 필요해요");
        return;
      }
      if (miningRef.current) return;
      const hardness = [0, 260, 420, 2200, 850, 350, 2700, 3400, 0, 0, 4600][mined];
      const speed = (weapon === "axe" || weapon === "diamondAxe") && mined === 4 ? 0.22 : tool && mined >= 3 ? 0.28 : 1;
      const mineTime = Math.round(hardness * speed);
      miningRef.current = true;
      setMining({ name: BLOCKS[mined - 1].name, ms: mineTime });
      setToast(`${BLOCKS[mined - 1].name} 채굴 중… ${tool ? "곡괭이 사용" : "맨손"}`);
      window.setTimeout(() => {
        if (worldRef.current[y]?.[x] === mined) {
          worldRef.current[y][x] = 0;
          placedBlocksRef.current.delete(`${x},${y}`);
          const player = playerRef.current;
          const feetRow = Math.floor(player.y + 0.95);
          const leftFoot = Math.floor(player.x + 0.2);
          const rightFoot = Math.floor(player.x + 0.8);
          if (
            y === feetRow &&
            (worldRef.current[y]?.[leftFoot] || worldRef.current[y]?.[rightFoot])
          ) {
            player.y = y - 0.95;
            player.vx = 0;
            player.vy = 0;
            player.grounded = true;
          }
          inventoryRef.current[mined] = (inventoryRef.current[mined] || 0) + (tool && mined === 3 ? 2 : 1);
          setInventory({ ...inventoryRef.current });
          setCoins((v) => v + (mined >= 6 ? 3 : mined === 3 ? 2 : 1));
          setToast(`${BLOCKS[mined - 1].name} 획득 · 코인 +${mined >= 6 ? 3 : mined === 3 ? 2 : 1}`);
        }
        miningRef.current = false;
        setMining(null);
      }, mineTime);
    } else if (Math.floor(p.x) !== x || Math.floor(p.y) !== y) {
      if (placingRepeller) {
        if (!worldRef.current[y + 1]?.[x]) {
          setToast("좀비 퇴치기는 단단한 바닥 위에 놓아야 해요");
          return;
        }
        repellersRef.current.push({ x, y });
        setPlacingRepeller(false);
        setToast("좀비 퇴치기 작동! 주변 좀비가 도망가요");
        return;
      }
      if (placingHouse) {
        const flat = [0, 1, 2].every((dx) =>
          [0, 1, 2].every((dy) => worldRef.current[y - dy]?.[x + dx] === 0) &&
          Boolean(worldRef.current[y + 1]?.[x + dx]) &&
          worldRef.current[y + 1]?.[x + dx] !== 11 &&
          worldRef.current[y + 1]?.[x + dx] !== 12 &&
          !placedBlocksRef.current.has(`${x + dx},${y + 1}`)
        );
        if (!flat) {
          setToast("가로 3 × 세로 3의 빈 공간과 평평한 바닥이 필요해요");
          return;
        }
        if ((inventoryRef.current[4] || 0) < 8 || (inventoryRef.current[3] || 0) < 6) {
          setPlacingHouse(false);
          return setToast("집 재료가 부족해졌어요");
        }
        inventoryRef.current[4] -= 8;
        inventoryRef.current[3] -= 6;
        setInventory({ ...inventoryRef.current });
        housesRef.current.push({ x, y });
        setPlacingHouse(false);
        houseGhostRef.current = null;
        setToast("첫 번째 집 완성! 클릭하면 휴식해요");
        return;
      }
      if ((inventoryRef.current[selectedRef.current] || 0) <= 0) {
        setToast("이 블록이 없어요");
        return;
      }
      worldRef.current[y][x] = selectedRef.current;
      placedBlocksRef.current.add(`${x},${y}`);
      inventoryRef.current[selectedRef.current]--;
      setInventory({ ...inventoryRef.current });
      setToast(`${BLOCKS[selectedRef.current - 1].name} 블록 설치`);
      if (selectedRef.current === 1 && !secretCross && !secretCrossPendingRef.current) {
        const candidates = [
          { x, y },
          { x: x - 1, y },
          { x: x + 1, y },
          { x, y: y - 1 },
          { x, y: y + 1 },
        ];
        const center = candidates.find((candidate) =>
          [
            [candidate.x, candidate.y],
            [candidate.x - 1, candidate.y],
            [candidate.x + 1, candidate.y],
            [candidate.x, candidate.y - 1],
            [candidate.x, candidate.y + 1],
          ].every(([blockX, blockY]) => worldRef.current[blockY]?.[blockX] === 1)
        );
        if (center) {
          [
            [center.x, center.y],
            [center.x - 1, center.y],
            [center.x + 1, center.y],
            [center.x, center.y - 1],
            [center.x, center.y + 1],
          ].forEach(([blockX, blockY]) => { worldRef.current[blockY][blockX] = 0; });
          secretCrossPendingRef.current = true;
          secretCrossRevealRef.current = { x: center.x, y: center.y };
          setToast("숨겨진 빛이 모이고 있어요…");
          window.setTimeout(() => {
            if (!secretCrossPendingRef.current) return;
            secretCrossPendingRef.current = false;
            secretCrossRevealRef.current = null;
            setSecretCross(true);
            setWeapon("cross");
            setToast("십자가가 나타났어요! ✝");
          }, 2000);
        }
      }
    }
  };

  return (
    <main>
      <audio
        ref={introOneRef}
        src="/intro-1.mp3"
        preload="auto"
        onEnded={() => {
          setIntroCaption("깊이 탐험하고, 도구를 만들고, 너만의 거점을 세워 봐.");
          introTwoRef.current?.play();
        }}
      />
      <audio ref={introTwoRef} src="/intro-2.mp3" preload="auto" onEnded={() => window.setTimeout(() => setIntroCaption(""), 1800)} />
      <header className="topbar">
        <div className="brand"><span className="brand-cube" />BLOCK<span>CRAFT</span></div>
        <div className="status">
          <span className="world-dot" /> 평화로운 세계
          <span className="coords">X {coords.x} · Y {coords.y} · {days}일차 · ◈ {coins}</span>
        </div>
        <div className="actions">
          <span className="time-lock">{day ? "☀ 낮" : "☾ 밤"} · 자동</span>
          <button className={musicEnabled ? "music-toggle active" : "music-toggle"} onClick={() => {
            ensureMusicContext();
            setMusicEnabled((value) => {
              if (value) stopActiveMusic();
              return !value;
            });
          }}>{musicEnabled ? "♪ 음악 켜짐" : "♪ 음악 꺼짐"}</button>
          <button onClick={reset}>↻ 새 세계</button>
        </div>
      </header>

      <section className={`game-shell ${started ? "is-started" : "is-welcome"} ${introCaption ? "intro-active" : ""}`}>
        <canvas
          ref={canvasRef}
          onPointerDown={interact}
          onPointerMove={previewHouse}
          onPointerLeave={() => { houseGhostRef.current = null; }}
          aria-label="블록크래프트 게임 화면"
        />
        {damageFlash > 0 && <div key={damageFlash} className="damage-flash" aria-hidden="true" />}
        {insideHouse && (
          <section className="house-interior">
            <div className="interior-window"><span className={day ? "window-day" : "window-night"}>{day ? "☀" : `☾  좀비 ${zombieCount}`}</span></div>
            <div className="interior-beam" />
            <div className={`interior-bed ${sleeping ? "is-sleeping" : ""}`}>
              <span />
              {sleeping && <div className="sleeping-player"><i /><b /><em>z Z</em></div>}
            </div>
            <div className="interior-chest">▤</div>
            <div className="interior-fire">♨</div>
            <div className="safe-card"><small>안전한 집 안</small><h2>{day ? "편안한 아침이에요" : "밖에 좀비가 돌아다녀요"}</h2><p>집 안에서는 공격받지 않고 생명과 허기가 회복됩니다.</p></div>
            <button className={`sleep-button ${sleeping ? "is-sleeping" : ""}`} onClick={() => {
              setSleeping((value) => !value);
              setToast(sleeping ? "잠에서 깨어났어요" : "포근하게 자는 동안 HP가 회복돼요");
            }}>{sleeping ? "일어나기" : "침대에서 자기"} <b>{sleeping ? "☀" : "Zzz"}</b></button>
            <button className="leave-house" onClick={() => { setSleeping(false); setInsideHouse(false); setToast("집 밖으로 나왔어요"); }}>문 열고 나가기 →</button>
          </section>
        )}
        {gameOver && (
          <section className="game-over">
            <span>☠</span>
            <small>생존 실패</small>
            <h2>{gameOverReason === "lava" ? "라바에 빠졌어요" : "좀비에게 잡혔어요"}</h2>
            <p>{days}일 동안 생존 · 코인 {coins}개 수집</p>
            <button onClick={reset}>새 세계에서 다시 시작 <b>→</b></button>
          </section>
        )}
        {introCaption && (
          <div className="pixel-dialog" role="status">
            <span className="portrait">⛏</span>
            <div><small>낯선 광부</small><p>{introCaption}</p></div>
            <i>▼</i>
          </div>
        )}
        <aside className="survival">
          <div className="meter-line"><b>생명</b><span className="hearts">{"♥".repeat(health)}<i>{"♥".repeat(10 - health)}</i></span></div>
          <div className="meter-line"><b>허기</b><span className="hunger">{"◆".repeat(hunger)}<i>{"◆".repeat(10 - hunger)}</i></span></div>
          <div className="quest">
            <small>현재 목표</small>
            <strong>{tool ? "철광석 3개를 찾아 채굴하기" : "돌 곡괭이 제작하기"}</strong>
            <span>{tool ? `${Math.min(inventory[7] || 0, 3)} / 3` : `나무 ${Math.min(inventory[4] || 0, 3)}/3 · 돌 ${Math.min(inventory[3] || 0, 4)}/4`}</span>
          </div>
        </aside>
        {!started && (
          <div className="welcome">
            <span className="tiny-label">나만의 세계가 기다려요</span>
            <h1>짓고, 캐고,<br /><em>마음껏 탐험하세요.</em></h1>
            <p>무한한 블록 세계에서 상상하는 모든 것을 만들어보세요.</p>
            <button onClick={startGame}>게임 시작 <b>→</b></button>
            <small>WASD / 방향키로 이동 · 클릭으로 블록 설치 & 파괴</small>
          </div>
        )}
        <div className="toast">{toast}</div>
        {mining && (
          <div className="mining-box">
            <span>{mining.name} 채굴 중</span>
            <div><i key={`${mining.name}-${mining.ms}`} style={{ animationDuration: `${mining.ms}ms` }} /></div>
          </div>
        )}
        {placingHouse && (
          <div className="placement-hint house-hint">
            <span>⌂ 투명 집을 클릭하면 바로 건설돼요</span>
            <div className="house-materials">
              <small>필요 재료</small>
              <b className={(inventory[4] || 0) >= 8 ? "enough" : "missing"}>나무 {inventory[4] || 0}/8</b>
              <b className={(inventory[3] || 0) >= 6 ? "enough" : "missing"}>돌 {inventory[3] || 0}/6</b>
            </div>
          </div>
        )}
        {placingHouse && (
          <button className="house-mode-off" onClick={() => {
            setPlacingHouse(false);
            houseGhostRef.current = null;
            setToast("집 배치 모드를 껐어요");
          }}>× 집 모드 끄기</button>
        )}
        {placingRepeller && <div className="placement-hint repeller-hint">◉ 퇴치기 배치 모드 · 단단한 바닥 위를 클릭하세요</div>}
        {aimingCannon && <div className="placement-hint cannon-hint">● 대포 조준 중 · 폭파할 지점을 클릭하세요</div>}
        {bucketOwned && (
          <div className="bucket-actions">
            <button className={`bucket-tool ${bucketMode ? "active" : ""}`} onClick={() => setBucketMode((value) => !value)}>
              <span>{bucketContent === "water" ? "💧" : bucketContent === "lava" ? "◆" : "▱"}</span>
              <b>양동이</b>
              <small>{bucketContent === "water" ? "물 가득" : bucketContent === "lava" ? "라바 가득" : "비어 있음"}</small>
            </button>
            {bucketContent === "water" && (
              <button className="drink-water" onClick={() => {
                setHealth((value) => Math.min(10, value + 3));
                setBucketContent("empty");
                setBucketMode(false);
                setToast("시원한 물을 마셔서 하트 3개를 회복했어요");
              }}>물 마시기 <b>♥ +3</b></button>
            )}
          </div>
        )}
        {cannon && (
          <button className="cannon-fire" onClick={() => {
            if ((inventory[9] || 0) < 1) return setToast("포탄을 먼저 찾아야 해요");
            setAimingCannon(true);
            setToast("폭파할 지점을 클릭하세요");
          }}>
            <span>◉</span><b>대포 발사</b><small>포탄 {inventory[9] || 0}</small>
          </button>
        )}
        {days >= 2 && !housesRef.current.length && !houseTutorial && !placingHouse && (
          <button className="house-unlock" onClick={() => {
            setHouseTutorial(false);
            setPlacingHouse(true);
            setToast("투명 집을 원하는 땅에 놓고 클릭하세요");
          }}>
            <span>2일차 건축 해금</span><b>⌂ 집 짓기</b><small>필요 재료를 확인하세요 →</small>
          </button>
        )}
        {houseTutorial && (
          <section className="house-tutorial">
            <button className="tutorial-close" onClick={() => setHouseTutorial(false)}>×</button>
            <div className="ghost-house"><span className="ghost-roof" /><span className="ghost-wall" /><span className="ghost-door" /></div>
            <div className="tutorial-copy">
              <small>건축 튜토리얼 · 01</small>
              <h2>첫 번째 집을 지어보세요</h2>
              <p>집은 밤을 안전하게 보내고 생명과 허기를 모두 회복하는 영구 거점이에요.</p>
              <div className="materials">
                <span><i className="mini wood" />나무 <b>{inventory[4]}/8</b></span>
                <span><i className="mini stone" />돌 <b>{inventory[3]}/6</b></span>
              </div>
              <ol><li><b>1</b> 건설 시작을 누르세요</li><li><b>2</b> 가로 3칸의 평평한 땅을 고르세요</li><li><b>3</b> 투명 설계도가 실제 집으로 완성돼요</li></ol>
              <button className="build-start" onClick={() => { setHouseTutorial(false); setPlacingHouse(true); setToast("집을 놓을 평평한 땅을 선택하세요"); }}>건설 시작 <b>→</b></button>
            </div>
          </section>
        )}
        <button className="craft-toggle" onClick={() => setCrafting(!crafting)}>▦ 제작 <kbd>E</kbd></button>
        {(ownedWeapons.axe || ownedWeapons.sword || ownedWeapons.diamondAxe || secretCross) && (
          <div className="weapon-rack">
            {ownedWeapons.axe && <button className={weapon === "axe" ? "active" : ""} onClick={() => setWeapon("axe")}>🪓 도끼</button>}
            {ownedWeapons.sword && <button className={weapon === "sword" ? "active" : ""} onClick={() => setWeapon("sword")}>† 철검</button>}
            {ownedWeapons.diamondAxe && <button className={weapon === "diamondAxe" ? "active diamond" : "diamond"} onClick={() => setWeapon("diamondAxe")}>◆ 다이아 도끼</button>}
            {secretCross && <button className={weapon === "cross" ? "active secret" : "secret"} onClick={() => setWeapon("cross")}>✝ 십자가</button>}
          </div>
        )}
        {crafting && (
          <section className="craft-panel">
            <div className="panel-head"><div><small>작업대</small><h2>생존 제작</h2></div><button onClick={() => setCrafting(false)}>×</button></div>
            <p>모은 자원으로 도구와 보급품을 만드세요.</p>
            <button className={tool ? "recipe done" : "recipe"} onClick={() => craft("pick")} disabled={tool > 0}>
              <span className="recipe-icon">⛏</span><span><b>{tool ? "돌 곡괭이 제작 완료" : "돌 곡괭이"}</b><small>돌 ×4 · 나무 ×3</small></span><em>{tool ? "완료" : "제작"}</em>
            </button>
            <button className="recipe" onClick={() => craft("meal")}>
              <span className="recipe-icon">♨</span><span><b>따뜻한 식사</b><small>잔디 ×3 · 허기와 생명 회복</small></span><em>제작</em>
            </button>
            <button className={cannon ? "recipe done" : "recipe"} onClick={() => craft("cannon")} disabled={cannon}>
              <span className="recipe-icon">◉</span><span><b>{cannon ? "대포 제작 완료" : "돌 대포"}</b><small>돌 ×10 · 포탄을 발사해 원거리 폭파</small></span><em>{cannon ? "완료" : "제작"}</em>
            </button>
            <button className={ownedWeapons.axe ? "recipe done" : "recipe"} onClick={() => craft("axe")} disabled={ownedWeapons.axe}>
              <span className="recipe-icon">🪓</span><span><b>{ownedWeapons.axe ? "도끼 구매 완료" : "전투 도끼"}</b><small>코인 8 · 좀비 공격과 빠른 벌목</small></span><em>{ownedWeapons.axe ? "보유" : `◈ 8`}</em>
            </button>
            <button className={ownedWeapons.sword ? "recipe done" : "recipe"} onClick={() => craft("sword")} disabled={ownedWeapons.sword}>
              <span className="recipe-icon">†</span><span><b>{ownedWeapons.sword ? "철검 제작 완료" : "철검"}</b><small>철광석 ×3 · 좀비를 한 번에 처치</small></span><em>{ownedWeapons.sword ? "보유" : "제작"}</em>
            </button>
            <button className={ownedWeapons.diamondAxe ? "recipe done" : "recipe"} onClick={() => craft("diamondAxe")} disabled={ownedWeapons.diamondAxe}>
              <span className="recipe-icon diamond-axe-icon"><i>✦</i><b>🪓</b><i>✧</i></span><span><b>{ownedWeapons.diamondAxe ? "다이아 도끼 제작 완료" : "다이아 도끼"}</b><small>다이아 ×5 · 나무 ×2 · TNT 안전 채굴</small></span><em>{ownedWeapons.diamondAxe ? "보유" : `◆ ${inventory[10] || 0}/5`}</em>
            </button>
            <button className="recipe" onClick={() => craft("repeller")}>
              <span className="recipe-icon repeller-icon"><i>⌁</i><b>▣</b></span><span><b>좀비 퇴치기</b><small>돌 ×6 · 철광석 ×2 · 주변 좀비를 밀어냄</small></span><em>제작</em>
            </button>
            <div className="danger-note"><b>폭발물 주의</b><span>지상에는 TNT, 깊은 지층에는 포탄이 흩어져 있어요. TNT를 건드리면 0.9초 뒤 폭발합니다.</span></div>
            <div className="depth-note"><b>깊이 안내</b><span>Y 20 아래에는 석탄, Y 23 아래에는 철광석, Y 32 아래 깊은 지층에는 다이아가 있어요.</span></div>
          </section>
        )}
        <div className="mobile-controls">
          <button onPointerDown={() => control("a", true)} onPointerUp={() => control("a", false)}>←</button>
          <button onPointerDown={() => control("w", true)} onPointerUp={() => control("w", false)}>↑</button>
          <button onPointerDown={() => control("d", true)} onPointerUp={() => control("d", false)}>→</button>
        </div>
      </section>

      <nav className="hotbar" aria-label="블록 선택">
        <div className="tip"><kbd>1—5</kbd><span>블록 선택</span></div>
        {BLOCKS.filter((block) => block.id <= 8).map((block) => (
          <button key={block.id} className={selected === block.id ? "selected" : ""} onClick={() => choose(block.id)} aria-label={`${block.name} 선택`}>
          <span className="number">{block.id}</span>
          <span className="block" style={{ "--top": block.color, "--side": block.side } as React.CSSProperties} />
          <span className="block-name">{block.name} <b>{inventory[block.id] || 0}</b></span>
          </button>
        ))}
        <div className="ammo-count diamond-count"><span>◆</span><b>{inventory[10] || 0}</b><small>다이아</small></div>
        <div className="ammo-count"><span>●</span><b>{inventory[9] || 0}</b><small>포탄</small></div>
        <div className="tip right"><kbd>클릭</kbd><span>캐기 / 설치</span></div>
      </nav>
    </main>
  );
}
