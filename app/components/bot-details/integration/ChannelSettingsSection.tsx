'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, MessagesSquare, RefreshCw, Save } from 'lucide-react';
import { bitrixService } from '../../../services/bitrix';
import { SimpleToast } from '../../shared/SimpleToast';
import type {
  BitrixChannelSetting,
  BitrixChannelSettingsResponse,
  BitrixOpenLine,
} from '../../../types/bitrix';

interface ChannelSettingsSectionProps {
  botId: string;
}

type ToggleField = 'ai_replies_enabled' | 'stage_watcher_enabled';

interface ChannelRow {
  line_id: string;
  name: string;
  active: boolean | null;
  inPortal: boolean;
  ai_replies_enabled: boolean;
  stage_watcher_enabled: boolean;
}

const parseStageList = (value: string): string[] =>
  Array.from(new Set(value.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)));

// Same rules as the backend serializer.
const STAGE_FIELD_RE = /^UF_CRM_[A-Za-z0-9_]+$/;
const STAGE_ID_RE = /^[A-Za-z0-9_:-]{1,100}$/;

const validateWatcher = (stages: string[], field: string): string => {
  if (stages.length === 0) return 'Add at least one stage ID, or use the defaults.';
  const badStage = stages.find((stage) => !STAGE_ID_RE.test(stage));
  if (badStage) return `"${badStage}" is not a valid stage ID (letters, digits, _ : - only).`;
  if (!STAGE_FIELD_RE.test(field)) return 'The stage field must start with UF_CRM_ (for example UF_CRM_1786629789).';
  return '';
};

type ToastState = { message: string; variant: 'success' | 'error' } | null;

