// Technical logs: one JSON line on standard output, and the same event emitted through the OpenTelemetry logs API.
// The auto-instrumentation loaded at start (node --import) exports it over OTLP to the collector, with the id of the
// current trace. Without a loaded SDK (tests), emitting has no effect.
import { logs, SeverityNumber } from '@opentelemetry/api';

const logger = logs.getLogger('chat-api');

type Attribute = string | number | boolean;

/** Scalar values kept as they are, the rest rendered as JSON. */
function attributes(data: Record<string, unknown>): Record<string, Attribute> {
    return Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : JSON.stringify(v)])
    );
}

export function log(event: string, data: Record<string, unknown> = {}): void {
    console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...data }));
    logger.emit({ severityNumber: SeverityNumber.INFO, severityText: 'INFO', body: event, attributes: { event, ...attributes(data) } });
}
