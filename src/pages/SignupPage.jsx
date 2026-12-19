import { useState } from "react"
import toast from "react-hot-toast"
import { Link, useNavigate } from "react-router-dom"

import AuthInputField from "../components/auth/AuthInputField.jsx"
import AuthArenaArrival from "../components/auth/AuthArenaArrival.jsx"
import { ActionButton } from "../components/ui/index.js"
import { PASSWORD_GUIDANCE, PASSWORD_MIN_LENGTH, validatePassword } from "../utils/passwordPolicy.js"

function getUsernameError(username = "") {
  const trimmedUsername = username.trim()
  if (!trimmedUsername) return "Choose a username."
  if (trimmedUsername.length < 3) return "Username must be at least 3 characters."
  if (trimmedUsername.length > 24) return "Username must be 24 characters or less."
  return ""
}

function getConfirmPasswordError(password = "", confirmPassword = "") {
  if (!confirmPassword) return "Re-enter your password."
  if (password !== confirmPassword) return "Passwords must match."
  return ""
}

function getUsernameHint(username = "", shouldShowValidation = false) {
  const trimmedUsername = username.trim()

  if (shouldShowValidation && !trimmedUsername) {
    return { text: getUsernameError(username), tone: "error" }
  }

  if (!trimmedUsername) {
    return {
      text: "3-24 characters. Name, scores and replays are public.",
      tone: "guide",
    }
  }

  if (trimmedUsername.length < 3) {
    return {
      text: "Username must be at least 3 characters.",
      tone: "warning",
    }
  }

  return { text: "Your name, scores and replays will be public.", tone: "success" }
}

function getConfirmPasswordHint(password = "", confirmPassword = "", shouldShowValidation = false) {
  if (shouldShowValidation && !confirmPassword) {
    return { text: getConfirmPasswordError(password, confirmPassword), tone: "error" }
  }

  if (!confirmPassword) {
    return {
      text: "Type the same password again to confirm it.",
      tone: "neutral",
    }
  }

  if (password !== confirmPassword) {
    return { text: "Passwords do not match yet.", tone: "error" }
  }

  return { text: "Passwords match.", tone: "success" }
}

export default function SignupPage({ onSignup, hasGuestProgress }) {
  const navigate = useNavigate()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [submitError, setSubmitError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [touchedFields, setTouchedFields] = useState({
    username: false,
    password: false,
    confirmPassword: false,
  })
  const [hasSubmitted, setHasSubmitted] = useState(false)

  const shouldShowUsernameValidation = touchedFields.username || hasSubmitted
  const shouldShowPasswordValidation = touchedFields.password || hasSubmitted
  const shouldShowConfirmValidation = touchedFields.confirmPassword || hasSubmitted
  const usernameError = shouldShowUsernameValidation ? getUsernameError(username) : ""
  const passwordIssue = validatePassword(password)
  const passwordError = shouldShowPasswordValidation ? passwordIssue : ""
  const confirmPasswordError = shouldShowConfirmValidation
    ? getConfirmPasswordError(password, confirmPassword)
    : ""
  const usernameHint = getUsernameHint(username, shouldShowUsernameValidation)
  const passwordHint = !password
    ? { text: PASSWORD_GUIDANCE, tone: "guide" }
    : passwordIssue
      ? { text: passwordIssue, tone: "warning" }
      : { text: "Password meets the requirements.", tone: "success" }
  const confirmPasswordHint = getConfirmPasswordHint(
    password,
    confirmPassword,
    shouldShowConfirmValidation
  )

  function markFieldTouched(fieldName) {
    setTouchedFields((currentFields) => (
      currentFields[fieldName]
        ? currentFields
        : { ...currentFields, [fieldName]: true }
    ))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setHasSubmitted(true)

    if (
      isSubmitting ||
      getUsernameError(username) ||
      passwordIssue ||
      getConfirmPasswordError(password, confirmPassword)
    ) {
      return
    }

    setIsSubmitting(true)
    try {
      const signupResult = await onSignup?.(username.trim(), password)
      if (signupResult?.ok === false) {
        setSubmitError(signupResult.error || "Unable to create account.")
        return
      }

      setSubmitError("")
      if (hasGuestProgress) toast.success("Guest progress saved to your account.")
      navigate("/game")
    } catch (error) {
      setSubmitError(error?.message || "Unable to create account.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthArenaArrival mode="signup" name={username}>
      <form onSubmit={handleSubmit} className="authStubForm" noValidate>
        {hasGuestProgress && <p className="guestAuthNote">Keep your guest scores, coins and XP. Your replays will be public under your new name.</p>}
        <AuthInputField
          label="Username"
          name="username"
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setSubmitError("")
          }}
          onBlur={() => markFieldTouched("username")}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Choose a username"
          error={usernameError}
          hint={usernameHint.text}
          hintTone={usernameHint.tone}
          autoFocus
          required
          minLength={3}
          maxLength={24}
          disabled={isSubmitting}
        />

        <AuthInputField
          label="Password"
          name="password"
          type="password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setSubmitError("")
          }}
          onBlur={() => markFieldTouched("password")}
          autoComplete="new-password"
          placeholder="Create a password"
          error={passwordError}
          hint={passwordHint.text}
          hintTone={passwordHint.tone}
          required
          minLength={PASSWORD_MIN_LENGTH}
          disabled={isSubmitting}
        />

        <AuthInputField
          label="Confirm Password"
          name="confirmPassword"
          type="password"
          value={confirmPassword}
          onChange={(event) => {
            setConfirmPassword(event.target.value)
            setSubmitError("")
          }}
          onBlur={() => markFieldTouched("confirmPassword")}
          autoComplete="new-password"
          placeholder="Type it again"
          error={confirmPasswordError}
          hint={confirmPasswordHint.text}
          hintTone={confirmPasswordHint.tone}
          required
          minLength={PASSWORD_MIN_LENGTH}
          disabled={isSubmitting}
        />

        <ActionButton
          className="authStubCta"
          type="submit"
          intent="primary"
          size="lg"
          isLoading={isSubmitting}
          loadingLabel="Creating competitor…"
        >
          Create account
        </ActionButton>

        {submitError ? (
          <p className="authHint authHint-error authStubAlert" role="alert">
            {submitError}
          </p>
        ) : null}

        <Link className="authStubSwitch" to="/login">
          Already playing? <strong>Log in</strong>
        </Link>
        <div className="authOptions">
        <Link className="authStubSwitch" to="/guest"><strong>{hasGuestProgress ? "Back to guest play" : "Play as guest"}</strong></Link>
        <Link className="authStubSwitch" to="/support"><strong>Privacy</strong></Link>
        </div>
      </form>
    </AuthArenaArrival>
  )
}