function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function ChannelSettingsSection({ botId }: ChannelSettingsSectionProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<ToastState>(null);
  const [watcherError, setWatcherError] = useState('');
  const [openLines, setOpenLines] = useState<BitrixOpenLine[]>([]);
  const [linesError, setLinesError] = useState('');
  const [settings, setSettings] = useState<BitrixChannelSettingsResponse | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [watchStagesText, setWatchStagesText] = useState('');
  const [stageField, setStageField] = useState('');
  const [savingWatcher, setSavingWatcher] = useState(false);

  const applySettings = (data: BitrixChannelSettingsResponse) => {
    setSettings(data);
    setWatchStagesText((data.watcher?.watch_stages || []).join(', '));
    setStageField(data.watcher?.stage_field || '');
  };

  const closeToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setLinesError('');
    try {
      const [linesResult, settingsResult] = await Promise.allSettled([
        bitrixService.getOpenLines(botId),
        bitrixService.getChannelSettings(botId),
      ]);
      if (linesResult.status === 'fulfilled') {
        setOpenLines(linesResult.value);
      } else {
        setOpenLines([]);
        setLinesError(
          linesResult.reason instanceof Error ? linesResult.reason.message : 'Failed to load open lines'
        );
      }
      if (settingsResult.status === 'fulfilled') {
        applySettings(settingsResult.value);
      } else {
        throw settingsResult.reason;
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load channel settings');
    } finally {
      setLoading(false);
    }
  }, [botId]);

  useEffect(() => {
    load();
  }, [load]);

  const rows: ChannelRow[] = useMemo(() => {
    const defaults = settings?.defaults || { ai_replies_enabled: true, stage_watcher_enabled: false };
    const saved = new Map<string, BitrixChannelSetting>(
      (settings?.channels || []).map((c) => [String(c.line_id), c])
    );
    const result: ChannelRow[] = openLines.map((line) => {
      const lineId = String(line.line_id || line.id);
      const row = saved.get(lineId);
      return {
        line_id: lineId,
        name: line.name || `Line ${lineId}`,
        active: line.active,
        inPortal: true,
        ai_replies_enabled: row ? row.ai_replies_enabled : defaults.ai_replies_enabled,
        stage_watcher_enabled: row ? row.stage_watcher_enabled : defaults.stage_watcher_enabled,
      };
    });
    const seen = new Set(result.map((r) => r.line_id));
    saved.forEach((row, lineId) => {
      if (!seen.has(lineId)) {
        result.push({
          line_id: lineId,
          name: row.line_name || `Line ${lineId}`,
          active: null,
          inPortal: false,
          ai_replies_enabled: row.ai_replies_enabled,
          stage_watcher_enabled: row.stage_watcher_enabled,
        });
      }
    });
    return result;
  }, [openLines, settings]);

  const handleToggle = async (row: ChannelRow, field: ToggleField, value: boolean) => {
    const key = `${row.line_id}:${field}`;
    setSavingKey(key);
    try {
      const data = await bitrixService.updateChannelSettings(botId, {
        channels: [
          {
            line_id: row.line_id,
            line_name: row.name,
            ai_replies_enabled: row.ai_replies_enabled,
            stage_watcher_enabled: row.stage_watcher_enabled,
            [field]: value,
          },
        ],
      });
      applySettings(data);
      setToast({ message: `Saved settings for ${row.name}`, variant: 'success' });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Failed to save channel setting',
        variant: 'error',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const parsedStages = useMemo(() => parseStageList(watchStagesText), [watchStagesText]);
  const watcherHint = validateWatcher(parsedStages, stageField.trim());

  const handleSaveWatcher = async () => {
    const stages = parsedStages;
    const field = stageField.trim();
    if (validateWatcher(stages, field)) return;
    setSavingWatcher(true);
    setWatcherError('');
    try {
      const data = await bitrixService.updateChannelSettings(botId, {
        watcher: { watch_stages: stages, stage_field: field },
      });
      applySettings(data);
      setToast({ message: 'Stage watcher settings saved', variant: 'success' });
    } catch (err) {
      setWatcherError(err instanceof Error ? err.message : 'Failed to save stage watcher settings');
    } finally {
      setSavingWatcher(false);
    }
  };

  const resetWatcherToDefaults = () => {
    if (!settings) return;
    setWatchStagesText(settings.defaults.watch_stages.join(', '));
    setStageField(settings.defaults.stage_field);
    setWatcherError('');
  };

  return (
    <section className="rounded-2xl border border-border bg-card/70 backdrop-blur-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <MessagesSquare className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-card-foreground">Channels</h3>
            <p className="text-xs text-muted-foreground">
              Turn AI replies and the stage watcher on or off for each open line.
            </p>
          </div>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-card-foreground hover:bg-muted transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Save results show as a floating toast so the table never moves. */}
      <SimpleToast
        isOpen={toast !== null}
        message={toast?.message || ''}
        variant={toast?.variant}
        onClose={closeToast}
      />

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Loading channels...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {loadError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-700 dark:text-red-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                <span>{loadError}</span>
              </div>
            </div>
          )}
          {linesError && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Could not load the portal&apos;s open lines: {linesError}
            </p>
          )}

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No open lines found for this portal.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Open line</th>
                    <th className="px-4 py-3 font-medium">AI replies</th>
                    <th className="px-4 py-3 font-medium">Stage watcher</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => (
                    <tr key={row.line_id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-card-foreground">{row.name}</div>
                        <div className="text-xs text-muted-foreground">
                          ID {row.line_id}
                          {row.active === false && ' · inactive'}
                          {!row.inPortal && ' · not found in portal'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={row.ai_replies_enabled}
                            disabled={savingKey !== null}
                            label={`AI replies for ${row.name}`}
                            onChange={(v) => handleToggle(row, 'ai_replies_enabled', v)}
                          />
                          {savingKey === `${row.line_id}:ai_replies_enabled` && (
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={row.stage_watcher_enabled}
                            disabled={savingKey !== null}
                            label={`Stage watcher for ${row.name}`}
                            onChange={(v) => handleToggle(row, 'stage_watcher_enabled', v)}
                          />
                          {savingKey === `${row.line_id}:stage_watcher_enabled` && (
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="rounded-xl bg-muted/50 p-4 space-y-4">
            <div>
              <h4 className="font-semibold text-card-foreground text-sm">Stage watcher settings</h4>
              <p className="text-xs text-muted-foreground mt-1">
                When an employee replies in a channel with the stage watcher on, the linked deal moves to the
                stage ID stored in the stage field, but only while the deal is on one of the watched stages and
                only to a stage of the same pipeline.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm">
                <span className="text-muted-foreground">Watched stage IDs (comma separated)</span>
                <input
                  type="text"
                  value={watchStagesText}
                  onChange={(e) => {
                    setWatchStagesText(e.target.value);
                    setWatcherError('');
                  }}
                  placeholder="UC_USM2UJ, UC_X9A9YB"
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-card-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
              <label className="block text-sm">
                <span className="text-muted-foreground">Stage field (deal field code)</span>
                <input
                  type="text"
                  value={stageField}
                  onChange={(e) => {
                    setStageField(e.target.value);
                    setWatcherError('');
                  }}
                  placeholder="UF_CRM_..."
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-card-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {/* Fixed-height line: hint or save error, next to the form. */}
              <p
                role={watcherError ? 'alert' : undefined}
                className={`min-h-[1.25rem] text-xs ${
                  watcherError ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {watcherError || watcherHint}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetWatcherToDefaults}
                  disabled={savingWatcher || !settings}
                  className="rounded-full border border-border px-4 py-2 text-sm font-medium text-card-foreground hover:bg-muted transition-colors disabled:opacity-50"
                >
                  Use defaults
                </button>
                <button
                  type="button"
                  onClick={handleSaveWatcher}
                  disabled={savingWatcher || Boolean(watcherHint)}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {savingWatcher ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save watcher settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
