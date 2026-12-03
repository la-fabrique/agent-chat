// Formatted Markdown text, without raw HTML: react-markdown without rehype-raw shows a tag as text (a <script> or an
// onerror stays inert), and its URL filter drops javascript: links.
import ReactMarkdown, { type Components } from 'react-markdown';

const COMPONENTS: Components = {
    h1: props => <h3 className="mt-2 text-lg font-semibold" {...props} />,
    h2: props => <h4 className="mt-2 text-base font-semibold" {...props} />,
    h3: props => <h5 className="mt-2 font-semibold" {...props} />,
    ul: props => <ul className="list-disc pl-5" {...props} />,
    ol: props => <ol className="list-decimal pl-5" {...props} />,
    a: props => <a className="text-primary underline" target="_blank" rel="noopener noreferrer" {...props} />,
    code: props => <code className="rounded bg-muted px-1 font-mono text-sm" {...props} />,
    pre: props => <pre className="overflow-x-auto rounded-md bg-muted p-3 text-sm" {...props} />
};

export function Markdown({ text }: { text: string }) {
    return (
        <div className="flex flex-col gap-2 leading-relaxed">
            <ReactMarkdown components={COMPONENTS}>{text}</ReactMarkdown>
        </div>
    );
}
