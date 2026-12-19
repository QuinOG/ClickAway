import { launchReport } from "../utils/launchReport.js"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { accountRequest } from "../services/clickAwayHttpApiClient.js"
import { countsEnabled, setCountsEnabled } from "../services/launchMetrics.js"
import "./support.css"

function AdminPanel() {
  const [queue, setQueue] = useState([])
  const [report, setReport] = useState(null)
  const [error, setError] = useState("")
  useEffect(() => {
    accountRequest("get", "/admin/support").then(data => setQueue(data.requests)).catch(e => setError(e.message))
    accountRequest("get", "/admin/launch").then(data => setReport(data.rows)).catch(e => setError(e.message))
  }, [])

  async function resolve(id) {
    try {
      await accountRequest("post", "/admin/support/" + id + "/resolve")
      setQueue(items => items.filter(item => item.id !== id))
    } catch (e) { setError(e.message) }
  }

  return <>
    <section>
      <h2>Open requests ({queue.length})</h2>
      {error && <p role="alert">{error}</p>}
      {queue.map(item => <article key={item.id}>
        <h3>#{item.id} {item.category} from {item.username} (ID {item.user_id})</h3>
        <p>{new Date(item.submitted_at).toLocaleDateString()} {item.details}</p>
        <button onClick={() => resolve(item.id)}>Close and erase details</button>
      </article>)}
      <small>Oldest 50 shown. Process deletion separately before closing a request.</small>
    </section>
    <section>
      <h2>Guest traffic over 30 days</h2>
      {report?.length === 0 && <p>Waiting for first visits.</p>}
      {report?.length > 0 && launchReport(report).map(stats => <article key={stats.source}>
        <h3>{stats.source}</h3>
        <p>{stats.visit || 0} visits, {stats.start || 0} starts, {stats.finish || 0} finishes,
          {" "}{stats.replay || 0} second starts, {stats.signup || 0} signups, {stats.share || 0} shares.</p>
        <p>Hit 15 in their first challenge round {stats.goal_met || 0} of {(stats.goal_met || 0) + (stats.goal_missed || 0)}.</p>
        <p>Next day returns {stats.returned || 0} of {stats.eligible || 0}. Start errors {stats.start_error || 0}. Save errors {stats.save_error || 0}.</p>
        <strong>{stats.advice}</strong>
      </article>)}
      <small>Approximate browser counts by first visit date in UTC. Next day comparisons exclude today and yesterday.</small>
    </section>
  </>
}

export default function SupportPage({ signedIn, admin }) {
  const [settings, setSettings] = useState(null)
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState("")
  const [category, setCategory] = useState("abuse")
  const [enabled, setEnabled] = useState(countsEnabled)
  useEffect(() => {
    document.title = "Privacy and support | ClickAway"
    if (signedIn) accountRequest("get", "/account/settings").then(setSettings).catch(e => setNotice(e.message))
  }, [signedIn])

  function submit(path, done) {
    return async event => {
      event.preventDefault()
      const form = event.currentTarget
      setNotice("")
      setBusy(true)
      try {
        const data = await accountRequest("post", path, Object.fromEntries(new FormData(form)))
        form.reset()
        done(data)
      } catch (error) { setNotice(error.message) }
      finally { setBusy(false) }
    }
  }

  async function toggleMute() {
    setBusy(true)
    try {
      const { muted } = await accountRequest("put", "/account/duels", { muted: !settings.muted })
      setSettings({ ...settings, muted })
      setNotice(muted ? "New duels muted." : "Duels enabled.")
    } catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  return <main className="supportScreen">
    <div>
      <Link to="/">Back to ClickAway</Link>
      <h1>Privacy and support</h1>
      {notice && <p className="supportStatus" role="status">{notice}</p>}
      {!signedIn ? <section>
        <h2>Reset your password</h2>
        <p>Use the code you saved in account settings. Without a code or your password we cannot verify ownership.</p>
        <form onSubmit={submit("/auth/reset", () => setNotice("Password changed. Log in again and create a new recovery code."))}>
          <label>Username<input name="username" autoComplete="username" required /></label>
          <label>Recovery code<input type="password" name="code" autoComplete="off" required /></label>
          <label>New password<input name="password" type="password" autoComplete="new-password" required /></label>
          <small>Use at least 8 characters and a symbol.</small>
          <button disabled={busy}>Reset password</button>
        </form>
        <Link to="/login">Log in</Link> to send a report, mute duels or request account deletion.
      </section> : <>
        {admin && <AdminPanel />}
        <section>
          <h2>Duels and reports</h2>
          <button type="button" disabled={!settings || busy} onClick={toggleMute}>{settings?.muted ? "Allow new duels" : "Mute new duels"}</button>
          <form onSubmit={submit("/support", data => setNotice("Request #" + data.id + " received for review."))}>
            <div><label htmlFor="support-category">Request</label><select id="support-category" name="category" value={category} onChange={e => setCategory(e.target.value)}>
              <option value="abuse">Report a player</option>
              <option value="bug">Report a bug</option>
              <option value="deletion">Request account deletion</option>
            </select></div>
            {category === "deletion" ? <p>An admin will review your request to permanently remove this account, scores and replays. Sending a request does not delete anything immediately.</p>
              : <label>Details<textarea name="details" maxLength={600} required placeholder="Include the player name and what happened. Leave out personal information." /></label>}
            <button disabled={busy}>Send request</button>
          </form>
        </section>
        <section>
          <h2>Account recovery</h2>
          <p>Save a single use code in a password manager. Creating a new code replaces your old one. Logging out signs you out on all devices.</p>
          <form onSubmit={submit("/account/code", data => {
            setCode(data.code)
            setSettings({ ...settings, hasCode: true })
          })}>
            <label>Current password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button disabled={busy || !settings}>{settings?.hasCode ? "Replace recovery code" : "Create recovery code"}</button>
          </form>
          {code && <p role="status">Save now. This code is only shown once. <code>{code}</code></p>}
        </section>
      </>}
      <section>
        <h2>What we store</h2>
        <p>A session cookie keeps you signed in for up to seven days. Guests have private replays. Expired guests and their progress are removed in batches as new guests join.</p>
        <p>Creating an account makes your username, scores and replays public, including guest runs you keep. Replays record game actions, target coordinates and timing. Use a nickname. We store password and recovery code hashes, game progress and duel history.</p>
        <p>Admins can read reports and deletion requests. Details are erased when a request closes. Never send passwords or codes in a report.</p>
        <p>We use temporary hashed request limits and aggregate play counts. Your browser remembers the campaign and steps for a seven day measurement window. Counts contain no username or visitor ID. Hosting providers may log requests.</p>
        <label><input type="checkbox" checked={enabled} onChange={e => {
          try {
            setCountsEnabled(e.target.checked)
            setEnabled(countsEnabled())
            setNotice(countsEnabled() ? "Counting enabled." : "Counting off. Browser privacy signals take priority.")
          } catch { setNotice("Browser storage unavailable. Counting is off.") }
        }} /> Allow anonymous play counts in this browser</label>
      </section>
    </div>
  </main>
}
