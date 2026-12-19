# Lantern Post

[Visit the pier](https://chuanqili77.github.io/lantern-post-genlayer/) · [Read the first sealed card](https://chuanqili77.github.io/lantern-post-genlayer/#1) · [Continue the second](https://chuanqili77.github.io/lantern-post-genlayer/#2)

Three writers exchange a single lantern in a tiny illustrated story. Each wallet earns one byline. The next writer inherits the last accepted scene. No editor can silently replace a contribution or close a story early. Once the light comes home, anyone can save the signed story as an illustrated PNG with all three author addresses.

## Write together

1. Choose **Begin a postcard**. Write one English sentence about Fox handing the lantern to either Rabbit or Heron, then sign it. For example, “At the end of the pier, Fox handed the lantern to Rabbit.”
2. Copy the postcard link. A second wallet continues from the new holder to the friend who has not yet held the lantern.
3. A third wallet returns it to Fox. Open the sealed card to download it. No wallet is needed to read or save a card.

All submitted words, including failed attempts, are public. Do not include personal information. A byline identifies a signing address. One person can hold multiple addresses. Open cards accept any eligible writer. Share links do not reserve a turn.

## What GenLayer decides

The [contract](contracts/lantern_post.py) asks each validator to extract a single completed lantern transfer from the original text. The giver and receiver must agree exactly. Unknown animals, ambiguous events and malformed model results cannot advance the story. Shared model errors remain possible. The mechanism checks narrative custody only, without judging literary quality or moderating content.

The contract enforces the route independently of the model. The only complete paths are Fox → Rabbit → Heron → Fox and Fox → Heron → Rabbit → Fox. Turn numbers prevent writers from overwriting a newer line. Stale turns, duplicate signers and sealed cards revert. A new story requires a valid first transfer.

A wrong holder, early return, wrong destination on the final turn or unclear event creates a feedback slip for that author and card. The story stays unchanged. A later attempt by the same address replaces its current slip. Transaction receipts remain available. The PNG is a rendering, and the public contract is the authoritative record.

## On-chain examples

Stable Studionet contract `0x0f8B9e850e97f1fEA7883Fa2b011bcEf19931354` · [Deployment transaction](https://explorer-studio-next.genlayer.com/tx/0x99c82dfad0584518ab5d2c555eeff179a4b57ff9ab4c8dc5f12b38ec7d08aa86).

The [first route](evidence/run.json) demonstrates a wrong-holder slip, a correction by the same writer, sealing, and rejection of a fourth line. The second card remains open for participation until completed. Its opening line is immutable. The [browser run](evidence/browser.json) exercises the other route with three signers.

## Build and reproduce

Use Node 24, Python 3.12 and uv. The app uses Stable Studionet only (61999, https://studio.genlayer.com/api). The wallet chooser listens for EIP-6963 announcements with an EIP-1193 fallback. One detected wallet goes straight to its connection request on click. With multiple wallets, choose a provider. The selected account and provider go to genlayer-js 2.0.0. Check the network and fee deposit in the confirmation. No test account controls ship in the web app.

```sh
npm ci
npm test
npm run build
npm run verify
uv tool run --from genvm-linter==0.11.0 genvm-lint check contracts/*.py
npm run dev
```

Tests use local substitutes for nondeterministic calls. Verification is read-only. It compares deployed source bytes, checks transaction targets and signing addresses, distinguishes successful execution from an agreed rollback, and reads latest-final state. See the [official lint output](evidence/lint.txt) and [verification transcript](evidence/verification.txt).

The browser exercise used a separate Chromium build with in-memory SDK signers in place of extensions. Form handlers, contract calls, consensus tracking and final reads used the live network. MetaMask and OKX extension signing and physical phones were not exercised. The application stores recent public receipt hashes locally and pending transaction details in session storage.

To reproduce the scripted deployment on a fresh instance, use a disposable checkout, move the existing evidence folder aside and create an empty evidence directory. Run `npm run deploy` once. It sends test transactions using temporary SDK accounts funded by the Studionet simulator. Private keys are never persisted. To point a separate build at that instance, copy its address into deployment.json. Keep the published deployment and evidence intact.

## Interface checks

Chromium was exercised at 1440 × 950 and 390 × 844 CSS pixels. These are simulated viewport sizes. A fresh page reads chain data before any wallet connection. Completed records are cached in memory for the current page. Pending records remain live. Studionet can rate-limit repeated reads. Let the retry finish before refreshing the page.

[Desktop](evidence/desktop.png) · [Narrow screen](evidence/mobile.png)
