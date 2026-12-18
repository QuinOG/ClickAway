import { act, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { expect, test, vi } from "vitest"
import HistoryPage from "../src/pages/HistoryPage.jsx"
import { fetchHistoryPage } from "../src/services/clickAwayHttpApiClient.js"

vi.mock("../src/services/clickAwayHttpApiClient.js", () => ({ fetchHistoryPage: vi.fn() }))

const rounds = (id) => [{ id, modeId: "normal", score: 200, hits: 2, misses: 0 }]
const page = (id, best = 200) => (
  <MemoryRouter><HistoryPage roundHistory={rounds(id)} totalRoundCount={51} careerBestScore={best} /></MemoryRouter>
)

test.each([undefined, null, ""])("missing playedAtIso (%s) renders an unknown date", (playedAtIso) => {
  const history = [{ ...rounds("undated")[0], playedAtIso }]
  const { container } = render(<MemoryRouter><HistoryPage roundHistory={history} /></MemoryRouter>)

  expect(container.querySelector(".historyHub-time").textContent).toBe("\u2014")
  expect(container.querySelector(".historyHub-rowTime").textContent).toBe("\u2014")
  expect(screen.queryByText(/Just now/i)).toBeNull()
})

test("refreshing the first page clears an obsolete pagination error", async () => {
  fetchHistoryPage.mockRejectedValueOnce(new Error("Old page failed"))
  const { rerender } = render(page("first"))
  fireEvent.click(screen.getByRole("button", { name: "Load older rounds" }))
  expect((await screen.findByRole("alert")).textContent).toBe("Old page failed")
  rerender(page("refreshed"))
  expect(screen.queryByRole("alert")).toBeNull()
})

test("older pages use the progress page size and reset after refresh", async () => {
  fetchHistoryPage.mockResolvedValueOnce({ entries: rounds("older"), hasMore: false })
  const { container, rerender } = render(page("first"))
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Load older rounds" })))
  expect(fetchHistoryPage).toHaveBeenLastCalledWith({ page: 2, limit: 50 })
  expect(container.querySelectorAll(".historyHub-row")).toHaveLength(2)
  rerender(page("refreshed"))
  expect(container.querySelectorAll(".historyHub-row")).toHaveLength(1)
  expect(screen.getByRole("button", { name: "Load older rounds" })).toBeTruthy()
})

test("personal best requires equality with the saved career record", () => {
  const { rerender } = render(page("first", 100))
  expect(screen.queryByText(/Personal best/)).toBeNull()
  rerender(page("first", 200))
  expect(screen.getByText(/Personal best/)).toBeTruthy()
  rerender(page("first", 300))
  expect(screen.queryByText(/Personal best/)).toBeNull()
})

test("the trend follows the mode filter and its points select log rows", () => {
  const history = [rounds("casual")[0], { ...rounds("ranked")[0], modeId: "hard", score: 300 }]
  const { container } = render(<MemoryRouter><HistoryPage roundHistory={history} /></MemoryRouter>)
  fireEvent.click(screen.getByRole("button", { name: "Trends" }))
  expect(container.querySelectorAll(".historyHub-point")).toHaveLength(2)
  fireEvent.click(container.querySelector(".historyHub-point"))
  expect(container.querySelector(".historyHub-score").textContent).toBe("300")
  fireEvent.click(screen.getByRole("button", { name: "Ranked" }))
  expect(container.querySelectorAll(".historyHub-point")).toHaveLength(1)
  expect(container.querySelectorAll(".historyHub-row")).toHaveLength(1)
  fireEvent.click(screen.getByRole("button", { name: "View round" }))
  expect(container.querySelector(".historyHub-score").textContent).toBe("300")
})

test("History switches between live Rounds and Trends without comparison controls", () => {
  const history = [
    { ...rounds("casual")[0], modeId: "normal", progressionMode: "casual", score: 200 },
    { ...rounds("ranked")[0], modeId: "hard", progressionMode: "ranked", score: 300 },
    { ...rounds("practice")[0], modeId: "easy", progressionMode: "practice", score: 150 },
  ]
  const { container } = render(<MemoryRouter><HistoryPage roundHistory={history} totalRoundCount={3} /></MemoryRouter>)

  expect(container.querySelector(".historyHub")).toBeTruthy()
  expect(container.querySelector(".historyHub-tabs")).toBeTruthy()
  expect(screen.getByRole("button", { name: /Rounds/i })).toBeTruthy()
  expect(screen.getByRole("button", { name: /Trends/i })).toBeTruthy()
  expect(container.querySelector(".historyHub-modes")).toBeTruthy()
  expect(container.querySelector(".historyHub-card")).toBeTruthy()

  fireEvent.click(screen.getByRole("button", { name: /Trends/i }))
  expect(container.querySelector(".historyHub-score")).toBeTruthy()
  expect(container.querySelector(".historyHub-comparison")).toBeNull()
  expect(screen.queryByText(/compare with/i)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: /Rounds/i }))
  expect(container.querySelector("button.historyHub-row")).toBeTruthy()
})

