import React, { useState } from 'react';
import { Layers, ArrowLeft, ArrowRight } from 'lucide-react';

export default function BatchGrid({ totalRecords, totalBatches, batchCounts = {}, onBatchSelect }) {
  const [currentPage, setCurrentPage] = useState(1);
  const batchesPerPage = 24; // Show 24 batch buttons per grid view page

  // Pagination calculation bounds
  const indexOfLastBatch = currentPage * batchesPerPage;
  const indexOfFirstBatch = indexOfLastBatch - batchesPerPage;
  const totalPages = Math.ceil(totalBatches / batchesPerPage);

  const handlePrevPage = () => setCurrentPage((prev) => Math.max(prev - 1, 1));
  const handleNextPage = () => setCurrentPage((prev) => Math.min(prev + 1, totalPages));

  return (
    <div>
      {/* Title block with structural spacing layout */}
      <header style={{ marginBottom: '40px', borderBottom: '1px solid #e2e8f0', paddingBottom: '20px' }}>
        <h1 style={{ margin: 0, color: '#0f172a', fontSize: '28px' }}>
          Collected Netflows
        </h1>
        <p style={{ margin: '12px 0 0 0', color: '#64748b', fontSize: '15px' }}>
          Number of entries collected: <strong>{totalRecords.toLocaleString()}</strong>.
        </p>
      </header>

      {/* Main Section Content Area */}
      <div style={{ marginTop: '24px' }}>
        <h3 style={{ color: '#334155', marginBottom: '20px', fontSize: '16px', fontWeight: '600' }}>
          Data collected from: NF-UNSW-NB15-v3 (20% Test Split)
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '20px' }}>
          {Array.from({ length: totalBatches }, (_, i) => i + 1)
            .slice(indexOfFirstBatch, indexOfLastBatch)
            .map((batchNum) => {
              const flowCount = batchCounts[batchNum] || 0;
              return (
                <button
                  key={batchNum}
                  onClick={() => onBatchSelect(batchNum)}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    padding: '24px 16px', backgroundColor: '#fff', border: '1px solid #cbd5e1', borderRadius: '10px',
                    cursor: 'pointer', boxShadow: '0 2px 4px rgba(15,23,42,0.04)', transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#3b82f6';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#cbd5e1';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  <Layers size={22} color="#3b82f6" style={{ marginBottom: '10px' }} />
                  <span style={{ fontWeight: '600', color: '#1e293b', fontSize: '15px' }}>Batch {batchNum}</span>

                  {/* Detailed Flow Counter Tag inside the button context */}
                  <span style={{ fontSize: '12px', color: '#64748b', marginTop: '6px', backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: '12px', fontWeight: '500' }}>
                    {flowCount.toLocaleString()} flows
                  </span>
                </button>
              );
            })}
        </div>

        {/* --- GRID ARCHITECTURE PAGINATION SECTION --- */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginTop: '40px', borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
            <button
              disabled={currentPage === 1}
              onClick={handlePrevPage}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', opacity: currentPage === 1 ? 0.5 : 1, color: '#334155' }}
            >
              <ArrowLeft size={16} style={{ color: '#334155' }} /> Prev
            </button>
            <span style={{ fontSize: '14px', color: '#475569', fontWeight: '500' }}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              disabled={currentPage === totalPages}
              onClick={handleNextPage}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', opacity: currentPage === totalPages ? 0.5 : 1, color: '#334155' }}
            >
              Next <ArrowRight size={16} style={{ color: '#334155' }} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}