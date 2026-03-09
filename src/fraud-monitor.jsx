
import { useState, useEffect, useRef, useCallback } from "react";

const MERCHANTS = ["Amazon", "Netflix", "Uber", "Walmart", "Apple", "Steam", "PayPal", "Stripe", "Shopify", "eBay", "Lyft", "DoorDash", "Airbnb", "Coinbase", "Binance"];
const LOCATIONS = ["New York, US", "London, UK", "Tokyo, JP", "Lagos, NG", "Moscow, RU", "Dubai, UAE", "São Paulo, BR", "Berlin, DE", "Sydney, AU", "Mumbai, IN", "Toronto, CA", "Paris, FR"];
const CARD_TYPES = ["Visa", "Mastercard", "Amex", "Discover"];
const NAMES = ["James Whitfield", "Priya Sharma", "Marcus Chen", "Sofia Reyes", "David Okafor", "Elena Kozlov", "Tariq Hassan", "Mei Nakamura", "Luca Bianchi", "Fatima Al-Hassan"];

let txCounter = 1000;

function generateRiskScore(tx) {
  let score = 0;
  if (tx.amount > 2000) score += 30;
  else if (tx.amount > 500) score += 15;
  if (["Moscow, RU", "Lagos, NG", "Binance", "Coinbase"].some(h => tx.location === h || tx.merchant === h)) score += 25;
  if (tx.isInternational) score += 20;
  if (tx.velocity > 3) score += 20;
  if (tx.amount % 100 === 0 && tx.amount > 200) score += 10;
  score += Math.floor(Math.random() * 15);
  return Math.min(score, 100);
}

function generateTransaction(velocity) {
  const amount = parseFloat((Math.random() * (Math.random() > 0.85 ? 5000 : 800) + 1).toFixed(2));
  const location = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)];
  const isInternational = !location.includes("US");
  const merchant = MERCHANTS[Math.floor(Math.random() * MERCHANTS.length)];
  const tx = {
    id: `TXN-${++txCounter}`,
    name: NAMES[Math.floor(Math.random() * NAMES.length)],
    merchant,
    amount,
    location,
    isInternational,
    card: CARD_TYPES[Math.floor(Math.random() * CARD_TYPES.length)],
    cardLast4: String(Math.floor(Math.random() * 9000) + 1000),
    timestamp: new Date(),
    velocity,
  };
  tx.riskScore = generateRiskScore(tx);
  tx.riskLevel = tx.riskScore >= 70 ? "HIGH" : tx.riskScore >= 40 ? "MEDIUM" : "LOW";
  tx.status = tx.riskScore >= 70 ? (Math.random() > 0.4 ? "BLOCKED" : "REVIEW") : "APPROVED";
  return tx;
}

function RiskBadge({ level, score }) {
  const colors = {
    HIGH: { bg: "#ff1a1a22", border: "#ff1a1a", text: "#ff4444", glow: "#ff000044" },
    MEDIUM: { bg: "#ff990022", border: "#ff9900", text: "#ffaa22", glow: "#ff880044" },
    LOW: { bg: "#00ff8822", border: "#00ff88", text: "#00ee77", glow: "#00ff4444" },
  };
  const c = colors[level];
  return (
    <span style={{
      background: c.bg, border: `1px solid ${c.border}`, color: c.text,
      padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 700,
      fontFamily: "'Space Mono', monospace", letterSpacing: "0.05em",
      boxShadow: `0 0 8px ${c.glow}`, whiteSpace: "nowrap"
    }}>
      {score}% {level}
    </span>
  );
}

function StatusBadge({ status }) {
  const map = {
    APPROVED: { bg: "#00ff8811", border: "#00ff8844", text: "#00cc66" },
    BLOCKED: { bg: "#ff000022", border: "#ff000066", text: "#ff4444" },
    REVIEW: { bg: "#ffaa0022", border: "#ffaa0066", text: "#ffaa00" },
  };
  const c = map[status] || map.APPROVED;
  return (
    <span style={{
      background: c.bg, border: `1px solid ${c.border}`, color: c.text,
      padding: "2px 10px", borderRadius: "3px", fontSize: "10px", fontWeight: 700,
      fontFamily: "'Space Mono', monospace", letterSpacing: "0.1em"
    }}>
      {status}
    </span>
  );
}

