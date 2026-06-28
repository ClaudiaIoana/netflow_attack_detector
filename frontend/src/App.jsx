import React, { useState, useEffect } from 'react';
import { ArrowLeft, ArrowRight, Play, Activity } from 'lucide-react';
import BatchGrid from './components/BatchGrid';
import FlowModal from './components/FlowModal';
import LiveStreamDashboard from './components/LiveStreamDashboard';

export default function App() {
  const [currentView, setCurrentView] = useState('home'); // 'home', 'batch-detail', or 'live-stream'
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [meta, setMeta] = useState({ total_records: 0, total_batches: 0, batch_counts: {} });
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [flows, setFlows] = useState([]);
  const [loadingFlows, setLoadingFlows] = useState(false);
  const [activeModalFlow, setActiveModalFlow] = useState(null);

  // Model Evaluation States
  const [isPredictedView, setIsPredictedView] = useState(false);
  const [runningModelPrediction, setRunningModelPrediction] = useState(false);
  const [flowPage, setFlowPage] = useState(1);
  const flowsPerPage = 50;

  // Sync back button browser history tracking
  useEffect(() => {
    const handlePopState = (event) => {
      if (event.state && event.state.view === 'batch-detail') {
        setCurrentView('batch-detail');
        setSelectedBatch(event.state.batchNum);
        setIsPredictedView(false);
        fetchFlowsData(event.state.batchNum);
      } else if (event.state && event.state.view === 'live-stream') {
        setCurrentView('live-stream');
        setIsPredictedView(false);
      } else {
        setCurrentView('home');
        setSelectedBatch(null);
        setFlows([]);
        setIsPredictedView(false);
      }
      setActiveModalFlow(null);
      setFlowPage(1);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Fetch initial metadata on startup
  useEffect(() => {
    fetch('http://127.0.0.1:8000/api/flows/meta/')
      .then(res => res.json())
      .then(data => {
        setMeta(data);
        setLoadingMeta(false);
      });
  }, []);

  const fetchFlowsData = async (batchNum) => {
    setLoadingFlows(true);
    try {
      const response = await fetch(`http://127.0.0.1:8000/api/flows/?subgraph=${batchNum}`);
      const data = await response.json();
      setFlows(data.flows || []);
    } catch (error) {
      console.error("Error loading flows:", error);
      setFlows([]);
    } finally {
      setLoadingFlows(false);
    }
  };

  const handleTryModelPrediction = async () => {
    setRunningModelPrediction(true);
    try {
      const response = await fetch(`http://127.0.0.1:8000/api/flows/predict/?subgraph=${selectedBatch}`);
      const data = await response.json();
      setFlows(data.predictions || []);
      setIsPredictedView(true);
      setFlowPage(1);
    } catch (error) {
      console.error("GAT Model execution failure:", error);
    } finally {
      setRunningModelPrediction(false);
    }
  };

  const handleBatchClick = (batchNum) => {
    window.history.pushState({ view: 'batch-detail', batchNum: batchNum }, '', `?subgraph=${batchNum}`);
    setCurrentView('batch-detail');
    setSelectedBatch(batchNum);
    setIsPredictedView(false);
    setFlowPage(1);
    fetchFlowsData(batchNum);
  };

  const handleLiveStreamViewClick = () => {
    window.history.pushState({ view: 'live-stream' }, '', '?view=live-stream');
    setCurrentView('live-stream');
    setIsPredictedView(false);
    setActiveModalFlow(null);
  };

  const handleBackToHome = () => {
    window.history.pushState({ view: 'home' }, '', window.location.pathname);
    setCurrentView('home');
    setFlows([]);
    setSelectedBatch(null);
    setIsPredictedView(false);
    setFlowPage(1);
  };

  // Pagination Math Formulas
  const indexOfLastFlow = flowPage * flowsPerPage;
  const indexOfFirstFlow = indexOfLastFlow - flowsPerPage;
  const currentFlowsSlice = flows.slice(indexOfFirstFlow, indexOfLastFlow);
  const totalFlowPages = Math.ceil(flows.length / flowsPerPage);

  // Black Loader overlay screen during model operations
  if (runningModelPrediction) {
    return (
      <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: '#0f172a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 99999, color: '#fff', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '16px', fontWeight: '500' }}>Running GAT Subgraph Neural Network Inference Engine...</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '32px', fontFamily: 'sans-serif', backgroundColor: '#f8fafc', minHeight: '100vh' }}>

      {/* 1. VIEW ONE: HOME BATCH SELECTION GRID MODULE */}
      {currentView === 'home' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }}>
            <button
              onClick={handleLiveStreamViewClick}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px',
                borderRadius: '8px', border: 'none', backgroundColor: '#9333ea', color: '#fff',
                cursor: 'pointer', fontWeight: '600', fontSize: '14px', boxShadow: '0 4px 6px -1px rgba(147,51,234,0.2)'
              }}
            >
              <Activity size={16} /> Open Live Socket Stream Monitor
            </button>
          </div>

          {loadingMeta ? <div style={{ color: '#64748b' }}>Loading project telemetry mappings...</div> : (
            <BatchGrid
              totalRecords={meta.total_records}
              totalBatches={meta.total_batches}
              batchCounts={meta.batch_counts}
              onBatchSelect={handleBatchClick}
            />
          )}
        </div>
      )}

      {/* 2. VIEW TWO: LIVE MONITOR DATA STREAM TERMINAL INTERFACE */}
      {currentView === 'live-stream' && (
        <LiveStreamDashboard
          onBackToHome={handleBackToHome}
          onOpenModal={(flow) => setActiveModalFlow(flow)}
        />
      )}

      {/* 3. VIEW THREE: DETAILED SUBGRAPH BATCH FLOW LIST VIEW */}
      {currentView === 'batch-detail' && (
        <div>
          {/* Action Top Bar Controls */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <button onClick={handleBackToHome} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0px 0px', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer', backgroundColor: '#fff', color: '#334155', fontSize: '13px', fontWeight: '500' }}>
            </button>
            {!isPredictedView && (
              <button onClick={handleTryModelPrediction} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: '#2563eb', color: '#fff', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
                <Play size={14} fill="#fff" /> Try Model
              </button>
            )}
          </div>

          {/* Context Header Label */}
          <div style={{ marginBottom: '24px' }}>
            <h2 style={{ margin: 0, color: '#0f172a', fontSize: '22px', fontWeight: '700' }}>Batch #{selectedBatch} {isPredictedView ? 'Evaluation Matrix' : 'Telemetry'}</h2>
            <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '13px' }}>Records {indexOfFirstFlow + 1} - {Math.min(indexOfLastFlow, flows.length)} of {flows.length.toLocaleString()} batch flows.</p>
          </div>

          {/* --- FIXED: STATISTICS CONTAINER PLACED AT THE TOP OF THE SUB-PAGE AREA --- */}
{!loadingFlows && flows.length > 0 && (
  <div style={{
    marginBottom: '24px', padding: '20px', backgroundColor: '#fff',
    borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
  }}>
    {!isPredictedView ? (
      <>
        <h4 style={{ margin: ' 0 12px 0', color: '#1e293b', fontSize: '14px', fontWeight: '600' }}>
          📊 Batch Dataset Distribution Statistics
        </h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '32px' }}>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            Total Flows: <strong style={{ color: '#0f172a', fontSize: '14px' }}>{flows.length.toLocaleString()}</strong>
          </div>
          <div style={{ fontSize: '13px', color: '#166534' }}>
            🟢 Benign Flows: <strong style={{ fontSize: '14px' }}>{flows.filter(f => (f.label === 0 || f.true_label === 0)).length.toLocaleString()}</strong>
          </div>
          <div style={{ fontSize: '13px', color: '#991b1b' }}>
            🔴 Malware Flows: <strong style={{ fontSize: '14px' }}>{flows.filter(f => (f.label === 1 || f.true_label === 1)).length.toLocaleString()}</strong>
          </div>
        </div>
      </>
    ) : (
      <>
        <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '16px', fontFamily: 'system-ui, sans-serif' }}>

          {/* Metrics Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            {/* TP */}
            <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#2563eb', fontWeight: '600' }}>🔥 True Positive (TP)</div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Correct Malware</div>
              <strong style={{ display: 'block', fontSize: '18px', color: '#1e3a8a', marginTop: '4px' }}>
                {flows.filter(f => f.true_label === 1 && f.predicted_label === 1).length.toLocaleString()}
              </strong>
            </div>

            {/* TN */}
            <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#16a34a', fontWeight: '600' }}>✅ True Negative (TN)</div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Correct Benign</div>
              <strong style={{ display: 'block', fontSize: '18px', color: '#14532d', marginTop: '4px' }}>
                {flows.filter(f => f.true_label === 0 && f.predicted_label === 0).length.toLocaleString()}
              </strong>
            </div>

            {/* FP */}
            <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fff7ed', border: '1px solid #ffedd5' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#ea580c', fontWeight: '600' }}>🚨 False Positive (FP)</div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>False Alarms</div>
              <strong style={{ display: 'block', fontSize: '18px', color: '#7c2d12', marginTop: '4px' }}>
                {flows.filter(f => f.true_label === 0 && f.predicted_label === 1).length.toLocaleString()}
              </strong>
            </div>

            {/* FN */}
            <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fef2f2', border: '1px solid #fee2e2' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#dc2626', fontWeight: '600' }}>❌ False Negative (FN)</div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Missed Attacks</div>
              <strong style={{ display: 'block', fontSize: '18px', color: '#7f1d1d', marginTop: '4px' }}>
                {flows.filter(f => f.true_label === 1 && f.predicted_label === 0).length.toLocaleString()}
              </strong>
            </div>
          </div>
        </div>
      </>
    )}
  </div>
)}

          {/* Main Telemetry Table Frame Container */}
          {loadingFlows ? <div style={{ color: '#64748b' }}>Streaming database table rows...</div> : (
            <div>
              <div style={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)', overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '600' }}>
                      <th style={{ padding: '10px 14px' }}>Source IP</th>
                      <th style={{ padding: '10px 14px' }}>Src Port</th>
                      <th style={{ padding: '10px 14px' }}>Destination IP</th>
                      <th style={{ padding: '10px 14px' }}>Dst Port</th>
                      <th style={{ padding: '10px 14px' }}>Protocol</th>
                      <th style={{ padding: '10px 14px' }}>Attack Type</th>
                      {isPredictedView && <th style={{ padding: '10px 14px', color: '#2563eb' }}>GAT Engine Classification</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {currentFlowsSlice.map(flow => (
                      <tr key={flow.id} onClick={() => setActiveModalFlow(flow)} style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer', color: '#334155' }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'} onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}>
                        <td style={{ padding: '10px 14px', fontWeight: '500', fontFamily: 'monospace' }}>{flow.ipv4_src}</td>
                        <td style={{ padding: '10px 14px', color: '#64748b' }}>{flow.l4_src_port}</td>
                        <td style={{ padding: '10px 14px', fontWeight: '500', fontFamily: 'monospace' }}>{flow.ipv4_dst}</td>
                        <td style={{ padding: '10px 14px', color: '#64748b' }}>{flow.l4_dst_port}</td>
                        <td style={{ padding: '10px 14px', color: '#64748b' }}><span style={{ backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontSize: '11px' }}>{flow.protocol}</span></td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{
                            padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600',
                            backgroundColor: (flow.label === 1 || flow.true_label === 1) ? '#fee2e2' : '#dcfce7',
                            color: (flow.label === 1 || flow.true_label === 1) ? '#991b1b' : '#166534'
                          }}>
                            {flow.attack_category}
                          </span>
                        </td>
                        {isPredictedView && (
                          <td style={{ padding: '10px 14px', fontWeight: '700' }}>
                            <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '11px', backgroundColor: flow.predicted_label === 1 ? '#fff1f2' : '#f0fdf4', color: flow.predicted_label === 1 ? '#e11d48' : '#16a34a' }}>
                              {flow.predicted_label === 1 ? '⚠️ MALWARE' : '✅ BENIGN'}
                            </span>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Table Pagination Section Wrapper */}
              {totalFlowPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
                  <button
                    disabled={flowPage === 1}
                    onClick={() => setFlowPage(p => Math.max(p - 1, 1))}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', fontSize: '13px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: flowPage === 1 ? 'not-allowed' : 'pointer', opacity: flowPage === 1 ? 0.5 : 1, color: '#334155' }}
                  >
                    <ArrowLeft size={14} style={{ color: '#334155' }} /> Previous
                  </button>
                  <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '500' }}>Page {flowPage} of {totalFlowPages}</span>
                  <button
                    disabled={flowPage === totalFlowPages}
                    onClick={() => setFlowPage(p => Math.min(p + 1, totalFlowPages))}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', fontSize: '13px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: flowPage === totalFlowPages ? 'not-allowed' : 'pointer', opacity: flowPage === totalFlowPages ? 0.5 : 1, color: '#334155' }}
                  >
                    Next <ArrowRight size={14} style={{ color: '#334155' }} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Slide Modal Anchor Element */}
      <FlowModal flow={activeModalFlow} isPredictedView={isPredictedView} onClose={() => setActiveModalFlow(null)} />
    </div>
  );
}