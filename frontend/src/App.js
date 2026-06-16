import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  UploadCloud, CheckCircle2, AlertTriangle, Download,
  FileText, Sparkles, ChevronRight, ChevronDown, RotateCcw, Database
} from "lucide-react";
import {
  PieChart, Pie, Cell, Legend, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from "recharts";

const API = "http://localhost:5000";

// ── helpers ──────────────────────────────────────────────────────────────────

function actionLabel(action) {
  const map = {
    cap_outliers: "Outliers capped",
    drop_outlier_rows: "Outlier rows removed",
    impute_nulls_mean: "Nulls filled (mean)",
    impute_nulls_median: "Nulls filled (median)",
    impute_nulls_mode: "Nulls filled (mode)",
    drop_null_rows: "Null rows removed",
    standardize_values: "Values standardized",
    fix_fake_nulls: "Fake nulls fixed",
    strip_whitespace: "Whitespace stripped",
    remove_duplicates: "Duplicates removed",
    drop_column: "Column dropped",
    summary: "Final shape",
  };
  return map[action] || action;
}

function actionColor(action) {
  if (action === "summary") return "#6366f1";
  if (action.includes("outlier")) return "#f59e0b";
  if (action.includes("null") || action.includes("impute")) return "#22c55e";
  if (action.includes("standardize") || action.includes("fake")) return "#38bdf8";
  if (action.includes("duplicate") || action.includes("drop")) return "#ef4444";
  return "#9090a8";
}

// ── sub-components ────────────────────────────────────────────────────────────

function UploadZone({ onFile, loading, onSwitchToGenerate }) {
  const inputRef = useRef();
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f?.name.endsWith(".csv")) onFile(f);
  }, [onFile]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      style={{ width: "100%", maxWidth: 560 }}
    >
      {/* wordmark */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 32 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: "linear-gradient(135deg,#6366f1,#818cf8)",
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <Database size={18} color="#fff" />
        </div>
        <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: "-0.02em" }}>DataForge</span>
      </div>

      {/* mode tabs */}
      <div style={{
        display: "flex", gap: 4, marginBottom: 32,
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 12, padding: 4, maxWidth: 360
      }}>
        <button style={{
          flex: 1, padding: "10px 16px", borderRadius: 9, border: "none",
          cursor: "pointer", fontSize: 14, fontWeight: 600, fontFamily: "var(--sans)",
          background: "var(--accent-glow)", color: "#6366f1"
        }}>
          Clean a dataset
        </button>
        <button onClick={onSwitchToGenerate} style={{
          flex: 1, padding: "10px 16px", borderRadius: 9, border: "none",
          cursor: "pointer", fontSize: 14, fontWeight: 600, fontFamily: "var(--sans)",
          background: "transparent", color: "var(--text-2)"
        }}>
          Generate a dataset
        </button>
      </div>

      <h1 style={{
        fontSize: "clamp(2rem,5vw,3rem)", fontWeight: 700,
        lineHeight: 1.1, letterSpacing: "-0.03em", marginBottom: 16
      }}>
        Drop a messy CSV.<br />
        <span style={{ color: "#6366f1" }}>Get a clean one back.</span>
      </h1>
      <p style={{ color: "var(--text-2)", fontSize: 16, marginBottom: 40, lineHeight: 1.6 }}>
        DataForge profiles your dataset, understands what every column means,
        and fixes nulls, outliers, and inconsistencies — automatically.
      </p>

      {/* drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !loading && inputRef.current.click()}
        style={{
          border: `2px dashed ${dragging ? "#6366f1" : "var(--border)"}`,
          borderRadius: 16,
          padding: "48px 32px",
          textAlign: "center",
          cursor: loading ? "default" : "pointer",
          background: dragging ? "var(--accent-glow)" : "var(--surface)",
          transition: "all 0.2s",
          position: "relative",
          overflow: "hidden"
        }}
      >
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            style={{
              position: "absolute", inset: 0,
              background: "radial-gradient(circle at center, rgba(99,102,241,0.08) 0%, transparent 70%)"
            }}
          />
        )}
        <UploadCloud size={40} color={dragging ? "#6366f1" : "var(--text-3)"} style={{ marginBottom: 16 }} />
        <p style={{ fontWeight: 600, marginBottom: 6 }}>
          {loading ? "Processing…" : "Drag your CSV here"}
        </p>
        <p style={{ color: "var(--text-2)", fontSize: 14 }}>
          {loading ? "This usually takes 10–20 seconds" : "or click to browse"}
        </p>
        <input ref={inputRef} type="file" accept=".csv" style={{ display: "none" }}
          onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
      </div>

      <p style={{ color: "var(--text-3)", fontSize: 13, marginTop: 16, textAlign: "center" }}>
        CSV files only · Your data never leaves your machine
      </p>
    </motion.div>
  );
}

// ── generate mode ──────────────────────────────────────────────────────────

function GenerateView({ onSwitchToClean, onGenerated }) {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Tell me what kind of dataset you'd like, and I'll generate it. For example: \"create a dataset of 200 patients with heart disease info, add some missing values and messy formatting\"." }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [readySpec, setReadySpec] = useState(null);
  const [error, setError] = useState("");
  const scrollRef = useRef();

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }, 50);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const newMessages = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    setError("");
    scrollToBottom();

    try {
      const res = await fetch(`${API}/generate/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages }),
      });

      let data;
      try {
        data = await res.json();
      } catch (parseErr) {
        setError(`Response parse error: ${parseErr.message}`);
        setLoading(false);
        return;
      }

      if (!res.ok || data.error) {
        setError(data.error || `Server error ${res.status}`);
        setLoading(false);
        return;
      }

      setMessages([...newMessages, { role: "assistant", content: data.message }]);

      if (data.status === "ready" && data.spec) {
        setReadySpec(data);
      } else {
        setReadySpec(null);
      }

    } catch (err) {
      setError(`Network error: ${err.message}`);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  };

  const handleGenerate = async () => {
    if (!readySpec?.spec) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API}/generate/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec: readySpec.spec }),
      });

      let data;
      try {
        data = await res.json();
      } catch (parseErr) {
        setError(`Response parse error: ${parseErr.message}`);
        setLoading(false);
        return;
      }

      if (!res.ok || data.error) {
        setError(data.error || `Server error ${res.status}`);
        setLoading(false);
        return;
      }

      onGenerated(data);

    } catch (err) {
      setError(`Network error: ${err.message}`);
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", height: "85vh", maxHeight: 720 }}
    >
      {/* wordmark + tabs */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: "linear-gradient(135deg,#6366f1,#818cf8)",
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <Database size={18} color="#fff" />
        </div>
        <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: "-0.02em" }}>DataForge</span>
      </div>

      <div style={{
        display: "flex", gap: 4, marginBottom: 20,
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 12, padding: 4, maxWidth: 360
      }}>
        <button onClick={onSwitchToClean} style={{
          flex: 1, padding: "10px 16px", borderRadius: 9, border: "none",
          cursor: "pointer", fontSize: 14, fontWeight: 600, fontFamily: "var(--sans)",
          background: "transparent", color: "var(--text-2)"
        }}>
          Clean a dataset
        </button>
        <button style={{
          flex: 1, padding: "10px 16px", borderRadius: 9, border: "none",
          cursor: "pointer", fontSize: 14, fontWeight: 600, fontFamily: "var(--sans)",
          background: "var(--accent-glow)", color: "#6366f1"
        }}>
          Generate a dataset
        </button>
      </div>

      {/* chat messages */}
      <div ref={scrollRef} style={{
        flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12,
        padding: "8px 4px", marginBottom: 12
      }}>
        {messages.map((msg, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "85%",
              background: msg.role === "user" ? "linear-gradient(135deg,#6366f1,#818cf8)" : "var(--surface)",
              border: msg.role === "user" ? "none" : "1px solid var(--border)",
              color: msg.role === "user" ? "#fff" : "var(--text)",
              borderRadius: 14,
              padding: "10px 16px",
              fontSize: 14,
              lineHeight: 1.6,
              whiteSpace: "pre-wrap"
            }}
          >
            {msg.content}
          </motion.div>
        ))}

        {loading && (
          <div style={{
            alignSelf: "flex-start", display: "flex", gap: 4, padding: "10px 16px",
            background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14
          }}>
            {[0, 1, 2].map(i => (
              <motion.div
                key={i}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ repeat: Infinity, duration: 1, delay: i * 0.15 }}
                style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--text-3)" }}
              />
            ))}
          </div>
        )}

        {error && (
          <div style={{
            alignSelf: "flex-start", color: "#ef4444", fontSize: 13,
            background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
            borderRadius: 10, padding: "10px 14px"
          }}>
            {error}
          </div>
        )}

        {/* spec summary + generate button */}
        {readySpec && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              alignSelf: "stretch", background: "var(--accent-glow)",
              border: "1px solid var(--accent-dim)", borderRadius: 14, padding: "16px 18px"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <Sparkles size={14} color="#6366f1" />
              <span style={{ fontSize: 12, color: "#6366f1", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Ready to generate
              </span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{readySpec.spec.title}</div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 10 }}>
              {readySpec.spec.row_count} rows · {readySpec.spec.columns.length} columns
              {readySpec.spec.columns.map(c => c.name).slice(0, 5).join(", ")}
              {readySpec.spec.columns.length > 5 ? "…" : ""}
            </div>
            {readySpec.assumptions_made?.length > 0 && (
              <div style={{ fontSize: 12, color: "var(--text-3)", marginBottom: 10 }}>
                Assuming: {readySpec.assumptions_made.join("; ")}
              </div>
            )}
            <button onClick={handleGenerate} disabled={loading} style={{
              width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "12px 18px", borderRadius: 10, border: "none", cursor: loading ? "default" : "pointer",
              background: "linear-gradient(135deg,#6366f1,#818cf8)", color: "#fff",
              fontWeight: 600, fontSize: 14, fontFamily: "var(--sans)", opacity: loading ? 0.6 : 1
            }}>
              <Sparkles size={15} /> {loading ? "Generating…" : "Generate dataset"}
            </button>
          </motion.div>
        )}
      </div>

      {/* input bar */}
      <div style={{ display: "flex", gap: 10 }}>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Describe the dataset you want…"
          rows={1}
          style={{
            flex: 1, resize: "none", background: "var(--surface)", border: "1px solid var(--border)",
            borderRadius: 12, padding: "12px 16px", color: "var(--text)", fontSize: 14,
            fontFamily: "var(--sans)", outline: "none", lineHeight: 1.5
          }}
        />
        <button onClick={sendMessage} disabled={loading || !input.trim()} style={{
          width: 48, height: 48, borderRadius: 12, border: "none", flexShrink: 0,
          cursor: loading || !input.trim() ? "default" : "pointer",
          background: "linear-gradient(135deg,#6366f1,#818cf8)", color: "#fff",
          display: "flex", alignItems: "center", justifyContent: "center",
          opacity: loading || !input.trim() ? 0.5 : 1
        }}>
          <ChevronRight size={20} />
        </button>
      </div>
    </motion.div>
  );
}

