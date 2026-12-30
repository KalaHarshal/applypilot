import { useState, useEffect, useRef } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Copy } from "lucide-react";
import { fresh, parseSpace, type Space } from "./model";
import { Brand, Landscape } from "./home";
export type Account = {
  username: string;
  revision: string;
  space: Space;
  recovery?: string;
};
export async function request(
  action: string,
  values: Record<string, unknown> = {},
) {
  const res = await fetch("/api/account", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-ApplyPilot": "1" },
    body: JSON.stringify({ action, ...values }),
    signal: AbortSignal.timeout(22000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    if (action === "session" && res.status === 401) return null;
    throw Error(
      data?.error || "Could not reach the account service. Please retry.",
    );
  }
  return data;
}
export function hydrate(data: Account): Account {
  return {
    ...data,
    space: data.space ? parseSpace(JSON.stringify(data.space)) : fresh(),
  };
}
export function useSave(account: Account | null) {
  const [status, set] = useState(account ? "Saved" : "Guest");
  const pending = useRef<Space | null>(null),
    busy = useRef(false),
    revision = useRef(account?.revision),
    timer = useRef<number>(0);
  async function flush() {
    if (!account || busy.current || !pending.current) return;
    const next = pending.current;
    busy.current = true;
    set("Saving…");
    try {
      const data = await request("save", {
        username: account.username,
        revision: revision.current,
        space: next,
      });
      revision.current = data.revision;
      if (pending.current === next) {
        pending.current = null;
        set("Saved");
      } else timer.current = window.setTimeout(flush, 1200);
    } catch (e) {
      set((e as Error).message);
    } finally {
      busy.current = false;
    }
  }
  function queue(space: Space) {
    pending.current = space;
    set("Saving…");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 1300);
  }
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (pending.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      clearTimeout(timer.current);
    };
  }, []);
  return { queue, status, flush, revision };
}
export function Auth({
  mode,
  enter,
}: {
  mode: string;
  enter: (a: Account) => void;
}) {
  const register = mode === "#signup",
    recover = mode === "#recover";
  const [visible, show] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [result, ready] = useState<Account>(),
    [copied, mark] = useState(false);
  const title = register
    ? "Create account"
    : recover
      ? "Reset password"
      : "Sign in";
  return (
    <div className="authShell">
      <section>
        <Brand />
        <div className="authBody">
          {result ? (
            <>
              <KeyRound />
              <h1>Save your recovery code</h1>
              <p>
                Store this code with your username in a password manager. It’s
                shown once and is required to reset your password.
              </p>
              <code>{result.recovery}</code>
              <button
                className="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.recovery!);
                    mark(true);
                  } catch {
                    warn("Select and copy the code manually.");
                  }
                }}
              >
                <Copy />
                {copied ? "Copied" : "Copy code"}
              </button>
              <button className="primary" onClick={() => enter(result)}>
                I saved it · Open workspace <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <h1>
                {register
                  ? "Start your search"
                  : recover
                    ? "Reset password"
                    : "Welcome back"}
              </h1>
              <p>
                {register
                  ? "Save jobs and résumé drafts across devices."
                  : recover
                    ? "Use the private code you saved at registration."
                    : "Sign in to your ApplyPilot workspace."}
              </p>
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy) return;
                  const { username, password, repeat, code } =
                    Object.fromEntries(new FormData(e.currentTarget));
                  if (repeat && repeat !== password)
                    return warn("Passwords do not match.");
                  wait(true);
                  warn("");
                  try {
                    const data = hydrate(
                      await request(mode.slice(1), {
                        username,
                        password,
                        code,
                      }),
                    );
                    if (data.recovery) ready(data);
                    else enter(data);
                  } catch (e) {
                    warn((e as Error).message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                <label>
                  Username
                  <input
                    autoComplete="username"
                    name="username"
                    required
                    minLength={3}
                    maxLength={32}
                    placeholder="Your username"
                  />
                  {register && (
                    <small>3–32 letters, numbers, hyphens or underscores</small>
                  )}
                </label>
                {recover && (
                  <label>
                    Recovery code
                    <input name="code" required autoComplete="off" />
                  </label>
                )}
                <label>
                  {recover ? "New password" : "Password"}
                  <span className="secret">
                    <input
                      autoComplete={
                        register || recover
                          ? "new-password"
                          : "current-password"
                      }
                      name="password"
                      type={visible ? "text" : "password"}
                      required
                      minLength={12}
                      maxLength={128}
                      placeholder="At least 12 characters"
                    />
                    <button
                      type="button"
                      aria-label={visible ? "Hide password" : "Show password"}
                      onClick={() => show(!visible)}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                    </button>
                  </span>
                </label>
                {register || recover ? (
                  <label>
                    Confirm password
                    <input
                      autoComplete="new-password"
                      name="repeat"
                      type={visible ? "text" : "password"}
                      required
                      minLength={12}
                      maxLength={128}
                    />
                  </label>
                ) : (
                  <a className="accent" href="#recover">
                    Forgot password?
                  </a>
                )}
                {register && (
                  <small>
                    Your account data is stored on the server. Guest data stays
                    on this device until you import it.
                  </small>
                )}
                <button className="primary" disabled={busy}>
                  {busy ? "Please wait…" : title}
                  <ArrowRight />
                </button>
              </form>
              <p>
                {register || recover
                  ? "Already registered? "
                  : "New to ApplyPilot? "}
                <a
                  className="accent"
                  href={register || recover ? "#login" : "#signup"}
                >
                  {register || recover ? "Sign in" : "Sign up"}
                </a>
              </p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </section>
      <div className="authArt">
        <h2>
          Every application
          <br />
          has a <em>next step.</em>
        </h2>
        <Landscape />
      </div>
    </div>
  );
}
