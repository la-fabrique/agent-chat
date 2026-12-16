// Technical logs: one JSON line on standard output, and the same event emitted through the OpenTelemetry logs API.
// The auto-instrumentation loaded at start (node --import) exports it over OTLP to the collector, with the id of the
// current trace. Without a loaded SDK (tests), emitting has no effect.
import { logs, SeverityNumber } from '@opentelemetry/api';

const logger = logs.getLogger('chat-api');

type Attribute = string | number | boolean;
type Level = 'INFO' | 'ERROR' | 'FATAL';

const severities: Record<Level, SeverityNumber> = { INFO: SeverityNumber.INFO, ERROR: SeverityNumber.ERROR, FATAL: SeverityNumber.FATAL };

/** Scalar values kept as they are, the rest rendered as JSON. */
function attributes(data: Record<string, unknown>): Record<string, Attribute> {
    return Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : JSON.stringify(v)])
    );
}

function emit(level: Level, event: string, data: Record<string, unknown>): void {
    console.log(JSON.stringify({ ts: new Date().toISOString(), level, event, ...data }));
    logger.emit({ severityNumber: severities[level], severityText: level, body: event, attributes: { event, ...attributes(data) } });
}

export function log(event: string, data: Record<string, unknown> = {}): void {
    emit('INFO', event, data);
}

/** A failure: the person gets an error, or the chat API cannot do its job. */
export function logError(event: string, data: Record<string, unknown> = {}): void {
    emit('ERROR', event, data);
}

/** An error that stops the chat API. */
export function logFatal(event: string, data: Record<string, unknown> = {}): void {
    emit('FATAL', event, data);
}

/** Sends the logs still waiting in the SDK's batch: a process that exits right after logging loses them otherwise. */
export async function flushLogs(): Promise<void> {
    const provider = logs.getLoggerProvider() as { forceFlush?: () => Promise<void> };
    await provider.forceFlush?.().catch(() => undefined);
}