test("round mode filters and selected scorecard preserve the selected round", () => {
  const history = [
    { ...rounds("casual")[0], progressionMode: "casual", score: 200, hits: 2 },
    { ...rounds("ranked")[0], progressionMode: "ranked", score: 300, hits: 3 },
  ]
  const { container } = render(<MemoryRouter><HistoryPage roundHistory={history} totalRoundCount={2} /></MemoryRouter>)
  const rankedFilter = screen.getByRole("button", { name: /Ranked/i })
  fireEvent.click(rankedFilter)
  expect(rankedFilter.getAttribute("aria-pressed")).toBe("true")
  expect(container.querySelectorAll("button.historyHub-row").length).toBeGreaterThan(0)
  fireEvent.click(container.querySelector("button.historyHub-row"))
  expect(container.querySelector(".historyHub-card")).toBeTruthy()
  expect(container.querySelector(".historyHub-score").textContent).toBe("300")
})

test("empty history provides a first-round link", () => {
  render(<MemoryRouter><HistoryPage /></MemoryRouter>)
  expect(screen.getByRole("link", { name: "Play a Round" }).getAttribute("href")).toBe("/game")
  expect(screen.queryByRole("table")).toBeNull()
})

test.each(['resolve', 'reject'])('obsolete page %s cannot change a refreshed generation or clear its loading', async outcome => {
  let oldResolve, oldReject, newResolve
  fetchHistoryPage.mockReturnValueOnce(new Promise((resolve, reject) => { oldResolve = resolve; oldReject = reject }))
    .mockReturnValueOnce(new Promise(resolve => { newResolve = resolve }))
  const { container, rerender, unmount } = render(page('A'))
  fireEvent.click(screen.getByRole('button', { name: 'Load older rounds' }))
  rerender(page('B')); rerender(page('A'))
  fireEvent.click(screen.getByRole('button', { name: 'Load older rounds' }))
  await act(async () => {
    if (outcome === 'resolve') oldResolve({ entries: rounds('stale'), hasMore: false })
    else oldReject(Error('stale error'))
  })
  expect(container.querySelectorAll('.historyHub-row')).toHaveLength(1)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('button', { name: /Loading/i }).disabled).toBe(true)
  await act(async () => newResolve({ entries: rounds('fresh'), hasMore: true }))
  expect(container.querySelectorAll('.historyHub-row')).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Load older rounds' }).disabled).toBe(false)
  unmount()
})

test("placement points are labelled separately while legacy rows retain RR", () => {
  const history = [
    { ...rounds("placement")[0], progressionMode: "ranked", rankResultKind: "placement", rankDelta: 120 },
    { ...rounds("rr")[0], progressionMode: "ranked", rankResultKind: "rr", rankDelta: 14 },
    { ...rounds("legacy")[0], progressionMode: "ranked", rankResultKind: null, rankDelta: 9 },
  ]
  render(<MemoryRouter><HistoryPage roundHistory={history} /></MemoryRouter>)
  expect(screen.getAllByText("+120 placement points").length).toBeGreaterThan(0)
  expect(screen.queryByText("+120 RR")).toBeNull()
  expect(screen.getAllByText("+14 RR").length).toBeGreaterThan(0)
  expect(screen.getAllByText("+9 RR").length).toBeGreaterThan(0)
})

