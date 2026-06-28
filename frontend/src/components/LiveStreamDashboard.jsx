import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Play, RefreshCw, ArrowDown } from 'lucide-react';

export default function LiveStreamDashboard({ onBackToHome, onOpenModal }) {
  const [liveFlows, setLiveFlows] = useState([]);
  const [isStreaming, setIsStreaming] = useState(true);
  const [isPredictedView, setIsPredictedView] = useState(false);
  const [runningInference, setRunningInference] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Awaiting active network traffic...");
  const [userHasScrolledUp, setUserHasScrolledUp] = useState(false);

  const tableContainerRef = useRef(null);
  const terminalEndRef = useRef(null);
  const isFirstLoad = useRef(true);

  // Monitor user scrolling inside the table container
  const handleTableScroll = () => {
    const container = tableContainerRef.current;
    if (!container) return;

    const isAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 40;

    if (isAtBottom) {
      setUserHasScrolledUp(false);
    } else {
      setUserHasScrolledUp(true);
    }
  };

  // Only auto-scroll to the bottom if it's not the initial data load and user hasn't scrolled up
  useEffect(() => {
    if (isFirstLoad.current && liveFlows.length > 0) {
      isFirstLoad.current = false;
      return;
    }

    if (terminalEndRef.current && isStreaming && !userHasScrolledUp) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [liveFlows, isStreaming, userHasScrolledUp]);

  // Real-Time Polling Loop
  useEffect(() => {
    if (!isStreaming || isPredictedView) return;

    const interval = setInterval(async () => {
      try {
        const response = await fetch('http://127.0.0.1:8000/api/live/feed/');
        const data = await response.json();

        if (data.flows && data.flows.length > 0) {
          setStatusMessage(`Live feeding active. Collected ${data.flows.length} flows on screen.`);
          setLiveFlows(data.flows);
        }
      } catch (err) {
        console.error("Feed poll error:", err);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isStreaming, isPredictedView]);

  const handleRunModelInference = async () => {
    if (liveFlows.length === 0) {
      alert("Please wait for traffic flows to log on screen before initiating GAT inference.");
      return;
    }

    setIsStreaming(false);
    setRunningInference(true);

    try {
      const response = await fetch('http://127.0.0.1:8000/api/live/predict/', { method: 'POST' });
      const data = await response.json();

      if (response.ok) {
        setLiveFlows(data.flows);
        setIsPredictedView(true);
        setStatusMessage("GAT Batch Inference Evaluation Completed.");
      } else {
        alert(data.error || "GAT Server Inference Failed");
        setIsStreaming(true);
      }
    } catch (err) {
      console.error("GAT post exception:", err);
      setIsStreaming(true);
    } finally {
      setRunningInference(false);
    }
  };

  const handleClear = async () => {
    await fetch('http://127.0.0.1:8000/api/live/reset/', { method: 'POST' });
    isFirstLoad.current = true;
    setLiveFlows([]);
    setIsPredictedView(false);
    setIsStreaming(true);
    setUserHasScrolledUp(false);
    setStatusMessage("Monitor cleared.");
  };

  const jumpToBottom = () => {
    setUserHasScrolledUp(false);
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Safe wrapper that maps live properties to standard FlowModal property names
  const handleRowClick = (flow) => {
    const normalizedFlow = {
      ...flow,
      protocol: flow.protocol ?? flow.proto ?? 'N/A',
      l7_proto: flow.l7_proto ?? flow.l7_protocol ?? 'N/A',
      in_bytes: flow.in_bytes ?? flow.bytes_in ?? 0,
      out_bytes: flow.out_bytes ?? flow.bytes_out ?? 0,
      in_pkts: flow.in_pkts ?? flow.packets_in ?? 0,
      out_pkts: flow.out_pkts ?? flow.packets_out ?? 0,
      flow_duration_ms: flow.flow_duration_ms ?? flow.duration_ms ?? flow.duration ?? 0,
      attack_category: flow.attack_category || ((flow.true_label === 1 || flow.predicted_label === 1) ? "Malware" : "Benign")
    };
    onOpenModal(normalizedFlow);
  };

  if (runningInference) {
    return (
      <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: '#0f172a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 99999, color: '#fff', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', color: '#3b82f6' }} />
          <span style={{ fontSize: '16px', fontWeight: '500' }}>Executing GPU GAT predictions...</span>
        </div>
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1200px', margin: '32px auto 0 auto', padding: '0 20px', boxSizing: 'border-box', width: '100%', position: 'relative' }}>

      {/* Top Controls Action Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', backgroundColor: '#fff', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
        <button onClick={onBackToHome} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer', backgroundColor: '#fff', color: '#475569', fontSize: '13px', fontWeight: '500' }}>
          <ArrowLeft size={14} /> Leave Live Monitor
        </button>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button onClick={handleClear} style={{ padding: '8px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer', backgroundColor: '#fff', color: '#dc2626', fontSize: '13px', fontWeight: '500' }}>
            Clear & Restart Stream
          </button>

          {!isPredictedView && (
            <button
              onClick={handleRunModelInference}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: '#2563eb', color: '#fff', cursor: 'pointer', fontSize: '13px', fontWeight: '600', boxShadow: '0 2px 4px rgba(37,99,235,0.15)' }}
            >
              <Play size={14} fill="#fff" /> Try Model on Active Batch
            </button>
          )}
        </div>
      </div>

      {/* Header Info Block */}
      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#0f172a', fontSize: '24px', fontWeight: '700' }}>Live Network Socket Stream</h2>
          <p style={{ margin: '6px 0 0 0', color: '#64748b', fontSize: '13px' }}>
            {isPredictedView ? "GAT evaluation output mapping freeze-frame." : "Flows are appending in real time directly from your socket source script."}
          </p>
        </div>
        <div style={{ fontSize: '12px', color: '#475569', backgroundColor: '#e2e8f0', padding: '6px 14px', borderRadius: '20px', fontWeight: '600' }}>
          {statusMessage}
        </div>
      </div>

      {/* STATISTICS CONTAINER */}
      {liveFlows.length > 0 && (
        <div style={{
          marginBottom: '24px', padding: '20px', backgroundColor: '#fff',
          borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          {!isPredictedView ? (
            <>
              <h4 style={{ margin: '0 0 12px 0', color: '#1e293b', fontSize: '14px', fontWeight: '600' }}>
                📊 Live Feed Dataset Distribution Statistics
              </h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '32px' }}>
                <div style={{ fontSize: '13px', color: '#475569' }}>
                  Total Flows: <strong style={{ color: '#0f172a', fontSize: '14px' }}>{liveFlows.length.toLocaleString()}</strong>
                </div>
                <div style={{ fontSize: '13px', color: '#166534' }}>
                  🟢 Benign Flows: <strong style={{ fontSize: '14px' }}>{liveFlows.filter(f => (f.label === 0 || f.true_label === 0)).length.toLocaleString()}</strong>
                </div>
                <div style={{ fontSize: '13px', color: '#991b1b' }}>
                  🔴 Malware Flows: <strong style={{ fontSize: '14px' }}>{liveFlows.filter(f => (f.label === 1 || f.true_label === 1)).length.toLocaleString()}</strong>
                </div>
              </div>
            </>
          ) : (
            <div style={{ backgroundColor: '#ffffff', fontFamily: 'system-ui, sans-serif' }}>
              <h4 style={{ margin: '0 0 16px 0', color: '#1e293b', fontSize: '14px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>📊</span> GAT Live Model Inference Performance Statistics
              </h4>

              <div style={{ marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '13px', color: '#475569' }}>
                Total Evaluated Flows: <strong style={{ color: '#0f172a', fontSize: '15px', fontWeight: '700' }}>{liveFlows.length.toLocaleString()}</strong>
              </div>

              {/* Metrics Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                {/* TP */}
                <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#2563eb', fontWeight: '600' }}>🔥 True Positive (TP)</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Correct Malware</div>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#1e3a8a', marginTop: '4px' }}>
                    {liveFlows.filter(f => f.true_label === 1 && f.predicted_label === 1).length.toLocaleString()}
                  </strong>
                </div>

                {/* TN */}
                <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#16a34a', fontWeight: '600' }}>✅ True Negative (TN)</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Correct Benign</div>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#14532d', marginTop: '4px' }}>
                    {liveFlows.filter(f => f.true_label === 0 && f.predicted_label === 0).length.toLocaleString()}
                  </strong>
                </div>

                {/* FP */}
                <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fff7ed', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#ea580c', fontWeight: '600' }}>🚨 False Positive (FP)</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>False Alarms</div>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#7c2d12', marginTop: '4px' }}>
                    {liveFlows.filter(f => f.true_label === 0 && f.predicted_label === 1).length.toLocaleString()}
                  </strong>
                </div>

                {/* FN */}
                <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fef2f2', border: '1px solid #fee2e2' }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#dc2626', fontWeight: '600' }}>❌ False Negative (FN)</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Missed Attacks</div>
                  <strong style={{ display: 'block', fontSize: '18px', color: '#7f1d1d', marginTop: '4px' }}>
                    {liveFlows.filter(f => f.true_label === 1 && f.predicted_label === 0).length.toLocaleString()}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Streaming Table Container with Scroll Wrapper */}
      <div
        ref={tableContainerRef}
        onScroll={handleTableScroll}
        style={{
          backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
          height: '52vh', overflowY: 'auto', width: '100%',
          overscrollBehavior: 'contain'
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 10, backgroundColor: '#f8fafc' }}>
            <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '600', backgroundColor: '#f8fafc' }}>
              <th style={{ padding: '12px 14px' }}>Source IP</th>
              <th style={{ padding: '12px 14px' }}>Src Port</th>
              <th style={{ padding: '12px 14px' }}>Destination IP</th>
              <th style={{ padding: '12px 14px' }}>Dst Port</th>
              <th style={{ padding: '12px 14px' }}>Protocol</th>
              <th style={{ padding: '12px 14px' }}>Attack Type</th>
              {isPredictedView && <th style={{ padding: '12px 14px', color: '#2563eb' }}>GAT AI Prediction</th>}
            </tr>
          </thead>
          <tbody>
            {liveFlows.length === 0 ? (
              <tr>
                <td colSpan={isPredictedView ? 7 : 6} style={{ textAlign: 'center', padding: '48px', color: '#94a3b8', fontStyle: 'italic' }}>
                  Awaiting background streaming data pool initialization...
                </td>
              </tr>
            ) : (
              liveFlows.map((flow, idx) => (
                <tr key={`${flow.id}-${idx}`} onClick={() => handleRowClick(flow)} style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer', color: '#334155' }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'} onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}>
                  <td style={{ padding: '12px 14px', fontWeight: '500', fontFamily: 'monospace' }}>{flow.ipv4_src}</td>
                  <td style={{ padding: '12px 14px', color: '#64748b' }}>{flow.l4_src_port}</td>
                  <td style={{ padding: '12px 14px', fontWeight: '500', fontFamily: 'monospace' }}>{flow.ipv4_dst}</td>
                  <td style={{ padding: '12px 14px', color: '#64748b' }}>{flow.l4_dst_port}</td>
                  <td style={{ padding: '12px 14px', color: '#64748b' }}><span style={{ backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontSize: '11px' }}>{flow.protocol || flow.proto}</span></td>
                  <td style={{ padding: '12px 14px' }}>
                    <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', backgroundColor: flow.true_label === 1 ? '#fee2e2' : '#dcfce7', color: flow.true_label === 1 ? '#991b1b' : '#166534' }}>
                      {flow.attack_category || (flow.true_label === 1 ? "Malware" : "Benign")}
                    </span>
                  </td>
                  {isPredictedView && (
                    <td style={{ padding: '12px 14px', fontWeight: '700' }}>
                      <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '11px', backgroundColor: flow.predicted_label === 1 ? '#fff1f2' : '#f0fdf4', color: flow.predicted_label === 1 ? '#e11d48' : '#16a34a' }}>
                        {flow.predicted_label === 1 ? '⚠️ MALWARE' : '✅ BENIGN'}
                      </span>
                    </td>
                  )}
                </tr>
              ))
            )}
            <tr ref={terminalEndRef} />
          </tbody>
        </table>
      </div>

      {/* Floating Resume Scroll Action Button */}
      {userHasScrolledUp && (
        <button onClick={jumpToBottom} style={{ position: 'absolute', bottom: '20px', right: '40px', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '20px', border: 'none', backgroundColor: '#0f172a', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
          <ArrowDown size={14} /> Resume Live Scroll Tracker
        </button>
      )}
    </div>
  );
}