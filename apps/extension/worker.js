const endpoint = "http://127.0.0.1:3000/api/v1/extension/";
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
function validReply(type, result) {
  switch (type) {
    case "pair":
      return typeof result.token === "string" && !!result.token;
    case "fields":
      return (
        !!result.values &&
        typeof result.values === "object" &&
        !Array.isArray(result.values)
      );
    case "status":
      return (
        typeof result.mode === "string" &&
        typeof result.autofill === "boolean" &&
        typeof result.matching === "boolean"
      );
    case "capture":
      return Number.isInteger(result.id);
    case "check":
      return Object.hasOwn(result, "score");
    default:
      return false;
  }
}
async function execute({ type, data }) {
  if (!["pair", "capture", "fields", "check", "status"].includes(type))
    throw Error("Unknown operation");
  const headers = { "Content-Type": "application/json" };
  if (type !== "pair") {
    const { token } = await chrome.storage.local.get("token");
    if (!token) throw Error("Pair your workspace first.");
    headers.Authorization = "Bearer " + token;
  }
  const response = await fetch(endpoint + type, {
    method: "POST",
    headers,
    body: JSON.stringify(data),
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(8000),
  });
  const result = await response.json().catch(() => null);
  if (
    !result ||
    typeof result !== "object" ||
    (response.ok && !validReply(type, result))
  )
    throw Error(
      "HTTP " +
        response.status +
        " · Unexpected response from port 3000. Run npm run doctor and check that ApplyPilot owns this port.",
    );
  if (!response.ok) {
    if (
      response.status === 401 &&
      type !== "pair" &&
      (await chrome.storage.local.get("token")).token ===
        headers.Authorization.slice(7)
    ) {
      await chrome.storage.local.remove("token");
      await chrome.storage.session?.clear();
    }
    throw Error(
      Array.isArray(result.detail)
        ? result.detail
            .map(
              (d) =>
                (d?.loc?.at?.(-1) || "Request") +
                " — " +
                (d?.msg || "Check the supplied details."),
            )
            .join(", ")
        : result.detail ||
            "HTTP " + response.status + " · Update the local app and retry.",
    );
  }
  if (type === "pair") {
    await chrome.storage.session?.clear();
    await chrome.storage.local.set({ token: result.token });
    return { paired: true };
  }
  return result;
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    ![
      chrome.runtime.getURL("popup.html"),
      chrome.runtime.getURL("popup.html?toolbar"),
    ].includes(sender.url)
  )
    return false;
  execute(message)
    .then(respond)
    .catch((err) =>
      respond({
        error:
          err instanceof TypeError || err.name === "TimeoutError"
            ? "Cannot reach 127.0.0.1:3000. Run npm run doctor, check Chrome site access for 127.0.0.1 and retry."
            : err.message,
      }),
    );
  return true;
});

if (chrome.sidePanel) {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch(console.error);
  chrome.tabs.onRemoved.addListener((id) =>
    chrome.storage.session.remove("job:" + id),
  );
}