test("selected scorecard preserves zero reaction times and leaves missing metrics empty", () => {
  const history = [
    rounds("latest")[0],
    { ...rounds("peak")[0], score: 300, bestReactionMs: 0 },
  ]
  const view = (rows) => <MemoryRouter><HistoryPage roundHistory={rows} careerBestScore={300} /></MemoryRouter>
  const { container, rerender } = render(view(history))
  fireEvent.click(container.querySelectorAll(".historyHub-row")[1])
  expect(screen.getByText("0 ms")).toBeTruthy()
  rerender(view([history[0], { ...history[1], bestReactionMs: null }]))
  expect(screen.queryByText("0 ms")).toBeNull()
  expect(screen.getByText("\u2014", { selector: ".historyHub-stats dd" })).toBeTruthy()
})


test("history content leaves the main landmark to Layout", () => {
  const { container } = render(page("first"))
  expect(container.querySelector(".historyHub-body")).toBeTruthy()
  expect(container.querySelector("main")).toBeNull()
})

test("clearing a mode filter keeps the active card on its page", () => {
  const history = Array.from({ length: 9 }, (_, index) => ({
    ...rounds(String(index))[0], score: 900 - index, modeId: index === 7 ? "easy" : "normal",
  }))
  const { container } = render(<MemoryRouter><HistoryPage roundHistory={history} /></MemoryRouter>)
  fireEvent.click(screen.getByRole("button", { name: "Practice", exact: true }))
  fireEvent.click(screen.getByRole("button", { name: "All modes" }))
  expect(container.querySelector(".historyHub-score").textContent).toBe("893")
  expect(container.querySelector(".historyHub-row[aria-pressed=true] .historyHub-rowScore").textContent).toBe("893")
})

test("selected round details show Best reaction, Avg reaction, loadout snapshot, and cross-feature links", () => {
  const history = [{
    ...rounds("detailed")[0],
    bestReactionMs: 215,
    avgReactionMs: 288,
    loadoutSnapshot: {
      loadoutId: "tempo",
      loadoutName: "Tempo Control",
      moduleIds: { tempoCoreId: "tempo_steady" },
      powerupIds: [],
    },
  }]
  render(<MemoryRouter><HistoryPage roundHistory={history} /></MemoryRouter>)

  expect(screen.getByText("Best reaction")).toBeTruthy()
  expect(screen.getByText("215 ms")).toBeTruthy()
  expect(screen.getByText("Avg reaction")).toBeTruthy()
  expect(screen.getByText("288 ms")).toBeTruthy()
  expect(screen.getByText("Tempo Control")).toBeTruthy()
  expect(screen.getByRole("link", { name: /Armory/i }).getAttribute("href")).toBe("/armory")
  expect(screen.getByRole("link", { name: /Profile/i }).getAttribute("href")).toBe("/profile")
})

test("selecting a round from the log reveals an offscreen selected card and marks the active row", () => {
  const history = [
    { ...rounds("first")[0], score: 200 },
    { ...rounds("second")[0], score: 450 },
  ]
  const { container } = render(<MemoryRouter><HistoryPage roundHistory={history} /></MemoryRouter>)
  const selectedWrap = container.querySelector(".historyHub-selectedWrap")
  const scrollIntoView = vi.fn()
  selectedWrap.scrollIntoView = scrollIntoView
  selectedWrap.getBoundingClientRect = () => ({ top: -180, bottom: 20, left: 0, right: 320, width: 320, height: 200 })

  const rows = container.querySelectorAll(".historyHub-row")
  fireEvent.click(rows[1])
  expect(scrollIntoView).toHaveBeenCalledTimes(1)
  expect(rows[1].getAttribute("aria-pressed")).toBe("true")
  expect(rows[1].querySelector(".historyHub-selectedTag").textContent).toBe("Viewing")
})
