/**
 * Story 23 (D-046): Settings › Training › Gyms. Add a gym, remove one,
 * each gym's plate unit, and the machines saved there. Lazy chunk (D-042 budget).
 */
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { TrainingProgram } from '../../db/types';
import { addGym, removeGym, removeMachine, updateGym } from '../../db/gymSettingsRepo';
import { t23g as t23 } from '../../i18n/s23gym';
import type { PlateUnit } from '../../lib/training/plates';

export default function GymSettings({ program }: { program: TrainingProgram }) {
  const gyms = program.gyms ?? [];
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: 'gym' | 'machine'; id: string } | null>(null);
  return (
    <div className="stack-sm" data-testid="gym-settings">
      <h3>{t23('gym.title')}</h3>
      <p className="small muted">{t23('gym.hint')}</p>
      {!gyms.length && <p className="small">{t23('gym.none')}</p>}
      <ul className="stack-sm gym-list">
        {gyms.map((g) => {
          const machines = (program.machines ?? []).filter((m) => m.gymIds.includes(g.id));
          return (
            <li key={g.id} className="card stack-xs">
              <strong>{g.name}</strong>
              <label className="field">
                <span className="field-label">{t23('gym.plates')}</span>
                <select
                  className="input"
                  value={g.plateUnit ?? ''}
                  onChange={(e) => void updateGym(g.id, { plateUnit: e.target.value ? (e.target.value as PlateUnit) : null })}
                >
                  <option value="">{t23('gym.platesSame')}</option>
                  <option value="kg">kg</option>
                  <option value="lb">lb</option>
                </select>
              </label>
              {machines.length > 0 && (
                <details>
                  <summary className="small">{t23('gym.machineCount', { n: machines.length })}</summary>
                  <ul className="stack-xs">
                    {machines.map((m) => (
                      <li key={m.id} className="row-wrap">
                        <span className="small">{m.name}</span>
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm({ kind: 'machine', id: m.id })}>
                          {t23('gym.machineRemove')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm({ kind: 'gym', id: g.id })}>
                {t23('gym.remove')}
              </button>
            </li>
          );
        })}
      </ul>
      {adding ? (
        <div className="stack-sm">
          <label className="field">
            <span className="field-label">{t23('gym.name')}</span>
            <input className="input" value={name} maxLength={40} data-testid="gym-name" onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!name.trim()}
              onClick={() =>
                void addGym(name).then(() => {
                  setName('');
                  setAdding(false);
                })
              }
            >
              {t23('gym.save')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAdding(false)}>
              {t23('gym.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setAdding(true)}>
          {t23('gym.add')}
        </button>
      )}
      {confirm && (
        <ConfirmDialog
          title={t23(confirm.kind === 'gym' ? 'gym.removeTitle' : 'gym.machineRemoveTitle')}
          body={<p>{t23(confirm.kind === 'gym' ? 'gym.removeBody' : 'gym.machineRemoveBody')}</p>}
          confirmLabel={t23(confirm.kind === 'gym' ? 'gym.remove' : 'gym.machineRemove')}
          destructive
          onConfirm={() => {
            const c = confirm;
            setConfirm(null);
            void (c.kind === 'gym' ? removeGym(c.id) : removeMachine(c.id));
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
