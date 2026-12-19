import { act, renderHook } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"
import { useGoldTargetWindow } from "../src/features/game/hooks/useGoldTargetWindow.js"
afterEach(() => vi.useRealTimers())

test("Gold expiry follows the round clock without intermediate parent renders", () => {
  vi.useFakeTimers()
  let now = 500
  let renders = 0
  const spawn = { isGold: true, spawnedAtMs: 0 }
  const clock = () => now
  const { result } = renderHook(() => {
    renders++
    return useGoldTargetWindow(spawn, true, clock)
  })
  expect(result.current.goldRemainingMs).toBe(1000)
  act(() => vi.advanceTimersByTime(500))
  expect(renders).toBe(1)
  now = 1600
  act(() => document.dispatchEvent(new Event("visibilitychange")))
  expect(result.current.goldRemainingMs).toBe(0)
  expect(renders).toBe(2)
})

test("replacing a spawn cancels its old expiry", () => {
  vi.useFakeTimers()
  let now = 0
  const clock = () => now
  const { result, rerender, unmount } = renderHook(({ spawn }) => useGoldTargetWindow(spawn, true, clock), {
    initialProps: { spawn: { isGold: true, spawnedAtMs: 0 } },
  })
  now = 1000
  rerender({ spawn: { isGold: true, spawnedAtMs: 1000 } })
  act(() => vi.advanceTimersByTime(1500))
  expect(result.current.goldRemainingMs).toBe(1500)
  now = 2500
  act(() => window.dispatchEvent(new Event("focus")))
  expect(result.current.goldRemainingMs).toBe(0)
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
