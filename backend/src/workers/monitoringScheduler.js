import cron from 'node-cron';
import { getEnv } from '../config/env.js';
import { runMonitoringCycle } from '../services/monitoringService.js';

export const createMonitoringScheduler = ({
  runCycle = runMonitoringCycle,
  cronLib = cron,
  logger = console,
} = {}) => {
  const { monitoringEnabled, monitoringCron, monitoringTimezone } = getEnv();

  let isCycleRunning = false;
  let scheduledTask = null;

  const triggerCycle = async () => {
    if (isCycleRunning) {
      logger.warn('[MonitoringScheduler] Previous cycle still running; skipping overlapping run.');
      return { skipped: true };
    }

    isCycleRunning = true;
    try {
      const summary = await runCycle({ triggeredBy: 'scheduler' });
      logger.log('[MonitoringScheduler] Cycle completed:', summary);
      return { skipped: false, summary };
    } catch (err) {
      logger.error('[MonitoringScheduler] Cycle failed:', err);
      return { skipped: false, error: err?.message || 'Cycle failed' };
    } finally {
      isCycleRunning = false;
    }
  };

  const start = () => {
    if (!monitoringEnabled) {
      logger.log('[MonitoringScheduler] Disabled via MONITORING_ENABLED.');
      return null;
    }

    if (!cronLib.validate(monitoringCron)) {
      throw new Error(`Invalid MONITORING_CRON expression: ${monitoringCron}`);
    }

    scheduledTask = cronLib.schedule(monitoringCron, triggerCycle, {
      timezone: monitoringTimezone,
    });

    logger.log(
      `[MonitoringScheduler] Scheduled (${monitoringCron}, timezone: ${monitoringTimezone}).`
    );
    return scheduledTask;
  };

  const stop = () => {
    if (scheduledTask) {
      scheduledTask.stop();
      scheduledTask = null;
    }
  };

  return {
    start,
    stop,
    triggerCycle,
    isRunning: () => isCycleRunning,
  };
};
