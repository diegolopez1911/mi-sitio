import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Terminal, Play, Pause, Copy, Bitcoin, Maximize2, Minimize2, Zap, Shield } from "lucide-react";

const randomHex = (len) => Array.from({ length: len }, () => Math.floor(Math.random() * 16).toString(16)).join("");
const randomFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];
const formatBTC = (n) => n.toFixed(8);
const nowTs = () => new Date().toISOString().replace("T", " ").slice(0, 19);

const useInterval = (cb, delay) => {
  const saved = useRef(cb);
  useEffect(() => {
    saved.current = cb;
  }, [cb]);
  useEffect(() => {
    if (delay === null) return;
    const id = setInterval(() => saved.current(), delay);
    return () => clearInterval(id);
  }, [delay]);
};

export default function BitcoinHackSim() {
  const [running, setRunning] = useState(true);
  const [lines, setLines] = useState([]);
  const [balance, setBalance] = useState(0.0);
  const [hashrate, setHashrate] = useState(0);
  const [emaHash, setEmaHash] = useState(0);
  const [shares, setShares] = useState({ accepted: 0, invalid: 0, bestShare: 0 });
  const [blockHeight, setBlockHeight] = useState(857000 + Math.floor(Math.random() * 4000));
  const [full, setFull] = useState(false);
  const [graph, setGraph] = useState(() => new Array(48).fill(0));
  const [poolDiff, setPoolDiff] = useState(512);
  const [extranonce1] = useState(randomHex(8));
  const [extranonce2Size] = useState(4);
  const [nbits, setNbits] = useState("1d00ffff");
  const [ntime, setNtime] = useState(Number(Math.floor(Date.now() / 1000)).toString(16));
  const payoutThreshold = 0.001;

  const wallet = useMemo(() => `bc1q${randomHex(36)}`.slice(0, 42), []);
  const worker = useMemo(() => `rig-${randomHex(4)}`, []);
  const pool = useMemo(
    () => `${randomFrom(["stratum+tcp://eu1", "stratum+ssl://us2", "stratum+tcp://asia1"])}.darkpool.net:${randomFrom([3333, 4444, 5555, 6666])}`,
    []
  );

  const [devices, setDevices] = useState(() => [
    { id: `S19-${randomHex(3)}`, model: "Antminer S19", gh: 110000, temp: 68, fan: 5200 },
    { id: `M30S-${randomHex(3)}`, model: "Whatsminer M30S", gh: 86000, temp: 71, fan: 4900 },
    { id: `S19j-${randomHex(3)}`, model: "Antminer S19j Pro", gh: 104000, temp: 69, fan: 5050 },
  ]);

  const log = (level, text) =>
    setLines((prev) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const entry = { id, level, text, ts: nowTs() };
      const next = [...prev, entry];
      return next.slice(-1000);
    });

  const logInfo = (t) => log("INFO", t);
  const logOk = (t) => log("OK", t);
  const logWarn = (t) => log("WARN", t);
  const logErr = (t) => log("ERR", t);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        setRunning((r) => !r);
      }
      if (e.key.toLowerCase() === "f") setFull((f) => !f);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    logInfo(`Conectando a pool ${pool} como ${worker}`);
    logOk(`Handshake TLS con pool ${pool}`);
    logOk(`Autenticado worker=${worker} extranonce1=${extranonce1} extranonce2_size=${extranonce2Size}`);
    logInfo(`Pool set_difficulty ${poolDiff}`);
  }, []);

  useInterval(
    () => {
      const base = devices.reduce((a, d) => a + d.gh, 0);
      const jitter = (Math.random() * 0.1 + 0.95);
      const nextHash = Math.max(1000, Math.round(base * jitter));
      setHashrate(nextHash);
      const alpha = 0.1;
      setEmaHash((prev) => (prev === 0 ? nextHash : Math.round(alpha * nextHash + (1 - alpha) * prev)));
      setGraph((g) => [...g.slice(1), nextHash]);

      setDevices((ds) =>
        ds.map((d) => ({
          ...d,
          gh: Math.round(d.gh * (0.98 + Math.random() * 0.04)),
          temp: Math.min(85, Math.max(60, d.temp + (Math.random() * 2 - 1))),
          fan: Math.min(6000, Math.max(4200, Math.round(d.fan + (Math.random() * 200 - 100)))),
        }))
      );

      if (Math.random() < 0.15) {
        const newDiff = randomFrom([256, 512, 1024, 2048, 4096]);
        setPoolDiff(newDiff);
        logInfo(`Pool set_difficulty ${newDiff}`);
      }

      const makeJob = () => {
        const jobId = randomHex(8);
        const target = randomHex(64);
        setNtime(Number(Math.floor(Date.now() / 1000)).toString(16));
        setNbits(randomFrom(["1a2b3c4d", "1b0404cb", "1d00ffff", "1a0ffff0"]));
        logInfo(
          `mining.notify job=${jobId} extranonce1=${extranonce1} extranonce2_size=${extranonce2Size} ntime=${ntime} nbits=${nbits} target=${target}`
        );
      };

      if (Math.random() < 0.4) makeJob();

      const shareValid = Math.random() > 0.03;
      const shareDiff = Math.round(poolDiff * (0.6 + Math.random() * 1.2));
      const latencyMs = 20 + Math.floor(Math.random() * 80);
      const hash = randomHex(64);
      const nonce = randomHex(8);
      const best = Math.max(shares.bestShare, shareDiff);
      setShares((s) => ({ accepted: s.accepted + (shareValid ? 1 : 0), invalid: s.invalid + (shareValid ? 0 : 1), bestShare: Math.max(s.bestShare, shareDiff) }));
      if (shareValid) {
        logOk(`share accepted worker=${worker} diff=${shareDiff} time=${latencyMs}ms nonce=${nonce} hash=${hash}`);
      } else {
        logWarn(`share rejected worker=${worker} diff=${shareDiff} time=${latencyMs}ms nonce=${nonce} reason=low-diff`);
      }

      if (Math.random() > 0.96) {
        const txCount = 500 + Math.floor(Math.random() * 2000);
        const nextHeight = blockHeight + 1;
        setBlockHeight(nextHeight);
        const subsidy = 3.125;
        const fees = +(0.1 + Math.random()).toFixed(3);
        const reward = subsidy + fees;
        const credited = +((reward / 1000) * (0.8 + Math.random() * 0.4)).toFixed(8);
        setBalance((b) => b + credited);
        const coinbase = randomHex(64);
        logOk(`🧱 block_found height=${nextHeight} tx=${txCount} fees=${fees} BTC coinbase=${coinbase.slice(0, 16)}…`);
        logInfo(`credit PPS ${formatBTC(credited)} BTC to ${wallet}`);
      }

      if (Math.random() < 0.03) {
        logErr(`peer timeout detected ping=${120 + Math.floor(Math.random() * 200)}ms`);
      }
    },
    running ? 400 : null
  );

  const termRef = useRef(null);
  useEffect(() => {
    termRef.current?.scrollTo({ top: termRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      logOk(`copied ${text.slice(0, 12)}…`);
    } catch {
      logWarn("clipboard write failed");
    }
  };

  const btcPerDay = (() => {
    const blocksPerDay = 144;
    const subsidy = 3.125;
    const networkHash = 500_000_000_000; // GH/s simulado
    const ratio = (emaHash || hashrate) / networkHash;
    const est = blocksPerDay * subsidy * ratio;
    return Math.max(0, est);
  })();

  const timeToPayoutDays = balance >= payoutThreshold ? 0 : (payoutThreshold - balance) / Math.max(1e-9, btcPerDay);

  return (
    <TooltipProvider>
      <div className={`w-full ${full ? "fixed inset-0 z-50" : ""}`}>
        <div className="min-h-screen bg-black text-green-300 font-mono selection:bg-green-700/40">
          <MatrixRain active={running} />
          <div className="relative z-10 max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Bitcoin className="h-6 w-6" />
                <h1 className="text-2xl sm:text-3xl font-bold tracking-wide">Hack Console · Mineo BTC</h1>
              </div>
              <div className="flex items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      className="bg-green-900/20 border-green-700/40 hover:bg-green-900/40"
                      onClick={() => setFull((f) => !f)}
                    >
                      {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Pantalla completa (F)</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      className="bg-green-900/20 border-green-700/40 hover:bg-green-900/40"
                      onClick={() => setRunning((r) => !r)}
                    >
                      {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{running ? "Pausar" : "Reanudar"} (Espacio)</TooltipContent>
                </Tooltip>
              </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="bg-green-950/40 border-green-800/40">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-green-300">
                    <Zap className="h-4 w-4" /> Hashrate
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-xs text-green-400/70">Instantáneo / EMA(10%)</div>
                  <div className="text-3xl font-extrabold">{(hashrate / 1000).toFixed(2)} GH/s</div>
                  <div className="text-sm text-green-300">EMA: {(emaHash / 1000).toFixed(2)} GH/s</div>
                  <div className="mt-3 h-12 w-full flex items-end gap-1">
                    {graph.map((v, i) => (
                      <div key={i} className="w-1 bg-green-500/60" style={{ height: `${Math.max(10, (v / 250000) * 100)}%` }} />
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-green-950/40 border-green-800/40">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-green-300">
                    <Shield className="h-4 w-4" /> Shares
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <div className="text-xs text-green-400/70">Aceptadas</div>
                      <div className="text-2xl font-extrabold text-green-300">{shares.accepted}</div>
                    </div>
                    <div>
                      <div className="text-xs text-green-400/70">Inválidas</div>
                      <div className="text-2xl font-extrabold text-red-400">{shares.invalid}</div>
                    </div>
                    <div>
                      <div className="text-xs text-green-400/70">Best share (diff)</div>
                      <div className="text-2xl font-extrabold text-cyan-300">{shares.bestShare}</div>
                    </div>
                  </div>
                  <div className="mt-3 text-xs text-green-400/70">Pool diff actual: {poolDiff}</div>
                </CardContent>
              </Card>

              <Card className="bg-green-950/40 border-green-800/40">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-green-300">
                    <Bitcoin className="h-4 w-4" /> Estimados
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-extrabold">{formatBTC(balance)} BTC</div>
                  <div className="text-xs text-green-400/70">Altura: #{blockHeight.toLocaleString()}</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <div className="text-green-400/70 text-xs">BTC / día</div>
                      <div className="font-bold">{formatBTC(btcPerDay)}</div>
                    </div>
                    <div>
                      <div className="text-green-400/70 text-xs">Tiempo a payout ({payoutThreshold} BTC)</div>
                      <div className="font-bold">{timeToPayoutDays <= 0 ? "listo" : `${timeToPayoutDays.toFixed(2)} d`}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="bg-green-950/40 border-green-800/40">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-green-300">
                  <Terminal className="h-4 w-4" /> Dispositivos ({devices.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  {devices.map((d) => (
                    <div key={d.id} className="rounded-lg border border-green-800/40 p-3 bg-black/40">
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-green-200">{d.model}</div>
                        <div className="text-green-500/80">{d.id}</div>
                      </div>
                      <div className="mt-1">Hashrate: {(d.gh / 1000).toFixed(2)} GH/s</div>
                      <div>Temp: {Math.round(d.temp)}°C · Fan: {d.fan} RPM</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="bg-black/60 border-green-800/40 backdrop-blur">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-green-300">
                  <Terminal className="h-4 w-4" /> Consola
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  ref={termRef}
                  className="h-[42vh] sm:h-[48vh] md:h-[52vh] overflow-auto rounded-lg border border-green-800/30 p-3 bg-gradient-to-b from-green-950/40 to-transparent"
                >
                  <AnimatePresence initial={false}>
                    {lines.map((l) => (
                      <motion.div
                        key={l.id}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12 }}
                        className={
                          "text-xs sm:text-sm leading-relaxed whitespace-pre-wrap " +
                          (l.level === "OK"
                            ? "text-green-300"
                            : l.level === "WARN"
                            ? "text-yellow-300"
                            : l.level === "ERR"
                            ? "text-red-400"
                            : "text-cyan-300")
                        }
                      >
                        [{l.ts}] [{l.level}] {l.text}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

function MatrixRain({ active }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const fontSize = 14;
    let columns = Math.floor(width / fontSize);
    let drops = new Array(columns).fill(1);

    const draw = () => {
      ctx.fillStyle = "rgba(0, 0, 0, 0.08)";
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#34d399";
      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const text = randomFrom("0123456789abcdef".split(""));
        ctx.fillText(text, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > height && Math.random() > 0.975) drops[i] = 0;
        drops[i]++;
      }
    };

    const loop = () => {
      if (!active) return;
      draw();
      animationRef.current = requestAnimationFrame(loop);
    };

    if (active) loop();

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      columns = Math.floor(width / fontSize);
      drops = new Array(columns).fill(1);
    };

    window.addEventListener("resize", onResize);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      window.removeEventListener("resize", onResize);
    };
  }, [active, mounted]);

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 opacity-30 pointer-events-none" />;
}