function GeneratedResultView({ data, onReset, onCleanThis }) {
  const [filename, setFilename] = useState("generated_dataset");
  const [cleaning, setCleaning] = useState(false);

  const triggerDownload = (url) => {
    const a = document.createElement("a");
    a.href = url;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadCsv = () => {
    const name = encodeURIComponent(filename.trim() || "generated_dataset");
    triggerDownload(`${API}/generate/download/${data.session_id}?filename=${name}`);
  };

  const handleCleanThis = async () => {
    setCleaning(true);
    await onCleanThis(data.session_id);
  };

  const previewCols = data.columns.slice(0, 6);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ width: "100%", maxWidth: 700 }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: "linear-gradient(135deg,#6366f1,#818cf8)",
            display: "flex", alignItems: "center", justifyContent: "center"
          }}>
            <Database size={18} color="#fff" />
          </div>
          <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: "-0.02em" }}>DataForge</span>
        </div>
        <button onClick={onReset} style={{
          display: "flex", alignItems: "center", gap: 6,
          background: "none", border: "1px solid var(--border)",
          color: "var(--text-2)", borderRadius: 8, padding: "8px 14px",
          cursor: "pointer", fontSize: 13, fontFamily: "var(--sans)"
        }}>
          <RotateCcw size={13} /> Start over
        </button>
      </div>

      <div style={{
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 14, padding: "20px 24px", marginBottom: 20
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <Sparkles size={15} color="#6366f1" />
          <span style={{ fontSize: 12, color: "#6366f1", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>Dataset generated</span>
        </div>
        <p style={{ color: "var(--text)", fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{data.title}</p>
        <p style={{ color: "var(--text-2)", fontSize: 13 }}>
          {data.shape.rows} rows × {data.shape.columns} columns
        </p>
      </div>

      {/* preview table */}
      <div style={{
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 14, overflow: "hidden", marginBottom: 20
      }}>
        <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)" }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Preview</span>
          <span style={{ color: "var(--text-3)", fontSize: 12, marginLeft: 8 }}>first 10 rows</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                {previewCols.map(col => (
                  <th key={col} style={{
                    textAlign: "left", padding: "8px 14px", color: "var(--text-2)",
                    fontFamily: "var(--mono)", fontWeight: 600, whiteSpace: "nowrap",
                    borderBottom: "1px solid var(--border)"
                  }}>{col}</th>
                ))}
                {data.columns.length > 6 && (
                  <th style={{ padding: "8px 14px", color: "var(--text-3)", borderBottom: "1px solid var(--border)" }}>
                    +{data.columns.length - 6} more
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.preview.map((row, i) => (
                <tr key={i}>
                  {previewCols.map(col => (
                    <td key={col} style={{
                      padding: "8px 14px", color: "var(--text)", whiteSpace: "nowrap",
                      borderBottom: i < data.preview.length - 1 ? "1px solid rgba(42,42,58,0.5)" : "none",
                      maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis"
                    }}>
                      {row[col] === null || row[col] === undefined || row[col] === "" ? (
                        <span style={{ color: "var(--text-3)", fontStyle: "italic" }}>null</span>
                      ) : String(row[col])}
                    </td>
                  ))}
                  {data.columns.length > 6 && <td style={{ borderBottom: "1px solid rgba(42,42,58,0.5)" }} />}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* actions */}
      <div style={{
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 16
      }}>
        <div>
          <div style={{
            fontSize: 12, color: "var(--text-2)", marginBottom: 8,
            textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600
          }}>Download as-is</div>
          <div style={{ display: "flex", gap: 10 }}>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="generated_dataset"
              style={{
                flex: 1, background: "var(--surface-2)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "10px 12px", color: "var(--text)",
                fontSize: 14, fontFamily: "var(--sans)", outline: "none"
              }}
            />
            <span style={{ alignSelf: "center", color: "var(--text-3)", fontFamily: "var(--mono)", fontSize: 13 }}>.csv</span>
            <button onClick={downloadCsv} style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "10px 18px", borderRadius: 8, border: "1px solid var(--border)", cursor: "pointer",
              background: "var(--surface-2)", color: "var(--text)", fontWeight: 600, fontSize: 14, fontFamily: "var(--sans)"
            }}>
              <Download size={15} /> Save
            </button>
          </div>
        </div>

        <div style={{ height: 1, background: "var(--border)" }} />

        <div>
          <div style={{
            fontSize: 12, color: "var(--text-2)", marginBottom: 8,
            textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600
          }}>Or run it through DataForge</div>
          <button onClick={handleCleanThis} disabled={cleaning} style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            padding: "12px 18px", borderRadius: 10, border: "none", cursor: cleaning ? "default" : "pointer",
            background: "linear-gradient(135deg,#6366f1,#818cf8)", color: "#fff",
            fontWeight: 600, fontSize: 14, fontFamily: "var(--sans)", opacity: cleaning ? 0.6 : 1
          }}>
            <Sparkles size={15} /> {cleaning ? "Cleaning…" : "Clean this dataset"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

const PIPELINE_STEPS = [
  { id: "parse",   label: "Reading your CSV",           icon: FileText },
  { id: "profile", label: "Profiling every column",     icon: Database },
  { id: "llm",     label: "AI analysing the dataset",   icon: Sparkles },
  { id: "clean",   label: "Applying cleaning plan",     icon: CheckCircle2 },
];

function PipelineView({ step }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      style={{ width: "100%", maxWidth: 480, textAlign: "center" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "center", marginBottom: 48 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: "linear-gradient(135deg,#6366f1,#818cf8)",
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <Database size={18} color="#fff" />
        </div>
        <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: "-0.02em" }}>DataForge</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {PIPELINE_STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          const Icon = s.icon;
          return (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: i <= step ? 1 : 0.3, x: 0 }}
              transition={{ delay: i * 0.1 }}
              style={{
                display: "flex", alignItems: "center", gap: 14,
                padding: "16px 20px", borderRadius: 12,
                background: active ? "var(--accent-glow)" : "var(--surface)",
                border: `1px solid ${active ? "var(--accent-dim)" : "var(--border)"}`,
                transition: "all 0.3s"
              }}
            >
              <div style={{
                width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                background: done ? "var(--green-glow)" : active ? "var(--accent-glow)" : "var(--surface-2)",
                border: `1px solid ${done ? "rgba(34,197,94,0.3)" : active ? "var(--accent-dim)" : "var(--border)"}`,
                display: "flex", alignItems: "center", justifyContent: "center"
              }}>
                <Icon size={16} color={done ? "#22c55e" : active ? "#6366f1" : "var(--text-3)"} />
              </div>
              <span style={{
                fontWeight: active ? 600 : 400,
                color: done ? "var(--text-2)" : active ? "var(--text)" : "var(--text-3)",
                fontSize: 15
              }}>{s.label}</span>
              {active && (
                <motion.div
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ repeat: Infinity, duration: 1.2 }}
                  style={{ marginLeft: "auto", width: 8, height: 8, borderRadius: "50%", background: "#6366f1" }}
                />
              )}
              {done && <CheckCircle2 size={16} color="#22c55e" style={{ marginLeft: "auto" }} />}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

function StatBadge({ label, value, color }) {
  return (
    <div style={{
      padding: "14px 18px", borderRadius: 10,
      background: "var(--surface)", border: "1px solid var(--border)",
      flex: 1, minWidth: 120
    }}>
      <div style={{ fontSize: 22, fontWeight: 700, color: color || "var(--text)", fontFamily: "var(--mono)" }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 4 }}>{label}</div>
    </div>
  );
}

function ExpandableList({ items, renderItem, previewCount = 3 }) {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) {
    return (
      <div style={{ padding: "20px", textAlign: "center", color: "var(--text-3)", fontSize: 13 }}>
        Nothing here.
      </div>
    );
  }

  const visible = expanded ? items : items.slice(0, previewCount);
  const hiddenCount = items.length - previewCount;

  return (
    <div>
      <div style={{ padding: "8px 0" }}>
        {visible.map((item, i, arr) => renderItem(item, i, arr))}
      </div>
      {hiddenCount > 0 && (
        <button
          onClick={() => setExpanded(!expanded)}
          style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            padding: "12px 20px", background: "var(--surface-2)", border: "none",
            borderTop: "1px solid var(--border)", color: "#6366f1",
            fontSize: 13, fontWeight: 600, fontFamily: "var(--sans)", cursor: "pointer"
          }}
        >
          {expanded ? (
            <>Show less <ChevronDown size={14} style={{ transform: "rotate(180deg)" }} /></>
          ) : (
            <>Show {hiddenCount} more <ChevronDown size={14} /></>
          )}
        </button>
      )}
    </div>
  );
}

