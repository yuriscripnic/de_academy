import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface ProblemStatementProps {
  statement: string;
  meta: {
    title: string;
    difficulty: string;
    estimated_minutes?: number;
    engine?: string | null;
    function_name?: string | null;
  };
}

export function ProblemStatement({
  statement,
  meta,
}: ProblemStatementProps) {
  return (
    <article className="space-y-4 rounded-xl border border-white/10 bg-panel p-5">
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/10 px-2 py-0.5">
            {meta.difficulty}
          </span>
          {meta.engine ? (
            <span className="rounded-full border border-white/10 px-2 py-0.5">
              {meta.engine}
            </span>
          ) : null}
        </div>
        {meta.estimated_minutes ? (
          <span>{meta.estimated_minutes} min</span>
        ) : null}
      </div>
      <h1 className="text-2xl font-semibold">{meta.title}</h1>
      <div className="space-y-3 text-sm leading-relaxed text-parchment">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{statement}</ReactMarkdown>
      </div>
      {meta.function_name && meta.engine !== "sql" ? (
        <p className="text-xs text-muted">
          Implement <code>{meta.function_name}</code> in the editor.
        </p>
      ) : null}
    </article>
  );
}
