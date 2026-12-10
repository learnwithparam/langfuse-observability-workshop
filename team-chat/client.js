// New messages appear without a reload: when the server says something changed, ask for the page
// again and swap the screen in.

const app = document.getElementById("app");
let myName = localStorage.getItem("team-chat-name") || "On-call";

function wearName() {
  const who = document.getElementById("who");
  if (who) who.value = myName;
  for (const input of document.querySelectorAll("[data-who]")) input.value = myName;
}

async function refresh() {
  const response = await fetch(location.href, { signal: AbortSignal.timeout(10_000) });
  const next = new DOMParser().parseFromString(await response.text(), "text/html");
  app.replaceChildren(...next.getElementById("app").childNodes);
  wearName();
}

app.addEventListener("input", (event) => {
  if (event.target.id !== "who") return;
  myName = event.target.value.trim() || "On-call";
  localStorage.setItem("team-chat-name", myName);
  for (const input of document.querySelectorAll("[data-who]")) input.value = myName;
});

app.addEventListener("click", (event) => {
  if (event.target.closest("[data-menu]")) app.classList.toggle("menu-open");
});

new EventSource("/events").addEventListener("changed", refresh);
wearName();
