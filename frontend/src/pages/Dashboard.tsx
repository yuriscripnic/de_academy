import { ContinueCard } from "../components/ContinueCard";
import { EmptyState } from "../components/EmptyState";
import { LevelBadge } from "../components/LevelBadge";
import { RecentActivity } from "../components/RecentActivity";
import { StreakPill } from "../components/StreakPill";
import { TrackCard } from "../components/TrackCard";
import { XPBar } from "../components/XPBar";
import { useDashboard } from "../hooks/queries";

export function Dashboard() {
  const { data, isLoading, isError, error } = useDashboard();

  if (isLoading) {
    return <p className="text-muted">Loading dashboard…</p>;
  }
  if (isError || !data) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        body={error instanceof Error ? error.message : "Try again shortly."}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <LevelBadge level={data.profile.level} />
          <h1 className="text-2xl font-semibold">Dashboard</h1>
        </div>
        <StreakPill
          current={data.profile.current_streak}
          longest={data.profile.longest_streak}
        />
      </div>

      <XPBar
        level={data.profile.level}
        xpIntoLevel={data.profile.xp_into_level}
        xpForNext={data.profile.xp_for_next}
      />

      <section className="grid gap-4 md:grid-cols-2">
        {data.tracks.map((track) => (
          <TrackCard key={track.slug} track={track} />
        ))}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <ContinueCard question={data.continue_question} />
        <RecentActivity attempts={data.recent_activity} />
      </div>

      <section
        data-testid="concept-reviews"
        className="rounded-xl border border-white/10 bg-panel p-5"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          Concept reviews
        </h2>
        <p className="mt-2 text-sm text-muted">
          {data.concept_reviews.total} reviewed · {data.concept_reviews.got_it}{" "}
          got it · {data.concept_reviews.needs_review} needs review
        </p>
      </section>
    </div>
  );
}
