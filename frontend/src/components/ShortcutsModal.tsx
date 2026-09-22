import React from 'react';
import { X, Keyboard, Play, RotateCcw, Download, Sun, Layers } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const shortcuts = [
    { key: 'Space', desc: 'Toggle Play / Pause live ingestion', icon: <Play size={13} /> },
    { key: '1 - 8', desc: 'Instantly switch data source mode (Market, IoT, IPL, etc.)', icon: <Layers size={13} /> },
    { key: 'C', desc: 'Clear in-memory stream buffer', icon: <RotateCcw size={13} /> },
    { key: 'E', desc: 'Quick export snapshot (CSV)', icon: <Download size={13} /> },
    { key: 'T', desc: 'Toggle Dark / Light theme mode', icon: <Sun size={13} /> },
    { key: '?', desc: 'Open / close this shortcuts guide', icon: <Keyboard size={13} /> },
    { key: 'Esc', desc: 'Close open dialogs and inspectors', icon: <X size={13} /> },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 120 }}>
      <div 
        className="modal-content" 
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 480, padding: 0 }}
      >
        <div className="bw-card-header" style={{ padding: '1rem 1.25rem', margin: 0 }}>
          <div className="bw-card-title">
            <Keyboard size={16} />
            <span>KEYBOARD ACCESSIBILITY SHORTCUTS</span>
          </div>
          <button 
            className="bw-btn bw-btn-icon" 
            onClick={onClose}
            style={{ padding: '0.25rem' }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
            Operate the telemetry hub at high speed using the following keyboard shortcuts:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {shortcuts.map(s => (
              <div 
                key={s.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.55rem 0.75rem',
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 6
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{s.icon}</span>
                  <span>{s.desc}</span>
                </div>
                <kbd className="shortcut-key">{s.key}</kbd>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', textAlign: 'right' }}>
            <button className="bw-btn bw-btn-solid bw-btn-sm" onClick={onClose}>
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