function ResultsView({ result, sessionId, onReset }) {
  const { profile, cleaning_plan, cleaning_log } = result;
  const logWithoutSummary = cleaning_log.filter(e => e.action !== "summary");
  const summary = cleaning_log.find(e => e.action === "summary");

  const [beforeRows, _beforeCols] = summary
    ? summary.detail.match(/(\d+) rows x (\d+) cols/)?.slice(1).map(Number) || [profile.shape.rows, profile.shape.columns]
    : [profile.shape.rows, profile.shape.columns];
  const [afterRows, _afterCols] = summary
    ? summary.detail.match(/→ Clean shape: (\d+) rows x (\d+) cols/)?.slice(1).map(Number) || [beforeRows, _beforeCols]
    : [beforeRows, _beforeCols];

  const totalIssues = logWithoutSummary.length;
  const columnsAffected = new Set(logWithoutSummary.map(e => e.column).filter(c => c !== "ALL")).size;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ width: "100%", maxWidth: 700 }}
    >
      {/* header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 32 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: "linear-gradient(135deg,#6366f1,#818cf8)",
            display: "flex", alignItems: "center", justifyContent: "center"
          }}>
            <Database size={18} color="#fff" />
          </div>
          <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: "-0.02em" }}>DataForge</span>
        </div>
        <button onClick={onReset} style={{
          display: "flex", alignItems: "center", gap: 6,
          background: "none", border: "1px solid var(--border)",
          color: "var(--text-2)", borderRadius: 8, padding: "8px 14px",
          cursor: "pointer", fontSize: 13, fontFamily: "var(--sans)"
        }}>
          <RotateCcw size={13} /> New dataset
        </button>
      </div>

      {/* dataset summary */}
      <div style={{
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 14, padding: "20px 24px", marginBottom: 20
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <Sparkles size={15} color="#6366f1" />
          <span style={{ fontSize: 12, color: "#6366f1", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>Dataset identified</span>
        </div>
        <p style={{ color: "var(--text)", fontSize: 15, lineHeight: 1.6 }}>
          {cleaning_plan.dataset_summary}
        </p>
      </div>

      {/* stats row */}
      <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
        <StatBadge label="Issues fixed" value={totalIssues} color="#22c55e" />
        <StatBadge label="Columns affected" value={columnsAffected} color="#6366f1" />
        <StatBadge label="Rows before" value={beforeRows} />
        <StatBadge label="Rows after" value={afterRows} color={afterRows < beforeRows ? "#f59e0b" : "var(--text)"} />
      </div>

      {/* tabs */}
      <ResultsTabs
        cleaningPlan={cleaning_plan}
        logWithoutSummary={logWithoutSummary}
        totalIssues={totalIssues}
        visuals={result.visuals}
      />

      {/* save panel */}
      <SavePanel sessionId={sessionId} />
    </motion.div>
  );
}

const TABS = [
  { id: "visuals", label: "Visuals" },
  { id: "fixes", label: "What was fixed" },
  { id: "reasoning", label: "Reasoning" },
];

function ResultsTabs({ cleaningPlan, logWithoutSummary, totalIssues, visuals }) {
  const [active, setActive] = useState("visuals");

  return (
    <div style={{ marginBottom: 24 }}>
      {/* tab bar */}
      <div style={{
        display: "flex", gap: 4, marginBottom: 16,
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 12, padding: 4
      }}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActive(tab.id)}
            style={{
              flex: 1, padding: "10px 16px", borderRadius: 9, border: "none",
              cursor: "pointer", fontSize: 14, fontWeight: 600, fontFamily: "var(--sans)",
              background: active === tab.id ? "var(--accent-glow)" : "transparent",
              color: active === tab.id ? "#6366f1" : "var(--text-2)",
              transition: "all 0.15s"
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {active === "visuals" && (
          <motion.div key="visuals" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <VisualsTab visuals={visuals} />
          </motion.div>
        )}
        {active === "fixes" && (
          <motion.div key="fixes" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <FixesPanel logWithoutSummary={logWithoutSummary} totalIssues={totalIssues} />
          </motion.div>
        )}
        {active === "reasoning" && (
          <motion.div key="reasoning" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ReasoningPanel cleaningPlan={cleaningPlan} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FixesPanel({ logWithoutSummary, totalIssues }) {
  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: 14, overflow: "hidden"
    }}>
      <div style={{
        padding: "14px 20px", borderBottom: "1px solid var(--border)",
        display: "flex", alignItems: "center", gap: 8
      }}>
        <AlertTriangle size={14} color="#f59e0b" />
        <span style={{ fontWeight: 600, fontSize: 14 }}>What was fixed</span>
        <span style={{
          marginLeft: "auto", background: "var(--surface-2)", border: "1px solid var(--border)",
          borderRadius: 20, padding: "2px 10px", fontSize: 12, color: "var(--text-2)",
          fontFamily: "var(--mono)"
        }}>{totalIssues} actions</span>
      </div>
      <ExpandableList
        items={logWithoutSummary}
        previewCount={5}
        renderItem={(entry, i, arr) => (
          <div
            key={i}
            style={{
              display: "flex", alignItems: "flex-start", gap: 14,
              padding: "10px 20px",
              borderBottom: i < arr.length - 1 ? "1px solid rgba(42,42,58,0.5)" : "none"
            }}
          >
            <div style={{
              width: 6, height: 6, borderRadius: "50%", marginTop: 6, flexShrink: 0,
              background: actionColor(entry.action)
            }} />
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{
                  fontSize: 12, fontFamily: "var(--mono)", color: actionColor(entry.action),
                  background: `${actionColor(entry.action)}18`,
                  padding: "2px 8px", borderRadius: 4
                }}>{actionLabel(entry.action)}</span>
                <span style={{ fontSize: 12, color: "var(--text-3)", fontFamily: "var(--mono)" }}>
                  {entry.column !== "ALL" ? entry.column : ""}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-2)", marginTop: 4, lineHeight: 1.5 }}>
                {entry.detail}
              </p>
            </div>
          </div>
        )}
      />
    </div>
  );
}

function ReasoningPanel({ cleaningPlan }) {
  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: 14, overflow: "hidden"
    }}>
      <div style={{
        padding: "14px 20px", borderBottom: "1px solid var(--border)",
        display: "flex", alignItems: "center", gap: 8
      }}>
        <span style={{ fontWeight: 600, fontSize: 14 }}>Column-by-column reasoning</span>
        <span style={{
          marginLeft: "auto", background: "var(--surface-2)", border: "1px solid var(--border)",
          borderRadius: 20, padding: "2px 10px", fontSize: 12, color: "var(--text-2)",
          fontFamily: "var(--mono)"
        }}>{Object.keys(cleaningPlan.columns).length} columns</span>
      </div>
      <ExpandableList
        items={Object.entries(cleaningPlan.columns)}
        previewCount={5}
        renderItem={([col, plan], i, arr) => (
          <div key={col} style={{
            padding: "14px 20px",
            borderBottom: i < arr.length - 1 ? "1px solid rgba(42,42,58,0.5)" : "none"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{
                fontFamily: "var(--mono)", fontSize: 13, color: "#6366f1",
                background: "var(--accent-glow)", padding: "2px 8px", borderRadius: 4
              }}>{col}</span>
              <ChevronRight size={12} color="var(--text-3)" />
              <span style={{ fontSize: 12, color: "var(--text-2)" }}>{plan.semantic_meaning}</span>
            </div>
            <p style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.6 }}>{plan.explanation}</p>
          </div>
        )}
      />
    </div>
  );
}

