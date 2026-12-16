// How the chat API ends: it stops taking requests, logs why, and sends its logs to the collector before exiting.
// Every wait is bounded: Docker or Kubernetes kills the process 10 s after SIGTERM, and a collector out of reach must
// not hold the exit.
import { flushLogs, log, logFatal } from './log.ts';

const CLOSE_TIMEOUT_MS = 5000;
const FLUSH_TIMEOUT_MS = 2000;

let closeServer: (() => Promise<void>) | undefined;
let exiting = false;

function within(ms: number, work: Promise<unknown>): Promise<unknown> {
    return Promise.race([work.catch(() => undefined), new Promise(resolve => setTimeout(resolve, ms).unref())]);
}

function exit(code: number, closing: Promise<unknown>): void {
    void within(CLOSE_TIMEOUT_MS, closing)
        .then(() => within(FLUSH_TIMEOUT_MS, flushLogs()))
        .finally(() => process.exit(code));
}

/**
 * An error nobody catches, at start (a missing variable, the database out of reach) or later, is logged as FATAL
 * before the process exits: without it, Node only prints it on standard error, out of reach of the collector. The
 * server stops taking requests at once: after such an error, its state can no longer be trusted.
 */
export function logCrashes(): void {
    process.on('uncaughtException', error => {
        if (exiting) return;
        exiting = true;
        logFatal('chat-api.crashed', {
            'exception.type': error instanceof Error ? error.name : typeof error,
            'exception.message': error instanceof Error ? error.message : String(error),
            'exception.stacktrace': error instanceof Error ? error.stack : undefined
        });
        // Closing is not awaited: requests in progress on a broken state are not worth finishing.
        void closeServer?.().catch(() => undefined);
        exit(1, Promise.resolve());
    });
}

/**
 * SIGTERM and SIGINT stop the chat API: the OpenTelemetry auto-instrumentation listens to SIGTERM, which takes away
 * Node's default exit, so without this the process would wait to be killed. Placed before that listener, which shuts
 * the SDK down: logged after it, the stop would never reach the collector.
 */
export function exitOnSignals(close: () => Promise<void>): void {
    closeServer = close;
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
        process.prependOnceListener(signal, () => {
            if (exiting) return;
            exiting = true;
            log('chat-api.stopping', { signal });
            exit(0, close());
        });
    }
}
