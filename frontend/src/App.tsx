import { Route, Routes } from "react-router-dom";

import { AppShell } from "./components/AppShell";
import { Dashboard } from "./pages/Dashboard";
import { Interview } from "./pages/Interview";
import { LeetCodeBank } from "./pages/LeetCodeBank";
import { NotFound } from "./pages/NotFound";
import { Question } from "./pages/Question";
import { Quiz } from "./pages/Quiz";
import { Study } from "./pages/Study";
import { Tracks } from "./pages/Tracks";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="tracks" element={<Tracks />} />
        <Route path="tracks/:track" element={<Tracks />} />
        <Route path="questions/:slug" element={<Question />} />
        <Route path="study/:slug" element={<Study />} />
        <Route path="quiz" element={<Quiz />} />
        <Route path="quiz/:bank" element={<Quiz />} />
        <Route path="interview" element={<Interview />} />
        <Route path="interview/:sessionId" element={<Interview />} />
        <Route path="leetcode" element={<LeetCodeBank />} />
        <Route path="leetcode/:slug" element={<LeetCodeBank />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