// ── visuals tab ──────────────────────────────────────────────────────────────

const TYPE_COLORS = {
  numeric: "#6366f1",
  categorical: "#22c55e",
  text: "#f59e0b",
  datetime: "#38bdf8",
  boolean: "#ec4899",
  other: "#5a5a70",
};

function ChartCard({ title, subtitle, children }) {
  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: 14, padding: "18px 20px", marginBottom: 16
    }}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{title}</div>
        {subtitle && <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 2 }}>{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{
      background: "var(--surface-2)", border: "1px solid var(--border)",
      borderRadius: 8, padding: "8px 12px", fontSize: 12
    }}>
      <div style={{ color: "var(--text)", fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontFamily: "var(--mono)" }}>
          {p.name}: {p.value}
        </div>
      ))}
    </div>
  );
}

function ShapeChangeCard({ shapeComparison }) {
  const { before, after } = shapeComparison;
  const rowsDiff = after.rows - before.rows;
  const colsDiff = after.columns - before.columns;

  return (
    <ChartCard title="Dataset shape" subtitle="Rows and columns before vs after cleaning">
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 140 }}>
          <div style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 8 }}>Rows</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 28, fontWeight: 700, fontFamily: "var(--mono)", color: "var(--text-3)" }}>{before.rows}</span>
            <ChevronRight size={16} color="var(--text-3)" />
            <span style={{ fontSize: 28, fontWeight: 700, fontFamily: "var(--mono)", color: "#6366f1" }}>{after.rows}</span>
          </div>
          {rowsDiff !== 0 && (
            <div style={{ fontSize: 12, color: rowsDiff < 0 ? "#f59e0b" : "#22c55e", marginTop: 4 }}>
              {rowsDiff > 0 ? "+" : ""}{rowsDiff} rows
            </div>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 140 }}>
          <div style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 8 }}>Columns</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 28, fontWeight: 700, fontFamily: "var(--mono)", color: "var(--text-3)" }}>{before.columns}</span>
            <ChevronRight size={16} color="var(--text-3)" />
            <span style={{ fontSize: 28, fontWeight: 700, fontFamily: "var(--mono)", color: "#6366f1" }}>{after.columns}</span>
          </div>
          {colsDiff !== 0 && (
            <div style={{ fontSize: 12, color: colsDiff < 0 ? "#f59e0b" : "#22c55e", marginTop: 4 }}>
              {colsDiff > 0 ? "+" : ""}{colsDiff} columns
            </div>
          )}
        </div>
      </div>
    </ChartCard>
  );
}

