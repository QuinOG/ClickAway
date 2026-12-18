import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, useNavigate } from "react-router-dom"
import { describe, expect, test, vi } from "vitest"

import Navbar from "../src/components/Navbar.jsx"

function renderShell(pathname = "/game", props = {}) {
  render(
    <MemoryRouter initialEntries={[pathname]}>
      <Navbar
        isAuthed
        playerUsername="Player"
        rankProgress={{ tierLabel: "Unranked", isUnranked: true }}
        {...props}
      />
      <button type="button">Outside shell</button>
    </MemoryRouter>
  )
}

describe("Application shell navigation", () => {
  test("closes the keyboard identity popover when focus leaves its scope", async () => {
    const user = userEvent.setup()
    renderShell("/game", { onLogout: vi.fn() })

    const identityTrigger = document.querySelector(".shellIdentityButton")
    await user.click(identityTrigger)
    const playerDialog = screen.getByRole("dialog", { name: "Player player details" })
    expect(playerDialog).not.toBeNull()

    await user.tab()
    expect(document.activeElement).toBe(within(playerDialog).getByRole("link", {
      name: "Open full profile",
    }))
    await user.tab()
    expect(document.activeElement).toBe(within(playerDialog).getByRole("button", { name: "Log out" }))
    await user.tab()
    await waitFor(() => expect(screen.queryByRole("dialog", {
      name: "Player player details",
    })).toBeNull())
  })

  test("logs out from the identity preview and closes it", async () => {
    const user = userEvent.setup()
    const onLogout = vi.fn()
    renderShell("/game", { onLogout })
    await user.click(document.querySelector(".shellIdentityButton"))
    await user.click(screen.getByRole("button", { name: "Log out" }))
    expect(onLogout).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  test("keeps a More-only deep link named and current inside the mobile sheet", async () => {
    const user = userEvent.setup()
    renderShell("/history", { pendingDuelCount: 2 })

    const moreTrigger = screen.getByRole("button", { name: "History" })
    expect(moreTrigger.getAttribute("aria-current")).toBe("page")
    expect(moreTrigger.querySelector(".navPendingBadge")).toBeNull()
    await user.click(moreTrigger)

    const moreSheet = screen.getByRole("dialog", { name: "More" })
    const duelsLink = within(moreSheet).getByRole("link", { name: "Duels" })
    expect(duelsLink.querySelector(".navPendingBadge")).not.toBeNull()
    const historyLink = within(moreSheet).getByRole("link", { name: "History" })
    expect(historyLink.getAttribute("aria-current")).toBe("page")
  })
})

function NavigationControls() {
  const navigate = useNavigate()
  return <>
    <button onClick={() => navigate("/help")}>Navigate away</button>
    <button onClick={() => navigate(-1)}>Go back</button>
  </>
}

test("returning to a route does not reopen its old More menu", async () => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={["/game"]}>
    <Navbar isAuthed />
    <NavigationControls />
  </MemoryRouter>)
  await user.click(screen.getByRole("button", { name: "More" }))
  expect(screen.getByRole("dialog", { name: "More" })).not.toBeNull()
  fireEvent.click(screen.getByText("Navigate away"))
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "More" })).toBeNull())
  fireEvent.click(screen.getByText("Go back"))
  expect(screen.queryByRole("dialog", { name: "More" })).toBeNull()
})

test("a live round dismisses More without reopening it afterward", async () => {
  const user = userEvent.setup()
  const shell = (collapsed) => <MemoryRouter><Navbar isAuthed isCollapsed={collapsed} /></MemoryRouter>
  const { rerender } = render(shell(false))
  await user.click(screen.getByRole("button", { name: "More" }))
  expect(screen.getByRole("dialog", { name: "More" })).not.toBeNull()
  rerender(shell(true))
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "More" })).toBeNull())
  rerender(shell(false))
  expect(screen.queryByRole("dialog", { name: "More" })).toBeNull()
})


test("identity trigger toggles closed and focus alone leaves it closed", async () => {
  const user = userEvent.setup()
  renderShell()
  const trigger = document.querySelector(".shellIdentityButton")
  trigger.focus()
  expect(screen.queryByRole("dialog")).toBeNull()
  await user.click(trigger)
  expect(screen.getByRole("dialog")).toBeTruthy()
  await user.click(trigger)
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("clicking identity pass content keeps the popover open", async () => {
  const user = userEvent.setup()
  renderShell()
  await user.click(document.querySelector(".shellIdentityButton"))
  await user.click(screen.getByText("Ranked", { selector: ".idPassLabel" }))
  expect(screen.getByRole("dialog")).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole("dialog"))
  await user.click(screen.getByRole("button", { name: "Outside shell" }))
  expect(screen.queryByRole("dialog")).toBeNull()
})
