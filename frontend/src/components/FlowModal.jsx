import React from 'react';
import { X, Info, ShieldAlert, Shield } from 'lucide-react';

export default function FlowModal({ flow, isPredictedView, onClose }) {
  if (!flow) return null;

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
      backgroundColor: 'rgba(15, 23, 42, 0.6)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 9999, backdropFilter: 'blur(4px)'
    }}>
      <div style={{
        backgroundColor: '#fff', width: '90%', maxWidth: '800px', maxHeight: '85vh',
        borderRadius: '12px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
        padding: '24px', position: 'relative', display: 'flex', flexDirection: 'column'
      }}>
        <button onClick={onClose} style={{ position: 'absolute', top: '20px', right: '20px', border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }}>
          <X size={20} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '14px' }}>
          <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px' }}>More NetFlow Specifications</h3>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, paddingRight: '8px', marginBottom: '20px', fontFamily: 'sans-serif' }}>
          <h4 style={{ color: '#475569', borderBottom: '1px dashed #e2e8f0', paddingBottom: '4px', marginTop: 0 }}>Core Routing Parameters</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '20px', fontSize: '13px' }}>
            <div><span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>SOURCE ADDR</span><div style={{ color: '#1e293b', fontWeight: '500' }}>{flow.ipv4_src}:{flow.l4_src_port}</div></div>
            <div><span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>DESTINATION ADDR</span><div style={{ color: '#1e293b', fontWeight: '500' }}>{flow.ipv4_dst}:{flow.l4_dst_port}</div></div>
            <div><span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>PROTOCOL CODE / L7</span><div style={{ color: '#1e293b' }}>{flow.protocol} / {flow.l7_proto ?? 'N/A'}</div></div>
          </div>

          <h4 style={{ color: '#475569', borderBottom: '1px dashed #e2e8f0', paddingBottom: '4px' }}>Traffic Volume Metrics</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginBottom: '20px', fontSize: '13px' }}>
            <div><span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>IN / OUT BYTES</span><div style={{ color: '#1e293b' }}>{flow.in_bytes?.toLocaleString()} / {flow.out_bytes?.toLocaleString()}</div></div>
            <div><span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>IN / OUT PACKETS</span><div style={{ color: '#1e293b' }}>{flow.in_pkts?.toLocaleString()} / {flow.out_pkts?.toLocaleString()}</div></div>
            <div><span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600' }}>FLOW DURATION</span><div style={{ color: '#1e293b' }}>{flow.flow_duration_ms?.toLocaleString()} ms</div></div>
          </div>
        </div>

        {/* Dynamic Threat Matrix Status Blocks */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{
            padding: '12px 16px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            backgroundColor: flow.label === 1 || flow.true_label === 1 ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${flow.label === 1 || flow.true_label === 1 ? '#fee2e2' : '#bbf7d0'}`
          }}>
            <div style={{ fontSize: '13px' }}>
              <span style={{ fontWeight: '600' }}>Attack Category:</span> {flow.attack_category}
            </div>
            {(flow.label === 1 || flow.true_label === 1) ? <ShieldAlert color="#991b1b" size={18} /> : <Shield color="#166534" size={18} />}
          </div>

          {isPredictedView && (
            <div style={{
              padding: '12px 16px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              backgroundColor: flow.predicted_label === 1 ? '#fff1f2' : '#f0fdf4',
              border: `1px solid ${flow.predicted_label === 1 ? '#fecdd3' : '#bbf7d0'}`
            }}>
              <div style={{ fontSize: '13px' }}>
                <span style={{ fontWeight: '600', color: '#0f172a' }}>GAT Neural Network Prediction:</span>{' '}
                <span style={{ fontWeight: '700', color: flow.predicted_label === 1 ? '#e11d48' : '#16a34a' }}>
                  {flow.predicted_label === 1 ? 'MALWARE' : 'BENIGN'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}