function TypeBreakdownChart({ typeBreakdown }) {

  const data = typeBreakdown.map(t => ({
    name: t.type.charAt(0).toUpperCase() + t.type.slice(1),
    value: t.count,
    type: t.type,
  }));

  return (
    <ChartCard title="Column types" subtitle="What kind of data each column holds">
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={50}
            outerRadius={80}
            paddingAngle={2}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={TYPE_COLORS[entry.type] || "#5a5a70"} stroke="var(--surface)" strokeWidth={2} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
          <Legend
            verticalAlign="middle"
            align="right"
            layout="vertical"
            iconType="circle"
            iconSize={8}
            formatter={(value) => <span style={{ color: "var(--text-2)", fontSize: 12 }}>{value}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function NullComparisonChart({ nullComparison }) {

  if (nullComparison.length === 0) {
    return (
      <ChartCard title="Missing values" subtitle="No missing values were found in this dataset">
        <div style={{ padding: "24px 0", textAlign: "center", color: "var(--text-3)", fontSize: 13 }}>
          Nothing to show — every column was already complete.
        </div>
      </ChartCard>
    );
  }

  const data = nullComparison.slice(0, 8);

  return (
    <ChartCard title="Missing values" subtitle="Null counts per column, before vs after cleaning">
      <ResponsiveContainer width="100%" height={Math.max(180, data.length * 42)}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
          <XAxis type="number" stroke="var(--text-3)" fontSize={11} />
          <YAxis dataKey="column" type="category" stroke="var(--text-3)" fontSize={11} width={110} />
          <Tooltip content={<ChartTooltip />} />
          <Legend formatter={(value) => <span style={{ color: "var(--text-2)", fontSize: 12 }}>{value}</span>} />
          <Bar dataKey="before" name="Before" fill="#ef4444" radius={[0, 4, 4, 0]} />
          <Bar dataKey="after" name="After" fill="#22c55e" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function DistributionChart({ distribution }) {

  return (
    <ChartCard title={distribution.column} subtitle="Value distribution — before vs after">
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={distribution.bins} margin={{ left: -16, right: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="bin" stroke="var(--text-3)" fontSize={10} angle={-35} textAnchor="end" height={50} />
          <YAxis stroke="var(--text-3)" fontSize={11} />
          <Tooltip content={<ChartTooltip />} />
          <Legend formatter={(value) => <span style={{ color: "var(--text-2)", fontSize: 12 }}>{value}</span>} />
          <Bar dataKey="before" name="Before" fill="#ef4444" radius={[3, 3, 0, 0]} fillOpacity={0.55} />
          <Bar dataKey="after" name="After" fill="#6366f1" radius={[3, 3, 0, 0]} fillOpacity={0.85} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function correlationColor(value) {
  // -1 (red) -> 0 (neutral) -> +1 (indigo)
  if (value >= 0) {
    return `rgba(99,102,241,${0.08 + value * 0.7})`;
  } else {
    const v = Math.abs(value);
    return `rgba(239,68,68,${0.08 + v * 0.7})`;
  }
}

function CorrelationHeatmap({ correlation }) {
  const { columns, matrix } = correlation;

  if (!columns || columns.length < 2) {
    return (
      <ChartCard title="Correlation between columns" subtitle="Not enough numeric columns to compare">
        <div style={{ padding: "24px 0", textAlign: "center", color: "var(--text-3)", fontSize: 13 }}>
          Need at least two numeric columns to show correlations.
        </div>
      </ChartCard>
    );
  }

  const cellSize = columns.length > 7 ? 36 : 44;

  return (
    <ChartCard title="Correlation between columns" subtitle="How numeric columns move together (cleaned data)">
      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "inline-block", minWidth: "100%" }}>
          {/* column headers */}
          <div style={{ display: "flex", marginLeft: 110 }}>
            {columns.map((col, i) => (
              <div key={i} style={{
                width: cellSize, fontSize: 10, color: "var(--text-3)",
                textAlign: "center", writingMode: "vertical-rl", transform: "rotate(180deg)",
                height: 70, display: "flex", alignItems: "center", justifyContent: "center",
                overflow: "hidden", whiteSpace: "nowrap"
              }}>
                {col}
              </div>
            ))}
          </div>
          {/* rows */}
          {matrix.map((row, r) => (
            <div key={r} style={{ display: "flex", alignItems: "center" }}>
              <div style={{
                width: 110, fontSize: 11, color: "var(--text-2)", paddingRight: 8,
                textAlign: "right", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis"
              }}>
                {columns[r]}
              </div>
              {row.map((val, c) => (
                <div
                  key={c}
                  title={`${columns[r]} × ${columns[c]}: ${val}`}
                  style={{
                    width: cellSize, height: cellSize, flexShrink: 0,
                    background: correlationColor(val),
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 10, fontFamily: "var(--mono)", color: "var(--text)",
                    border: "1px solid var(--bg)"
                  }}
                >
                  {val.toFixed(2)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 11, color: "var(--text-3)" }}>
        <div style={{ width: 12, height: 12, borderRadius: 2, background: "rgba(239,68,68,0.6)" }} />
        <span>negative</span>
        <div style={{ width: 12, height: 12, borderRadius: 2, background: "rgba(99,102,241,0.1)", marginLeft: 8 }} />
        <span>none</span>
        <div style={{ width: 12, height: 12, borderRadius: 2, background: "rgba(99,102,241,0.7)", marginLeft: 8 }} />
        <span>positive</span>
      </div>
    </ChartCard>
  );
}

function VisualsTab({ visuals }) {
  if (!visuals) {
    return (
      <div style={{ padding: "24px 0", textAlign: "center", color: "var(--text-3)", fontSize: 13 }}>
        No visual data available for this dataset.
      </div>
    );
  }

  const { shape_comparison, type_breakdown, null_comparison, distributions, correlation } = visuals;

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 0 }}>
        <div style={{ gridColumn: window.innerWidth < 720 ? "span 2" : "span 1" }}>
          <ShapeChangeCard shapeComparison={shape_comparison} />
        </div>
        <div style={{ gridColumn: window.innerWidth < 720 ? "span 2" : "span 1" }}>
          <TypeBreakdownChart typeBreakdown={type_breakdown} />
        </div>
      </div>

      <NullComparisonChart nullComparison={null_comparison} />

      {distributions.length > 0 && (
        <ExpandableList
          items={distributions}
          previewCount={2}
          renderItem={(dist, i) => <DistributionChart key={dist.column} distribution={dist} />}
        />
      )}

      <CorrelationHeatmap correlation={correlation} />
    </div>
  );
}

const REPORT_FORMATS = [
  { value: "pdf", label: "PDF" },
  { value: "docx", label: "Word (.docx)" },
  { value: "md", label: "Markdown (.md)" },
  { value: "txt", label: "Plain text (.txt)" },
];

function SavePanel({ sessionId }) {
  const [csvName, setCsvName] = useState("cleaned_dataset");
  const [reportName, setReportName] = useState("cleaning_report");
  const [reportFormat, setReportFormat] = useState("pdf");

  const triggerDownload = (url) => {
    const a = document.createElement("a");
    a.href = url;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadCsv = () => {
    const name = encodeURIComponent(csvName.trim() || "cleaned_dataset");
    triggerDownload(`${API}/download/csv/${sessionId}?filename=${name}`);
  };

  const downloadReport = () => {
    const name = encodeURIComponent(reportName.trim() || "cleaning_report");
    triggerDownload(`${API}/download/report/${sessionId}?format=${reportFormat}&filename=${name}`);
  };

  const inputStyle = {
    flex: 1, background: "var(--surface-2)", border: "1px solid var(--border)",
    borderRadius: 8, padding: "10px 12px", color: "var(--text)",
    fontSize: 14, fontFamily: "var(--sans)", outline: "none"
  };

  const labelStyle = {
    fontSize: 12, color: "var(--text-2)", marginBottom: 8,
    textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600
  };

  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 18
    }}>
      {/* CSV row */}
      <div>
        <div style={labelStyle}>Cleaned dataset</div>
        <div style={{ display: "flex", gap: 10 }}>
          <input
            type="text"
            value={csvName}
            onChange={(e) => setCsvName(e.target.value)}
            placeholder="cleaned_dataset"
            style={inputStyle}
          />
          <span style={{ alignSelf: "center", color: "var(--text-3)", fontFamily: "var(--mono)", fontSize: 13 }}>.csv</span>
          <button onClick={downloadCsv} style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "10px 18px", borderRadius: 8, border: "none", cursor: "pointer",
            background: "linear-gradient(135deg,#6366f1,#818cf8)",
            color: "#fff", fontWeight: 600, fontSize: 14, fontFamily: "var(--sans)"
          }}>
            <Download size={15} /> Save
          </button>
        </div>
      </div>

      {/* Report row */}
      <div>
        <div style={labelStyle}>Cleaning report</div>
        <div style={{ display: "flex", gap: 10 }}>
          <input
            type="text"
            value={reportName}
            onChange={(e) => setReportName(e.target.value)}
            placeholder="cleaning_report"
            style={inputStyle}
          />
          <select
            value={reportFormat}
            onChange={(e) => setReportFormat(e.target.value)}
            style={{
              background: "var(--surface-2)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "10px 12px", color: "var(--text)",
              fontSize: 14, fontFamily: "var(--sans)", outline: "none", cursor: "pointer"
            }}
          >
            {REPORT_FORMATS.map(f => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
          <button onClick={downloadReport} style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "10px 18px", borderRadius: 8, cursor: "pointer",
            background: "var(--surface-2)", border: "1px solid var(--border)",
            color: "var(--text)", fontWeight: 600, fontSize: 14, fontFamily: "var(--sans)"
          }}>
            <FileText size={15} /> Save
          </button>
        </div>
      </div>
    </div>
  );
}

// ── main app ──────────────────────────────────────────────────────────────────

export default function App() {
  const [phase, setPhase] = useState("upload");   // upload | pipeline | results | error | generate | generated
  const [pipelineStep, setPipelineStep] = useState(0);
  const [result, setResult] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [generatedData, setGeneratedData] = useState(null);

  const handleFile = async (file) => {
    setPhase("pipeline");
    setPipelineStep(0);

    // simulate step progression while real request runs
    const stepTimer = (step, delay) =>
      new Promise(res => setTimeout(() => { setPipelineStep(step); res(); }, delay));

    const formData = new FormData();
    formData.append("file", file);

    try {
      const [res] = await Promise.all([
        fetch(`${API}/analyze`, { method: "POST", body: formData }),
        stepTimer(1, 800),
        stepTimer(2, 2000),
        stepTimer(3, 4000),
      ]);

      const data = await res.json();

      if (!res.ok || data.error) {
        setErrorMsg(data.error || "Something went wrong");
        setPhase("error");
        return;
      }

      setPipelineStep(4);
      setTimeout(() => {
        setResult(data);
        setSessionId(data.session_id);
        setPhase("results");
      }, 600);

    } catch (err) {
      setErrorMsg("Could not reach the backend. Make sure Flask is running on port 5000.");
      setPhase("error");
    }
  };

  const handleCleanGenerated = async (genSessionId) => {
    setPhase("pipeline");
    setPipelineStep(0);

    const stepTimer = (step, delay) =>
      new Promise(res => setTimeout(() => { setPipelineStep(step); res(); }, delay));

    try {
      const [res] = await Promise.all([
        fetch(`${API}/generate/clean/${genSessionId}`, { method: "POST" }),
        stepTimer(1, 600),
        stepTimer(2, 1600),
        stepTimer(3, 3200),
      ]);

      const data = await res.json();

      if (!res.ok || data.error) {
        setErrorMsg(data.error || "Something went wrong");
        setPhase("error");
        return;
      }

      setPipelineStep(4);
      setTimeout(() => {
        setResult(data);
        setSessionId(data.session_id);
        setPhase("results");
      }, 600);

    } catch (err) {
      setErrorMsg("Could not reach the backend. Make sure Flask is running on port 5000.");
      setPhase("error");
    }
  };

  const handleGenerated = (data) => {
    setGeneratedData(data);
    setPhase("generated");
  };

  const handleReset = () => {
    setPhase("upload");
    setResult(null);
    setSessionId(null);
    setPipelineStep(0);
    setErrorMsg("");
    setGeneratedData(null);
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center",
      justifyContent: "center", padding: "40px 24px"
    }}>
      <AnimatePresence mode="wait">
        {phase === "upload" && (
          <UploadZone key="upload" onFile={handleFile} loading={false} onSwitchToGenerate={() => setPhase("generate")} />
        )}
        {phase === "generate" && (
          <GenerateView key="generate" onSwitchToClean={() => setPhase("upload")} onGenerated={handleGenerated} />
        )}
        {phase === "generated" && generatedData && (
          <GeneratedResultView
            key="generated"
            data={generatedData}
            onReset={handleReset}
            onCleanThis={handleCleanGenerated}
          />
        )}
        {phase === "pipeline" && (
          <PipelineView key="pipeline" step={pipelineStep} />
        )}
        {phase === "results" && result && (
          <ResultsView key="results" result={result} sessionId={sessionId} onReset={handleReset} />
        )}
        {phase === "error" && (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            style={{ textAlign: "center", maxWidth: 420 }}>
            <AlertTriangle size={40} color="#ef4444" style={{ marginBottom: 16 }} />
            <h2 style={{ marginBottom: 8 }}>Something went wrong</h2>
            <p style={{ color: "var(--text-2)", marginBottom: 24 }}>{errorMsg}</p>
            <button onClick={handleReset} style={{
              background: "var(--accent)", color: "#fff", border: "none",
              borderRadius: 8, padding: "10px 20px", cursor: "pointer",
              fontFamily: "var(--sans)", fontWeight: 600
            }}>Try again</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}