function MiniSparkline({ data }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const w = 80, h = 28;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * h}`).join(" ");
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke="#00d4ff" strokeWidth="1.5" strokeLinejoin="round" opacity="0.8" />
      <circle cx={(data.length - 1) / (data.length - 1) * w} cy={h - (data[data.length - 1] / max) * h} r="2.5" fill="#00d4ff" />
    </svg>
  );
}

export default function FraudMonitor() {
  const [transactions, setTransactions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [stats, setStats] = useState({ total: 0, blocked: 0, review: 0, approved: 0, volume: 0 });
  const [running, setRunning] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [sparkData, setSparkData] = useState([0]);
  const velocityRef = useRef({});
  const intervalRef = useRef(null);
  const alertIdRef = useRef(0);

  const addTransaction = useCallback(() => {
    const tx = generateTransaction(Math.floor(Math.random() * 5) + 1);
    setTransactions(prev => {
      const next = [tx, ...prev].slice(0, 120);
      return next;
    });
    setSparkData(prev => [...prev.slice(-29), tx.amount]);
    setStats(prev => ({
      total: prev.total + 1,
      blocked: prev.blocked + (tx.status === "BLOCKED" ? 1 : 0),
      review: prev.review + (tx.status === "REVIEW" ? 1 : 0),
      approved: prev.approved + (tx.status === "APPROVED" ? 1 : 0),
      volume: parseFloat((prev.volume + tx.amount).toFixed(2)),
    }));
    if (tx.riskScore >= 65) {
      const alert = {
        id: ++alertIdRef.current,
        txId: tx.id,
        name: tx.name,
        message: tx.status === "BLOCKED"
          ? `Transaction blocked — ${tx.merchant} $${tx.amount} (Risk: ${tx.riskScore}%)`
          : `Flagged for review — ${tx.merchant} $${tx.amount} from ${tx.location}`,
        level: tx.riskLevel,
        time: new Date(),
      };
      setAlerts(prev => [alert, ...prev].slice(0, 12));
    }
  }, []);

  useEffect(() => {
    if (running) {
      addTransaction();
      intervalRef.current = setInterval(addTransaction, 1200 + Math.random() * 1200);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [running, addTransaction]);

  const filtered = transactions.filter(tx => filter === "ALL" || tx.riskLevel === filter || tx.status === filter);
  const detectionRate = stats.total > 0 ? (((stats.blocked + stats.review) / stats.total) * 100).toFixed(1) : "0.0";

  const statCards = [
    { label: "TRANSACTIONS", value: stats.total.toLocaleString(), sub: "total processed", accent: "#00d4ff" },
    { label: "BLOCKED", value: stats.blocked, sub: "auto-rejected", accent: "#ff4444" },
    { label: "IN REVIEW", value: stats.review, sub: "manual check", accent: "#ffaa00" },
    { label: "DETECTION RATE", value: `${detectionRate}%`, sub: "fraud caught", accent: "#00ff88" },
    { label: "VOLUME", value: `$${(stats.volume / 1000).toFixed(1)}K`, sub: "total processed", accent: "#a78bfa" },
  ];

  return (
    <div style={{
      minHeight: "100vh", background: "#080c14",
      fontFamily: "'Space Mono', monospace",
      color: "#c8d8f0", padding: "0",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Syne:wght@700;800&display=swap');
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0d1525; }
        ::-webkit-scrollbar-thumb { background: #1e3a5f; border-radius: 2px; }
        @keyframes pulse-dot { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.4;transform:scale(0.8)} }
        @keyframes slide-in { from{opacity:0;transform:translateX(-12px)} to{opacity:1;transform:translateX(0)} }
        @keyframes alert-in { from{opacity:0;transform:translateY(-8px)} to{opacity:1;transform:translateY(0)} }
        @keyframes scanline { 0%{top:-10%} 100%{top:110%} }
        .tx-row { animation: slide-in 0.3s ease; }
        .alert-item { animation: alert-in 0.25s ease; }
        .btn:hover { opacity: 0.8; cursor: pointer; }
        .filter-btn:hover { background: #1a2a44 !important; cursor: pointer; }
      `}</style>

      {/* Header */}
      <div style={{
        borderBottom: "1px solid #1a2a3a",
        background: "linear-gradient(180deg, #0d1525 0%, #080c14 100%)",
        padding: "0 32px",
        position: "sticky", top: 0, zIndex: 100,
        backdropFilter: "blur(12px)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: "60px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div style={{ position: "relative", width: "32px", height: "32px" }}>
              <svg viewBox="0 0 32 32" width="32" height="32">
                <polygon points="16,2 30,28 2,28" fill="none" stroke="#00d4ff" strokeWidth="1.5" />
                <polygon points="16,9 24,24 8,24" fill="#00d4ff22" stroke="#00d4ff66" strokeWidth="1" />
                <circle cx="16" cy="20" r="2" fill="#00d4ff" />
              </svg>
            </div>
            <div>
              <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "16px", fontWeight: 800, color: "#e8f4ff", letterSpacing: "0.05em" }}>
                SENTINEL
              </div>
              <div style={{ fontSize: "9px", color: "#4a6a8a", letterSpacing: "0.15em" }}>FRAUD INTELLIGENCE PLATFORM</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", color: "#4a7a9a" }}>
              <div style={{
                width: "7px", height: "7px", borderRadius: "50%",
                background: running ? "#00ff88" : "#ff4444",
                boxShadow: running ? "0 0 8px #00ff88" : "0 0 8px #ff4444",
                animation: running ? "pulse-dot 1.5s infinite" : "none"
              }} />
              {running ? "LIVE MONITORING" : "PAUSED"}
            </div>
            <div style={{ fontSize: "10px", color: "#2a4a6a" }}>
              {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </div>
            <button
              className="btn"
              onClick={() => setRunning(r => !r)}
              style={{
                background: running ? "#ff444422" : "#00ff8822",
                border: `1px solid ${running ? "#ff4444" : "#00ff88"}`,
                color: running ? "#ff4444" : "#00ff88",
                padding: "6px 16px", borderRadius: "4px", fontSize: "10px",
                fontFamily: "'Space Mono', monospace", fontWeight: 700, letterSpacing: "0.1em",
                cursor: "pointer", transition: "all 0.2s"
              }}
            >
              {running ? "⏸ PAUSE" : "▶ RESUME"}
            </button>
          </div>
        </div>
      </div>

      <div style={{ padding: "24px 32px", maxWidth: "1600px", margin: "0 auto" }}>

        {/* Stat Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "12px", marginBottom: "24px" }}>
          {statCards.map((s, i) => (
            <div key={i} style={{
              background: "linear-gradient(135deg, #0d1525 0%, #0a1020 100%)",
              border: `1px solid #1a2a3a`,
              borderTop: `2px solid ${s.accent}33`,
              borderRadius: "8px", padding: "16px 20px",
              position: "relative", overflow: "hidden"
            }}>
              <div style={{ fontSize: "9px", color: "#4a6a8a", letterSpacing: "0.15em", marginBottom: "8px" }}>{s.label}</div>
              <div style={{ fontSize: "26px", fontFamily: "'Syne', sans-serif", fontWeight: 800, color: s.accent, lineHeight: 1 }}>
                {s.value}
              </div>
              <div style={{ fontSize: "9px", color: "#2a4a6a", marginTop: "4px" }}>{s.sub}</div>
              {i === 0 && <div style={{ position: "absolute", bottom: "12px", right: "12px" }}>
                <MiniSparkline data={sparkData} />
              </div>}
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: "16px" }}>

          {/* Main Table */}
          <div style={{
            background: "#0a1020", border: "1px solid #1a2a3a",
            borderRadius: "8px", overflow: "hidden"
          }}>
            {/* Table Header */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "14px 20px", borderBottom: "1px solid #1a2a3a",
              background: "#0d1525"
            }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#8aa8c8", letterSpacing: "0.1em" }}>
                TRANSACTION STREAM
                <span style={{ marginLeft: "10px", color: "#2a4a6a", fontWeight: 400 }}>
                  {filtered.length} records
                </span>
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                {["ALL", "HIGH", "MEDIUM", "LOW", "BLOCKED", "REVIEW"].map(f => (
                  <button key={f} className="filter-btn"
                    onClick={() => setFilter(f)}
                    style={{
                      background: filter === f ? "#1a3a5a" : "transparent",
                      border: `1px solid ${filter === f ? "#00d4ff44" : "#1a2a3a"}`,
                      color: filter === f ? "#00d4ff" : "#4a6a8a",
                      padding: "3px 10px", borderRadius: "3px", fontSize: "9px",
                      fontFamily: "'Space Mono', monospace", letterSpacing: "0.08em",
                      cursor: "pointer", transition: "all 0.15s"
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Column Headers */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "110px 1fr 120px 100px 130px 100px 90px",
              padding: "8px 20px", borderBottom: "1px solid #111d2d",
              fontSize: "9px", color: "#2a4a6a", letterSpacing: "0.12em",
            }}>
              {["TX ID", "CARDHOLDER / MERCHANT", "AMOUNT", "CARD", "LOCATION", "RISK", "STATUS"].map(h => (
                <div key={h}>{h}</div>
              ))}
            </div>

            {/* Rows */}
            <div style={{ maxHeight: "520px", overflowY: "auto" }}>
              {filtered.slice(0, 60).map((tx, i) => (
                <div key={tx.id} className="tx-row" style={{
                  display: "grid",
                  gridTemplateColumns: "110px 1fr 120px 100px 130px 100px 90px",
                  padding: "10px 20px",
                  borderBottom: "1px solid #0d1828",
                  alignItems: "center",
                  background: tx.status === "BLOCKED" ? "#ff000008" : tx.status === "REVIEW" ? "#ff880008" : "transparent",
                  transition: "background 0.2s",
                }}>
                  <div style={{ fontSize: "10px", color: "#4a7a9a", fontWeight: 700 }}>{tx.id}</div>
                  <div>
                    <div style={{ fontSize: "11px", color: "#c8d8f0", fontWeight: 700 }}>{tx.name}</div>
                    <div style={{ fontSize: "9px", color: "#3a5a7a", marginTop: "1px" }}>{tx.merchant}</div>
                  </div>
                  <div style={{
                    fontSize: "12px", fontWeight: 700,
                    color: tx.amount > 1000 ? "#ff6644" : tx.amount > 300 ? "#ffaa44" : "#c8d8f0"
                  }}>
                    ${tx.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: "10px", color: "#4a6a8a" }}>
                    {tx.card} ···{tx.cardLast4}
                  </div>
                  <div style={{ fontSize: "9px", color: tx.isInternational ? "#ffaa44" : "#3a5a7a" }}>
                    {tx.isInternational ? "🌐 " : ""}{tx.location}
                  </div>
                  <div><RiskBadge level={tx.riskLevel} score={tx.riskScore} /></div>
                  <div><StatusBadge status={tx.status} /></div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div style={{ padding: "40px", textAlign: "center", color: "#2a4a6a", fontSize: "12px" }}>
                  No transactions match this filter
                </div>
              )}
            </div>
          </div>

          {/* Right Panel */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>

            {/* Risk Distribution */}
            <div style={{
              background: "#0a1020", border: "1px solid #1a2a3a",
              borderRadius: "8px", padding: "16px 20px"
            }}>
              <div style={{ fontSize: "10px", color: "#4a6a8a", letterSpacing: "0.12em", marginBottom: "14px", fontWeight: 700 }}>
                RISK DISTRIBUTION
              </div>
              {[
                { label: "HIGH RISK", count: transactions.filter(t => t.riskLevel === "HIGH").length, color: "#ff4444", bg: "#ff000022" },
                { label: "MEDIUM RISK", count: transactions.filter(t => t.riskLevel === "MEDIUM").length, color: "#ffaa00", bg: "#ff880022" },
                { label: "LOW RISK", count: transactions.filter(t => t.riskLevel === "LOW").length, color: "#00ff88", bg: "#00ff4422" },
              ].map(({ label, count, color, bg }) => {
                const pct = transactions.length > 0 ? (count / transactions.length) * 100 : 0;
                return (
                  <div key={label} style={{ marginBottom: "10px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", fontSize: "9px" }}>
                      <span style={{ color: "#4a6a8a" }}>{label}</span>
                      <span style={{ color }}>{count} <span style={{ color: "#2a4a6a" }}>({pct.toFixed(0)}%)</span></span>
                    </div>
                    <div style={{ height: "6px", background: "#0d1525", borderRadius: "3px", overflow: "hidden" }}>
                      <div style={{
                        height: "100%", width: `${pct}%`, background: color,
                        borderRadius: "3px", boxShadow: `0 0 6px ${color}88`,
                        transition: "width 0.5s ease"
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Risk Factors */}
            <div style={{
              background: "#0a1020", border: "1px solid #1a2a3a",
              borderRadius: "8px", padding: "16px 20px"
            }}>
              <div style={{ fontSize: "10px", color: "#4a6a8a", letterSpacing: "0.12em", marginBottom: "12px", fontWeight: 700 }}>
                DETECTION RULES
              </div>
              {[
                { rule: "High amount (>$2K)", weight: "30pts", color: "#ff4444" },
                { rule: "High-risk location", weight: "25pts", color: "#ff6644" },
                { rule: "International origin", weight: "20pts", color: "#ffaa00" },
                { rule: "High velocity (>3/hr)", weight: "20pts", color: "#ffcc00" },
                { rule: "Round amount pattern", weight: "10pts", color: "#88cc44" },
                { rule: "Baseline noise", weight: "0–15pts", color: "#4a8888" },
              ].map(({ rule, weight, color }) => (
                <div key={rule} style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  padding: "6px 0", borderBottom: "1px solid #0d1828", fontSize: "10px"
                }}>
                  <span style={{ color: "#6a8aaa" }}>{rule}</span>
                  <span style={{ color, fontWeight: 700 }}>{weight}</span>
                </div>
              ))}
            </div>

            {/* Alert Feed */}
            <div style={{
              background: "#0a1020", border: "1px solid #1a2a3a",
              borderRadius: "8px", padding: "16px 20px", flex: 1
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                <div style={{ fontSize: "10px", color: "#4a6a8a", letterSpacing: "0.12em", fontWeight: 700 }}>
                  ALERT FEED
                </div>
                {alerts.length > 0 && (
                  <div style={{
                    background: "#ff000022", border: "1px solid #ff444444",
                    color: "#ff4444", fontSize: "9px", padding: "2px 8px", borderRadius: "10px"
                  }}>
                    {alerts.length} active
                  </div>
                )}
              </div>
              <div style={{ maxHeight: "280px", overflowY: "auto" }}>
                {alerts.length === 0 ? (
                  <div style={{ color: "#2a4a6a", fontSize: "11px", padding: "16px 0", textAlign: "center" }}>
                    No alerts yet...
                  </div>
                ) : alerts.map(a => (
                  <div key={a.id} className="alert-item" style={{
                    padding: "8px 10px",
                    marginBottom: "6px",
                    background: a.level === "HIGH" ? "#ff000011" : "#ff880011",
                    border: `1px solid ${a.level === "HIGH" ? "#ff444433" : "#ff880033"}`,
                    borderRadius: "4px",
                    borderLeft: `3px solid ${a.level === "HIGH" ? "#ff4444" : "#ffaa00"}`,
                  }}>
                    <div style={{ fontSize: "9px", color: a.level === "HIGH" ? "#ff6666" : "#ffbb33", fontWeight: 700, marginBottom: "2px" }}>
                      {a.txId} · {a.level}
                    </div>
                    <div style={{ fontSize: "9px", color: "#8a9aaa", lineHeight: "1.4" }}>{a.message}</div>
                    <div style={{ fontSize: "8px", color: "#2a4a6a", marginTop: "2px" }}>
                      {a.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
