import { useState } from "react";
import { useParams } from "react-router-dom";

import type { LeetCodeFilters } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { BankDetail } from "../components/leetcode/BankDetail";
import { BankFilters } from "../components/leetcode/BankFilters";
import { BankList } from "../components/leetcode/BankList";
import { useLeetCodeQuestions } from "../hooks/queries";

function BankListView() {
  const [filters, setFilters] = useState<LeetCodeFilters>({});
  const query = useLeetCodeQuestions(filters);
  const hasFilters = Boolean(
    filters.q ||
      filters.difficulty ||
      filters.tag ||
      filters.plan ||
      filters.status ||
      filters.has_statement !== undefined,
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">LeetCode Bank</h1>
        <p className="mt-2 text-sm text-muted">
          Database and Pandas questions fetched for personal local study, with
          your solved status and study-plan membership. Entries are a catalog
          and statement bank, not auto-graded questions.
        </p>
      </div>
      <BankFilters filters={filters} onChange={setFilters} />
      {query.isLoading ? (
        <p className="text-muted">Loading LeetCode questions…</p>
      ) : query.isError || !query.data ? (
        <EmptyState
          title="LeetCode Bank unavailable"
          body="The bank could not be loaded. Try again shortly."
        />
      ) : query.data.items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            title="No matching questions"
            body="No LeetCode questions match these filters."
          />
        ) : (
          <EmptyState
            title="No LeetCode questions fetched yet"
            body="Run `make fetch-leetcode` with LEETCODE_SESSION and LEETCODE_CSRF_TOKEN in .env."
          />
        )
      ) : (
        <>
          <p className="text-xs text-muted">{query.data.attribution}</p>
          <BankList items={query.data.items} />
        </>
      )}
    </div>
  );
}

export function LeetCodeBank() {
  const { slug } = useParams();
  if (slug) {
    return <BankDetail slug={slug} />;
  }
  return <BankListView />;
}
