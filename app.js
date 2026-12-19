import "@fontsource/fraunces/latin-500.css";
import "@fontsource/fraunces/latin-400-italic.css";
import "@fontsource-variable/nunito-sans/index.css";
import "./style.css";
import {
  personalLinks,
  $,
  esc,
  same,
  short,
  fetchRow,
  size,
  init,
  state,
  tell,
  write,
} from "./session";
import { address } from "./deployment.json";
import { read, explorer } from "./chain";
import evidence from "./evidence/run.json";
import browser from "./evidence/browser.json";
const examples = [
  ...evidence.rows,
  ...browser.receipts.map((r) => ({
    ...r,
    method: "Browser · #" + r.state.id,
    slip: { outcome: "Browser · #" + r.state.id },
  })),
];
const letter = $("#letter");
let cards = [],
  current,
  loaded = false;
for (let i = 0; i < 33; i++) {
  const star = document.createElement("i");
  star.style.cssText =
    "top:" +
    (((i * 37) % 80) + 10) +
    "%;left:" +
    ((i * 23) % 95) +
    "%;width:3px;height:3px;animation-delay:-" +
    i / 5 +
    "s";
  $("#stars").append(star);
}
function show(title, html) {
  letter.innerHTML =
    '<form method="dialog"><button aria-label="Close">✕</button></form><h2>' +
    title +
    "</h2>" +
    html;
  if (!letter.open) letter.showModal();
  letter.scrollTop = 0;
}
function summary(r) {
  return (
    '<button class="card" data-id="' +
    r.id +
    '"><img class="stamp" src="./lake.png" alt=""><span><b>№ ' +
    r.id +
    "　·　" +
    (r.status === "SEALED" ? "SEALED" : "OPEN　" + r.lines.length + "/3") +
    "</b><i>" +
    esc(r.lines[0].line) +
    "</i></span></button>"
  );
}
function render() {
  $("#start").disabled = state.busy;
  if (loaded)
    $("#cards").innerHTML =
      cards.map(summary).join("") || "Be the first to write.";
  if (letter.open && $("#compose")) {
    const denied = current?.lines.some((l) => same(l.writer, state.account));
    $("#post").disabled = state.busy || denied;
    $("#post").textContent = denied
      ? "Another writer must continue"
      : state.busy
        ? "Awaiting consensus…"
        : !state.account
          ? "Connect Wallet"
          : state.network !== 61999
            ? "Switch network"
            : "Sign & send →";
  }
}
const messages = {
  UNCLEAR: "Describe one completed lantern transfer.",
  WRONG_HOLDER: "That character no longer holds the lantern.",
  EARLY_RETURN: "Visit the third friend before returning.",
  RETURN_REQUIRED: "The final handoff must go back to Fox.",
  DELIVERED: "Line delivered.",
};
function openCard(r = null, note = "") {
  current = r;
  const path = r?.path || ["fox"],
    last = path.at(-1),
    complete = r?.status === "SEALED";
  const targets =
    path.length === 3
      ? ["fox"]
      : ["rabbit", "heron"].filter((t) => !path.includes(t));
  const body = r
    ? r.lines
        .map(
          (l, i) =>
            '<p class="line">' +
            esc(l.line) +
            '<small title="' +
            l.writer +
            '">' +
            short(l.writer) +
            "　·　" +
            path[i] +
            " → " +
            path[i + 1] +
            "</small></p>",
        )
        .join("")
    : "<p>Start at the pier. In one English sentence, give the lantern to a new friend.</p>";
  show(
    r ? "Postcard № " + r.id : "Dear friend,",
    '<div class="route">' +
      path.join("　→　") +
      "</div>" +
      body +
      (complete
        ? '<p>Home again. Three voices, one sealed letter.</p><button id="save" class="gold">Save postcard ↓</button>'
        : '<form id="compose"><label>Pass from <b>' +
          last +
          "</b> to <b>" +
          targets.join(" or ") +
          '</b>.<textarea required minlength="15" maxlength="200" rows="3" placeholder="Write a moment in the story…"></textarea></label><small>Public on GenLayer · 15–200 characters · One line per wallet</small><p id="feedback">' +
          esc(note) +
          '</p><button class="gold" id="post">Sign & send →</button></form>') +
      (r ? '<button id="share">Copy link →</button>' : ""),
  );
  if (r)
    $("#share").onclick = async () => {
      const url = location.href.split("#")[0] + "#" + r.id;
      try {
        await navigator.clipboard.writeText(url);
        $("#share").textContent = "Copied";
      } catch {
        prompt("Postcard URL", url);
      }
    };
  if (complete) $("#save").onclick = () => save(r);
  if (!complete && r && !note && state.account) {
    const feedback = $("#feedback"),
      actor = state.account;
    read(address, "slip", [r.id, actor])
      .then((v) => {
        const slip = JSON.parse(v);
        if (slip.turn === r.lines.length && actor === state.account)
          feedback.textContent = messages[slip.outcome];
      })
      .catch(() => {});
  }
  if (!complete)
    $("#compose").onsubmit = (e) => {
      e.preventDefault();
      const text = $("textarea").value.trim();
      if (!state.account || state.network !== 61999)
        return $("#wallet").click();
      if (text.length < 15 || /[\r\n]/.test(text)) {
        $("#feedback").textContent = "Use one line of at least 15 characters.";
        return;
      }
      letter.close();
      write(
        "send",
        [r?.id || 0, r?.lines.length || 0, text],
        r?.id || 0,
        "Publish this public line on GenLayer: " + text,
      );
    };
  render();
}
async function save(r) {
  const img = new Image();
  img.src = "./lake.png";
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 1540;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff5dc";
  ctx.fillRect(0, 0, 1280, 1540);
  ctx.drawImage(img, 0, 0, 1280, 853);
  ctx.fillStyle = "#fff5dc";
  ctx.font = "500 75px Fraunces";
  ctx.fillText("Lantern Post", 55, 145);
  ctx.font = "26px sans-serif";
  ctx.fillText("№ " + r.id + "   /   " + r.path.join(" → "), 55, 210);
  ctx.fillStyle = "#172745";
  r.lines.forEach(({ line, writer }, i) => {
    let y = 918 + i * 205,
      str = "";
    ctx.font = "500 23px Fraunces";
    for (const ch of line) {
      if (ctx.measureText(str + ch).width > 1150) {
        ctx.fillText(str, 60, y);
        y += 29;
        str = "";
      }
      str += ch;
    }
    ctx.fillText(str, 60, y);
    ctx.font = "19px monospace";
    ctx.fillText(writer, 60, 1065 + i * 205);
  });
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "Lantern-" + r.id + ".png";
  a.click();
}
async function list(end, count) {
  return Promise.all(
    Array.from({ length: Math.min(count, end) }, (_, i) => fetchRow(end - i)),
  );
}
async function update(id, tx) {
  const n = await size();
  cards = await list(n, 2);
  const first = !loaded;
  loaded = true;
  render();
  if (tx) {
    let row = await fetchRow(id || n);
    if (!id)
      while (
        !same(row.lines[0].writer, tx.actor) ||
        row.lines[0].line !== tx.args[2]
      ) {
        if (row.id === 1) throw Error("Missing card");
        row = await fetchRow(row.id - 1);
      }
    const slip = JSON.parse(await read(address, "slip", [row.id, tx.actor]));
    openCard(row, messages[slip.outcome]);
    return messages[slip.outcome];
  }
  if (first && /^#\d+$/.test(location.hash))
    openCard(await fetchRow(Number(location.hash.slice(1))));
}
async function archive(end) {
  show("Postbox", "Checking the pier…");
  try {
    const top = end || (await size());
    const rows = await list(top, 6);
    show(
      "Postbox",
      rows.map(summary).join("") +
        (top > 6 ? '<button id="older">Earlier letters →</button>' : ""),
    );
    if ($("#older")) $("#older").onclick = () => archive(top - 6);
  } catch {
    show("Postbox", "Read failed. Reopen to retry.");
  }
}
document.addEventListener("click", async (e) => {
  const item = e.target.closest("[data-id]");
  if (item)
    try {
      const number = +item.dataset.id;
      show("Postcard № " + number, "Reading the latest lines…");
      openCard(await fetchRow(number));
    } catch {
      show("Postbox", "Could not read that postcard. Retry shortly.");
    }
});
$("#rules").onclick = () =>
  show(
    "A circle of light",
    "<p>Fox starts with the lantern. Write a completed handoff to Rabbit or Heron. The next writer visits the remaining friend. The third brings it back to Fox.</p><p>GenLayer validators read the prose independently. The sender and receiver must agree across nodes. Each wallet gets one accepted line. A wrong handoff leaves the turn open.</p><p>All submissions are public, even rejected ones. When the light comes home, anyone can download the illustrated postcard.</p>",
  );
$("#proof").onclick = () =>
  show(
    "Postal records",
    personalLinks() +
      '<a href="' +
      explorer +
      "/address/" +
      address +
      '" target="_blank">Contract →</a>' +
      examples
        .map(
          (r) =>
            '<p><a target="_blank" href="' +
            explorer +
            "/tx/" +
            r.hash +
            '">' +
            esc(
              r.execution === "ERROR"
                ? r.reason
                : r.slip?.outcome || "Deployment",
            ) +
            " · " +
            short(r.hash) +
            " →</a></p>",
        )
        .join(""),
  );
$("#start").onclick = () => openCard();
$("#archive").onclick = () => archive();
$("#reload").onclick = () => update().catch(() => tell("Refresh failed."));
init(update, render);
