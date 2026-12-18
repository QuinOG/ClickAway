import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { describe, expect, test, vi } from "vitest"

import LoginPage from "../src/pages/LoginPage.jsx"
import SignupPage from "../src/pages/SignupPage.jsx"

function renderPage(page) {
  return render(<MemoryRouter>{page}</MemoryRouter>)
}

describe("Branded auth arrival", () => {
  test.each([
    ["login", new Error("Login unavailable"), "Login unavailable"],
    ["login", null, "Unable to log in with those details."],
    ["signup", new Error("Signup unavailable"), "Signup unavailable"],
    ["signup", null, "Unable to create account."],
  ])("re-enables %s after rejection with %s", async (mode, error, expectedMessage) => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockRejectedValue(error)
    render(
      <MemoryRouter initialEntries={[`/${mode}`]}>
        <Routes>
          <Route path={`/${mode}`} element={mode === "login"
            ? <LoginPage onLogin={onSubmit} />
            : <SignupPage onSignup={onSubmit} />} />
          <Route path="/game" element={<p>Game destination</p>} />
        </Routes>
      </MemoryRouter>
    )

    await user.type(screen.getByLabelText("Username"), "deadeye")
    const password = mode === "signup" ? "Bridge7!Harbor42" : "precision123"
    await user.type(screen.getByLabelText("Password"), password)
    if (mode === "signup") {
      await user.type(screen.getByLabelText("Confirm Password"), password)
    }
    const buttonName = mode === "login" ? "Enter arena" : "Create account"
    await user.click(screen.getByRole("button", { name: buttonName }))

    expect((await screen.findByRole("alert")).textContent).toBe(expectedMessage)
    expect(onSubmit).toHaveBeenCalledWith("deadeye", password)
    expect(screen.getByRole("button", { name: buttonName }).disabled).toBe(false)
    expect(screen.getByLabelText("Username").disabled).toBe(false)
    expect(screen.getByLabelText("Password").disabled).toBe(false)
    if (mode === "signup") {
      expect(screen.getByLabelText("Confirm Password").disabled).toBe(false)
    }
    expect(screen.queryByText("Game destination")).toBeNull()
  })

  test.each([
    ["login", LoginPage, /welcome back/i],
    ["signup", SignupPage, /get your pass/i],
  ])("personalizes the %s ticket and resets it when cleared", async (mode, Page, heading) => {
    const user = userEvent.setup()
    renderPage(<Page onLogin={vi.fn()} onSignup={vi.fn()} />)

    expect(screen.getByRole("heading", { level: 1, name: heading })).not.toBeNull()
    const username = screen.getByLabelText("Username")
    expect(screen.getByLabelText("Password")).not.toBeNull()
    expect(screen.getByText(/^arena pass$/i)).not.toBeNull()
    await user.type(username, "Pilot123")
    expect(screen.getByText("Pilot123")).not.toBeNull()
    await user.clear(username)
    expect(screen.queryByText("Pilot123")).toBeNull()
    expect(screen.getByText(/^arena pass$/i)).not.toBeNull()
  })

  test("does not submit signup values outside the server validation limits", async () => {
    const user = userEvent.setup()
    const onSignup = vi.fn()
    renderPage(<SignupPage onSignup={onSignup} />)
    expect(screen.getByLabelText("Username").maxLength).toBe(24)
    expect(screen.getByText("3-24 characters. Shown on your profile and leaderboard.")).not.toBeNull()

    await user.type(screen.getByLabelText("Username"), "ab")
    await user.type(screen.getByLabelText("Password"), "short")
    await user.type(screen.getByLabelText("Confirm Password"), "short")
    await user.click(screen.getByRole("button", { name: "Create account" }))

    expect(onSignup).not.toHaveBeenCalled()
    expect(screen.getByText("Username must be at least 3 characters.")).not.toBeNull()
    expect(screen.getByText(/Use at least 8 characters and a symbol/)).not.toBeNull()
  })

  test("signup feedback follows the policy and never silently truncates pasted passwords", async () => {
    const user = userEvent.setup()
    const onSignup = vi.fn()
    renderPage(<SignupPage onSignup={onSignup} />)
    const password = screen.getByLabelText("Password")
    expect(screen.getByText(/Use at least 8 characters and a symbol/)).not.toBeNull()
    await user.type(screen.getByLabelText("Username"), "DeadEye")
    await user.type(password, "Password123456!")
    expect(screen.getByText(/too common/)).not.toBeNull()
    await user.type(screen.getByLabelText("Confirm Password"), "Password123456!")
    await user.click(screen.getByRole("button", { name: "Create account" }))
    expect(onSignup).not.toHaveBeenCalled()

    await user.clear(password)
    await user.paste("Bridge7!Harbor42")
    expect(screen.getByText("Password meets the requirements.")).not.toBeNull()
    await user.paste("x".repeat(57))
    expect(password.value.length).toBe(73)
    expect(screen.getByText(/72 bytes/)).not.toBeNull()
    expect(screen.queryByText("Password meets the requirements.")).toBeNull()
  })

  test("preserves password visibility and announced API errors", async () => {
    const user = userEvent.setup()
    const onLogin = vi.fn().mockResolvedValue({
      ok: false,
      error: "Too many attempts. Wait a moment, then try again.",
    })
    renderPage(<LoginPage onLogin={onLogin} />)

    const password = screen.getByLabelText("Password")
    expect(password.type).toBe("password")
    await user.click(screen.getByRole("button", { name: "Show password" }))
    expect(password.type).toBe("text")

    await user.type(screen.getByLabelText("Username"), "deadeye")
    await user.type(password, "precision123")
    await user.click(screen.getByRole("button", { name: "Enter arena" }))

    expect((await screen.findByRole("alert")).textContent).toContain("Too many attempts")
  })
})
