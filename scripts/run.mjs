import { succeeded } from "../chain.js";
const source = "contracts/lantern_post.py";
function scenario() {
  return [
    [
      "send",
      0,
      [0, 0, "At the end of the pier, Fox handed the lantern to Rabbit."],
      null,
      1,
      "DELIVERED",
    ],
    [
      "send",
      0,
      [1, 1, "Rabbit passed the lantern to Heron under the moon."],
      "One line per author",
      1,
    ],
    [
      "send",
      1,
      [1, 1, "Fox gave the lantern to Heron beside the reeds."],
      null,
      1,
      "WRONG_HOLDER",
    ],
    [
      "send",
      1,
      [
        1,
        1,
        "Beneath a sky full of stars, Rabbit passed the lantern to Heron.",
      ],
      null,
      1,
      "DELIVERED",
    ],
    [
      "send",
      2,
      [1, 2, "Heron returned the lantern to Fox as the first boat arrived."],
      null,
      1,
      "DELIVERED",
    ],
    [
      "send",
      0,
      [1, 3, "Fox gave the lantern to Rabbit again."],
      "Postcard sealed",
      1,
    ],
    [
      "send",
      1,
      [
        0,
        0,
        "As the lake fell silent, Fox offered the lantern to Heron and Heron took it.",
      ],
      null,
      2,
      "DELIVERED",
    ],
  ];
}
function validate(s) {
  assert.deepEqual(
    s.path,
    s.id === 1 ? ["fox", "rabbit", "heron", "fox"] : ["fox", "heron"],
  );
  assert.equal(s.status, s.id === 1 ? "SEALED" : "OPEN");
}
import {
  readFileSync,
  writeFileSync,
  existsSync,
  appendFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createClient, createAccount, generatePrivateKey } from "genlayer-js";
import { reader, read, finality, transactionFees, chain } from "../chain.js";
const verify = process.argv.includes("--verify");
const code = readFileSync(source, "utf8");
const sha = createHash("sha256").update(code).digest("hex");
assert.equal(await reader.getChainId(), 61999);
const file = "evidence/run.json";
const run = verify
  ? JSON.parse(readFileSync(file))
  : { chain: 61999, sha, rows: [] };
assert.equal(run.sha, sha);
assert.equal(run.chain, 61999);
if (verify) {
  assert.equal(
    run.address,
    JSON.parse(readFileSync("deployment.json")).address,
  );
  assert.equal(new Set(run.rows.map((r) => r.hash)).size, run.rows.length);
}
let clients, fees;
if (!verify) {
  if (existsSync(file) || existsSync("evidence/submitted.ndjson"))
    throw Error("Use a clean evidence directory");
  clients = Array.from({ length: 3 }, () =>
    createClient({ chain, account: createAccount(generatePrivateKey()) }),
  );
  run.actors = clients.map((c) => c.account.address);
  fees = await transactionFees();
  await Promise.all(
    run.actors.map((address) =>
      reader.request({
        method: "sim_fundAccount",
        params: [address, "1000000000000000000"],
      }),
    ),
  );
}
const [a, b, c] = run.actors;
const steps = [["deploy", 0, []], ...scenario(a, b, c)];
if (verify) assert.equal(run.rows.length, steps.length);
async function snapshot(id) {
  const row = JSON.parse(await read(run.address, "get", [id]));
  return row;
}
async function step([method, role, args, reason, id, expected], index) {
  const hash = verify
    ? run.rows[index].hash
    : await (index === 0
        ? clients[0].deployContract({ code, args, fees, leaderOnly: false })
        : clients[role].writeContract({
            address: run.address,
            functionName: method,
            args,
            value: 0n,
            fees,
            leaderOnly: false,
          }));
  console.log(index, method, hash);
  if (!verify)
    appendFileSync(
      "evidence/submitted.ndjson",
      JSON.stringify({ hash, method, args }) + "\n",
    );
  const tx = await finality(hash);
  const leader = [tx.consensus_data.leader_receipt]
    .flat()
    .find((l) => l.mode === "leader");
  const row = {
    hash,
    method,
    args,
    signer: tx.from_address,
    status: tx.statusName,
    consensus: tx.result_name,
    execution: leader.execution_result,
    reason: leader.result?.payload,
  };
  if (!verify) {
    if (!index) run.address = tx.data.contract_address;
    run.rows.push(row);
    save();
  }
  assert.equal(row.signer.toLowerCase(), run.actors[role].toLowerCase());
  assert.equal(
    (index ? tx.to_address : tx.data.contract_address).toLowerCase(),
    run.address.toLowerCase(),
  );
  assert.equal(row.status, "FINALIZED");
  assert.equal(row.consensus, "MAJORITY_AGREE");
  assert.equal(
    row.execution,
    reason ? "ERROR" : "SUCCESS",
    JSON.stringify(leader.result) +
      " " +
      leader.genvm_result?.stderr?.slice(-450),
  );
  if (reason) {
    assert.equal(leader.result.status, "rollback");
    assert.equal(row.reason, reason);
  }
  if (verify) {
    const { state, slip, ...old } = run.rows[index];
    assert.deepEqual(JSON.parse(JSON.stringify(row)), old);
  } else if (id) {
    row.state = await snapshot(id);
    if (method === "send")
      row.slip = JSON.parse(
        await read(run.address, "slip", [id, run.actors[role]]),
      );
    save();
  }
  if (id) {
    const r = run.rows[index];
    if (expected)
      assert.equal(
        method === "send" ? r.slip.outcome : r.state.status,
        expected,
      );
    if (reason || expected === "WRONG_HOLDER")
      assert.deepEqual(r.state, run.rows[index - 1].state);
  }
}
function save() {
  writeFileSync(file, JSON.stringify(run, null, 2) + "\n");
}
if (verify) await Promise.all(steps.map(step));
else for (const [i, s] of steps.entries()) await step(s, i);
assert.equal(await reader.getContractCode(run.address), code);
for (const id of [1, 2]) {
  const latest = await snapshot(id);
  const original = run.rows.filter((r) => r.state?.id === id).at(-1).state;
  validate(original);
  if (id === 1) assert.deepEqual(latest, original);
  else {
    assert.deepEqual(latest.lines[0], original.lines[0]);
    assert.deepEqual(latest.path.slice(0, 2), original.path);
  }
}
console.log(
  "Verified source bytes, finalized results and latest-final records",
  run.address,
);

if (verify && existsSync("evidence/browser.json")) {
  const log = JSON.parse(readFileSync("evidence/browser.json"));
  assert.equal(log.chain, 61999);
  assert.equal(log.receipts.length, 3);
  assert.equal(new Set(log.receipts.map((r) => r.signer)).size, 3);
  await Promise.all(
    log.receipts.map(async (row) => {
      const tx = await finality(row.hash);
      assert.ok(succeeded(tx));
      assert.equal(tx.to_address.toLowerCase(), run.address.toLowerCase());
      assert.equal(tx.from_address.toLowerCase(), row.signer.toLowerCase());
    }),
  );
  const last = log.receipts.at(-1).state;
  assert.deepEqual(await snapshot(last.id), last);
  assert.equal(last.status, "SEALED");
  console.log("Verified browser receipts and record", last.id);
}
